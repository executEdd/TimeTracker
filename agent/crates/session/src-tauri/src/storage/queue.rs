//! Eventos pendientes de sincronizar.

use std::path::Path;

use chrono::{DateTime, SecondsFormat, Utc};
use rusqlite::{Connection, params};
use timetracker_common::event::ActivityEvent;
use uuid::Uuid;

use super::{StorageError, db, keys};

/// Cola local en `pending_events`. El payload (título, ruta, URL…) va cifrado; `event_id`,
/// fechas e intentos quedan en claro para poder ordenar y reintentar sin descifrar.
pub struct Queue {
    conn: Connection,
}

impl Queue {
    /// Abre la cola en `path` (en el agente, `%LOCALAPPDATA%\TimeTracker\agent.db`).
    pub fn open(path: &Path) -> Result<Self, StorageError> {
        Ok(Self {
            conn: db::open(path)?,
        })
    }

    /// Guarda un tramo cerrado. Si ese `event_id` ya estaba, no hace nada.
    pub fn enqueue(&self, event: &ActivityEvent) -> Result<(), StorageError> {
        let payload = keys::protect(&serde_json::to_vec(event)?)?;
        self.conn.execute(
            "INSERT OR IGNORE INTO pending_events (event_id, payload, created_at) VALUES (?1, ?2, ?3)",
            params![event.event_id.to_string(), payload, timestamp(Utc::now())],
        )?;
        Ok(())
    }

    /// Hasta `limit` eventos que ya toca enviar, del más viejo al más nuevo.
    ///
    /// Un evento que no se puede descifrar o leer se borra con un aviso: se pierde solo ese
    /// (decisión 006), no el lote.
    pub fn next_batch(
        &self,
        limit: usize,
        now: DateTime<Utc>,
    ) -> Result<Vec<ActivityEvent>, StorageError> {
        let mut stmt = self.conn.prepare(
            "SELECT event_id, payload FROM pending_events
             WHERE next_try_at IS NULL OR next_try_at <= ?1
             ORDER BY created_at, rowid
             LIMIT ?2",
        )?;
        let rows = stmt
            .query_map(params![timestamp(now), limit as i64], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut events = Vec::with_capacity(rows.len());
        for (id, payload) in rows {
            match decode(&payload) {
                Ok(event) => events.push(event),
                Err(e) => {
                    tracing::warn!("se descarta el evento {id} de la cola local: {e}");
                    self.conn
                        .execute("DELETE FROM pending_events WHERE event_id = ?1", [&id])?;
                }
            }
        }
        Ok(events)
    }

    /// El backend los recibió: salen de la cola.
    pub fn mark_sent(&self, ids: &[Uuid]) -> Result<(), StorageError> {
        let tx = self.conn.unchecked_transaction()?;
        for id in ids {
            tx.execute(
                "DELETE FROM pending_events WHERE event_id = ?1",
                [id.to_string()],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// El envío falló: suma un intento y no los vuelve a dar hasta `next_try_at`.
    pub fn mark_failed(
        &self,
        ids: &[Uuid],
        next_try_at: DateTime<Utc>,
    ) -> Result<(), StorageError> {
        let tx = self.conn.unchecked_transaction()?;
        for id in ids {
            tx.execute(
                "UPDATE pending_events SET attempts = attempts + 1, next_try_at = ?2 WHERE event_id = ?1",
                params![id.to_string(), timestamp(next_try_at)],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Cuántos eventos esperan envío (para avisar si se acumulan sin conexión).
    pub fn len(&self) -> Result<usize, StorageError> {
        let n: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM pending_events", [], |row| row.get(0))?;
        Ok(n as usize)
    }

    pub fn is_empty(&self) -> Result<bool, StorageError> {
        Ok(self.len()? == 0)
    }
}

fn decode(payload: &[u8]) -> Result<ActivityEvent, StorageError> {
    Ok(serde_json::from_slice(&keys::unprotect(payload)?)?)
}

/// Un solo formato de fecha (UTC, milisegundos, terminado en `Z`) para poder compararlas
/// como texto en SQL.
fn timestamp(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(SecondsFormat::Millis, true)
}

#[cfg(test)]
mod tests {
    use chrono::TimeDelta;
    use timetracker_common::event::{EventKind, WindowInfo};

    use super::*;

    fn queue() -> Queue {
        Queue {
            conn: db::open_in_memory().unwrap(),
        }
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
                    file_path: Some(r"Z:\Clientes\BS_ECOLOGICO\Prenomina_BS.xlsx".into()),
                    url: None,
                    tab_title: None,
                },
            },
        }
    }

    #[test]
    fn lo_que_se_encola_es_lo_que_se_lee() {
        let q = queue();
        let e = event("Prenomina_BS.xlsx - Excel");
        q.enqueue(&e).unwrap();
        assert_eq!(q.next_batch(100, Utc::now()).unwrap(), vec![e]);
    }

    #[test]
    fn encolar_dos_veces_el_mismo_evento_no_lo_duplica() {
        let q = queue();
        let e = event("a");
        q.enqueue(&e).unwrap();
        q.enqueue(&e).unwrap();
        assert_eq!(q.len().unwrap(), 1);
    }

    #[test]
    fn el_lote_respeta_el_limite_y_el_orden_de_llegada() {
        let q = queue();
        let events: Vec<_> = (0..5).map(|i| event(&format!("ventana {i}"))).collect();
        for e in &events {
            q.enqueue(e).unwrap();
        }
        assert_eq!(q.next_batch(3, Utc::now()).unwrap(), events[..3]);
    }

    #[test]
    fn un_envio_fallido_espera_su_hora_y_suma_un_intento() {
        let q = queue();
        let e = event("a");
        q.enqueue(&e).unwrap();
        let now = Utc::now();
        q.mark_failed(&[e.event_id], now + TimeDelta::seconds(30))
            .unwrap();

        assert!(q.next_batch(100, now).unwrap().is_empty());
        assert_eq!(
            q.next_batch(100, now + TimeDelta::seconds(30)).unwrap(),
            vec![e.clone()]
        );
        let attempts: i64 = q
            .conn
            .query_row("SELECT attempts FROM pending_events", [], |r| r.get(0))
            .unwrap();
        assert_eq!(attempts, 1);
    }

    #[test]
    fn lo_enviado_sale_de_la_cola() {
        let q = queue();
        let (a, b) = (event("a"), event("b"));
        q.enqueue(&a).unwrap();
        q.enqueue(&b).unwrap();
        q.mark_sent(&[a.event_id]).unwrap();
        assert_eq!(q.next_batch(100, Utc::now()).unwrap(), vec![b]);
    }

    #[test]
    fn un_evento_corrupto_se_descarta_sin_romper_el_lote() {
        let q = queue();
        let good = event("bueno");
        q.conn
            .execute(
                "INSERT INTO pending_events (event_id, payload, created_at) VALUES ('roto', x'00ff', '2026-01-01T00:00:00.000Z')",
                [],
            )
            .unwrap();
        q.enqueue(&good).unwrap();
        assert_eq!(q.next_batch(100, Utc::now()).unwrap(), vec![good]);
        assert_eq!(q.len().unwrap(), 1);
    }
}
