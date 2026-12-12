//! Aviso de privacidad: el agente no captura nada hasta que el usuario acepta la versión vigente
//! (`GET` y `POST /me/privacy`).
//!
//! Que ya la aceptó queda en `%LOCALAPPDATA%\TimeTracker\privacy_accepted`, para seguir capturando
//! al abrir el agente sin conexión. Se borra al cerrar o iniciar sesión: quien entre después ve su
//! propio aviso. Si el despacho cambia sus datos, cambia la versión y el panel lo pide otra vez.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use std::{fs, io};

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager, Url};
use tauri_specta::Event;

use crate::auth::Auth;
use crate::{dashboard, panel, tray};

/// Cada cuánto se revisa si hay una versión nueva.
const EVERY: Duration = Duration::from_secs(10 * 60);
/// Mientras no se pueda capturar (falta aceptar, o el despacho no completó sus datos).
const RETRY_SOON: Duration = Duration::from_secs(30);

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct Notice {
    pub version: String,
    pub text: String,
    pub full_notice_url: Option<String>,
}

/// `PrivacyStatus` en `shared/api.openapi.yaml`.
#[derive(Deserialize, Debug)]
struct PrivacyStatus {
    notice: Option<Notice>,
    accepted_at: Option<String>,
}

/// Cómo está el aviso, para el panel. Solo se captura con `Accepted`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum PrivacyState {
    /// Todavía no se sabe: no hay sesión o no ha contestado el servidor.
    Unknown,
    /// Administración no ha completado los datos del despacho en Ajustes.
    Missing,
    /// Falta que el usuario lo lea y lo acepte.
    Pending {
        notice: Notice,
    },
    Accepted,
}

impl From<PrivacyStatus> for PrivacyState {
    fn from(status: PrivacyStatus) -> Self {
        match (status.notice, status.accepted_at) {
            (None, _) => Self::Missing,
            (Some(_), Some(_)) => Self::Accepted,
            (Some(notice), None) => Self::Pending { notice },
        }
    }
}

/// Avisa a las ventanas que cambió el estado del aviso.
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct PrivacyChanged {
    pub privacy: PrivacyState,
}

pub struct Privacy {
    state: Mutex<PrivacyState>,
    path: PathBuf,
}

impl Privacy {
    fn load(path: PathBuf) -> Self {
        let state = if path.exists() {
            PrivacyState::Accepted
        } else {
            PrivacyState::Unknown
        };
        Self {
            state: Mutex::new(state),
            path,
        }
    }

    pub fn get(&self) -> PrivacyState {
        self.slot().clone()
    }

    /// Si el usuario aceptó el aviso vigente: solo entonces se captura.
    pub fn accepted(&self) -> bool {
        *self.slot() == PrivacyState::Accepted
    }

    /// Cambia el estado y lo guarda. Devuelve si era otro.
    fn set(&self, next: PrivacyState) -> bool {
        let mut state = self.slot();
        if *state == next {
            return false;
        }
        if let Err(e) = save(&self.path, next == PrivacyState::Accepted) {
            tracing::error!("no se pudo guardar {}: {e}", self.path.display());
        }
        *state = next;
        true
    }

    fn slot(&self) -> std::sync::MutexGuard<'_, PrivacyState> {
        self.state.lock().unwrap_or_else(|p| p.into_inner())
    }
}

fn save(path: &Path, accepted: bool) -> io::Result<()> {
    if accepted {
        return fs::write(path, "");
    }
    match fs::remove_file(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

/// Va antes de empezar la captura.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let dir = app.path().local_data_dir()?.join("TimeTracker");
    app.manage(Privacy::load(dir.join("privacy_accepted")));
    Ok(())
}

/// Con sesión, revisa el aviso al arrancar y luego cada 10 min.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut checked: Option<Instant> = None;
        loop {
            let due = !app.state::<Privacy>().accepted()
                || checked.is_none_or(|at| at.elapsed() >= EVERY);
            if due && app.state::<Auth>().token().is_some() {
                refresh(&app).await;
                checked = Some(Instant::now());
            }
            tokio::time::sleep(RETRY_SOON).await;
        }
    });
}

