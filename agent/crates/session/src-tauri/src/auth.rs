//! Configuración y login del agente (D2.4).
//!
//! `%LOCALAPPDATA%\TimeTracker\config.json` (`AgentConfig`) se crea con los valores por
//! defecto si no existe; de ahí sale la URL del backend. El token de `POST /auth/agent/login` se
//! guarda cifrado con DPAPI de usuario en `token.bin`, así que la sesión sigue iniciada al
//! cerrar y abrir el agente.
//!
//! Una cuenta, un agente: el login aparta la cuenta para esta instalación (`agent_id`, uno por
//! perfil de Windows). Si otra sesión de Windows la tiene, el backend responde 409 y se dice
//! dónde. Solo la libera esta instalación al cerrar sesión o cerrar el agente, y eso cierra
//! también las sesiones de la web de esa cuenta.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use std::{fs, io};

use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::config::AgentConfig;
use timetracker_session_core::schedule::Schedule;
use timetracker_session_core::storage::{protect, unprotect};

use crate::{privacy, tray};

const LOGIN_TIMEOUT: Duration = Duration::from_secs(15);
const LOGOUT_TIMEOUT: Duration = Duration::from_secs(5);

/// El usuario con la sesión iniciada, como lo muestra el panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct SessionUser {
    pub name: String,
    pub email: String,
}

/// Avisa a las ventanas que se inició o se cerró la sesión.
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct SessionChanged {
    pub user: Option<SessionUser>,
}

/// Respuesta de `POST /auth/login`; es también lo que va cifrado en `token.bin`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
struct Session {
    access_token: String,
    user: SessionUser,
}

/// Quién pide entrar: la instalación del agente y dónde corre. Con esto el backend aparta la
/// cuenta para esta sesión de Windows y, si otra la tiene, dice dónde está abierta.
#[derive(Serialize, Debug, Clone, PartialEq)]
struct Device {
    agent_id: String,
    machine: String,
    windows_user: String,
}

impl Device {
    fn current(agent_id: &str) -> Self {
        let env = |name: &str| {
            std::env::var(name)
                .ok()
                .filter(|v| !v.trim().is_empty())
                .unwrap_or_else(|| "desconocido".into())
        };
        Self {
            agent_id: agent_id.to_owned(),
            machine: env("COMPUTERNAME"),
            windows_user: env("USERNAME"),
        }
    }
}

/// Lo que el agente usa de los Ajustes del despacho (`GET /settings`). La última versión recibida
/// queda en `settings.json`: al abrir el agente sin conexión se sigue respetando.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct FirmSettings {
    pub idle_threshold_minutes: u64,
    #[serde(default)]
    pub capture_schedule: Schedule,
}

/// Configuración y sesión del usuario de Windows actual.
pub struct Auth {
    config: AgentConfig,
    /// Esta instalación del agente (`agent_id`), con la que se aparta la cuenta.
    agent_id: String,
    token_path: PathBuf,
    session: Mutex<Option<Session>>,
    /// Los Ajustes del despacho; `None` = nunca han llegado y valen los de fábrica.
    settings: Mutex<Option<FirmSettings>>,
    settings_path: PathBuf,
}

impl Auth {
    /// Lee `config.json` (o lo crea) y la sesión guardada en `token.bin` de `dir`.
    fn load(dir: &Path) -> Self {
        let config = load_config(&dir.join("config.json"));
        let agent_id = load_or_create_agent_id(&dir.join("agent_id"));
        let token_path = dir.join("token.bin");
        let session = read_session(&token_path);
        let settings_path = dir.join("settings.json");
        let settings = read_settings(&settings_path);
        Self {
            config,
            agent_id,
            token_path,
            session: Mutex::new(session),
            settings: Mutex::new(settings),
            settings_path,
        }
    }

    pub fn user(&self) -> Option<SessionUser> {
        self.slot().as_ref().map(|s| s.user.clone())
    }

    /// El JWT para `Authorization: Bearer`, si hay sesión.
    pub fn token(&self) -> Option<String> {
        self.slot().as_ref().map(|s| s.access_token.clone())
    }

