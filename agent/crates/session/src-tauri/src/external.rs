//! Botones rápidos del panel (D2.7): Reunión, Llamada y Visita de autoridad. Al empezar se elige
//! el cliente (y el proceso), la captura se pausa y el panel muestra "En reunión con X" con un
//! cronómetro; al terminar se guarda un evento `kind: external` en la cola y se reanuda.

use std::sync::Mutex;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::event::{ActivityEvent, Assignment, EventKind, ExternalType};
use uuid::Uuid;

use crate::{activity, sync, tray};

/// Qué botón se usó.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum ExternalKind {
    Meeting,
    Call,
    Authority,
}

impl From<ExternalKind> for ExternalType {
    fn from(kind: ExternalKind) -> Self {
        match kind {
            ExternalKind::Meeting => Self::Meeting,
            ExternalKind::Call => Self::Call,
            ExternalKind::Authority => Self::Authority,
        }
    }
}

/// La actividad fuera de la computadora en curso, como la muestra el panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct ExternalNow {
    pub kind: ExternalKind,
    pub client_name: String,
    /// Desde cuándo, en milisegundos desde 1970 (UTC).
    pub started_ms: f64,
}

/// Avisa a las ventanas que empezó (`running`) o terminó (`null`) una actividad externa.
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct ExternalChanged {
    pub running: Option<ExternalNow>,
}

#[derive(Debug, Clone)]
struct Running {
    kind: ExternalKind,
    client_name: String,
    assignment: Assignment,
    started_at: DateTime<Utc>,
}

impl Running {
    fn now(&self) -> ExternalNow {
        ExternalNow {
            kind: self.kind,
            client_name: self.client_name.clone(),
            started_ms: self.started_at.timestamp_millis() as f64,
        }
    }
}

#[derive(Default)]
pub struct ExternalState(Mutex<Option<Running>>);

impl ExternalState {
    fn slot(&self) -> std::sync::MutexGuard<'_, Option<Running>> {
        self.0.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub fn get(&self) -> Option<ExternalNow> {
        self.slot().as_ref().map(Running::now)
    }
}

/// Empieza una actividad externa: pausa la captura mientras dura.
pub fn start(
    app: &AppHandle,
    kind: ExternalKind,
    client_id: String,
    client_name: String,
    process_id: String,
) -> Result<ExternalNow, String> {
    let assignment = Assignment {
        client_id: Some(parse_id(&client_id)?),
        process_id: Some(parse_id(&process_id)?),
    };
    let running = Running {
        kind,
        client_name,
        assignment,
        started_at: Utc::now(),
    };
    let now = running.now();
    {
        let state = app.state::<ExternalState>();
        let mut slot = state.slot();
        if slot.is_some() {
            return Err("Ya hay una actividad en curso; termínala primero".into());
        }
        *slot = Some(running);
    }
    tray::set_paused(app, true);
    notify(app, Some(now.clone()));
    tracing::info!("actividad externa iniciada: {kind:?}");
    Ok(now)
}

/// Termina la actividad en curso: la guarda en la cola y reanuda la captura.
pub fn finish(app: &AppHandle) -> Result<(), String> {
    let Some(running) = app.state::<ExternalState>().slot().take() else {
        return Err("No hay ninguna actividad en curso".into());
    };
    let event = external_event(&running, Utc::now());
    let saved = activity::open_queue(app)
        .ok_or_else(|| "No se pudo abrir la cola local".to_string())
        .and_then(|queue| {
            queue.enqueue(&event).map_err(|e| {
                tracing::error!("no se pudo guardar la actividad externa: {e}");
                "No se pudo guardar la actividad".to_string()
            })
        });
    if let Err(e) = saved {
        // Sigue en curso para que el usuario pueda reintentar.
        *app.state::<ExternalState>().slot() = Some(running);
        return Err(e);
    }
    tray::set_paused(app, false);
    notify(app, None);
    sync::wake(app);
    tracing::info!("actividad externa terminada: {:?}", running.kind);
    Ok(())
}

fn external_event(running: &Running, ended_at: DateTime<Utc>) -> ActivityEvent {
    ActivityEvent {
        event_id: Uuid::new_v4(),
        started_at: running.started_at,
        ended_at,
        kind: EventKind::External {
            external_type: running.kind.into(),
            assignment: running.assignment.clone(),
        },
    }
}

fn parse_id(id: &str) -> Result<Uuid, String> {
    Uuid::parse_str(id).map_err(|_| "Elige el cliente y el proceso".to_string())
}

fn notify(app: &AppHandle, running: Option<ExternalNow>) {
    if let Err(e) = (ExternalChanged { running }).emit(app) {
        tracing::warn!("no se pudo avisar la actividad externa a la UI: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn el_evento_lleva_tipo_cliente_y_proceso() {
        let client = Uuid::new_v4();
        let process = Uuid::new_v4();
        let started_at = "2026-12-02T16:00:00Z".parse().unwrap();
        let running = Running {
            kind: ExternalKind::Meeting,
            client_name: "BS Ecológico".into(),
            assignment: Assignment {
                client_id: Some(client),
                process_id: Some(process),
            },
            started_at,
        };
        let event = external_event(&running, "2026-12-02T16:02:00Z".parse().unwrap());
        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["kind"], "external");
        assert_eq!(json["external_type"], "meeting");
        assert_eq!(json["client_id"], client.to_string());
        assert_eq!(json["process_id"], process.to_string());
        assert_eq!(json["started_at"], "2026-12-02T16:00:00Z");
        assert_eq!(json["ended_at"], "2026-12-02T16:02:00Z");
    }

    #[test]
    fn sin_cliente_valido_no_empieza() {
        assert!(parse_id("").is_err());
        assert!(parse_id("c1").is_err());
    }
}
