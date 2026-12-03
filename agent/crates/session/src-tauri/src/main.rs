//! Agente de sesión: una instancia por usuario de Windows. Captura la actividad,
//! la guarda cifrada y la sincroniza; muestra el ícono y los avisos.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// La captura, los tramos y la inactividad viven en la biblioteca (`lib.rs`).
mod auth;
mod commands;
mod external;
mod storage;
mod sync;

fn main() {
    timetracker_common::logging::init("info");

    let specta = commands::builder();

    // En desarrollo, regenera los tipos de TypeScript de los comandos.
    #[cfg(debug_assertions)]
    commands::export_bindings(&specta);

    tauri::Builder::default()
        .invoke_handler(specta.invoke_handler())
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar el agente");
}
