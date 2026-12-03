//! Aviso de inactividad (ventana `idle`): abajo a la derecha, sobre la barra de tareas, Aura se
//! asoma desde el borde de la pantalla en alerta y pregunta "¿Sigues ahí?" en una burbuja. La
//! ventana es transparente: solo se ven Aura y la burbuja. Aparece al detectar inactividad y se
//! cierra sola cuando el usuario vuelve. Cerrar (y no ocultar) la ventana hace que la UI vuelva
//! a montarse y a deslizarse desde el borde la próxima vez.
//!
//! Al responder con un clic, la UI llama al comando `open_panel` (abre el panel de la bandeja) y
//! cierra esta ventana. El panel muestra a Aura dormida mientras el estado siga en `idle`/`locked`
//! y la despierta sola al volver a `active`.
//!
//! Al volver (D2.6), el ciclo de captura llama a [`ask`]: se abre el panel con la pregunta
//! "Estuviste inactivo durante XX minutos. ¿Qué deseas hacer con este tiempo?" y la respuesta
//! ([`resolve`]) va a la cola como un evento `kind: idle`.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};
use tauri_specta::Event;
use timetracker_common::event::{Assignment, IdleResolution};
use timetracker_session_core::idle::prompt::{AwayPeriod, idle_event};
use uuid::Uuid;

use crate::{activity, sync, tray};

const LABEL: &str = "idle";
const WIDTH: f64 = 300.0;
const HEIGHT: f64 = 136.0;
/// Separación con la barra de tareas, en píxeles lógicos. A la derecha no hay: Aura sale del
/// mismo borde de la pantalla.
const MARGIN_BOTTOM: f64 = 8.0;

/// Muestra el aviso. Si ya está abierto, no hace nada.
pub fn show(app: &AppHandle) {
    let handle = app.clone();
    // Las ventanas se crean en el hilo principal; esto se llama desde el hilo de captura.
    let result = app.run_on_main_thread(move || {
        if handle.get_webview_window(LABEL).is_some() {
            return;
        }
        if let Err(e) = build(&handle) {
            tracing::error!("no se pudo mostrar el aviso de inactividad: {e}");
        }
    });
    if let Err(e) = result {
        tracing::error!("no se pudo mostrar el aviso de inactividad: {e}");
    }
}

/// Cierra el aviso si está abierto.
pub fn close(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window(LABEL) {
            let _ = window.close();
        }
    });
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html".into()))
        .title("TimeTracker")
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .always_on_top(true)
        // No le quita el foco a lo que el usuario tenga abierto.
        .focused(false)
        .visible(false);
    // Fondo transparente: solo se ven Aura y la burbuja (en Linux WebKitGTK lo pinta negro).
    #[cfg(windows)]
    let builder = builder.transparent(true);
    let window = builder.build()?;

    if let Some(monitor) = window.primary_monitor()? {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let x = f64::from(area.position.x) + f64::from(area.size.width) - WIDTH * scale;
        let y = f64::from(area.position.y) + f64::from(area.size.height)
            - (HEIGHT + MARGIN_BOTTOM) * scale;
        window.set_position(PhysicalPosition::new(x as i32, y as i32))?;
    }
    window.show()?;
    Ok(())
}

/// La ausencia que falta responder. Solo se guarda la última: si vuelve a ausentarse sin haber
/// respondido, la anterior no se registra.
#[derive(Default)]
pub struct PendingIdle(Mutex<Option<AwayPeriod>>);

impl PendingIdle {
    fn slot(&self) -> std::sync::MutexGuard<'_, Option<AwayPeriod>> {
        self.0.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub fn get(&self) -> Option<IdleAsk> {
        self.slot().map(IdleAsk::from)
    }
}

/// El tiempo inactivo por el que pregunta el panel, en milisegundos desde 1970 (UTC).
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Type)]
pub struct IdleAsk {
    pub started_ms: f64,
    pub ended_ms: f64,
}

impl From<AwayPeriod> for IdleAsk {
    fn from(period: AwayPeriod) -> Self {
        Self {
            started_ms: period.started_at.timestamp_millis() as f64,
            ended_ms: period.ended_at.timestamp_millis() as f64,
        }
    }
}

/// Avisa a las ventanas que hay una pregunta nueva (`ask`) o que ya se respondió (`null`).
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct IdleAsked {
    pub ask: Option<IdleAsk>,
}

/// Qué eligió el usuario en el panel.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum IdleChoice {
    /// No cuenta.
    Discard,
    /// Suma a la actividad anterior.
    Keep,
    /// Va al cliente y proceso elegidos (llamada o reunión).
    Reassign,
}

impl From<IdleChoice> for IdleResolution {
    fn from(choice: IdleChoice) -> Self {
        match choice {
            IdleChoice::Discard => Self::Discard,
            IdleChoice::Keep => Self::Keep,
            IdleChoice::Reassign => Self::Reassign,
        }
    }
}

/// El usuario volvió: guarda la ausencia y abre el panel con la pregunta.
pub fn ask(app: &AppHandle, period: AwayPeriod) {
    if let Some(old) = app.state::<PendingIdle>().slot().replace(period) {
        tracing::warn!(
            "ausencia sin responder ({} a {}), no se registra",
            old.started_at,
            old.ended_at
        );
    }
    tracing::info!(
        "ausencia de {} min",
        (period.ended_at - period.started_at).num_minutes()
    );
    notify(app, Some(period.into()));
    let handle = app.clone();
    // Se llama desde el hilo de captura; las ventanas se manejan en el hilo principal.
    let _ = app.run_on_main_thread(move || tray::show_panel(&handle, None));
}

/// Guarda la respuesta como evento `kind: idle` en la cola y cierra la pregunta.
pub fn resolve(
    app: &AppHandle,
    choice: IdleChoice,
    client_id: Option<String>,
    process_id: Option<String>,
) -> Result<(), String> {
    let pending = app.state::<PendingIdle>();
    let Some(period) = *pending.slot() else {
        return Err("Ya no hay tiempo inactivo por responder".into());
    };
    let assignment = Assignment {
        client_id: parse_id(client_id)?,
        process_id: parse_id(process_id)?,
    };
    let event = idle_event(period, choice.into(), assignment)?;
    let queue = activity::open_queue(app).ok_or("No se pudo abrir la cola local")?;
    queue.enqueue(&event).map_err(|e| {
        tracing::error!("no se pudo guardar la respuesta de inactividad: {e}");
        "No se pudo guardar la respuesta".to_string()
    })?;

    // Solo se borra si sigue siendo la misma ausencia (pudo llegar otra mientras tanto).
    {
        let mut slot = pending.slot();
        if *slot == Some(period) {
            *slot = None;
        }
    }
    tracing::info!("ausencia respondida: {choice:?}");
    notify(app, pending.get());
    sync::wake(app);
    Ok(())
}

fn parse_id(id: Option<String>) -> Result<Option<Uuid>, String> {
    id.filter(|id| !id.is_empty())
        .map(|id| Uuid::parse_str(&id).map_err(|_| format!("Identificador inválido: {id}")))
        .transpose()
}

fn notify(app: &AppHandle, ask: Option<IdleAsk>) {
    if let Err(e) = (IdleAsked { ask }).emit(app) {
        tracing::warn!("no se pudo avisar la pregunta de inactividad a la UI: {e}");
    }
}
