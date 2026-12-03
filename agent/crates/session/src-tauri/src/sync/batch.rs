//! Qué hacer con la cola según la respuesta del backend, y cuándo reintentar.

use std::time::Duration;

use chrono::{DateTime, Utc};
use timetracker_common::event::ActivityEvent;
use timetracker_session_core::storage::{Queue, StorageError};

use super::client::{IngestResult, SendError};

/// Eventos por lote.
pub const BATCH_SIZE: usize = 100;

/// Espera tras el 1.º, 2.º, 3.º y 4.º fallo seguido; del 4.º en adelante, 5 min.
const RETRY_DELAYS: [Duration; 4] = [
    Duration::from_secs(1),
    Duration::from_secs(5),
    Duration::from_secs(30),
    Duration::from_secs(5 * 60),
];

/// Cuánto esperar después de `failures` fallos seguidos (al menos 1).
pub fn retry_delay(failures: u32) -> Duration {
    let i = (failures.max(1) - 1) as usize;
    RETRY_DELAYS[i.min(RETRY_DELAYS.len() - 1)]
}

#[derive(Debug, PartialEq)]
pub enum Outcome {
    /// El backend recibió el lote; los eventos salieron de la cola.
    Sent(IngestResult),
    /// No llegó: los eventos esperan hasta `retry_at`.
    Failed,
    /// 401: los eventos se quedan tal cual hasta que haya sesión.
    Unauthorized,
}

/// Aplica a la cola el resultado de enviar `events`.
pub fn record(
    queue: &Queue,
    events: &[ActivityEvent],
    result: Result<IngestResult, SendError>,
    retry_at: DateTime<Utc>,
) -> Result<Outcome, StorageError> {
    let ids: Vec<_> = events.iter().map(|e| e.event_id).collect();
    Ok(match result {
        Ok(ingested) => {
            queue.mark_sent(&ids)?;
            Outcome::Sent(ingested)
        }
        Err(SendError::Unauthorized) => Outcome::Unauthorized,
        Err(SendError::Failed(reason)) => {
            tracing::warn!("no se enviaron {} eventos: {reason}", ids.len());
            queue.mark_failed(&ids, retry_at)?;
            Outcome::Failed
        }
    })
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;

    use chrono::TimeDelta;
    use timetracker_common::event::{EventKind, WindowInfo};
    use uuid::Uuid;

    use super::*;
    use crate::sync::client;
    use crate::test_server::fake_backend;

    fn temp_queue() -> (Queue, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!("timetracker-sync-{}", Uuid::new_v4()));
        (Queue::open(&dir.join("agent.db")).unwrap(), dir)
    }

    fn event(title: &str) -> ActivityEvent {
        let start = Utc::now();
        ActivityEvent {
            event_id: Uuid::new_v4(),
            started_at: start,
            ended_at: start + TimeDelta::minutes(5),
            kind: EventKind::Window {
                window: WindowInfo {
                    process_name: "EXCEL.EXE".into(),
                    window_title: Some(title.into()),
                    file_path: None,
                    url: None,
                    tab_title: None,
                },
            },
        }
    }

    /// Una vuelta de la sincronización contra `base_url`, como la hace `sync::run`.
    async fn sync_once(queue: &Queue, base_url: &str, now: DateTime<Utc>) -> Option<Outcome> {
        let events = queue.next_batch(BATCH_SIZE, now).unwrap();
        if events.is_empty() {
            return None;
        }
        let result = client::send(&reqwest::Client::new(), base_url, "jwt", &events).await;
        Some(record(queue, &events, result, now + retry_delay(1)).unwrap())
    }

    fn closed_port_url() -> String {
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        format!("http://127.0.0.1:{port}")
    }

    #[test]
    fn los_reintentos_esperan_1_s_5_s_30_s_y_luego_5_min() {
        let delays: Vec<_> = (1..=6).map(|n| retry_delay(n).as_secs()).collect();
        assert_eq!(delays, [1, 5, 30, 300, 300, 300]);
    }

    #[tokio::test]
    async fn sin_backend_se_acumulan_y_al_volver_llegan_todos_una_vez() {
        let (queue, dir) = temp_queue();
        let events = [event("a"), event("b"), event("c")];
        for e in &events {
            queue.enqueue(e).unwrap();
        }
        let now = Utc::now();

        // Backend apagado: nada sale de la cola y no se reintenta antes de tiempo.
        assert_eq!(
            sync_once(&queue, &closed_port_url(), now).await,
            Some(Outcome::Failed)
        );
        assert_eq!(queue.len().unwrap(), 3);
        assert_eq!(sync_once(&queue, "http://no-se-usa", now).await, None);

        // Backend de vuelta: llega el lote completo, en orden, y la cola queda vacía.
        let (url, server) = fake_backend("200 OK", r#"{"accepted":3,"duplicates":0}"#);
        let later = now + retry_delay(1);
        assert_eq!(
            sync_once(&queue, &url, later).await,
            Some(Outcome::Sent(IngestResult {
                accepted: 3,
                duplicates: 0
            }))
        );
        assert!(queue.is_empty().unwrap());

        let request = server.join().unwrap();
        assert!(request.starts_with("POST /ingest/events HTTP/1.1"));
        assert!(request.contains("authorization: Bearer jwt"));
        let body: serde_json::Value =
            serde_json::from_str(&request[request.find("\r\n\r\n").unwrap() + 4..]).unwrap();
        assert!(Uuid::parse_str(body["batch_id"].as_str().unwrap()).is_ok());
        let sent: Vec<ActivityEvent> = serde_json::from_value(body["events"].clone()).unwrap();
        assert_eq!(sent, events);

        // Ya no queda nada que reenviar.
        assert_eq!(sync_once(&queue, "http://no-se-usa", later).await, None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn con_401_los_eventos_esperan_la_nueva_sesion_sin_penalizacion() {
        let (queue, dir) = temp_queue();
        queue.enqueue(&event("a")).unwrap();
        let now = Utc::now();

        let (url, server) = fake_backend("401 Unauthorized", r#"{"statusCode":401}"#);
        assert_eq!(
            sync_once(&queue, &url, now).await,
            Some(Outcome::Unauthorized)
        );
        server.join().unwrap();
        // Sigue en la cola y disponible en cuanto haya token nuevo.
        assert_eq!(queue.next_batch(BATCH_SIZE, now).unwrap().len(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn un_error_del_backend_se_reintenta_despues() {
        let (queue, dir) = temp_queue();
        queue.enqueue(&event("a")).unwrap();
        let now = Utc::now();

        let (url, server) = fake_backend("500 Internal Server Error", "{}");
        assert_eq!(sync_once(&queue, &url, now).await, Some(Outcome::Failed));
        server.join().unwrap();
        assert!(queue.next_batch(BATCH_SIZE, now).unwrap().is_empty());
        assert_eq!(
            queue
                .next_batch(BATCH_SIZE, now + retry_delay(1))
                .unwrap()
                .len(),
            1
        );
        std::fs::remove_dir_all(dir).unwrap();
    }
}
