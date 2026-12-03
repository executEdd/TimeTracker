//! Comandos Tauri que llama la UI. Sus tipos de TypeScript los genera tauri-specta en
//! `ui/src/bindings.ts`, que va en el repo: se regenera con `pnpm dev:agent` o `cargo test`,
//! y la CI falla si quedó desactualizado.

use tauri::{AppHandle, State};

use crate::activity::{ActivityNow, CurrentActivity};
use crate::auth::{self, Auth, SessionChanged, SessionUser};
use crate::sync::SyncChanged;
use crate::tray::{self, PauseChanged, PauseState};

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .commands(tauri_specta::collect_commands![
            is_paused,
            set_paused,
            current_activity,
            open_panel,
            session_user,
            login,
            logout
        ])
        .events(tauri_specta::collect_events![
            PauseChanged,
            ActivityNow,
            SessionChanged,
            SyncChanged
        ])
}

/// Lo que el agente está registrando ahora (el panel lo pide al abrirse; después escucha
/// el evento `ActivityNow`).
#[tauri::command]
#[specta::specta]
fn current_activity(state: State<'_, CurrentActivity>) -> Option<ActivityNow> {
    state.get()
}

/// Abre el panel de la bandeja (al responder el aviso "¿Sigues ahí?").
#[tauri::command]
#[specta::specta]
fn open_panel(app: AppHandle) {
    tray::show_panel(&app, None);
}

/// Si la captura está en pausa.
#[tauri::command]
#[specta::specta]
fn is_paused(state: State<'_, PauseState>) -> bool {
    state.get()
}

/// Pausa o reanuda la captura (botón Pausa del panel).
#[tauri::command]
#[specta::specta]
fn set_paused(app: AppHandle, paused: bool) {
    tray::set_paused(&app, paused);
}

/// El usuario con la sesión iniciada, o `null` si hay que pedir correo y contraseña.
#[tauri::command]
#[specta::specta]
fn session_user(state: State<'_, Auth>) -> Option<SessionUser> {
    state.user()
}

/// Inicia sesión (`POST /auth/login`) y guarda el token cifrado.
#[tauri::command]
#[specta::specta]
async fn login(app: AppHandle, email: String, password: String) -> Result<SessionUser, String> {
    auth::login(&app, &email, &password).await
}

/// Cierra la sesión y borra el token guardado.
#[tauri::command]
#[specta::specta]
fn logout(app: AppHandle) {
    auth::logout(&app);
}

/// Escribe los tipos de TypeScript de los comandos en `ui/src/bindings.ts`.
pub fn export_bindings(builder: &tauri_specta::Builder<tauri::Wry>) {
    builder
        .export(
            specta_typescript::Typescript::default(),
            concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/bindings.ts"),
        )
        .expect("no se pudieron exportar los tipos de TypeScript");
}

#[cfg(test)]
mod tests {
    #[test]
    fn exporta_los_tipos_de_typescript() {
        super::export_bindings(&super::builder());
    }
}
