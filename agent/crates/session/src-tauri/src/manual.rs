//! Actividad manual (D2.9): el formulario del panel manda cliente, proceso, fecha, duración y
//! notas a `POST /blocks`. Necesita conexión: el bloque se crea directo en el backend.

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::AppHandle;

use crate::{panel, sync};

/// Lo que llenó el usuario. `date` es el día local (AAAA-MM-DD).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct ManualActivity {
    pub client_id: String,
    pub process_id: String,
    pub date: String,
    pub duration_seconds: u32,
    pub notes: Option<String>,
}

/// Valida lo que el backend también rechazaría, para avisar sin ir a la red.
fn check(activity: &ManualActivity) -> Result<(), String> {
    if activity.client_id.is_empty() || activity.process_id.is_empty() {
        return Err("Elige el cliente y el proceso".into());
    }
    if !(60..=24 * 3600).contains(&activity.duration_seconds) {
        return Err("La duración va de 0:01 a 24:00".into());
    }
    let valid_date = activity.date.len() == 10
        && chrono::NaiveDate::parse_from_str(&activity.date, "%Y-%m-%d").is_ok();
    if !valid_date {
        return Err("Fecha inválida".into());
    }
    Ok(())
}

pub async fn save(app: &AppHandle, activity: ManualActivity) -> Result<(), String> {
    check(&activity)?;
    let body = ManualActivity {
        notes: activity
            .notes
            .map(|n| n.trim().to_owned())
            .filter(|n| !n.is_empty()),
        ..activity
    };
    let _: serde_json::Value = panel::call(app, |http, base| {
        http.post(format!("{base}/blocks")).json(&body)
    })
    .await
    .map_err(|e| {
        if e.starts_with("Sin conexión") {
            "No se pudo guardar: revisa la conexión e inténtalo de nuevo".to_string()
        } else {
            e
        }
    })?;
    tracing::info!("actividad manual guardada");
    // El "Hoy" del panel la incluye en su siguiente lectura; de paso se envía lo pendiente.
    sync::wake(app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn activity() -> ManualActivity {
        ManualActivity {
            client_id: "c1".into(),
            process_id: "p3".into(),
            date: "2026-12-02".into(),
            duration_seconds: 5400,
            notes: Some("Revisión de pólizas en papel".into()),
        }
    }

    #[test]
    fn acepta_una_actividad_completa() {
        assert!(check(&activity()).is_ok());
    }

    #[test]
    fn rechaza_sin_cliente_duracion_cero_o_fecha_mal_escrita() {
        assert!(
            check(&ManualActivity {
                client_id: String::new(),
                ..activity()
            })
            .is_err()
        );
        assert!(
            check(&ManualActivity {
                duration_seconds: 0,
                ..activity()
            })
            .is_err()
        );
        assert!(
            check(&ManualActivity {
                date: "2/12/2026".into(),
                ..activity()
            })
            .is_err()
        );
        assert!(
            check(&ManualActivity {
                date: "2026-02-30".into(),
                ..activity()
            })
            .is_err()
        );
    }

    #[test]
    fn se_envia_con_los_nombres_del_contrato() {
        let json = serde_json::to_value(activity()).unwrap();
        assert_eq!(json["client_id"], "c1");
        assert_eq!(json["duration_seconds"], 5400);
        assert_eq!(json["date"], "2026-12-02");
    }
}
