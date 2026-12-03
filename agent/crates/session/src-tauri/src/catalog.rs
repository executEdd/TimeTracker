//! Clientes y procesos para los selectores del agente (reasignar tiempo inactivo; después,
//! botones rápidos y actividad manual): `GET /catalog/clients` y `GET /catalog/processes`.
//!
//! Esas rutas todavía no están en `shared/api.openapi.yaml`: se usa el formato provisional que ya
//! usa la web (`frontend/src/api/provisional.ts`). De cada uno solo se leen `id`, `name` y
//! `active`.

use std::time::Duration;

use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};

use crate::auth::{self, Auth};

const TIMEOUT: Duration = Duration::from_secs(15);

/// Un cliente o un proceso, como lo muestra un selector.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct CatalogItem {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Debug, Clone, PartialEq, Type)]
pub struct Catalog {
    pub clients: Vec<CatalogItem>,
    pub processes: Vec<CatalogItem>,
}

#[derive(Deserialize)]
struct Entry {
    id: String,
    name: String,
    #[serde(default = "active_by_default")]
    active: bool,
}

fn active_by_default() -> bool {
    true
}

#[derive(Debug, PartialEq)]
enum FetchError {
    Unauthorized,
    Failed(String),
}

/// Los clientes y procesos activos, ordenados por nombre.
pub async fn fetch(app: &AppHandle) -> Result<Catalog, String> {
    let (token, base_url) = {
        let auth = app.state::<Auth>();
        let token = auth.token().ok_or("Inicia sesión para ver los clientes")?;
        (token, auth.api_base_url().to_owned())
    };
    let http = reqwest::Client::new();
    let lists = tokio::try_join!(
        fetch_list(&http, &base_url, &token, "catalog/clients"),
        fetch_list(&http, &base_url, &token, "catalog/processes"),
    );
    match lists {
        Ok((clients, processes)) => Ok(Catalog { clients, processes }),
        Err(FetchError::Unauthorized) => {
            auth::expire(app, &token);
            Err("La sesión venció; vuelve a iniciarla".into())
        }
        Err(FetchError::Failed(reason)) => {
            tracing::warn!("no se pudo cargar el catálogo: {reason}");
            Err("No se pudo cargar la lista de clientes".into())
        }
    }
}

async fn fetch_list(
    http: &reqwest::Client,
    base_url: &str,
    token: &str,
    path: &str,
) -> Result<Vec<CatalogItem>, FetchError> {
    let url = format!("{}/{path}", base_url.trim_end_matches('/'));
    let response = http
        .get(&url)
        .bearer_auth(token)
        .timeout(TIMEOUT)
        .send()
        .await
        .map_err(|e| FetchError::Failed(format!("{url}: {e}")))?;
    match response.status() {
        status if status.is_success() => {
            let entries: Vec<Entry> = response
                .json()
                .await
                .map_err(|e| FetchError::Failed(format!("{url}: {e}")))?;
            let mut items: Vec<_> = entries
                .into_iter()
                .filter(|e| e.active)
                .map(|e| CatalogItem {
                    id: e.id,
                    name: e.name,
                })
                .collect();
            items.sort_by_key(|item| item.name.to_lowercase());
            Ok(items)
        }
        StatusCode::UNAUTHORIZED => Err(FetchError::Unauthorized),
        status => Err(FetchError::Failed(format!("{url} respondió {status}"))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_server::fake_backend;

    #[tokio::test]
    async fn lee_solo_los_activos_ordenados_por_nombre() {
        let (url, server) = fake_backend(
            "200 OK",
            r#"[
              {"id":"c3","name":"Renacido","rfc":"X","active":true,"aliases":[]},
              {"id":"c1","name":"BS Ecológico","active":true},
              {"id":"c2","name":"Cliente dado de baja","active":false},
              {"id":"c4","name":"luis Fernández"}
            ]"#,
        );
        let items = fetch_list(&reqwest::Client::new(), &url, "jwt", "catalog/clients")
            .await
            .unwrap();
        let names: Vec<_> = items.iter().map(|i| i.name.as_str()).collect();
        assert_eq!(names, ["BS Ecológico", "luis Fernández", "Renacido"]);

        let request = server.join().unwrap();
        assert!(request.starts_with("GET /catalog/clients HTTP/1.1"));
        assert!(request.contains("authorization: Bearer jwt"));
    }

    #[tokio::test]
    async fn con_401_pide_volver_a_iniciar_sesion() {
        let (url, server) = fake_backend("401 Unauthorized", "{}");
        let error = fetch_list(&reqwest::Client::new(), &url, "jwt", "catalog/processes")
            .await
            .unwrap_err();
        assert_eq!(error, FetchError::Unauthorized);
        server.join().unwrap();
    }

    #[tokio::test]
    async fn si_el_backend_aun_no_tiene_la_ruta_falla_sin_romper() {
        let (url, server) = fake_backend("404 Not Found", r#"{"statusCode":404}"#);
        let error = fetch_list(&reqwest::Client::new(), &url, "jwt", "catalog/clients")
            .await
            .unwrap_err();
        assert!(matches!(error, FetchError::Failed(_)));
        server.join().unwrap();
    }
}
