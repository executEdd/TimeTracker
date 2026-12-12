//! `POST /ingest/events` con `Authorization: Bearer`. El backend deduplica por `event_id`, así
//! que reenviar un lote que ya llegó no duplica nada.

use std::time::Duration;

use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use timetracker_common::event::ActivityEvent;
use uuid::Uuid;

const TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Serialize)]
struct IngestBatch<'a> {
    batch_id: Uuid,
    events: &'a [ActivityEvent],
}

/// Respuesta del backend (`IngestResult` en `shared/api.openapi.yaml`).
#[derive(Deserialize, Debug, Default, PartialEq)]
pub struct IngestResult {
    pub accepted: u64,
    pub duplicates: u64,
}

#[derive(Debug, PartialEq)]
pub enum SendError {
    /// 401: el token venció o no sirve; hay que volver a pedir login.
    Unauthorized,
    /// Sin conexión, tiempo agotado, un error del backend o una respuesta que no es suya: se
    /// reintenta más tarde.
    Failed(String),
    /// El backend no acepta el lote tal como va (400, 413 o 422): reintentarlo igual no sirve.
    Rejected(String),
}

/// Manda `events` en un lote.
pub async fn send(
    http: &reqwest::Client,
    base_url: &str,
    token: &str,
    events: &[ActivityEvent],
) -> Result<IngestResult, SendError> {
    let url = format!("{}/ingest/events", base_url.trim_end_matches('/'));
    let response = http
        .post(&url)
        .bearer_auth(token)
        .timeout(TIMEOUT)
        .json(&IngestBatch {
            batch_id: Uuid::new_v4(),
            events,
        })
        .send()
        .await
        .map_err(|e| SendError::Failed(format!("no se pudo conectar con {url}: {e}")))?;

    match response.status() {
        // Un 200 que no es del backend (la página de acceso de un wifi público, un proxy) no quiere
        // decir que el lote llegó. Si sí había llegado, el reenvío no duplica nada.
        status if status.is_success() => response
            .json()
            .await
            .map_err(|e| SendError::Failed(format!("respuesta de ingest inesperada: {e}"))),
        StatusCode::UNAUTHORIZED => Err(SendError::Unauthorized),
        status @ (StatusCode::BAD_REQUEST
        | StatusCode::PAYLOAD_TOO_LARGE
        | StatusCode::UNPROCESSABLE_ENTITY) => {
            let body = response.text().await.unwrap_or_default();
            Err(SendError::Rejected(format!(
                "el backend rechazó el lote ({status}): {body}"
            )))
        }
        status => {
            let body = response.text().await.unwrap_or_default();
            Err(SendError::Failed(format!(
                "el backend respondió {status}: {body}"
            )))
        }
    }
}
