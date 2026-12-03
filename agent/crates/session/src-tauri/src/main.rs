//! Agente de sesión: una instancia por usuario de Windows. Captura la actividad,
//! la guarda cifrada y la sincroniza; muestra el ícono y los avisos.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod auth;
mod capture;
mod commands;
mod external;
mod idle;
mod spans;
mod storage;
mod sync;

fn main() {
    timetracker_common::logging::init("info");

    let specta = commands::builder();

    // En desarrollo, regenera los tipos de TypeScript de los comandos.
    #[cfg(debug_assertions)]
    specta
        .export(
            specta_typescript::Typescript::default(),
            "../ui/src/bindings.ts",
        )
        .expect("no se pudieron exportar los tipos de TypeScript");

    tauri::Builder::default()
        .invoke_handler(specta.invoke_handler())
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar el agente");
}
