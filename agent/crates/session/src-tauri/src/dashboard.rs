//! Ventana "Dashboard": la web del despacho (el build de `frontend/`, dentro del agente) con la
//! sesión del agente, sin pedir la contraseña otra vez.
//!
//! - La URL del backend sale de `config.json`: la página la recibe al cargar y la CSP solo deja
//!   llamar a ese servidor.
//! - El token se entrega por comando únicamente a esta ventana; la página lo guarda en memoria.
//! - La ventana no navega fuera de la app: los enlaces externos se abren en el navegador.

use std::borrow::Cow;

use tauri::http::{HeaderValue, Response, header};
use tauri::webview::{Color, NewWindowResponse};
use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

use crate::auth::Auth;

/// Con este argumento el agente arranca solo con el ícono de la bandeja: al iniciar sesión en
/// Windows (`packaging/windows/instalador.nsh`) y después de actualizarse. Sin él, como en el acceso
/// del menú Inicio, abre el dashboard.
pub const BACKGROUND_ARG: &str = "--background";
const LABEL: &str = "dashboard";

pub fn requested(args: impl IntoIterator<Item = String>) -> bool {
    args.into_iter().all(|arg| arg != BACKGROUND_ARG)
}

pub fn is_dashboard(window: &WebviewWindow) -> bool {
    window.label() == LABEL
}

pub fn is_open(app: &AppHandle) -> bool {
    app.get_webview_window(LABEL)
        .is_some_and(|window| window.is_visible().unwrap_or(false))
}

/// Muestra la ventana, creándola la primera vez.
pub fn open(app: &AppHandle) {
    let app = app.clone();
    // Fuera del manejador de eventos: en Windows, crear ahí una ventana con WebView2 la bloquea.
    tauri::async_runtime::spawn(async move {
        if let Err(e) = try_open(&app) {
            tracing::error!("no se pudo abrir el dashboard: {e}");
        }
    });
}

fn try_open(app: &AppHandle) -> tauri::Result<()> {
    let window = match app.get_webview_window(LABEL) {
        Some(window) => {
            // Estaba cerrada (oculta): se recarga para no mostrar datos viejos.
            if !window.is_visible()? {
                window.reload()?;
            }
            window
        }
        None => build(app)?,
    };
    window.unminimize()?;
    window.show()?;
    window.set_focus()
}

fn build(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let api = app
        .state::<Auth>()
        .api_base_url()
        .trim_end_matches('/')
        .to_owned();
    let api_origin = origin(&api);
    if api_origin.is_none() {
        tracing::error!("api_base_url no es una dirección web: {api}");
    }

    let window =
        WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("dashboard/index.html".into()))
            .title("TimeTracker")
            .inner_size(1280.0, 800.0)
            .min_inner_size(1024.0, 640.0)
            .center()
            // El mismo fondo de la web (`--color-page`), para que no parpadee en blanco al abrir.
            .background_color(Color(0x12, 0x12, 0x14, 0xff))
            .initialization_script(init_script(&api))
            .on_web_resource_request(move |_, response| {
                if let Some(origin) = &api_origin {
                    allow_api(response, origin);
                }
            })
            .on_navigation(|url| {
                let inside = is_app_url(url);
                if !inside {
                    open_external(url);
                }
                inside
            })
            .on_new_window(|url, _| {
                open_external(&url);
                NewWindowResponse::Deny
            })
            .build()?;

    // La X la oculta, no la destruye: pedir abrirla mientras se destruye se perdería.
    let dashboard = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = dashboard.hide();
        }
    });
    Ok(window)
}

/// Lo que la página necesita antes de arrancar; su presencia le dice que corre dentro del agente.
fn init_script(api_base_url: &str) -> String {
    let config = serde_json::json!({ "apiBaseUrl": api_base_url });
    format!("window.__TIMETRACKER_DESKTOP__ = {config};")
}

/// `https://servidor:puerto` de una dirección web; `None` si no es `http(s)`.
fn origin(url: &str) -> Option<String> {
    let url = Url::parse(url).ok()?;
    matches!(url.scheme(), "http" | "https").then(|| url.origin().ascii_serialization())
}