    /// URL base del backend, de `config.json`.
    pub fn api_base_url(&self) -> &str {
        &self.config.api_base_url
    }

    /// Tiempo sin actividad antes de preguntar (spec §5.1): el que fijó el administrador en Ajustes
    /// si ya llegó del backend, si no el de `config.json`. Siempre entre 1 y 10 minutos.
    pub fn idle_threshold(&self) -> Duration {
        match self.settings().as_ref() {
            None => self.config.idle_threshold(),
            Some(s) => Duration::from_secs(s.idle_threshold_minutes.clamp(1, 10) * 60),
        }
    }

    /// Cuándo se captura: el horario de los Ajustes del despacho.
    pub fn schedule(&self) -> Schedule {
        self.settings()
            .as_ref()
            .map(|s| s.capture_schedule.clone())
            .unwrap_or_default()
    }

    /// Aplica los Ajustes que mandó el backend y los guarda para cuando no haya conexión.
    pub fn set_settings(&self, settings: FirmSettings) {
        let mut current = self.settings();
        if current.as_ref() == Some(&settings) {
            return;
        }
        let written = serde_json::to_vec(&settings)
            .map_err(io::Error::other)
            .and_then(|json| fs::write(&self.settings_path, json));
        if let Err(e) = written {
            tracing::error!("no se pudo guardar {}: {e}", self.settings_path.display());
        }
        tracing::info!("Ajustes del despacho: {settings:?}");
        *current = Some(settings);
    }

    fn settings(&self) -> std::sync::MutexGuard<'_, Option<FirmSettings>> {
        self.settings.lock().unwrap_or_else(|p| p.into_inner())
    }

    /// Guarda la sesión en memoria y en `token.bin`. Si no se puede escribir el archivo, la
    /// sesión dura hasta cerrar el agente.
    fn save(&self, session: Session) {
        if let Err(e) = write_session(&self.token_path, &session) {
            tracing::error!("no se pudo guardar la sesión: {e}");
        }
        *self.slot() = Some(session);
    }

    fn clear(&self) {
        *self.slot() = None;
        match fs::remove_file(&self.token_path) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::NotFound => {}
            Err(e) => tracing::error!("no se pudo borrar la sesión guardada: {e}"),
        }
    }

    fn slot(&self) -> std::sync::MutexGuard<'_, Option<Session>> {
        self.session.lock().unwrap_or_else(|p| p.into_inner())
    }
}

/// Carga la configuración y la sesión de `%LOCALAPPDATA%\TimeTracker\`.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let dir = app.path().local_data_dir()?.join("TimeTracker");
    let auth = Auth::load(&dir);
    tracing::info!(
        "backend en {}; sesión {}",
        auth.config.api_base_url,
        if auth.user().is_some() {
            "iniciada"
        } else {
            "sin iniciar"
        }
    );
    app.manage(auth);
    Ok(())
}

/// Inicia sesión con el correo y la contraseña del despacho y aparta la cuenta para esta sesión.
pub async fn login(app: &AppHandle, email: &str, password: &str) -> Result<SessionUser, String> {
    let (base_url, device) = {
        let auth = app.state::<Auth>();
        (
            auth.config.api_base_url.clone(),
            Device::current(&auth.agent_id),
        )
    };
    let session = request_session(&base_url, email, password, &device).await?;
    let user = session.user.clone();
    // Antes de guardar la sesión: no se captura nada de quien entra hasta saber que aceptó el aviso.
    privacy::reset(app);
    // Cada quien enciende su registro.
    tray::set_paused(app, true);
    app.state::<Auth>().save(session);
    tracing::info!("sesión iniciada");
    notify(app, Some(user.clone()));
    let handle = app.clone();
    tauri::async_runtime::spawn(async move { privacy::refresh(&handle).await });
    // Lo que se acumuló sin sesión se envía ya, sin esperar la siguiente vuelta.
    crate::sync::wake(app);
    Ok(user)
}