/// Pregunta al backend cómo está el aviso. Sin conexión se queda como estaba.
pub async fn refresh(app: &AppHandle) {
    let status =
        panel::call::<PrivacyStatus>(app, |http, base| http.get(format!("{base}/me/privacy")));
    match status.await {
        Ok(status) => apply(app, status.into()),
        Err(e) => tracing::warn!("no se pudo leer el aviso de privacidad: {e}"),
    }
}

/// El usuario aceptó la versión que leyó en el panel.
pub async fn accept(app: &AppHandle, version: &str) -> Result<(), String> {
    let body = serde_json::json!({ "version": version });
    let status = panel::call::<PrivacyStatus>(app, |http, base| {
        http.post(format!("{base}/me/privacy")).json(&body)
    })
    .await;
    match status {
        Ok(status) => {
            apply(app, status.into());
            Ok(())
        }
        Err(e) => {
            // Pudo cambiar mientras lo leía (409): se muestra el nuevo.
            refresh(app).await;
            Err(e)
        }
    }
}

/// Al cerrar o iniciar sesión: la aceptación es de cada usuario.
pub fn reset(app: &AppHandle) {
    apply(app, PrivacyState::Unknown);
}

/// Abre en el navegador el aviso integral del que se está mostrando.
pub fn open_full_notice(app: &AppHandle) {
    if let PrivacyState::Pending { notice } = app.state::<Privacy>().get()
        && let Some(Ok(url)) = notice.full_notice_url.as_deref().map(Url::parse)
    {
        dashboard::open_external(&url);
    }
}

fn apply(app: &AppHandle, next: PrivacyState) {
    if !app.state::<Privacy>().set(next.clone()) {
        return;
    }
    let show = match next {
        // La ventana Dashboard ya muestra el aviso.
        PrivacyState::Pending { .. } => !dashboard::is_open(app),
        // Recién iniciada la sesión: se presenta el agente, para que el usuario lo encienda.
        PrivacyState::Accepted => true,
        PrivacyState::Unknown | PrivacyState::Missing => false,
    };
    if let Err(e) = (PrivacyChanged { privacy: next }).emit(app) {
        tracing::warn!("no se pudo avisar el aviso de privacidad a la UI: {e}");
    }
    if show {
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || tray::show_panel(&handle, None));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path() -> PathBuf {
        std::env::temp_dir().join(format!("privacy-{}", uuid::Uuid::new_v4()))
    }

    fn state(json: &str) -> PrivacyState {
        serde_json::from_str::<PrivacyStatus>(json).unwrap().into()
    }

    #[test]
    fn solo_se_captura_con_el_aviso_vigente_aceptado() {
        let notice = r#"{"version":"3f9a2c1b","text":"Despacho…","full_notice_url":null}"#;
        let path = temp_path();
        let privacy = Privacy::load(path.clone());
        // Recién instalado, sin saber nada del aviso.
        assert!(!privacy.accepted());

        // El despacho no ha completado sus datos.
        assert!(privacy.set(state(r#"{"notice":null,"accepted_at":null}"#)));
        assert_eq!(privacy.get(), PrivacyState::Missing);
        assert!(!privacy.accepted());

        let pending = state(&format!(r#"{{"notice":{notice},"accepted_at":null}}"#));
        assert!(privacy.set(pending.clone()));
        assert!(!privacy.accepted());
        // La misma respuesta no vuelve a abrir el panel.
        assert!(!privacy.set(pending));

        let accepted = format!(r#"{{"notice":{notice},"accepted_at":"2026-12-12T15:00:00Z"}}"#);
        assert!(privacy.set(state(&accepted)));
        assert!(privacy.accepted());
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn sin_conexion_vale_lo_que_ya_acepto_hasta_que_cambie_de_usuario() {
        let path = temp_path();
        Privacy::load(path.clone()).set(PrivacyState::Accepted);
        let reopened = Privacy::load(path.clone());
        assert!(reopened.accepted());

        // Al cerrar sesión se olvida, también después de reiniciar.
        reopened.set(PrivacyState::Unknown);
        assert!(!Privacy::load(path).accepted());
    }
}
