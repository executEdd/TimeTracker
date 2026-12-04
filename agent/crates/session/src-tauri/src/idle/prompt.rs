//! Pregunta qué hacer con el tiempo inactivo (D2.6): descartar, mantener o reasignar.
//!
//! [`AwayTracker`] sigue el estado del ciclo de captura y, cuando el usuario vuelve después de
//! estar inactivo o con la sesión bloqueada, entrega el periodo en que no estuvo. Con la
//! respuesta del usuario, [`idle_event`] arma el evento `kind: idle` que va a la cola.

use chrono::{DateTime, TimeDelta, Utc};
use serde::{Deserialize, Serialize};
use timetracker_common::event::{ActivityEvent, Assignment, EventKind, IdleResolution};
use uuid::Uuid;

/// Ausencias más cortas no se preguntan (por ejemplo, bloquear y desbloquear al momento): ese
/// tiempo no se registra.
pub const MIN_AWAY: TimeDelta = TimeDelta::minutes(1);

/// Tiempo en que el usuario no estuvo: desde su última entrada hasta que volvió.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct AwayPeriod {
    pub started_at: DateTime<Utc>,
    pub ended_at: DateTime<Utc>,
}

/// Sigue si el usuario está ausente y avisa cuando vuelve.
#[derive(Debug, Default)]
pub struct AwayTracker {
    since: Option<DateTime<Utc>>,
}

impl AwayTracker {
    /// `away` es `Some(última entrada)` mientras está inactivo o con la sesión bloqueada, y
    /// `None` cuando está presente (activo o en pausa). Devuelve el periodo al volver, si duró
    /// al menos [`MIN_AWAY`].
    pub fn update(
        &mut self,
        away: Option<DateTime<Utc>>,
        now: DateTime<Utc>,
    ) -> Option<AwayPeriod> {
        match (self.since, away) {
            // Se fue: cuenta desde su última entrada. Si pasa de inactivo a bloqueado, sigue
            // contando desde la primera.
            (None, Some(since)) => {
                self.since = Some(since);
                None
            }
            (Some(_), Some(_)) | (None, None) => None,
            (Some(since), None) => {
                self.since = None;
                (now - since >= MIN_AWAY).then_some(AwayPeriod {
                    started_at: since,
                    ended_at: now,
                })
            }
        }
    }
}

/// El evento para la respuesta del usuario. Reasignar exige cliente y proceso; con descartar
/// o mantener no se mandan.
pub fn idle_event(
    period: AwayPeriod,
    resolution: IdleResolution,
    assignment: Assignment,
) -> Result<ActivityEvent, &'static str> {
    let assignment = match resolution {
        IdleResolution::Reassign => {
            if assignment.client_id.is_none() || assignment.process_id.is_none() {
                return Err("Elige el cliente y el proceso");
            }
            assignment
        }
        IdleResolution::Discard | IdleResolution::Keep => Assignment::default(),
    };
    Ok(ActivityEvent {
        event_id: Uuid::new_v4(),
        started_at: period.started_at,
        ended_at: period.ended_at,
        kind: EventKind::Idle {
            idle_resolution: resolution,
            assignment,
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(minute: i64) -> DateTime<Utc> {
        "2026-12-03T15:00:00Z".parse::<DateTime<Utc>>().unwrap() + TimeDelta::minutes(minute)
    }

    #[test]
    fn al_volver_entrega_el_tiempo_desde_la_ultima_entrada() {
        let mut away = AwayTracker::default();
        assert_eq!(away.update(None, at(0)), None);
        // Se detecta a los 5 min sin entrada, con la última entrada en el minuto 1.
        assert_eq!(away.update(Some(at(1)), at(6)), None);
        assert_eq!(away.update(Some(at(1)), at(10)), None);
        assert_eq!(
            away.update(None, at(24)),
            Some(AwayPeriod {
                started_at: at(1),
                ended_at: at(24)
            })
        );
        // Ya respondió a esa ausencia: no se vuelve a preguntar.
        assert_eq!(away.update(None, at(25)), None);
    }

    #[test]
    fn de_inactivo_a_bloqueado_cuenta_desde_la_primera_ausencia() {
        let mut away = AwayTracker::default();
        away.update(Some(at(1)), at(6));
        // Al bloquear, la última entrada que da Windows puede ser otra: se queda la primera.
        away.update(Some(at(7)), at(8));
        assert_eq!(away.update(None, at(30)).unwrap().started_at, at(1));
    }

    #[test]
    fn una_ausencia_de_menos_de_un_minuto_no_se_pregunta() {
        let mut away = AwayTracker::default();
        away.update(Some(at(0)), at(0));
        assert_eq!(away.update(None, at(0) + TimeDelta::seconds(40)), None);
    }

    #[test]
    fn reasignar_exige_cliente_y_proceso() {
        let period = AwayPeriod {
            started_at: at(0),
            ended_at: at(20),
        };
        let client = Some(Uuid::new_v4());
        let process = Some(Uuid::new_v4());

        let only_client = Assignment {
            client_id: client,
            process_id: None,
        };
        assert!(idle_event(period, IdleResolution::Reassign, only_client).is_err());

        let both = Assignment {
            client_id: client,
            process_id: process,
        };
        let event = idle_event(period, IdleResolution::Reassign, both.clone()).unwrap();
        assert_eq!(
            event.kind,
            EventKind::Idle {
                idle_resolution: IdleResolution::Reassign,
                assignment: both.clone()
            }
        );
        assert_eq!((event.started_at, event.ended_at), (at(0), at(20)));

        // Descartar o mantener no llevan cliente ni proceso, aunque la UI los mande.
        let keep = idle_event(period, IdleResolution::Keep, both).unwrap();
        let json = serde_json::to_value(&keep).unwrap();
        assert_eq!(json["idle_resolution"], "keep");
        assert!(json.get("client_id").is_none() && json.get("process_id").is_none());
    }
}
