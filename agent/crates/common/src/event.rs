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
    Window {
        window: WindowInfo,
    },
    Idle {
        idle_resolution: IdleResolution,
        #[serde(flatten)]
        assignment: Assignment,
    },
    External {
        external_type: ExternalType,
        #[serde(flatten)]
        assignment: Assignment,
    },
    Manual {
        #[serde(skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        #[serde(flatten)]
        assignment: Assignment,
    },
}

/// Cliente y proceso que eligió el usuario (actividad manual, botón rápido o tiempo inactivo reasignado).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Assignment {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub process_id: Option<Uuid>,
}

/// Qué decidió el usuario en el aviso de inactividad.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IdleResolution {
    /// No cuenta.
    Discard,
    /// Suma al bloque de la actividad anterior.
    Keep,
    /// Va al cliente y proceso de client_id y process_id.
    Reassign,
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

    /// Lee un ejemplo de `shared/fixtures/events/`. El backend valida esos mismos archivos
    /// contra `shared/events.schema.json`; si Rust y el esquema se separan, falla una de las dos pruebas.
    macro_rules! fixture {
        ($name:literal) => {
            include_str!(concat!(
                "../../../../shared/fixtures/events/",
                $name,
                ".json"
            ))
        };
    }

    fn event(id: &str, started_at: &str, ended_at: &str, kind: EventKind) -> ActivityEvent {
        ActivityEvent {
            event_id: id.parse().unwrap(),
            started_at: started_at.parse().unwrap(),
            ended_at: ended_at.parse().unwrap(),
            kind,
        }
    }

    /// Cliente y proceso de ejemplo (BS Ecológico en el seed del backend).
    fn assigned() -> Assignment {
        Assignment {
            client_id: Some("00000000-0000-4000-8000-000000000001".parse().unwrap()),
            process_id: Some("6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f".parse().unwrap()),
        }
    }

    #[test]
    fn coincide_con_los_ejemplos_del_contrato() {
        let cases = [
            (
                fixture!("window"),
                event(
                    "0b6f3c1e-8a2d-4f5b-9c7e-1d2a3b4c5d6e",
                    "2026-12-02T15:00:00Z",
                    "2026-12-02T15:05:00Z",
                    EventKind::Window {
                        window: WindowInfo {
                            process_name: "EXCEL.EXE".into(),
                            window_title: Some("Balance.xlsx - Excel".into()),
                            file_path: Some(r"C:\Clientes\ACME\Balance.xlsx".into()),
                            url: None,
                            tab_title: None,
                        },
                    },
                ),
            ),
            (
                fixture!("window-navegador"),
                event(
                    "5a1e9d2c-7b3f-4e6a-8d0c-2f4b6a8c0e1d",
                    "2026-12-02T15:05:00Z",
                    "2026-12-02T15:12:30Z",
                    EventKind::Window {
                        window: WindowInfo {
                            process_name: "msedge.exe".into(),
                            window_title: Some("Portal SAT - Microsoft Edge".into()),
                            file_path: None,
                            url: Some("https://www.sat.gob.mx/portal/public/tramites".into()),
                            tab_title: Some("Portal SAT".into()),
                        },
                    },
                ),
            ),
            (
                fixture!("idle"),
                event(
                    "9c2d4e6f-1a3b-4c5d-8e7f-0a1b2c3d4e5f",
                    "2026-12-02T15:12:30Z",
                    "2026-12-02T15:20:00Z",
                    EventKind::Idle {
                        idle_resolution: IdleResolution::Discard,
                        assignment: Assignment::default(),
                    },
                ),
            ),
            (
                fixture!("idle-reasignado"),
                event(
                    "4b6d8f0a-1c2e-4a5b-9c7d-8e9f0a1b2c3d",
                    "2026-12-02T18:00:00Z",
                    "2026-12-02T18:25:00Z",
                    EventKind::Idle {
                        idle_resolution: IdleResolution::Reassign,
                        assignment: assigned(),
                    },
                ),
            ),
            (
                fixture!("external"),
                event(
                    "3e5f7a9b-2c4d-4e6f-8a0b-1c3d5e7f9a2b",
                    "2026-12-02T16:00:00Z",
                    "2026-12-02T16:45:00Z",
                    EventKind::External {
                        external_type: ExternalType::Meeting,
                        assignment: assigned(),
                    },
                ),
            ),
            (
                fixture!("manual"),
                event(
                    "7d9e1f3a-4b5c-4d6e-9f0a-2b3c4d5e6f7a",
                    "2026-12-02T17:00:00Z",
                    "2026-12-02T17:30:00Z",
                    EventKind::Manual {
                        note: Some("Revisión de pólizas en papel".into()),
                        assignment: assigned(),
                    },
                ),
            ),
            (
                fixture!("manual-sin-nota"),
                event(
                    "2f4a6b8c-9d0e-4f1a-8b2c-3d4e5f6a7b8c",
                    "2026-12-02T17:30:00Z",
                    "2026-12-02T17:40:00Z",
                    EventKind::Manual {
                        note: None,
                        assignment: Assignment::default(),
                    },
                ),
            ),
        ];

        for (fixture, event) in cases {
            let expected: serde_json::Value = serde_json::from_str(fixture).unwrap();
            assert_eq!(serde_json::to_value(&event).unwrap(), expected);
            assert_eq!(
                serde_json::from_value::<ActivityEvent>(expected).unwrap(),
                event
            );
        }
    }
}
