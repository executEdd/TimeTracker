//! Qué hacer con la cola según la respuesta del backend, y cuándo reintentar.

use std::time::Duration;

use chrono::{DateTime, Utc};
use timetracker_common::event::ActivityEvent;
use timetracker_session_core::storage::{Queue, StorageError};

use super::client::{self, IngestResult, SendError};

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

/// Un evento que el backend rechaza aunque vaya solo se aparta este tiempo: no frena a los
/// demás, y si el backend se corrige, llega en un reintento posterior.
pub const REJECTED_DELAY: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Debug, PartialEq)]
pub enum Outcome {
    /// El backend recibió el lote; los eventos salieron de la cola. Los que rechazó uno por
    /// uno quedaron apartados por [`REJECTED_DELAY`].
    Sent(IngestResult),
    /// No llegó: los eventos esperan hasta `retry_at`.
    Failed,
    /// 401: los eventos se quedan tal cual hasta que haya sesión.
    Unauthorized,
}

/// Lo que respondió el backend a un envío de `events`.
#[derive(Debug)]
pub struct Delivery<'a> {
    pub events: &'a [ActivityEvent],
    pub result: Result<IngestResult, SendError>,
}

/// Envía `events` en un lote. Si el backend rechaza el lote entero (por ejemplo, un evento que
/// no cumple el esquema), los reenvía uno por uno para que solo se aparte el que no acepta.
/// Deja de reenviar al primer 401 o fallo de conexión: lo que no se envió sigue en la cola.
pub async fn send_batch<'a>(
    http: &reqwest::Client,
    base_url: &str,
    token: &str,
    events: &'a [ActivityEvent],
) -> Vec<Delivery<'a>> {
    let result = client::send(http, base_url, token, events).await;
    if events.len() == 1 || !matches!(result, Err(SendError::Rejected(_))) {
        return vec![Delivery { events, result }];
    }
    tracing::warn!(
        "el backend rechazó un lote de {} eventos; se reenvían uno por uno",
        events.len()
    );
    let mut deliveries = Vec::with_capacity(events.len());
    for one in events.chunks(1) {
        let result = client::send(http, base_url, token, one).await;
        let stop = matches!(result, Err(SendError::Unauthorized | SendError::Failed(_)));
        deliveries.push(Delivery {
            events: one,
            result,
        });
        if stop {
            break;
        }
    }
    deliveries
}

