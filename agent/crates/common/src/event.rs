//! Evento de actividad. Debe coincidir con `shared/events.schema.json`.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Tramo continuo de una misma actividad. Inicio y fin siempre en UTC.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ActivityEvent {
    /// Lo genera el agente; el backend lo usa para deduplicar.
    pub event_id: Uuid,
    pub started_at: DateTime<Utc>,
    pub ended_at: DateTime<Utc>,
    #[serde(flatten)]
    pub kind: EventKind,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum EventKind {
    Window { window: WindowInfo },
    Idle,
    External { external_type: ExternalType },
    Manual { note: Option<String> },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WindowInfo {
    pub process_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub window_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tab_title: Option<String>,
}

/// Actividad fuera de la computadora: llamada, reunión, autoridad o salida.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExternalType {
    Call,
    Meeting,
    Authority,
    OutOfOffice,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializa_segun_el_contrato() {
        let event = ActivityEvent {
            event_id: Uuid::nil(),
            started_at: "2026-12-02T15:00:00Z".parse().unwrap(),
            ended_at: "2026-12-02T15:05:00Z".parse().unwrap(),
            kind: EventKind::Window {
                window: WindowInfo {
                    process_name: "EXCEL.EXE".into(),
                    window_title: Some("Balance.xlsx - Excel".into()),
                    file_path: None,
                    url: None,
                    tab_title: None,
                },
            },
        };

        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["kind"], "window");
        assert_eq!(json["started_at"], "2026-12-02T15:00:00Z");
        assert_eq!(json["window"]["process_name"], "EXCEL.EXE");

        let back: ActivityEvent = serde_json::from_value(json).unwrap();
        assert_eq!(back, event);
    }
}
