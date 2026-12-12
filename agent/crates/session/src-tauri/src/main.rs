//! Agente de sesión: una instancia por usuario de Windows. Captura la actividad,
//! la guarda cifrada y la sincroniza; muestra el ícono y los avisos.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// La captura, los tramos y la inactividad viven en la biblioteca (`lib.rs`).
mod activity;
mod auth;
mod catalog;
mod commands;
mod dashboard;
mod external;
mod idle_prompt;
mod manual;
mod panel;
mod privacy;
mod sync;
#[cfg(test)]
mod test_server;
mod tray;
mod updater;

use std::time::Duration;

use tauri::{AppHandle, Manager};

/// Al cerrar el agente, cuánto se espera a que llegue lo pendiente al backend.
const QUIT_SEND_LIMIT: Duration = Duration::from_secs(3);

/// Guarda en la cola la reunión o llamada en curso y el tramo abierto. Se llama al salir, y antes
/// en el botón Cerrar del panel para alcanzar a enviarlos; la segunda vez no hace nada.
fn save_open_work(app: &AppHandle) {
    if app.state::<external::ExternalState>().get().is_some() {
        let _ = external::finish(app);
    }
    activity::stop(app);
}

/// Cierra el agente por completo ("Cerrar TimeTracker" del panel o "Salir" de la bandeja): guarda
/// la actividad en curso, envía lo pendiente hasta `QUIT_SEND_LIMIT` (con la cuenta correcta) y
/// cierra la sesión, que libera la cuenta para otra sesión de Windows y cierra la web. Lo que no
/// alcance a enviarse queda en la cola. Sin conexión se cierra igual pero conserva la sesión: la
/// cuenta sigue siendo de esta sesión de Windows y al volver a abrir el agente entra solo.
async fn shutdown(app: &AppHandle) {
    save_open_work(app);
    sync::flush(app, QUIT_SEND_LIMIT).await;
    if let Err(e) = auth::logout(app).await {
        tracing::warn!("el agente se cierra sin cerrar la sesión: {e}");
    }
    app.exit(0);
}

fn main() {
    timetracker_common::logging::init("info");

    let specta = commands::builder();

    // En desarrollo, regenera los tipos de TypeScript de los comandos.
    #[cfg(debug_assertions)]
    commands::export_bindings(&specta);

    tauri::Builder::default()
        // Primero: si el agente ya corre en esta sesión, la segunda instancia solo abre el dashboard.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if dashboard::requested(args) {
                dashboard::open(app);
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(specta.invoke_handler())
        .setup(move |app| {
            specta.mount_events(app);
            auth::init(app.handle())?;
            privacy::init(app.handle())?;
            tray::create(app.handle())?;
            // Después del ícono: si quedó una reunión en curso, la retoma con la captura en pausa.
            external::init(app.handle())?;
            idle_prompt::init(app.handle())?;
            activity::start(app.handle())?;
            sync::start(app.handle());
            panel::start_folder_refresh(app.handle());
            privacy::start(app.handle());
            updater::start(app.handle());
            if dashboard::requested(std::env::args()) {
                dashboard::open(app.handle());
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("no se pudo iniciar el agente")
        .run(|app, event| match event {
            // El agente vive en la bandeja: cerrar su última ventana no lo termina.
            // Solo "Salir" (app.exit, con código) lo cierra.
            tauri::RunEvent::ExitRequested {
                code: None, api, ..
            } => api.prevent_exit(),
            // Al salir, se guarda la actividad externa en curso y la captura guarda el tramo abierto.
            tauri::RunEvent::Exit => save_open_work(app),
            _ => {}
        });
}