/// Agrega el backend a `connect-src` de la CSP de `tauri.conf.json`, que es fija y no lo conoce.
fn allow_api(response: &mut Response<Cow<'static, [u8]>>, api_origin: &str) {
    let Some(csp) = response
        .headers()
        .get(header::CONTENT_SECURITY_POLICY)
        .and_then(|value| value.to_str().ok())
    else {
        return;
    };
    let csp = csp.replacen("connect-src ", &format!("connect-src {api_origin} "), 1);
    if let Ok(value) = HeaderValue::from_str(&csp) {
        response
            .headers_mut()
            .insert(header::CONTENT_SECURITY_POLICY, value);
    }
}

/// Páginas de la propia app: las empaquetadas o, en desarrollo, las del servidor de Vite.
fn is_app_url(url: &Url) -> bool {
    match url.host_str() {
        Some("tauri.localhost") => true,
        Some("localhost") => {
            url.scheme() == "tauri" || (tauri::is_dev() && url.port() == Some(1420))
        }
        _ => false,
    }
}

/// Solo `http(s)`: un enlace no debe abrir un archivo ni un programa.
pub fn open_external(url: &Url) {
    if !matches!(url.scheme(), "http" | "https") {
        tracing::warn!("no se abre un enlace {}:", url.scheme());
        return;
    }
    if let Err(e) = open_in_browser(url.as_str()) {
        tracing::error!("no se pudo abrir el navegador: {e}");
    }
}

/// Con `ShellExecuteW` y no con `explorer.exe`, que abre Documentos si la dirección lleva `?a=1`.
#[cfg(windows)]
fn open_in_browser(url: &str) -> std::io::Result<()> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, PCWSTR, w};

    // SAFETY: las cadenas terminan en nulo y viven hasta que la llamada regresa.
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    // Por compatibilidad devuelve un número: más de 32 es éxito.
    if result.0 as usize > 32 {
        Ok(())
    } else {
        Err(std::io::Error::last_os_error())
    }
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
mod tests {
    use super::*;

    fn with_csp(csp: &'static str) -> Response<Cow<'static, [u8]>> {
        Response::builder()
            .header(header::CONTENT_SECURITY_POLICY, csp)
            .body(Cow::Borrowed(&[][..]))
            .unwrap()
    }

    #[test]
    fn abre_el_dashboard_salvo_en_segundo_plano() {
        let args = |list: &[&str]| list.iter().map(|a| a.to_string()).collect::<Vec<_>>();
        assert!(requested(args(&["timetracker-session.exe"])));
        assert!(!requested(args(&[
            "timetracker-session.exe",
            "--background"
        ])));
    }

    #[test]
    fn la_csp_deja_llamar_solo_al_backend_configurado() {
        let mut response = with_csp("default-src 'self'; connect-src ipc: http://ipc.localhost");
        allow_api(
            &mut response,
            &origin("https://api.despacho.mx/v1").unwrap(),
        );
        assert_eq!(
            response.headers()[header::CONTENT_SECURITY_POLICY],
            "default-src 'self'; connect-src https://api.despacho.mx ipc: http://ipc.localhost"
        );
    }

    #[test]
    fn una_direccion_que_no_es_web_no_entra_en_la_csp() {
        assert_eq!(
            origin("http://localhost:3000").as_deref(),
            Some("http://localhost:3000")
        );
        assert_eq!(origin("file:///C:/"), None);
        assert_eq!(origin("no es una url"), None);
    }

    #[test]
    fn la_pagina_recibe_la_url_del_backend_como_json() {
        assert_eq!(
            init_script("https://api.despacho.mx"),
            r#"window.__TIMETRACKER_DESKTOP__ = {"apiBaseUrl":"https://api.despacho.mx"};"#
        );
    }

    #[test]
    fn los_sitios_externos_no_se_abren_dentro_del_agente() {
        let inside = |url: &str| is_app_url(&Url::parse(url).unwrap());
        assert!(inside(
            "http://tauri.localhost/dashboard/index.html#/revision"
        ));
        assert!(inside("tauri://localhost/dashboard/index.html"));
        assert!(!inside("https://sat.gob.mx/"));
        assert!(!inside("https://tauri.localhost.ejemplo.com/"));
        assert!(!inside("http://localhost:3000/docs"));
    }
}