/// Cierra la sesión: el backend libera la cuenta para otra sesión de Windows y cierra las
/// sesiones de la web; luego se borra el token y el panel vuelve a pedir correo y contraseña.
/// Sin conexión no se borra nada: la cuenta seguiría apartada en el backend sin que se viera.
pub async fn logout(app: &AppHandle) -> Result<(), String> {
    let (token, base_url) = {
        let auth = app.state::<Auth>();
        (auth.token(), auth.config.api_base_url.clone())
    };
    if let Some(token) = token {
        release_session(&base_url, &token).await?;
    }
    app.state::<Auth>().clear();
    privacy::reset(app);
    tracing::info!("sesión cerrada");
    notify(app, None);
    Ok(())
}

/// El backend rechazó `token` (401): se borra y el panel vuelve a pedir login. Si mientras
/// tanto se inició otra sesión, no se toca.
pub fn expire(app: &AppHandle, token: &str) {
    let auth = app.state::<Auth>();
    if auth.token().as_deref() != Some(token) {
        return;
    }
    auth.clear();
    tracing::warn!("la sesión venció; se pide login otra vez");
    notify(app, None);
}

fn notify(app: &AppHandle, user: Option<SessionUser>) {
    if let Err(e) = (SessionChanged { user }).emit(app) {
        tracing::warn!("no se pudo avisar la sesión a la UI: {e}");
    }
}

/// `POST {base_url}/auth/agent/login`. El error ya viene en palabras para el contador.
async fn request_session(
    base_url: &str,
    email: &str,
    password: &str,
    device: &Device,
) -> Result<Session, String> {
    let url = format!("{}/auth/agent/login", base_url.trim_end_matches('/'));
    let response = reqwest::Client::new()
        .post(&url)
        .timeout(LOGIN_TIMEOUT)
        .json(&serde_json::json!({
            "email": email.trim(),
            "password": password,
            "agent_id": device.agent_id,
            "machine": device.machine,
            "windows_user": device.windows_user,
        }))
        .send()
        .await
        .map_err(|e| {
            tracing::warn!("no se pudo conectar con {url}: {e}");
            "No se pudo conectar con el servidor".to_string()
        })?;
    match response.status() {
        status if status.is_success() => response.json::<Session>().await.map_err(|e| {
            tracing::error!("respuesta de login inesperada: {e}");
            "El servidor respondió algo inesperado".to_string()
        }),
        StatusCode::UNAUTHORIZED | StatusCode::BAD_REQUEST => {
            Err("Correo o contraseña incorrectos".to_string())
        }
        StatusCode::TOO_MANY_REQUESTS => {
            Err("Demasiados intentos. Espera 15 minutos y vuelve a intentarlo".to_string())
        }
        // Otra sesión de Windows tiene la cuenta: el backend dice dónde.
        StatusCode::CONFLICT => {
            #[derive(Deserialize)]
            struct Conflict {
                message: String,
            }
            Err(response
                .json::<Conflict>()
                .await
                .map(|c| c.message)
                .unwrap_or_else(|_| {
                    "Esta cuenta ya está abierta en TimeTracker en otra sesión".to_string()
                }))
        }
        status => {
            tracing::warn!("login respondió {status}");
            Err(format!("El servidor respondió con un error ({status})"))
        }
    }
}

/// `POST {base_url}/auth/agent/logout`: libera la cuenta y cierra sus sesiones de la web.
async fn release_session(base_url: &str, token: &str) -> Result<(), String> {
    let url = format!("{}/auth/agent/logout", base_url.trim_end_matches('/'));
    let response = reqwest::Client::new()
        .post(&url)
        .bearer_auth(token)
        .timeout(LOGOUT_TIMEOUT)
        .send()
        .await
        .map_err(|e| {
            tracing::warn!("no se pudo conectar con {url}: {e}");
            "No se pudo cerrar la sesión: sin conexión con el servidor".to_string()
        })?;
    match response.status() {
        status if status.is_success() => Ok(()),
        // El token ya no servía (venció o se cerró la sesión): no hay nada que liberar con él.
        StatusCode::UNAUTHORIZED => Ok(()),
        status => {
            tracing::warn!("logout respondió {status}");
            Err(format!(
                "No se pudo cerrar la sesión: el servidor respondió con un error ({status})"
            ))
        }
    }
}

