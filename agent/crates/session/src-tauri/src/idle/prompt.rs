//! Pregunta qué hacer con el tiempo inactivo (D2.6): descartar, mantener o reasignar.
//!
//! [`AwayTracker`] sigue el estado del ciclo de captura y, cuando el usuario vuelve después de
//! estar inactivo o con la sesión bloqueada, entrega el periodo en que no estuvo. Con la
//! respuesta del usuario, [`idle_event`] arma el evento `kind: idle` que va a la cola.

use chrono::{DateTime, TimeDelta, Utc};
use serde::{Deserialize, Serialize};
use timetracker_common::event::{ActivityEvent, Assignment, EventKind, IdleResolution};
use uuid::Uuid;

use crate::schedule::Schedule;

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
    /// `None` cuando está presente (activo o en pausa) o fuera de horario. Devuelve el periodo al
    /// volver, si duró al menos [`MIN_AWAY`].
    ///
    /// Solo cuenta lo que cae en la jornada en que se fue: al cierre termina la ausencia, y la
    /// noche o el fin de semana no son inactividad.
    pub fn update(
        &mut self,
        away: Option<DateTime<Utc>>,
        now: DateTime<Utc>,
        schedule: &Schedule,
    ) -> Option<AwayPeriod> {
        let away = away.filter(|since| schedule.closing(*since).is_some_and(|end| now < end));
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
                let ended_at = schedule.closing(since).map_or(now, |end| now.min(end));
                (ended_at - since >= MIN_AWAY).then_some(AwayPeriod {
                    started_at: since,
                    ended_at,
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

    /// Un jueves a las 9:00 de México, con el horario por omisión (8:00 a 19:00).
    fn update(
        away: &mut AwayTracker,
        since: Option<DateTime<Utc>>,
        now: DateTime<Utc>,
    ) -> Option<AwayPeriod> {
        away.update(since, now, &Schedule::default())
    }

    #[test]
    fn al_volver_entrega_el_tiempo_desde_la_ultima_entrada() {
        let mut away = AwayTracker::default();
        assert_eq!(update(&mut away, None, at(0)), None);
        // Se detecta a los 5 min sin entrada, con la última entrada en el minuto 1.
        assert_eq!(update(&mut away, Some(at(1)), at(6)), None);
        assert_eq!(update(&mut away, Some(at(1)), at(10)), None);
        assert_eq!(
            update(&mut away, None, at(24)),
            Some(AwayPeriod {
                started_at: at(1),
                ended_at: at(24)
            })
        );
        // Ya respondió a esa ausencia: no se vuelve a preguntar.
        assert_eq!(update(&mut away, None, at(25)), None);
    }

    #[test]
    fn la_ausencia_termina_al_cierre_y_la_noche_no_cuenta() {
        // Se va a las 18:40 (minuto 580) y la sesión queda abierta hasta el viernes a las 9:05.
        let left = at(580);
        let closing = at(600);
        let next_day = at(24 * 60 + 5);
        let mut away = AwayTracker::default();
        assert_eq!(update(&mut away, Some(left), at(585)), None);
        assert_eq!(
            update(&mut away, Some(left), closing),
            Some(AwayPeriod {
                started_at: left,
                ended_at: closing
            })
        );
        // Por la mañana sigue sin volver: no se pregunta otra vez por la misma ausencia.
        assert_eq!(update(&mut away, Some(left), at(24 * 60)), None);
        assert_eq!(update(&mut away, None, next_day), None);

        // Lo mismo si el equipo pasó la noche suspendido.
        assert_eq!(update(&mut away, Some(left), left), None);
        assert_eq!(
            update(&mut away, None, next_day),
            Some(AwayPeriod {
                started_at: left,
                ended_at: closing
            })
        );
    }

    #[test]
    fn fuera_de_horario_no_hay_ausencias() {
        // Las 19:30 del jueves.
        let mut away = AwayTracker::default();
        assert_eq!(update(&mut away, Some(at(630)), at(640)), None);
        assert_eq!(update(&mut away, None, at(660)), None);
    }

    #[test]
    fn de_inactivo_a_bloqueado_cuenta_desde_la_primera_ausencia() {
        let mut away = AwayTracker::default();
        update(&mut away, Some(at(1)), at(6));
        // Al bloquear, la última entrada que da Windows puede ser otra: se queda la primera.
        update(&mut away, Some(at(7)), at(8));
        assert_eq!(update(&mut away, None, at(30)).unwrap().started_at, at(1));
    }

    #[test]
    fn una_ausencia_de_menos_de_un_minuto_no_se_pregunta() {
        let mut away = AwayTracker::default();
        update(&mut away, Some(at(0)), at(0));
        assert_eq!(
            update(&mut away, None, at(0) + TimeDelta::seconds(40)),
            None
        );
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
