//! Configuración y login del agente (D2.4).
//!
//! `%LOCALAPPDATA%\TimeTracker\config.json` (`AgentConfig`) se crea con los valores por
//! defecto si no existe; de ahí sale la URL del backend. El token de `POST /auth/login` se
//! guarda cifrado con DPAPI de usuario en `token.bin`, así que la sesión sigue iniciada al
//! cerrar y abrir el agente.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use std::{fs, io};

use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::config::AgentConfig;
use timetracker_session_core::storage::{protect, unprotect};

const LOGIN_TIMEOUT: Duration = Duration::from_secs(15);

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

/// Configuración y sesión del usuario de Windows actual.
pub struct Auth {
    config: AgentConfig,
    token_path: PathBuf,
    session: Mutex<Option<Session>>,
    /// Minutos de inactividad que fijó el administrador en Ajustes (`GET /settings`); 0 = aún no
    /// llegan y se usa el de `config.json`.
    idle_minutes_from_settings: AtomicU64,
}

impl Auth {
    /// Lee `config.json` (o lo crea) y la sesión guardada en `token.bin` de `dir`.
    fn load(dir: &Path) -> Self {
        let config = load_config(&dir.join("config.json"));
        let token_path = dir.join("token.bin");
        let session = read_session(&token_path);
        Self {
            config,
            token_path,
            session: Mutex::new(session),
            idle_minutes_from_settings: AtomicU64::new(0),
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

    /// URL base de la web, de `config.json`.
    pub fn web_base_url(&self) -> &str {
        &self.config.web_base_url
    }

    /// Tiempo sin actividad antes de preguntar (spec §5.1): el que fijó el administrador en Ajustes
    /// si ya llegó del backend, si no el de `config.json`. Siempre entre 3 y 10 minutos.
    pub fn idle_threshold(&self) -> Duration {
        match self.idle_minutes_from_settings.load(Ordering::Relaxed) {
            0 => self.config.idle_threshold(),
            minutes => Duration::from_secs(minutes.clamp(3, 10) * 60),
        }
    }

    /// Guarda el umbral de inactividad que mandó el backend (`idle_threshold_minutes`).
    pub fn set_idle_minutes_from_settings(&self, minutes: u64) {
        self.idle_minutes_from_settings
            .store(minutes, Ordering::Relaxed);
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

/// Inicia sesión con el correo y la contraseña del despacho.
pub async fn login(app: &AppHandle, email: &str, password: &str) -> Result<SessionUser, String> {
    let base_url = app.state::<Auth>().config.api_base_url.clone();
    let session = request_session(&base_url, email, password).await?;
    let user = session.user.clone();
    app.state::<Auth>().save(session);
    tracing::info!("sesión iniciada");
    notify(app, Some(user.clone()));
    // Lo que se acumuló sin sesión se envía ya, sin esperar la siguiente vuelta.
    crate::sync::wake(app);
    Ok(user)
}

/// Cierra la sesión: borra el token y el panel vuelve a pedir correo y contraseña.
pub fn logout(app: &AppHandle) {
    app.state::<Auth>().clear();
    tracing::info!("sesión cerrada");
    notify(app, None);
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

/// `POST {base_url}/auth/login`. El error ya viene en palabras para el contador.
async fn request_session(base_url: &str, email: &str, password: &str) -> Result<Session, String> {
    let url = format!("{}/auth/login", base_url.trim_end_matches('/'));
    let response = reqwest::Client::new()
        .post(&url)
        .timeout(LOGIN_TIMEOUT)
        .json(&serde_json::json!({ "email": email.trim(), "password": password }))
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
        status => {
            tracing::warn!("login respondió {status}");
            Err(format!("El servidor respondió con un error ({status})"))
        }
    }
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

        auth.set_idle_minutes_from_settings(8);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(8 * 60));
        // Siempre entre 3 y 10 minutos (spec §5.1), aunque el backend mande otra cosa.
        auth.set_idle_minutes_from_settings(30);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(10 * 60));
        auth.set_idle_minutes_from_settings(1);
        assert_eq!(auth.idle_threshold(), Duration::from_secs(3 * 60));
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

    #[tokio::test]
    async fn login_correcto_devuelve_el_token_y_el_usuario() {
        let (url, server) = fake_backend(
            "201 Created",
            r#"{"access_token":"jwt","user":{"id":"u1","name":"Contador 1","email":"contador1@timetracker.test","role":"OPERATOR"}}"#,
        );
        let session = request_session(&url, " contador1@timetracker.test ", "demo123")
            .await
            .unwrap();
        assert_eq!(session, super::tests::session());

        let request = server.join().unwrap();
        assert!(request.starts_with("POST /auth/login HTTP/1.1"));
        assert!(
            request.ends_with(r#"{"email":"contador1@timetracker.test","password":"demo123"}"#)
        );
    }

    #[tokio::test]
    async fn contrasena_incorrecta_da_un_mensaje_claro() {
        let (url, server) = fake_backend("401 Unauthorized", r#"{"statusCode":401}"#);
        let error = request_session(&url, "contador1@timetracker.test", "mala")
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
        let error = request_session(&format!("http://127.0.0.1:{port}"), "a@b.mx", "x")
            .await
            .unwrap_err();
        assert_eq!(error, "No se pudo conectar con el servidor");
    }
}