/// El `agent_id` de esta instalación: se crea la primera vez y después se reutiliza. Si no se
/// puede guardar, vale hasta cerrar el agente (y al volver a abrirlo será otra instalación).
fn load_or_create_agent_id(path: &Path) -> String {
    if let Ok(text) = fs::read_to_string(path)
        && let Ok(id) = uuid::Uuid::parse_str(text.trim())
    {
        return id.to_string();
    }
    let id = uuid::Uuid::new_v4().to_string();
    let written = path
        .parent()
        .map_or(Ok(()), fs::create_dir_all)
        .and_then(|()| fs::write(path, &id));
    if let Err(e) = written {
        tracing::error!("no se pudo guardar {}: {e}", path.display());
    }
    id
}

/// Lee `config.json`; si no existe, lo crea con los valores por defecto para que se pueda
/// editar la URL del backend. Si está mal escrito, usa los valores por defecto sin tocarlo.
fn load_config(path: &Path) -> AgentConfig {
    match fs::read_to_string(path) {
        Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
            tracing::error!(
                "{} no es válido, se usan los valores por defecto: {e}",
                path.display()
            );
            AgentConfig::default()
        }),
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            let config = AgentConfig::default();
            let written = path
                .parent()
                .map_or(Ok(()), fs::create_dir_all)
                .and_then(|()| {
                    let json = serde_json::to_string_pretty(&config).map_err(io::Error::other)?;
                    fs::write(path, json)
                });
            match written {
                Ok(()) => tracing::info!("configuración creada en {}", path.display()),
                Err(e) => tracing::error!("no se pudo crear {}: {e}", path.display()),
            }
            config
        }
        Err(e) => {
            tracing::error!("no se pudo leer {}: {e}", path.display());
            AgentConfig::default()
        }
    }
}

/// Los últimos Ajustes del despacho recibidos, si los hay y se entienden.
fn read_settings(path: &Path) -> Option<FirmSettings> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return None,
        Err(e) => {
            tracing::error!("no se pudo leer {}: {e}", path.display());
            return None;
        }
    };
    serde_json::from_slice(&bytes)
        .inspect_err(|e| tracing::error!("{} no es válido, se ignora: {e}", path.display()))
        .ok()
}

/// La sesión de `token.bin`, si existe y se puede descifrar (solo el mismo usuario de Windows).
fn read_session(path: &Path) -> Option<Session> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return None,
        Err(e) => {
            tracing::error!("no se pudo leer la sesión guardada: {e}");
            return None;
        }
    };
    let session = unprotect(&bytes)
        .map_err(|e| e.to_string())
        .and_then(|plain| serde_json::from_slice(&plain).map_err(|e| e.to_string()));
    match session {
        Ok(session) => Some(session),
        Err(e) => {
            tracing::warn!("la sesión guardada no sirve, se pedirá login: {e}");
            None
        }
    }
}

