//! Aviso de inactividad (ventana `idle`): una tarjeta abajo a la derecha, sobre la barra de
//! tareas, con el personaje en alerta y "¿Sigues ahí?". Aparece al detectar inactividad y se
//! cierra sola cuando el usuario vuelve. Cerrar (y no ocultar) la ventana hace que la UI vuelva
//! a montarse y a deslizarse desde el borde la próxima vez.
//!
//! Pendiente (D2.6): preguntar al volver qué hacer con el tiempo inactivo.

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "idle";
const WIDTH: f64 = 340.0;
const HEIGHT: f64 = 104.0;
/// Separación con el borde de la pantalla y la barra de tareas, en píxeles lógicos.
const MARGIN: f64 = 16.0;

/// Muestra el aviso. Si ya está abierto, no hace nada.
pub fn show(app: &AppHandle) {
    let handle = app.clone();
    // Las ventanas se crean en el hilo principal; esto se llama desde el hilo de captura.
    let result = app.run_on_main_thread(move || {
        if handle.get_webview_window(LABEL).is_some() {
            return;
        }
        if let Err(e) = build(&handle) {
            tracing::error!("no se pudo mostrar el aviso de inactividad: {e}");
        }
    });
    if let Err(e) = result {
        tracing::error!("no se pudo mostrar el aviso de inactividad: {e}");
    }
}

/// Cierra el aviso si está abierto.
pub fn close(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window(LABEL) {
            let _ = window.close();
        }
    });
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html".into()))
        .title("TimeTracker")
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .always_on_top(true)
        // No le quita el foco a lo que el usuario tenga abierto.
        .focused(false)
        .visible(false);
    // Fondo transparente: solo se ve la tarjeta redondeada (en Linux WebKitGTK lo pinta negro).
    #[cfg(windows)]
    let builder = builder.transparent(true);
    let window = builder.build()?;

    if let Some(monitor) = window.primary_monitor()? {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let x = f64::from(area.position.x) + f64::from(area.size.width) - (WIDTH + MARGIN) * scale;
        let y =
            f64::from(area.position.y) + f64::from(area.size.height) - (HEIGHT + MARGIN) * scale;
        window.set_position(PhysicalPosition::new(x as i32, y as i32))?;
    }
    window.show()?;
    Ok(())
}
