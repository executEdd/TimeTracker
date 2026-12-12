//! Comandos Tauri que llama la UI. Sus tipos de TypeScript los genera tauri-specta en
//! `ui/src/bindings.ts`, que va en el repo: se regenera con `pnpm dev:agent` o `cargo test`,
//! y la CI falla si quedó desactualizado.

use tauri::{AppHandle, State, WebviewWindow};

use crate::activity::{ActivityNow, CurrentActivity};
use crate::auth::{self, Auth, SessionChanged, SessionUser};
use crate::catalog::{self, Catalog};
use crate::dashboard;
use crate::external::{self, ExternalChanged, ExternalKind, ExternalNow, ExternalState};
use crate::idle_prompt::{self, IdleAsk, IdleAsked, IdleChoice, PendingIdle};
use crate::manual::{self, ManualActivity};
use crate::panel::{self, Detected, TodaySummary};
use crate::privacy::{self, Privacy, PrivacyChanged, PrivacyState};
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
            logout,
            catalog,
            pending_idle,
            resolve_idle,
            current_external,
            start_external,
            finish_external,
            answer_external_check,
            classify_now,
            today_summary,
            save_manual,
            open_dashboard,
            dashboard_token,
            dashboard_token_rejected,
            privacy_state,
            accept_privacy,
            refresh_privacy,
            open_full_notice,
            quit
        ])
        .events(tauri_specta::collect_events![
            PauseChanged,
            ActivityNow,
            SessionChanged,
            PrivacyChanged,
            SyncChanged,
            IdleAsked,
            ExternalChanged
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

/// Cierra el agente por completo (botón Cerrar del panel) y su sesión: ver `crate::shutdown`.
#[tauri::command]
#[specta::specta]
async fn quit(app: AppHandle) {
    crate::shutdown(&app).await;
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

/// Inicia sesión (`POST /auth/agent/login`, que aparta la cuenta) y guarda el token cifrado.
#[tauri::command]
#[specta::specta]
async fn login(app: AppHandle, email: String, password: String) -> Result<SessionUser, String> {
    auth::login(&app, &email, &password).await
}

/// Cierra la sesión (libera la cuenta y cierra la web) y borra el token guardado.
#[tauri::command]
#[specta::specta]
async fn logout(app: AppHandle) -> Result<(), String> {
    auth::logout(&app).await
}

/// Clientes y procesos activos para los selectores.
#[tauri::command]
#[specta::specta]
async fn catalog(app: AppHandle) -> Result<Catalog, String> {
    catalog::fetch(&app).await
}

/// El tiempo inactivo que falta responder, si hay.
#[tauri::command]
#[specta::specta]
fn pending_idle(state: State<'_, PendingIdle>) -> Option<IdleAsk> {
    state.get()
}

/// Respuesta a "¿Qué deseas hacer con este tiempo?". Reasignar exige `client_id` y `process_id`.
#[tauri::command]
#[specta::specta]
fn resolve_idle(
    app: AppHandle,
    choice: IdleChoice,
    client_id: Option<String>,
    process_id: Option<String>,
) -> Result<(), String> {
    idle_prompt::resolve(&app, choice, client_id, process_id)
}

/// La reunión, llamada o visita en curso, si hay.
#[tauri::command]
#[specta::specta]
fn current_external(state: State<'_, ExternalState>) -> Option<ExternalNow> {
    state.get()
}

/// Empieza una reunión, llamada o visita de autoridad con el cliente y proceso elegidos.
/// Pausa la captura hasta terminarla.
#[tauri::command]
#[specta::specta]
fn start_external(
    app: AppHandle,
    kind: ExternalKind,
    client_id: String,
    client_name: String,
    process_id: String,
) -> Result<ExternalNow, String> {
    external::start(&app, kind, client_id, client_name, process_id)
}

/// Termina la actividad en curso: la guarda y reanuda la captura.
#[tauri::command]
#[specta::specta]
fn finish_external(app: AppHandle) -> Result<(), String> {
    external::finish(&app)
}

/// Respuesta a "¿Sigues en la reunión?" (el usuario volvió a usar la computadora): `true` sigue
/// en curso y no vuelve a preguntar en 30 min; `false` la termina a la hora en que volvió.
#[tauri::command]
#[specta::specta]
fn answer_external_check(app: AppHandle, still_there: bool) -> Result<(), String> {
    external::answer_check(&app, still_there)
}

/// Cliente y proceso que el backend detecta en la ventana activa (el "Ahora" del panel).
#[tauri::command]
#[specta::specta]
async fn classify_now(app: AppHandle) -> Result<Option<Detected>, String> {
    panel::classify_now(&app).await
}

/// Total del día y bloques sin clasificar (el "Hoy" del panel).
#[tauri::command]
#[specta::specta]
async fn today_summary(app: AppHandle) -> Result<TodaySummary, String> {
    panel::today(&app).await
}

/// Guarda una actividad manual (`POST /blocks`). Necesita conexión.
#[tauri::command]
#[specta::specta]
async fn save_manual(app: AppHandle, activity: ManualActivity) -> Result<(), String> {
    manual::save(&app, activity).await
}

/// "Ver mi día": abre la ventana Dashboard, que empieza en la revisión diaria.
#[tauri::command]
#[specta::specta]
fn open_dashboard(app: AppHandle) {
    dashboard::open(&app);
}

/// El token de la sesión del agente, solo para la ventana Dashboard; `null` si hay que entrar.
#[tauri::command]
#[specta::specta]
fn dashboard_token(window: WebviewWindow, state: State<'_, Auth>) -> Option<String> {
    dashboard::is_dashboard(&window)
        .then(|| state.token())
        .flatten()
}

/// El backend rechazó (401) el token que usaba el dashboard: se pide login otra vez.
#[tauri::command]
#[specta::specta]
fn dashboard_token_rejected(app: AppHandle, token: String) {
    auth::expire(&app, &token);
}

/// Si el usuario ya aceptó el aviso de privacidad, o cuál falta que acepte.
#[tauri::command]
#[specta::specta]
fn privacy_state(state: State<'_, Privacy>) -> PrivacyState {
    state.get()
}

/// Acepta la versión del aviso que se leyó en el panel (`POST /me/privacy`). Necesita conexión.
#[tauri::command]
#[specta::specta]
async fn accept_privacy(app: AppHandle, version: String) -> Result<(), String> {
    privacy::accept(&app, &version).await
}

/// El aviso se aceptó en la ventana Dashboard: se vuelve a preguntar para empezar a capturar.
#[tauri::command]
#[specta::specta]
async fn refresh_privacy(app: AppHandle) {
    privacy::refresh(&app).await;
}

/// Abre el aviso de privacidad integral en el navegador.
#[tauri::command]
#[specta::specta]
fn open_full_notice(app: AppHandle) {
    privacy::open_full_notice(&app);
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
