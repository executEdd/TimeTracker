//! Horario de captura que fija el administrador en Ajustes. Fuera de él, el agente no lee ninguna
//! ventana ni pregunta por la inactividad.

use chrono::{DateTime, Datelike, FixedOffset, NaiveTime, Utc};
use serde::{Deserialize, Serialize};

/// Hora de Ciudad de México, la misma zona con la que el backend arma los días. Es fija (UTC−6)
/// porque ya no tiene horario de verano, y no depende de la zona del equipo.
const MEXICO_CITY: FixedOffset = FixedOffset::west_opt(6 * 60 * 60).unwrap();

/// Como viaja en `GET /settings` (`CaptureSchedule` en `shared/api.openapi.yaml`).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
pub struct Schedule {
    /// De 1 (lunes) a 7 (domingo).
    pub days: Vec<u32>,
    pub start: NaiveTime,
    /// `00:00` es la medianoche con que termina el día.
    pub end: NaiveTime,
}

/// El mismo horario por omisión que el backend (`DEFAULT_SETTINGS`): vale hasta que llegan los
/// Ajustes por primera vez.
impl Default for Schedule {
    fn default() -> Self {
        let hour = |h| NaiveTime::from_hms_opt(h, 0, 0).expect("hora válida");
        Self {
            days: vec![1, 2, 3, 4, 5],
            start: hour(8),
            end: hour(19),
        }
    }
}

impl Schedule {
    /// Si se captura en ese momento.
    pub fn contains(&self, at: DateTime<Utc>) -> bool {
        self.closing(at).is_some()
    }

    /// Cuándo termina la jornada a la que pertenece `at`, o `None` si está fuera de horario.
    pub fn closing(&self, at: DateTime<Utc>) -> Option<DateTime<Utc>> {
        let local = at.with_timezone(&MEXICO_CITY).naive_local();
        let day = local.date();
        if !self.days.contains(&day.weekday().number_from_monday()) || local.time() < self.start {
            return None;
        }
        let last_day = if self.end == NaiveTime::MIN {
            day.succ_opt()?
        } else {
            day
        };
        let end = last_day.and_time(self.end);
        (local < end).then(|| (end - MEXICO_CITY).and_utc())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc(text: &str) -> DateTime<Utc> {
        text.parse().unwrap()
    }

    fn schedule(json: &str) -> Schedule {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn captura_de_lunes_a_viernes_de_8_a_19_en_hora_de_mexico() {
        let s = schedule(r#"{"days":[1,2,3,4,5],"start":"08:00","end":"19:00"}"#);
        assert_eq!(s, Schedule::default());
        // El viernes 11 de diciembre de 2026: las 8:00 de México son las 14:00 UTC.
        assert!(!s.contains(utc("2026-12-11T13:59:59Z")));
        assert!(s.contains(utc("2026-12-11T14:00:00Z")));
        // Las 18:59 ya son del día siguiente en UTC.
        assert!(s.contains(utc("2026-12-12T00:59:59Z")));
        assert!(!s.contains(utc("2026-12-12T01:00:00Z")));
        // Sábado a mediodía.
        assert!(!s.contains(utc("2026-12-12T18:00:00Z")));
    }

    #[test]
    fn el_cierre_es_el_de_la_jornada_en_curso() {
        let s = Schedule::default();
        assert_eq!(
            s.closing(utc("2026-12-10T20:00:00Z")),
            Some(utc("2026-12-11T01:00:00Z"))
        );
    }

    #[test]
    fn puede_terminar_a_medianoche_o_cubrir_el_dia_entero() {
        let s = schedule(r#"{"days":[6],"start":"15:30","end":"00:00"}"#);
        assert!(!s.contains(utc("2026-12-12T21:29:00Z")));
        assert!(s.contains(utc("2026-12-13T05:59:59Z")));
        // Las 0:00 del domingo.
        assert!(!s.contains(utc("2026-12-13T06:00:00Z")));

        let always = schedule(r#"{"days":[1,2,3,4,5,6,7],"start":"00:00","end":"00:00"}"#);
        assert!(always.contains(utc("2026-12-13T06:00:00Z")));
        assert!(always.contains(utc("2026-12-13T05:59:59Z")));
    }

    #[test]
    fn se_guarda_y_se_vuelve_a_leer_igual() {
        let s = schedule(r#"{"days":[1,6],"start":"09:30","end":"14:00"}"#);
        assert_eq!(schedule(&serde_json::to_string(&s).unwrap()), s);
    }
}
