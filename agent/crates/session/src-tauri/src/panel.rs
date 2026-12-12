//! Datos reales del panel (D2.8):
//! - "Ahora": `POST /classification/preview` con la ventana activa → cliente y proceso detectados.
//! - "Hoy": `GET /agent/summary` → total del día y bloques sin clasificar.
//! - Carpetas de los clientes (`GET /catalog/clients`) para la captura de rutas, cada 10 min. La
//!   última lista queda cifrada en `folders.bin`: sin ella, al arrancar sin conexión los eventos se
//!   guardarían sin ruta y ya no se podría saber de qué cliente eran.

use std::path::{Path, PathBuf};
use std::time::Duration;
use std::{fs, io};

use reqwest::StatusCode;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use timetracker_session_core::capture;
use timetracker_session_core::storage::{protect, unprotect};

use crate::activity::CurrentActivity;
use crate::auth::{self, Auth, FirmSettings};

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

/// Sin sesión, cada cuánto se revisa si ya se inició (para leer los Ajustes justo después).
const WAIT_FOR_LOGIN: Duration = Duration::from_secs(30);
/// Si algo faltó (sin conexión con el backend, o `Z:` todavía sin conectar al iniciar sesión),
/// cada cuánto se reintenta en lugar de esperar los 10 min.
const RETRY_SOON: Duration = Duration::from_secs(30);

/// Cada 10 min, con sesión: lee los Ajustes del despacho (horario de captura y umbral de
/// inactividad, spec §5.1) y pasa las carpetas de todos los clientes a la captura de rutas. Sin las carpetas, `file_path` sale
/// vacío salvo en archivos abiertos en el navegador. Si algo faltó, reintenta a los 30 s.
pub fn start_folder_refresh(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let cache = app
            .path()
            .local_data_dir()
            .map(|dir| dir.join("TimeTracker").join("folders.bin"))
            .inspect_err(|e| tracing::error!("no se encontró la carpeta de datos: {e}"))
            .ok();
        if let Some(roots) = cache.as_deref().and_then(read_folders) {
            index_folders(roots).await;
        }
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
                        app.state::<Auth>().set_settings(settings);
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
                    if let Some(Err(e)) = cache.as_deref().map(|path| write_folders(path, &roots)) {
                        tracing::error!("no se pudieron guardar las carpetas de clientes: {e}");
                    }
                    let indexed = index_folders(roots).await;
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

/// Indexa las carpetas y devuelve cuántas entradas leyó. En una unidad de red puede tardar: va
/// fuera del hilo de la app.
async fn index_folders(roots: Vec<PathBuf>) -> usize {
    let indexed = tauri::async_runtime::spawn_blocking(move || capture::set_client_folders(&roots))
        .await
        .unwrap_or(0);
    tracing::info!("carpetas de clientes indexadas: {indexed} entradas");
    indexed
}

/// Las carpetas de la última vez que hubo conexión, si se pueden leer.
fn read_folders(path: &Path) -> Option<Vec<PathBuf>> {
    let plain = unprotect(&fs::read(path).ok()?).ok()?;
    serde_json::from_slice(&plain).ok()
}

fn write_folders(path: &Path, roots: &[PathBuf]) -> io::Result<()> {
    let plain = serde_json::to_vec(roots).map_err(io::Error::other)?;
    fs::write(path, protect(&plain).map_err(io::Error::other)?)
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

    #[test]
    fn las_carpetas_de_clientes_quedan_para_cuando_no_haya_conexion() {
        let path = std::env::temp_dir().join(format!("folders-{}.bin", uuid::Uuid::new_v4()));
        assert_eq!(read_folders(&path), None);

        let roots = vec![PathBuf::from(r"Z:\Clientes\BS_ECOLOGICO")];
        write_folders(&path, &roots).unwrap();
        assert_eq!(read_folders(&path), Some(roots));

        fs::write(&path, b"basura").unwrap();
        assert_eq!(read_folders(&path), None);
        fs::remove_file(&path).unwrap();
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
