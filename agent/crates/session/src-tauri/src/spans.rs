//! Junta muestras iguales seguidas en un evento con inicio y fin (UTC).

use chrono::{DateTime, TimeDelta, Utc};
use timetracker_common::event::{ActivityEvent, EventKind, WindowInfo};
use uuid::Uuid;

/// Los tramos más cortos se descartan: son cambios de ventana de paso (Alt+Tab).
pub const MIN_SPAN: TimeDelta = TimeDelta::seconds(3);

/// Si entre dos muestras pasa más que esto (equipo suspendido, hilo detenido), el tramo se
/// cierra en la última muestra vista: el tiempo que no se observó no se cuenta.
pub const MAX_GAP: TimeDelta = TimeDelta::seconds(10);

/// Un tramo se guarda a más tardar a los 5 min y sigue en uno nuevo con la misma ventana. Si el
/// agente se cierra de golpe (falla, Administrador de tareas, apagón), se pierde como mucho eso. El
/// backend suma los tramos por cliente y proceso, así que cortarlos no cambia los bloques.
pub const MAX_SPAN: TimeDelta = TimeDelta::minutes(5);

/// Si dos muestras son la misma actividad. Compara el título sin lo que cambia solo: el
/// indicador animado de una terminal ("◐ npm run…" → "◑ npm run…"), los contadores de
/// mensajes ("(3) WhatsApp") y las marcas de cambios sin guardar ("*", "●").
pub fn same_activity(a: &WindowInfo, b: &WindowInfo) -> bool {
    a.process_name == b.process_name
        && a.file_path == b.file_path
        && a.url == b.url
        && title_key(a.window_title.as_deref()) == title_key(b.window_title.as_deref())
}

/// Lo mismo para muestras que pueden faltar (`None` = sin ventana).
pub fn same_sample(a: Option<&WindowInfo>, b: Option<&WindowInfo>) -> bool {
    match (a, b) {
        (Some(a), Some(b)) => same_activity(a, b),
        (None, None) => true,
        _ => false,
    }
}

/// Título sin el contador inicial ("(3) ", "[12] ", "(99+) ") ni símbolos iniciales.
fn title_key(title: Option<&str>) -> &str {
    let mut title = title.unwrap_or_default().trim();
    for (open, close) in [('(', ')'), ('[', ']')] {
        if let Some(rest) = title.strip_prefix(open)
            && let Some((count, after)) = rest.split_once(close)
            && !count.is_empty()
            && count
                .trim_end_matches('+')
                .chars()
                .all(|c| c.is_ascii_digit())
        {
            title = after.trim_start();
        }
    }
    title.trim_start_matches(|c: char| !c.is_alphanumeric())
}

/// Arma tramos a partir de muestras periódicas de la ventana activa.
#[derive(Debug, Default)]
pub struct SpanBuilder {
    open: Option<OpenSpan>,
}

#[derive(Debug)]
struct OpenSpan {
    window: WindowInfo,
    started_at: DateTime<Utc>,
    last_seen: DateTime<Utc>,
}

impl SpanBuilder {
    pub fn new() -> Self {
        Self::default()
    }

    /// Agrega una muestra. Si la ventana cambió (o ya no hay), o el tramo llegó a [`MAX_SPAN`],
    /// devuelve el tramo que se cerró.
    pub fn push(
        &mut self,
        sample: Option<WindowInfo>,
        now: DateTime<Utc>,
    ) -> Option<ActivityEvent> {
        if let Some(open) = &mut self.open
            && now - open.last_seen <= MAX_GAP
            && now - open.started_at < MAX_SPAN
            && sample
                .as_ref()
                .is_some_and(|s| same_activity(s, &open.window))
        {
            open.last_seen = now;
            return None;
        }

        let closed = self.flush(now);
        self.open = sample.map(|window| OpenSpan {
            window,
            started_at: now,
            last_seen: now,
        });
        closed
    }

