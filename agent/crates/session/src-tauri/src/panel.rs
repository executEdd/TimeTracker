//! Datos reales del panel (D2.8):
//! - "Ahora": `POST /classification/preview` con la ventana activa → cliente y proceso detectados.
//! - "Hoy": `GET /agent/summary` → total del día y bloques sin clasificar.
//! - Carpetas de los clientes (`GET /catalog/clients`) para la captura de rutas, cada 10 min.
//! - "Ver mi día": abre la revisión diaria de la web en el navegador.

use std::path::PathBuf;
use std::time::Duration;

use reqwest::StatusCode;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use timetracker_session_core::capture;

use crate::activity::CurrentActivity;
use crate::auth::{self, Auth};

const TIMEOUT: Duration = Duration::from_secs(10);
/// Cada cuánto se vuelven a leer las carpetas de los clientes.
const FOLDERS_EVERY: Duration = Duration::from_secs(10 * 60);

#[derive(Debug, PartialEq)]
enum ApiError {
    Unauthorized,
    Failed(String),
}

/// Llama al backend con el token de la sesión. Con 401 cierra la sesión para pedir login.
pub(crate) async fn call<T: DeserializeOwned>(
    app: &AppHandle,
    request: impl FnOnce(&reqwest::Client, &str) -> reqwest::RequestBuilder,
) -> Result<T, String> {
    let (token, base_url) = {
        let auth = app.state::<Auth>();
        let token = auth.token().ok_or("Sin sesión")?;
        (token, auth.api_base_url().trim_end_matches('/').to_owned())
    };
    match send(request(&reqwest::Client::new(), &base_url).bearer_auth(&token)).await {
        Ok(value) => Ok(value),
        Err(ApiError::Unauthorized) => {
            auth::expire(app, &token);
            Err("La sesión venció; vuelve a iniciarla".into())
        }
        Err(ApiError::Failed(reason)) => {
            tracing::debug!("panel: {reason}");
            Err("Sin conexión con el servidor".into())
        }
    }
}

async fn send<T: DeserializeOwned>(request: reqwest::RequestBuilder) -> Result<T, ApiError> {
    let response = request
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|e| ApiError::Failed(e.to_string()))?;
    match response.status() {
        status if status.is_success() => response
            .json()
            .await
            .map_err(|e| ApiError::Failed(e.to_string())),
        StatusCode::UNAUTHORIZED => Err(ApiError::Unauthorized),
        status => Err(ApiError::Failed(format!("respondió {status}"))),
    }
}

/// Cliente y proceso que el backend detecta en la ventana activa.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct Detected {
    pub client_name: Option<String>,
    pub process_name: Option<String>,
    pub process_color: Option<String>,
}

#[derive(Deserialize)]
struct Named {
    name: String,
    #[serde(default)]
    color: Option<String>,
}

#[derive(Deserialize)]
struct Preview {
    client: Option<Named>,
    process: Option<Named>,
}

#[derive(Serialize)]
struct PreviewWindow<'a> {
    process_name: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    window_title: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    url: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tab_title: Option<&'a str>,
}

/// Clasifica la ventana activa. `None` si no hay ventana (pausa, inactivo).
pub async fn classify_now(app: &AppHandle) -> Result<Option<Detected>, String> {
    let Some(now) = app.state::<CurrentActivity>().get() else {
        return Ok(None);
    };
    let Some(process_name) = now.process_name.clone() else {
        return Ok(None);
    };
    let body = serde_json::json!({
        "window": PreviewWindow {
            process_name: &process_name,
            window_title: now.window_title.as_deref(),
            file_path: now.file_path.as_deref(),
            url: now.url.as_deref(),
            tab_title: now.tab_title.as_deref(),
        }
    });
    let preview: Preview = call(app, |http, base| {
        http.post(format!("{base}/classification/preview"))
            .json(&body)
    })
    .await?;
    Ok(Some(Detected {
        client_name: preview.client.map(|c| c.name),
        process_color: preview.process.as_ref().and_then(|p| p.color.clone()),
        process_name: preview.process.map(|p| p.name),
    }))
}

/// El "Hoy" del panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct TodaySummary {
    pub total_seconds: u32,
    pub unclassified_blocks: u32,
}

pub async fn today(app: &AppHandle) -> Result<TodaySummary, String> {
    call(app, |http, base| http.get(format!("{base}/agent/summary"))).await
}

