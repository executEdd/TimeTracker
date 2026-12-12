//! Sincronización con el backend (D2.5).
//!
//! Cada 30 s toma hasta 100 eventos de la cola local y los manda a `POST /ingest/events`.
//! Si falla, esos eventos esperan 1 s, 5 s, 30 s y luego 5 min entre intentos; el backend
//! deduplica por `event_id`, así que un reenvío no duplica nada. Con 401 se borra la sesión
//! y el panel vuelve a pedir login; los eventos esperan en la cola.

mod batch;
mod client;

use std::sync::Mutex;
use std::time::Duration;

use chrono::Utc;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_session_core::storage::Queue;
use tokio::sync::mpsc;

use crate::activity;
use crate::auth::{self, Auth};
use batch::{BATCH_SIZE, Outcome};

/// Cada cuánto se revisa la cola cuando todo va bien.
const EVERY: Duration = Duration::from_secs(30);

/// Qué está pasando con el envío, para el personaje del panel.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum SyncPhase {
    /// Hay eventos y se están enviando.
    Sending,
    /// El backend los recibió.
    Sent,
    /// No llegaron; se reintenta más tarde.
    Failed,
    /// El backend rechazó la sesión (401): hay que volver a iniciarla.
    Expired,
}

/// Avisa a las ventanas cómo va el envío y cuántos eventos quedan en la cola.
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct SyncChanged {
    pub phase: SyncPhase,
    pub pending: u32,
}

/// Para despertar el ciclo antes de los 30 s (al iniciar sesión).
struct Wake(mpsc::UnboundedSender<()>);

/// Arranca el ciclo de envío. Abre su propia conexión a `agent.db`.
pub fn start(app: &AppHandle) {
    let (tx, rx) = mpsc::unbounded_channel();
    app.manage(Wake(tx));
    let Some(queue) = activity::open_queue(app) else {
        tracing::error!("sin cola local no hay nada que sincronizar");
        return;
    };
    tauri::async_runtime::spawn(run(app.clone(), queue, rx));
}

/// Pide enviar ya lo pendiente, sin esperar la siguiente vuelta.
pub fn wake(app: &AppHandle) {
    if let Some(wake) = app.try_state::<Wake>() {
        let _ = wake.0.send(());
    }
}

/// Al cerrar el agente: envía lo pendiente hasta vaciar la cola, fallar o pasar `limit`. Lo que
/// no alcance a llegar se queda en la cola y se envía al volver a abrirlo.
pub async fn flush(app: &AppHandle, limit: Duration) {
    let Some(queue) = activity::open_queue(app) else {
        return;
    };
    let queue = Mutex::new(queue);
    let http = reqwest::Client::new();
    let mut failures = 0u32;
    let send_all = async {
        while let Some(Outcome::Sent(_)) = sync_once(app, &queue, &http, &mut failures).await {}
    };
    if tokio::time::timeout(limit, send_all).await.is_err() {
        tracing::warn!("no alcanzó a enviarse todo al cerrar; lo demás queda en la cola");
    }
}

async fn run(app: AppHandle, queue: Queue, mut wake: mpsc::UnboundedReceiver<()>) {
    // La conexión de SQLite no se comparte entre hilos: se usa con el candado y nunca a
    // través de un `await`.
    let queue = Mutex::new(queue);
    let mut http = reqwest::Client::new();
    let mut failures = 0u32;
    loop {
        let wait = match sync_once(&app, &queue, &http, &mut failures).await {
            // Quedaron más eventos de los que caben en un lote: sigue sin esperar.
            Some(Outcome::Sent(_)) if lock(&queue).len().unwrap_or(0) > 0 => Duration::ZERO,
            Some(Outcome::Failed) => {
                // Pudo cambiar la red: sin las conexiones ni el proxy de la anterior.
                http = reqwest::Client::new();
                batch::retry_delay(failures)
            }
            _ => EVERY,
        };
        if wait.is_zero() {
            continue;
        }
        tokio::select! {
            () = tokio::time::sleep(wait) => {}
            Some(()) = wake.recv() => {}
        }
    }
}

/// Una vuelta: envía un lote si hay sesión y eventos que ya toca mandar.
async fn sync_once(
    app: &AppHandle,
    queue: &Mutex<Queue>,
    http: &reqwest::Client,
    failures: &mut u32,
) -> Option<Outcome> {
    let (token, base_url) = {
        let auth = app.state::<Auth>();
        (auth.token()?, auth.api_base_url().to_owned())
    };
    let next = lock(queue).next_batch(BATCH_SIZE, Utc::now());
    let events = match next {
        Ok(events) if !events.is_empty() => events,
        Ok(_) => return None,
        Err(e) => {
            tracing::error!("no se pudo leer la cola local: {e}");
            return None;
        }
    };

    notify(app, queue, SyncPhase::Sending);
    let deliveries = batch::send_batch(http, &base_url, &token, &events).await;
    let recorded = batch::record(
        &lock(queue),
        &deliveries,
        Utc::now(),
        batch::retry_delay(*failures + 1),
    );
    let outcome = match recorded {
        Ok(outcome) => outcome,
        Err(e) => {
            tracing::error!("no se pudo actualizar la cola local: {e}");
            return None;
        }
    };

    match &outcome {
        Outcome::Sent(result) => {
            *failures = 0;
            tracing::info!(
                "lote de {} eventos: {} nuevos, {} repetidos",
                events.len(),
                result.accepted,
                result.duplicates
            );
            notify(app, queue, SyncPhase::Sent);
        }
        Outcome::Failed => {
            *failures += 1;
            notify(app, queue, SyncPhase::Failed);
        }
        Outcome::Unauthorized => {
            auth::expire(app, &token);
            notify(app, queue, SyncPhase::Expired);
        }
    }
    Some(outcome)
}

fn lock(queue: &Mutex<Queue>) -> std::sync::MutexGuard<'_, Queue> {
    queue.lock().unwrap_or_else(|p| p.into_inner())
}

fn notify(app: &AppHandle, queue: &Mutex<Queue>, phase: SyncPhase) {
    let pending = lock(queue).len().unwrap_or(0) as u32;
    if let Err(e) = (SyncChanged { phase, pending }).emit(app) {
        tracing::warn!("no se pudo avisar el envío a la UI: {e}");
    }
}