    /// Cierra el tramo abierto, por ejemplo al detectar inactividad o al salir.
    pub fn flush(&mut self, now: DateTime<Utc>) -> Option<ActivityEvent> {
        let open = self.open.take()?;
        let ended_at = if now - open.last_seen > MAX_GAP {
            open.last_seen
        } else {
            now
        };
        (ended_at - open.started_at >= MIN_SPAN).then(|| ActivityEvent {
            event_id: Uuid::new_v4(),
            started_at: open.started_at,
            ended_at,
            kind: EventKind::Window {
                window: open.window,
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(secs: i64) -> DateTime<Utc> {
        "2026-12-03T15:00:00Z".parse::<DateTime<Utc>>().unwrap() + TimeDelta::seconds(secs)
    }

    fn win(process: &str, title: &str) -> Option<WindowInfo> {
        Some(WindowInfo {
            process_name: process.into(),
            window_title: Some(title.into()),
            file_path: None,
            url: None,
            tab_title: None,
        })
    }

    fn window_of(event: &ActivityEvent) -> &WindowInfo {
        match &event.kind {
            EventKind::Window { window } => window,
            other => panic!("se esperaba un evento de ventana, llegó {other:?}"),
        }
    }

    #[test]
    fn tres_muestras_iguales_y_una_distinta_cierran_un_tramo() {
        let mut spans = SpanBuilder::new();
        let excel = win("EXCEL.EXE", "Prenomina_BS.xlsx - Excel");
        assert!(spans.push(excel.clone(), at(0)).is_none());
        assert!(spans.push(excel.clone(), at(2)).is_none());
        assert!(spans.push(excel.clone(), at(4)).is_none());

        let event = spans
            .push(win("NOI.exe", "Empresa 04"), at(6))
            .expect("cerró el tramo de Excel");
        assert_eq!(event.started_at, at(0));
        assert_eq!(event.ended_at, at(6));
        assert_eq!(Some(window_of(&event)), excel.as_ref());
    }

    #[test]
    fn una_muestra_vacia_cierra_el_tramo_y_no_abre_otro() {
        let mut spans = SpanBuilder::new();
        spans.push(win("EXCEL.EXE", "a.xlsx - Excel"), at(0));
        assert!(spans.push(None, at(10)).is_some());
        assert!(spans.flush(at(20)).is_none());
    }

    #[test]
    fn un_tramo_menor_a_3_segundos_se_descarta() {
        let mut spans = SpanBuilder::new();
        spans.push(win("EXCEL.EXE", "a.xlsx - Excel"), at(0));
        assert!(spans.push(win("chrome.exe", "SAT"), at(2)).is_none());
    }

    #[test]
    fn cambiar_solo_el_titulo_abre_un_tramo_nuevo() {
        let mut spans = SpanBuilder::new();
        spans.push(win("EXCEL.EXE", "a.xlsx - Excel"), at(0));
        let event = spans
            .push(win("EXCEL.EXE", "b.xlsx - Excel"), at(8))
            .unwrap();
        assert_eq!(
            window_of(&event).window_title.as_deref(),
            Some("a.xlsx - Excel")
        );
    }

    #[test]
    fn un_hueco_largo_cierra_en_la_ultima_muestra_vista() {
        let mut spans = SpanBuilder::new();
        let excel = win("EXCEL.EXE", "a.xlsx - Excel");
        spans.push(excel.clone(), at(0));
        spans.push(excel.clone(), at(10));

        // El equipo se suspendió 10 min: el tramo termina en la última muestra, no al despertar.
        let event = spans.push(excel, at(610)).expect("cerró antes del hueco");
        assert_eq!(event.ended_at, at(10));
    }

    #[test]
    fn un_tramo_largo_se_guarda_cada_5_minutos_y_sigue_sin_huecos() {
        let mut spans = SpanBuilder::new();
        let excel = win("EXCEL.EXE", "Prenomina_BS.xlsx - Excel");
        let mut closed = Vec::new();
        // 12 minutos en el mismo libro, una muestra cada 2 s.
        for secs in (0..=720).step_by(2) {
            closed.extend(spans.push(excel.clone(), at(secs)));
        }
        closed.extend(spans.flush(at(720)));

        let limits: Vec<_> = closed.iter().map(|e| (e.started_at, e.ended_at)).collect();
        assert_eq!(
            limits,
            [(at(0), at(300)), (at(300), at(600)), (at(600), at(720))]
        );
        assert!(
            closed
                .iter()
                .all(|e| window_of(e) == excel.as_ref().unwrap())
        );
    }

    #[test]
    fn el_indicador_animado_de_una_terminal_no_corta_el_tramo() {
        let mut spans = SpanBuilder::new();
        spans.push(win("warp.exe", "◐ Clonar repositorio TimeTracker"), at(0));
        assert!(
            spans
                .push(win("warp.exe", "✳ Clonar repositorio TimeTracker"), at(2))
                .is_none()
        );
        assert!(
            spans
                .push(win("warp.exe", "◑ Clonar repositorio TimeTracker"), at(4))
                .is_none()
        );
        let event = spans.flush(at(6)).unwrap();
        assert_eq!(event.ended_at - event.started_at, TimeDelta::seconds(6));
    }

    #[test]
    fn los_contadores_y_marcas_no_cortan_el_tramo() {
        let mut spans = SpanBuilder::new();
        spans.push(win("WhatsApp.Root.exe", "WhatsApp"), at(0));
        assert!(
            spans
                .push(win("WhatsApp.Root.exe", "(3) WhatsApp"), at(2))
                .is_none()
        );
        assert!(
            spans
                .push(win("WhatsApp.Root.exe", "[99+] WhatsApp"), at(4))
                .is_none()
        );
        spans.push(win("EXCEL.EXE", "Prenomina_BS.xlsx - Excel"), at(6));
        assert!(
            spans
                .push(win("EXCEL.EXE", "*Prenomina_BS.xlsx - Excel"), at(8))
                .is_none()
        );
    }

    #[test]
    fn un_titulo_realmente_distinto_si_corta_el_tramo() {
        let mut spans = SpanBuilder::new();
        spans.push(win("chrome.exe", "SAT - Declaraciones"), at(0));
        assert!(
            spans
                .push(win("chrome.exe", "IDSE - IMSS"), at(6))
                .is_some()
        );
        // Un número entre paréntesis dentro del nombre no es un contador.
        assert!(!same_sample(
            win("EXCEL.EXE", "Prenomina (1).xlsx").as_ref(),
            win("EXCEL.EXE", "Prenomina (2).xlsx").as_ref()
        ));
    }

    #[test]
    fn flush_cierra_el_tramo_abierto() {
        let mut spans = SpanBuilder::new();
        spans.push(win("EXCEL.EXE", "a.xlsx - Excel"), at(0));
        let event = spans.flush(at(5)).unwrap();
        assert_eq!(event.ended_at, at(5));
        assert!(spans.flush(at(6)).is_none());
    }

    #[test]
    fn cada_tramo_tiene_un_event_id_distinto() {
        let mut spans = SpanBuilder::new();
        spans.push(win("A.exe", "a"), at(0));
        let first = spans.push(win("B.exe", "b"), at(5)).unwrap();
        let second = spans.push(win("C.exe", "c"), at(10)).unwrap();
        assert_ne!(first.event_id, second.event_id);
    }
}