/// Aplica a la cola lo que respondió el backend. `now` es el momento del envío; un fallo
/// espera `retry_delay` y un rechazo, [`REJECTED_DELAY`].
pub fn record(
    queue: &Queue,
    deliveries: &[Delivery<'_>],
    now: DateTime<Utc>,
    retry_delay: Duration,
) -> Result<Outcome, StorageError> {
    let mut ingested = IngestResult::default();
    let (mut failed, mut unauthorized) = (false, false);
    for delivery in deliveries {
        let ids: Vec<_> = delivery.events.iter().map(|e| e.event_id).collect();
        match &delivery.result {
            Ok(result) => {
                queue.mark_sent(&ids)?;
                ingested.accepted += result.accepted;
                ingested.duplicates += result.duplicates;
            }
            Err(SendError::Unauthorized) => unauthorized = true,
            // Lo rechaza aunque vaya solo: se aparta para no frenar a los demás.
            Err(SendError::Rejected(reason)) if ids.len() == 1 => {
                tracing::error!(
                    "el backend rechazó el evento {}; se aparta {} h: {reason}",
                    ids[0],
                    REJECTED_DELAY.as_secs() / 3600
                );
                queue.mark_failed(&ids, now + REJECTED_DELAY)?;
            }
            Err(SendError::Failed(reason) | SendError::Rejected(reason)) => {
                tracing::warn!("no se enviaron {} eventos: {reason}", ids.len());
                queue.mark_failed(&ids, now + retry_delay)?;
                failed = true;
            }
        }
    }
    Ok(if unauthorized {
        Outcome::Unauthorized
    } else if failed {
        Outcome::Failed
    } else {
        Outcome::Sent(ingested)
    })
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;

    use chrono::TimeDelta;
    use timetracker_common::event::{EventKind, WindowInfo};
    use uuid::Uuid;

    use super::*;
    use crate::test_server::{Reply, fake_backend, fake_backend_seq, flaky_backend};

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
        let deliveries = send_batch(&reqwest::Client::new(), base_url, "jwt", &events).await;
        Some(record(queue, &deliveries, now, retry_delay(1)).unwrap())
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
        // En Windows no se puede borrar un archivo abierto: primero se cierra la base.
        drop(queue);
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
        // En Windows no se puede borrar un archivo abierto: primero se cierra la base.
        drop(queue);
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
        // En Windows no se puede borrar un archivo abierto: primero se cierra la base.
        drop(queue);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn si_el_backend_rechaza_el_lote_solo_se_aparta_el_evento_que_no_acepta() {
        let (queue, dir) = temp_queue();
        let events = [event("bueno 1"), event("malo"), event("bueno 2")];
        for e in &events {
            queue.enqueue(e).unwrap();
        }
        let now = Utc::now();

        // El lote completo: 400. Luego uno por uno: bien, 400, bien.
        let ok = r#"{"accepted":1,"duplicates":0}"#;
        let rejected = r#"{"message":"Lote inválido"}"#;
        let (url, server) = fake_backend_seq(vec![
            ("400 Bad Request", rejected),
            ("200 OK", ok),
            ("400 Bad Request", rejected),
            ("200 OK", ok),
        ]);
        assert_eq!(
            sync_once(&queue, &url, now).await,
            Some(Outcome::Sent(IngestResult {
                accepted: 2,
                duplicates: 0
            }))
        );
        let requests = server.join().unwrap();
        assert_eq!(requests.len(), 4);

        // Los buenos llegaron; el malo sigue en la cola, apartado sin frenar lo que venga.
        assert_eq!(queue.len().unwrap(), 1);
        assert!(
            queue
                .next_batch(BATCH_SIZE, now + retry_delay(4))
                .unwrap()
                .is_empty()
        );
        let later = now + REJECTED_DELAY;
        assert_eq!(
            queue.next_batch(BATCH_SIZE, later).unwrap(),
            vec![events[1].clone()]
        );
        // En Windows no se puede borrar un archivo abierto: primero se cierra la base.
        drop(queue);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn si_se_cae_la_conexion_al_reenviar_uno_por_uno_para_y_reintenta_despues() {
        let (queue, dir) = temp_queue();
        let events = [event("a"), event("b"), event("c")];
        for e in &events {
            queue.enqueue(e).unwrap();
        }
        let now = Utc::now();

        // Lote rechazado, el primero llega y luego el backend responde con error: el resto no se
        // intenta ahora y nada se aparta por 6 h.
        let (url, server) = fake_backend_seq(vec![
            ("400 Bad Request", "{}"),
            ("200 OK", r#"{"accepted":1,"duplicates":0}"#),
            ("503 Service Unavailable", "{}"),
        ]);
        assert_eq!(sync_once(&queue, &url, now).await, Some(Outcome::Failed));
        assert_eq!(server.join().unwrap().len(), 3);
        assert_eq!(
            queue.next_batch(BATCH_SIZE, now + retry_delay(1)).unwrap(),
            events[1..]
        );
        // En Windows no se puede borrar un archivo abierto: primero se cierra la base.
        drop(queue);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn varios_dias_sin_red_estable_no_pierden_ni_duplican_eventos() {
        let dir = std::env::temp_dir().join(format!("timetracker-sync-{}", Uuid::new_v4()));
        let path = dir.join("agent.db");
        // Tres días de trabajo: 250 eventos, tres lotes.
        let events: Vec<_> = (0..250).map(|i| event(&format!("ventana {i}"))).collect();
        {
            let queue = Queue::open(&path).unwrap();
            for e in &events {
                queue.enqueue(e).unwrap();
            }
        }

        let (url, stored) = flaky_backend(vec![
            // El wifi de un hotel contesta 200 con su propia página.
            Reply::Portal,
            Reply::Unavailable,
            // El lote llegó, pero la red se cortó antes de la respuesta.
            Reply::LostResponse,
            Reply::Ok,
            Reply::LostResponse,
            Reply::Portal,
            Reply::Ok,
            Reply::Ok,
        ]);
        let mut now = Utc::now();
        // Sin red: el agente sigue intentando durante días.
        for _ in 0..3 {
            let queue = Queue::open(&path).unwrap();
            let offline = sync_once(&queue, &closed_port_url(), now).await;
            assert_eq!(offline, Some(Outcome::Failed));
            assert_eq!(queue.len().unwrap(), 250);
            now += TimeDelta::days(1);
        }
        // Con red inestable, y el equipo reiniciado antes de cada intento.
        for _ in 0..8 {
            let queue = Queue::open(&path).unwrap();
            sync_once(&queue, &url, now).await;
            now += TimeDelta::minutes(5);
        }
        assert!(Queue::open(&path).unwrap().is_empty().unwrap());

        // Llegaron todos y en orden; el backend guardó cada uno una sola vez.
        let sent: Vec<_> = events.iter().map(|e| e.event_id).collect();
        assert_eq!(*stored.lock().unwrap(), sent);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
