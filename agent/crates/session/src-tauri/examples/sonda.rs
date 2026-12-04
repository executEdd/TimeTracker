//! Sonda de captura (Dev 1): imprime la ventana activa, los tramos cerrados y los cambios de
//! inactividad, con el mismo ciclo de 2 s que usará el agente.
//!
//! cargo run --example sonda                                # umbral de inactividad de prueba: 60 s
//! cargo run --example sonda -- 30                          # otro umbral, en segundos
//! cargo run --example sonda -- 30 "Z:\Clientes;C:\Demo"     # y carpetas de clientes (rutas de archivo)

use std::mem::discriminant;
use std::path::PathBuf;
use std::thread;
use std::time::Duration;

use chrono::Utc;
use timetracker_session_core::capture;
use timetracker_session_core::idle::{self, IdleState};
use timetracker_session_core::spans::SpanBuilder;

fn main() {
    let secs = std::env::args()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(60);
    let threshold = Duration::from_secs(secs);
    println!("Sonda de captura. Inactividad a los {secs} s. Ctrl+C para salir.");

    // Carpetas de clientes separadas por ";". En el agente las mandará el catálogo del backend.
    if let Some(folders) = std::env::args().nth(2) {
        let roots: Vec<PathBuf> = folders
            .split(';')
            .filter(|f| !f.trim().is_empty())
            .map(|f| PathBuf::from(f.trim()))
            .collect();
        let entries = capture::set_client_folders(&roots);
        println!("Carpetas de clientes: {roots:?} ({entries} archivos y carpetas indexados)");
    }
    println!();

    let mut spans = SpanBuilder::new();
    let mut last_sample = None;
    let mut last_state: Option<IdleState> = None;

    loop {
        let now = Utc::now();
        let state = idle::current(threshold);
        if last_state.is_none_or(|s| discriminant(&s) != discriminant(&state)) {
            println!("  [inactividad] {state:?}");
            last_state = Some(state);
        }

        let closed = if state == IdleState::Active {
            // Como el agente: la interfaz de Windows (iconos ocultos, Alt+Tab…) no corta el tramo.
            let sample = if capture::focus_is_transient() {
                last_sample.clone()
            } else {
                capture::sample()
            };
            if sample != last_sample {
                match &sample {
                    Some(w) => {
                        println!(
                            "{} | {}",
                            w.process_name,
                            w.window_title.as_deref().unwrap_or("")
                        );
                        if let Some(url) = &w.url {
                            println!("    url: {url}");
                        }
                        if let Some(path) = &w.file_path {
                            println!("    archivo: {path}");
                        }
                    }
                    None => println!("(sin ventana)"),
                }
                last_sample = sample.clone();
            }
            spans.push(sample, now)
        } else {
            // Inactivo, bloqueado o desconectado: se cierra el tramo y no se abre otro.
            last_sample = None;
            spans.flush(now)
        };

        if let Some(event) = closed {
            println!(
                "  [tramo] {}",
                serde_json::to_string(&event).expect("el evento se serializa")
            );
        }
        thread::sleep(Duration::from_secs(2));
    }
}