#[derive(Deserialize)]
struct ClientFolders {
    #[serde(default)]
    folder_paths: Vec<String>,
}

/// Lo que el agente usa de los Ajustes del despacho (`GET /settings`).
#[derive(Deserialize)]
struct FirmSettings {
    idle_threshold_minutes: u64,
}

/// Sin sesión, cada cuánto se revisa si ya se inició (para leer los Ajustes justo después).
const WAIT_FOR_LOGIN: Duration = Duration::from_secs(30);
/// Si algo faltó (sin conexión con el backend, o `Z:` todavía sin conectar al iniciar sesión),
/// cada cuánto se reintenta en lugar de esperar los 10 min.
const RETRY_SOON: Duration = Duration::from_secs(30);

/// Cada 10 min, con sesión: lee los Ajustes del despacho (umbral de inactividad, spec §5.1) y pasa
/// las carpetas de todos los clientes a la captura de rutas. Sin las carpetas, `file_path` sale
/// vacío salvo en archivos abiertos en el navegador. Si algo faltó, reintenta a los 30 s.
pub fn start_folder_refresh(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            if app.state::<Auth>().token().is_none() {
                tokio::time::sleep(WAIT_FOR_LOGIN).await;
                continue;
            }
            let settings_ok =
                match call::<FirmSettings>(&app, |http, base| http.get(format!("{base}/settings")))
                    .await
                {
                    Ok(settings) => {
                        app.state::<Auth>()
                            .set_idle_minutes_from_settings(settings.idle_threshold_minutes);
                        tracing::info!(
                            "inactividad a los {} min (Ajustes del despacho)",
                            settings.idle_threshold_minutes
                        );
                        true
                    }
                    Err(e) => {
                        tracing::warn!("no se pudieron leer los Ajustes del despacho: {e}");
                        false
                    }
                };
            let folders_ok = match call::<Vec<ClientFolders>>(&app, |http, base| {
                http.get(format!("{base}/catalog/clients"))
            })
            .await
            {
                Ok(clients) => {
                    let roots: Vec<PathBuf> = clients
                        .into_iter()
                        .flat_map(|c| c.folder_paths)
                        .map(PathBuf::from)
                        .collect();
                    let has_roots = !roots.is_empty();
                    // En una unidad de red puede tardar: fuera del hilo de la app.
                    let indexed = tauri::async_runtime::spawn_blocking(move || {
                        capture::set_client_folders(&roots)
                    })
                    .await
                    .unwrap_or(0);
                    tracing::info!("carpetas de clientes indexadas: {indexed} entradas");
                    // Hay carpetas en el catálogo pero no se leyó ninguna: la unidad no está lista.
                    indexed > 0 || !has_roots
                }
                Err(e) => {
                    tracing::warn!("no se pudieron leer las carpetas de los clientes: {e}");
                    false
                }
            };
            let wait = if settings_ok && folders_ok {
                FOLDERS_EVERY
            } else {
                RETRY_SOON
            };
            tokio::time::sleep(wait).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_server::fake_backend;

    #[tokio::test]
    async fn lee_el_cliente_y_el_proceso_detectados() {
        let (url, server) = fake_backend(
            "200 OK",
            r##"{"client":{"id":"c1","name":"BS Ecológico"},
                "process":{"id":"p3","code":3,"name":"NOMINA","color":"#2563eb"},
                "classified_by":"ALIAS"}"##,
        );
        let preview: Preview =
            send(reqwest::Client::new().post(format!("{url}classification/preview")))
                .await
                .unwrap();
        assert_eq!(preview.client.unwrap().name, "BS Ecológico");
        let process = preview.process.unwrap();
        assert_eq!(process.name, "NOMINA");
        assert_eq!(process.color.as_deref(), Some("#2563eb"));
        assert!(
            server
                .join()
                .unwrap()
                .starts_with("POST /classification/preview")
        );
    }

    #[tokio::test]
    async fn sin_deteccion_llegan_nulos() {
        let (url, server) = fake_backend(
            "200 OK",
            r#"{"client":null,"process":null,"classified_by":"NONE"}"#,
        );
        let preview: Preview = send(reqwest::Client::new().post(&url)).await.unwrap();
        assert!(preview.client.is_none() && preview.process.is_none());
        server.join().unwrap();
    }

    #[tokio::test]
    async fn lee_el_resumen_del_dia() {
        let (url, server) = fake_backend(
            "200 OK",
            r#"{"date":"2026-12-02","total_seconds":18720,"unclassified_blocks":3}"#,
        );
        let summary: TodaySummary = send(reqwest::Client::new().get(&url)).await.unwrap();
        assert_eq!(
            summary,
            TodaySummary {
                total_seconds: 18720,
                unclassified_blocks: 3
            }
        );
        server.join().unwrap();
    }

    #[tokio::test]
    async fn con_401_avisa_que_hay_que_volver_a_entrar() {
        let (url, server) = fake_backend("401 Unauthorized", "{}");
        let error = send::<TodaySummary>(reqwest::Client::new().get(&url))
            .await
            .unwrap_err();
        assert_eq!(error, ApiError::Unauthorized);
        server.join().unwrap();
    }
}

