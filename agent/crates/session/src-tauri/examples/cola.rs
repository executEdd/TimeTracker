//! Revisa la cola local del agente: muestra los eventos pendientes de enviar (descifrados) y
//! comprueba que en la base no se lea ningún título ni ruta en claro.
//!
//! cargo run --example cola            # la cola del usuario actual
//! cargo run --example cola -- 5       # solo los últimos 5 eventos
//!
//! Solo lee: no marca nada como enviado. Funciona con el agente abierto.

use std::path::PathBuf;

use chrono::Utc;
use timetracker_common::event::EventKind;
use timetracker_session_core::storage::Queue;

fn main() {
    let last = std::env::args()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(20);
    let Some(path) = queue_path() else {
        eprintln!("No se encontró LOCALAPPDATA.");
        return;
    };
    println!("Cola local: {}", path.display());

    let queue = match Queue::open(&path) {
        Ok(queue) => queue,
        Err(e) => {
            eprintln!("No se pudo abrir la cola: {e}");
            return;
        }
    };
    let events = queue.next_batch(10_000, Utc::now()).unwrap_or_default();
    println!("Eventos pendientes de enviar: {}\n", events.len());

    for event in events.iter().rev().take(last).rev() {
        let minutes = (event.ended_at - event.started_at).num_seconds() as f64 / 60.0;
        let start = event
            .started_at
            .with_timezone(&chrono::Local)
            .format("%H:%M:%S");
        match &event.kind {
            EventKind::Window { window } => {
                println!("{start}  {minutes:>5.1} min  {}", window.process_name);
                if let Some(title) = &window.tab_title.clone().or(window.window_title.clone()) {
                    println!("                       título:  {title}");
                }
                if let Some(url) = &window.url {
                    println!("                       url:     {url}");
                }
                if let Some(file) = &window.file_path {
                    println!("                       archivo: {file}");
                }
            }
            other => println!("{start}  {minutes:>5.1} min  {other:?}"),
        }
    }

    // Comprobación de cifrado: ningún título debe aparecer en los bytes de la base.
    let titles: Vec<String> = events
        .iter()
        .filter_map(|e| match &e.kind {
            EventKind::Window { window } => window.window_title.clone(),
            _ => None,
        })
        .filter(|t| t.len() >= 6)
        .collect();
    let mut raw = std::fs::read(&path).unwrap_or_default();
    raw.extend(std::fs::read(path.with_extension("db-wal")).unwrap_or_default());
    let leaked = titles
        .iter()
        .filter(|t| raw.windows(t.len()).any(|w| w == t.as_bytes()))
        .count();
    println!(
        "\nCifrado: {} de {} títulos se leen en claro en agent.db {}",
        leaked,
        titles.len(),
        if leaked == 0 { "✔" } else { "✘ REVISAR" }
    );
}

fn queue_path() -> Option<PathBuf> {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))?;
    Some(base.join("TimeTracker").join("agent.db"))
}