fn write_session(path: &Path, session: &Session) -> Result<(), String> {
    let plain = serde_json::to_vec(session).map_err(|e| e.to_string())?;
    let secret = protect(&plain).map_err(|e| e.to_string())?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fs::write(path, secret).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;

    use super::*;
    use crate::test_server::fake_backend;

    fn temp_dir() -> PathBuf {
        std::env::temp_dir().join(format!("timetracker-auth-{}", uuid::Uuid::new_v4()))
    }

    fn session() -> Session {
        Session {
            access_token: "jwt".into(),
            user: SessionUser {
                name: "Contador 1".into(),
                email: "contador1@timetracker.test".into(),
            },
        }
    }

    #[test]
    fn sin_config_json_lo_crea_con_los_valores_por_defecto() {
        let dir = temp_dir();
        let auth = Auth::load(&dir);
        assert_eq!(
            auth.config.api_base_url,
            AgentConfig::default().api_base_url
        );
        let written: AgentConfig =
            serde_json::from_str(&fs::read_to_string(dir.join("config.json")).unwrap()).unwrap();
        assert_eq!(written.api_base_url, auth.config.api_base_url);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn la_url_del_backend_sale_de_config_json() {
        let dir = temp_dir();
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            dir.join("config.json"),
            r#"{"api_base_url":"https://tt.despacho.mx/api","idle_threshold_minutes":5}"#,
        )
        .unwrap();
        assert_eq!(
            Auth::load(&dir).config.api_base_url,
            "https://tt.despacho.mx/api"
        );
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn el_umbral_de_inactividad_del_administrador_manda_sobre_config_json() {
        let dir = temp_dir();
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            dir.join("config.json"),
            r#"{"api_base_url":"https://tt.despacho.mx/api","idle_threshold_minutes":5}"#,
        )
        .unwrap();
        let auth = Auth::load(&dir);
        // Mientras no llegan los Ajustes del backend, vale config.json.
        assert_eq!(auth.idle_threshold(), Duration::from_secs(5 * 60));

        let set = |minutes| {
            auth.set_settings(FirmSettings {
                idle_threshold_minutes: minutes,
                capture_schedule: Schedule::default(),
            })
        };
        set(8);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(8 * 60));
        // Siempre entre 1 y 10 minutos (spec §5.1), aunque el backend mande otra cosa.
        set(30);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(10 * 60));
        set(0);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(60));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn sin_conexion_sigue_valiendo_el_ultimo_horario_del_despacho() {
        let dir = temp_dir();
        let auth = Auth::load(&dir);
        // Recién instalado, el de fábrica.
        assert_eq!(auth.schedule(), Schedule::default());

        // Como lo manda `GET /settings`, con campos que el agente no usa.
        let settings: FirmSettings = serde_json::from_str(
            r#"{"idle_threshold_minutes":7,"workday_hours":8,
                "capture_schedule":{"days":[1,6],"start":"09:30","end":"14:00"}}"#,
        )
        .unwrap();
        auth.set_settings(settings.clone());

        let reopened = Auth::load(&dir);
        assert_eq!(reopened.schedule(), settings.capture_schedule);
        assert_eq!(reopened.idle_threshold(), Duration::from_secs(7 * 60));

        // Dañado: vuelve al de fábrica, sin fallar.
        fs::write(dir.join("settings.json"), b"basura").unwrap();
        assert_eq!(Auth::load(&dir).schedule(), Schedule::default());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn la_sesion_sigue_iniciada_al_volver_a_abrir_y_se_borra_al_cerrarla() {
        let dir = temp_dir();
        Auth::load(&dir).save(session());

        let reopened = Auth::load(&dir);
        assert_eq!(reopened.user(), Some(session().user));

        reopened.clear();
        assert!(!dir.join("token.bin").exists());
        assert_eq!(Auth::load(&dir).user(), None);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn un_token_bin_danado_pide_login_otra_vez() {
        let dir = temp_dir();
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("token.bin"), b"basura").unwrap();
        assert_eq!(Auth::load(&dir).user(), None);
        fs::remove_dir_all(dir).unwrap();
    }

    fn device() -> Device {
        Device {
            agent_id: "6f1c2b9e-0d2a-4f43-9f7e-2a1c3b4d5e6f".into(),
            machine: "TT-SERVER".into(),
            windows_user: "PEDRO".into(),
        }
    }

    /// El cuerpo JSON de una petición recibida por el backend falso.
    fn body_of(request: &str) -> serde_json::Value {
        serde_json::from_str(request.split("\r\n\r\n").nth(1).unwrap()).unwrap()
    }

    #[tokio::test]
    async fn login_correcto_aparta_la_cuenta_y_devuelve_el_token_y_el_usuario() {
        let (url, server) = fake_backend(
            "200 OK",
            r#"{"access_token":"jwt","user":{"id":"u1","name":"Contador 1","email":"contador1@timetracker.test","role":"OPERATOR"}}"#,
        );
        let session = request_session(&url, " contador1@timetracker.test ", "demo123", &device())
            .await
            .unwrap();
        assert_eq!(session, super::tests::session());

        let request = server.join().unwrap();
        assert!(request.starts_with("POST /auth/agent/login HTTP/1.1"));
        assert_eq!(
            body_of(&request),
            serde_json::json!({
                "email": "contador1@timetracker.test",
                "password": "demo123",
                "agent_id": "6f1c2b9e-0d2a-4f43-9f7e-2a1c3b4d5e6f",
                "machine": "TT-SERVER",
                "windows_user": "PEDRO",
            })
        );
    }

    #[tokio::test]
    async fn si_otra_sesion_tiene_la_cuenta_dice_donde() {
        let (url, server) = fake_backend(
            "409 Conflict",
            r#"{"statusCode":409,"message":"Esta cuenta ya está abierta en TimeTracker en otra sesión (usuario de Windows LUISA en TT-SERVER, desde 4/12/26, 9:05).","held_by":{"machine":"TT-SERVER","windows_user":"LUISA","since":"2026-12-04T15:05:00Z"}}"#,
        );
        let error = request_session(&url, "contador1@timetracker.test", "demo123", &device())
            .await
            .unwrap_err();
        assert!(error.starts_with("Esta cuenta ya está abierta"));
        assert!(error.contains("LUISA en TT-SERVER"));
        server.join().unwrap();
    }

    #[tokio::test]
    async fn cerrar_sesion_libera_la_cuenta_en_el_backend() {
        let (url, server) = fake_backend("204 No Content", "");
        release_session(&url, "jwt").await.unwrap();
        let request = server.join().unwrap();
        assert!(request.starts_with("POST /auth/agent/logout HTTP/1.1"));
        assert!(
            request
                .to_ascii_lowercase()
                .contains("authorization: bearer jwt")
        );
    }

    #[tokio::test]
    async fn con_un_token_que_ya_no_sirve_se_puede_cerrar_igual() {
        let (url, server) = fake_backend("401 Unauthorized", "{}");
        assert_eq!(release_session(&url, "viejo").await, Ok(()));
        server.join().unwrap();
    }

    #[tokio::test]
    async fn sin_backend_no_se_cierra_la_sesion() {
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let error = release_session(&format!("http://127.0.0.1:{port}"), "jwt")
            .await
            .unwrap_err();
        assert_eq!(
            error,
            "No se pudo cerrar la sesión: sin conexión con el servidor"
        );
    }

    #[test]
    fn el_agent_id_se_crea_una_vez_y_se_reutiliza() {
        let dir = temp_dir();
        let first = Auth::load(&dir).agent_id;
        assert!(uuid::Uuid::parse_str(&first).is_ok());
        assert_eq!(Auth::load(&dir).agent_id, first);

        // Si el archivo se daña, se crea otro.
        fs::write(dir.join("agent_id"), "basura").unwrap();
        let replaced = Auth::load(&dir).agent_id;
        assert_ne!(replaced, first);
        assert_eq!(Auth::load(&dir).agent_id, replaced);
        fs::remove_dir_all(dir).unwrap();
    }

    #[tokio::test]
    async fn contrasena_incorrecta_da_un_mensaje_claro() {
        let (url, server) = fake_backend("401 Unauthorized", r#"{"statusCode":401}"#);
        let error = request_session(&url, "contador1@timetracker.test", "mala", &device())
            .await
            .unwrap_err();
        assert_eq!(error, "Correo o contraseña incorrectos");
        server.join().unwrap();
    }

    #[tokio::test]
    async fn sin_backend_avisa_que_no_hay_conexion() {
        // Un puerto recién liberado: nadie escucha ahí.
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let error = request_session(
            &format!("http://127.0.0.1:{port}"),
            "a@b.mx",
            "x",
            &device(),
        )
        .await
        .unwrap_err();
        assert_eq!(error, "No se pudo conectar con el servidor");
    }
}
