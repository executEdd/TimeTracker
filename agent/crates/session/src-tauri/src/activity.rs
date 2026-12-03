//! Ciclo de captura: cada 2 s lee la ventana activa, arma los tramos, guarda los cerrados en
//! la cola local cifrada y le avisa al panel qué se está registrando ahora. El envío al
//! backend (D2.5) lee de esa cola.

use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::config::AgentConfig;
use timetracker_common::event::WindowInfo;
use timetracker_session_core::capture;
use timetracker_session_core::idle::{self, IdleState};
use timetracker_session_core::spans::SpanBuilder;
use timetracker_session_core::storage::Queue;

use crate::tray::PauseState;

/// Cada cuánto se toma una muestra.
const EVERY: Duration = Duration::from_secs(2);

#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum ActivityState {
    Active,
    Idle,
    Locked,
    Paused,
}

/// Lo que el agente está registrando ahora: el "Ahora" del panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type, Event)]
pub struct ActivityNow {
    pub state: ActivityState,
    pub process_name: Option<String>,
    pub window_title: Option<String>,
    pub tab_title: Option<String>,
    pub url: Option<String>,
    /// Desde cuándo está en esta misma ventana, en milisegundos desde 1970 (UTC).
    pub since_ms: f64,
}

/// La última actividad publicada, para el panel que se abre después de que cambió.
#[derive(Default)]
pub struct CurrentActivity(Mutex<Option<ActivityNow>>);

impl CurrentActivity {
    pub fn get(&self) -> Option<ActivityNow> {
        self.0
            .lock()
            .map_or_else(|p| p.into_inner().clone(), |g| g.clone())
    }
}

/// Arranca el ciclo en su propio hilo.
///
/// TODO(D2.8): al recibir `GET /catalog/clients`, llamar `capture::set_client_folders` con los
/// `folder_paths` de todos los clientes, en un hilo aparte (en una unidad de red puede tardar),
/// y repetirlo cada 10 min. Sin eso, `file_path` sale vacío salvo en archivos abiertos en el
/// navegador (`file:///…`).
pub fn start(app: &AppHandle) -> std::io::Result<()> {
    app.manage(CurrentActivity::default());
    let app = app.clone();
    thread::Builder::new()
        .name("captura".into())
        .spawn(move || run(&app))?;
    Ok(())
}

fn run(app: &AppHandle) {
    // TODO(D2.4): leer el umbral de %LOCALAPPDATA%\TimeTracker\config.json.
    let threshold = AgentConfig::default().idle_threshold();
    let queue = open_queue(app);
    let mut spans = SpanBuilder::new();
    let mut window: Option<WindowInfo> = None;
    let mut since = Utc::now();

    loop {
        let now = Utc::now();
        let idle_state = idle::current(threshold);
        let state = if app.state::<PauseState>().get() {
            ActivityState::Paused
        } else {
            match idle_state {
                IdleState::Active => ActivityState::Active,
                IdleState::Idle { .. } => ActivityState::Idle,
                IdleState::Locked { .. } => ActivityState::Locked,
            }
        };

        let sample = match state {
            // Con el panel del agente al frente se sigue contando lo que se estaba haciendo.
            ActivityState::Active if capture::own_window_focused() => window.clone(),
            ActivityState::Active => capture::sample(),
            _ => None,
        };
        if sample != window {
            since = now;
        }

        // Al detectar inactividad, el tramo termina en la última entrada del usuario, no ahora.
        let closed = match (state, idle_state) {
            (ActivityState::Idle | ActivityState::Locked, IdleState::Idle { since: last })
            | (ActivityState::Idle | ActivityState::Locked, IdleState::Locked { since: last }) => {
                spans.flush(last)
            }
            _ => spans.push(sample.clone(), now),
        };
        if let Some(event) = closed {
            match queue.as_ref().map(|q| q.enqueue(&event)) {
                Some(Ok(())) => tracing::debug!("tramo guardado: {}", event.event_id),
                Some(Err(e)) => {
                    tracing::error!("no se pudo guardar el tramo {}: {e}", event.event_id)
                }
                None => tracing::error!("sin cola local, se pierde el tramo {}", event.event_id),
            }
        }

        window = sample;
        publish(app, now_of(state, window.as_ref(), since));
        thread::sleep(EVERY);
    }
}

/// `%LOCALAPPDATA%\TimeTracker\agent.db` (en Linux, `~/.local/share/TimeTracker/agent.db`).
/// Si no se puede abrir, el agente sigue capturando y lo avisa en el log.
fn open_queue(app: &AppHandle) -> Option<Queue> {
    let path = match app.path().local_data_dir() {
        Ok(dir) => dir.join("TimeTracker").join("agent.db"),
        Err(e) => {
            tracing::error!("no se encontró la carpeta de datos del usuario: {e}");
            return None;
        }
    };
    match Queue::open(&path) {
        Ok(queue) => {
            tracing::info!("cola local en {}", path.display());
            Some(queue)
        }
        Err(e) => {
            tracing::error!("no se pudo abrir la cola local en {}: {e}", path.display());
            None
        }
    }
}

fn now_of(state: ActivityState, window: Option<&WindowInfo>, since: DateTime<Utc>) -> ActivityNow {
    ActivityNow {
        state,
        process_name: window.map(|w| w.process_name.clone()),
        window_title: window.and_then(|w| w.window_title.clone()),
        tab_title: window.and_then(|w| w.tab_title.clone()),
        url: window.and_then(|w| w.url.clone()),
        since_ms: since.timestamp_millis() as f64,
    }
}

/// Guarda la actividad y avisa a las ventanas, solo si cambió.
fn publish(app: &AppHandle, current: ActivityNow) {
    let state = app.state::<CurrentActivity>();
    {
        let mut slot = state.0.lock().unwrap_or_else(|p| p.into_inner());
        if slot.as_ref() == Some(&current) {
            return;
        }
        *slot = Some(current.clone());
    }
    if let Err(e) = current.emit(app) {
        tracing::warn!("no se pudo avisar la actividad a la UI: {e}");
    }
}