#[derive(Deserialize)]
struct WebCode {
    code: String,
}

/// Abre la revisión diaria de la web en el navegador predeterminado, ya con la sesión del agente:
/// `{web_base_url}/acceso#code=…`, con un código de un solo uso que vence en 60 s. Si no se
/// consigue el código (sin conexión), abre `/revision` y la web pide la contraseña.
pub async fn open_day(app: &AppHandle) -> Result<(), String> {
    let base = web_base(app.state::<Auth>().web_base_url())?;
    let code = call::<WebCode>(app, |http, api| {
        http.post(format!("{api}/auth/agent/web-code"))
    })
    .await;
    let url = match code {
        Ok(WebCode { code }) => access_url(&base, &code),
        Err(e) => {
            tracing::warn!("\"Ver mi día\" se abre sin la sesión del agente: {e}");
            day_url(&base)
        }
    };
    // El código no va al registro: solo la dirección base.
    open_in_browser(&url).map_err(|e| {
        tracing::error!("no se pudo abrir {base}: {e}");
        "No se pudo abrir el navegador".to_string()
    })
}

/// Solo `http(s)://`: la dirección sale de `config.json` y no debe abrir un archivo o programa.
fn web_base(web_base_url: &str) -> Result<String, String> {
    let base = web_base_url.trim().trim_end_matches('/');
    if !(base.starts_with("https://") || base.starts_with("http://")) {
        tracing::error!("web_base_url no es una dirección web: {base}");
        return Err("La dirección de la web en config.json no es válida".into());
    }
    Ok(base.to_owned())
}

fn day_url(base: &str) -> String {
    format!("{base}/revision")
}

/// El código va en el fragmento (`#`), que el navegador no manda al servidor.
fn access_url(base: &str, code: &str) -> String {
    format!("{base}/acceso#code={code}")
}

#[cfg(windows)]
fn open_in_browser(url: &str) -> std::io::Result<()> {
    // Abre la dirección con el navegador predeterminado del usuario. No con `explorer`: si la
    // dirección lleva `#` (el código de acceso), el Explorador abre la carpeta Documentos.
    std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", url])
        .spawn()
        .map(drop)
}

/// Solo para desarrollar en Linux; el agente se instala únicamente en Windows.
#[cfg(not(windows))]
fn open_in_browser(url: &str) -> std::io::Result<()> {
    std::process::Command::new("xdg-open")
        .arg(url)
        .spawn()
        .map(drop)
}

#[cfg(test)]
mod open_day_tests {
    use super::{access_url, day_url, web_base};

    #[test]
    fn ver_mi_dia_sin_sesion_abre_la_revision_diaria() {
        assert_eq!(
            day_url(&web_base("https://tt.despacho.mx/").unwrap()),
            "https://tt.despacho.mx/revision"
        );
        assert_eq!(
            day_url(&web_base("http://localhost:5173").unwrap()),
            "http://localhost:5173/revision"
        );
    }

    #[test]
    fn ver_mi_dia_con_sesion_lleva_el_codigo_en_el_fragmento() {
        assert_eq!(
            access_url(&web_base("https://tt.despacho.mx/").unwrap(), "abc-_1"),
            "https://tt.despacho.mx/acceso#code=abc-_1"
        );
    }

    #[test]
    fn una_direccion_que_no_es_web_no_se_abre() {
        assert!(web_base(r"C:\Windows\System32\calc.exe").is_err());
        assert!(web_base("file:///C:/").is_err());
    }
}
