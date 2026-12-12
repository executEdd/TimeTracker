//! Ícono en la bandeja y mini panel (ventana `tray`).
//!
//! Clic izquierdo en el ícono: abre el panel junto al reloj (solo Windows; en Linux el clic
//! no llega y se usa "Abrir" del menú). Clic derecho: Abrir, Pausar, Cerrar sesión, Salir.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use specta::Type;
#[cfg(windows)]
use tauri::WindowEvent;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Manager, PhysicalPosition, Rect, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_specta::Event;

use crate::updater;

const PANEL_LABEL: &str = "tray";
const PANEL_WIDTH: f64 = 320.0;
const PANEL_HEIGHT: f64 = 440.0;
/// Separación entre el panel y el borde de la pantalla o el ícono, en píxeles lógicos.
const MARGIN: f64 = 12.0;
/// Justo después de mostrar el panel, WebView2 puede quitarle el foco un instante. Una pérdida
/// de foco dentro de este margen no es del usuario y no oculta el panel.
#[cfg_attr(not(windows), allow(dead_code))]
const FOCUS_GRACE: Duration = Duration::from_millis(500);

/// Cuándo se mostró el panel por última vez (para `FOCUS_GRACE`).
static SHOWN_AT: Mutex<Option<Instant>> = Mutex::new(None);

/// Si la captura está en pausa. La respetan el ciclo principal (D2.3) y la UI.
/// Al abrir el agente empieza en pausa: el usuario enciende el registro.
pub struct PauseState {
    paused: AtomicBool,
    /// "Pausar"/"Reanudar" del menú del ícono, para que siga al estado aunque se pause desde el
    /// panel o con un botón rápido.
    menu_item: OnceLock<MenuItem<tauri::Wry>>,
}

impl PauseState {
    pub fn get(&self) -> bool {
        self.paused.load(Ordering::Relaxed)
    }
}

/// Texto del menú para el estado `paused`.
fn pause_label(paused: bool) -> &'static str {
    if paused { "Reanudar" } else { "Pausar" }
}

/// Avisa a las ventanas que la captura se pausó o se reanudó.
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct PauseChanged {
    pub paused: bool,
}

/// Pausa o reanuda la captura y avisa a la UI.
pub fn set_paused(app: &AppHandle, paused: bool) {
    let state = app.state::<PauseState>();
    state.paused.store(paused, Ordering::Relaxed);
    if let Some(item) = state.menu_item.get()
        && let Err(e) = item.set_text(pause_label(paused))
    {
        tracing::warn!("no se pudo cambiar el texto del menú: {e}");
    }
    if let Err(e) = (PauseChanged { paused }).emit(app) {
        tracing::warn!("no se pudo avisar la pausa a la UI: {e}");
    }
}

/// Crea el ícono de la bandeja con su menú.
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    // Salvo si se reinició para actualizarse mientras registraba: sigue como estaba.
    let paused = !updater::take_resume(app);
    app.manage(PauseState {
        paused: AtomicBool::new(paused),
        menu_item: OnceLock::new(),
    });

    let open = MenuItem::with_id(app, "open", "Abrir", true, None::<&str>)?;
    let dashboard = MenuItem::with_id(app, "dashboard", "Dashboard", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", pause_label(paused), true, None::<&str>)?;
    let _ = app.state::<PauseState>().menu_item.set(pause.clone());
    let logout = MenuItem::with_id(app, "logout", "Cerrar sesión", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &dashboard, &pause, &logout, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("TimeTracker")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show_panel(app, None),
            "dashboard" => crate::dashboard::open(app),
            "pause" => {
                let paused = !app.state::<PauseState>().get();
                set_paused(app, paused);
            }
            "logout" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    // Sin conexión la sesión sigue: se abre el panel, que muestra que no hay red.
                    if let Err(e) = crate::auth::logout(&app).await {
                        tracing::warn!("{e}");
                        show_panel(&app, None);
                    }
                });
            }
            // Igual que "Cerrar TimeTracker" del panel: envía lo pendiente y cierra la sesión.
            "quit" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move { crate::shutdown(&app).await });
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                show_panel(tray.app_handle(), Some(rect));
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    // El panel se crea oculto desde el arranque, para que su página ya esté cargada en el primer
    // clic. Si se creara en ese momento, se vería un recuadro blanco y se cerraría solo.
    if let Err(e) = build_panel(app) {
        tracing::warn!("no se pudo preparar el panel; se creará al abrirlo: {e}");
    }
    Ok(())
}

/// Muestra el mini panel, creándolo la primera vez. Con `rect` (el ícono) se pone encima de
/// él; sin él, en la esquina inferior derecha del monitor.
pub fn show_panel(app: &AppHandle, rect: Option<Rect>) {
    if let Err(e) = try_show_panel(app, rect) {
        tracing::error!("no se pudo mostrar el panel: {e}");
    }
}

fn try_show_panel(app: &AppHandle, rect: Option<Rect>) -> tauri::Result<()> {
    let window = match app.get_webview_window(PANEL_LABEL) {
        Some(window) => window,
        None => build_panel(app)?,
    };
    if let Some(position) = panel_position(&window, rect)? {
        window.set_position(position)?;
    }
    *SHOWN_AT.lock().unwrap_or_else(|p| p.into_inner()) = Some(Instant::now());
    window.show()?;
    window.set_focus()?;
    Ok(())
}

/// Si el panel se acaba de mostrar (dentro de `FOCUS_GRACE`).
#[cfg_attr(not(windows), allow(dead_code))]
fn just_shown() -> bool {
    SHOWN_AT
        .lock()
        .unwrap_or_else(|p| p.into_inner())
        .is_some_and(|at| at.elapsed() < FOCUS_GRACE)
}

fn build_panel(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let builder = WebviewWindowBuilder::new(app, PANEL_LABEL, WebviewUrl::App("index.html".into()))
        .title("TimeTracker")
        .inner_size(PANEL_WIDTH, PANEL_HEIGHT)
        .resizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible(false);
    // Fondo transparente para las esquinas redondeadas del recuadro, como los de la bandeja de
    // Windows. En Linux WebKitGTK lo pinta negro, así que ahí se queda el rectángulo normal.
    #[cfg(windows)]
    let builder = builder.transparent(true);
    let window = builder.build()?;

    // Como el panel de la bandeja de Windows: se oculta (no se cierra) al perder el foco.
    // Solo en Windows: en Linux (Wayland) el foco no llega y el panel se ocultaría al instante.
    #[cfg(windows)]
    let panel = window.clone();
    #[cfg(windows)]
    window.on_window_event(move |event| {
        if let WindowEvent::Focused(false) = event
            && !just_shown()
        {
            let _ = panel.hide();
        }
    });
    Ok(window)
}

/// Posición del panel en píxeles físicos, dentro del área útil del monitor.
fn panel_position(
    window: &WebviewWindow,
    rect: Option<Rect>,
) -> tauri::Result<Option<PhysicalPosition<i32>>> {
    let Some(monitor) = window.current_monitor()?.or(window.primary_monitor()?) else {
        return Ok(None);
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let (width, height) = (PANEL_WIDTH * scale, PANEL_HEIGHT * scale);
    let margin = MARGIN * scale;

    let left = f64::from(area.position.x);
    let top = f64::from(area.position.y);
    let right = left + f64::from(area.size.width);
    let bottom = top + f64::from(area.size.height);

    let (x, y) = match rect {
        Some(rect) => {
            let icon = rect.position.to_physical::<f64>(scale);
            let size = rect.size.to_physical::<f64>(scale);
            // Centrado sobre el ícono; si la barra está arriba, debajo de él.
            let x = icon.x + size.width / 2.0 - width / 2.0;
            let above = icon.y - height - margin;
            let y = if above >= top {
                above
            } else {
                icon.y + size.height + margin
            };
            (x, y)
        }
        None => (right - width - margin, bottom - height - margin),
    };

    let x = x.clamp(left + margin, (right - width - margin).max(left));
    let y = y.clamp(top + margin, (bottom - height - margin).max(top));
    Ok(Some(PhysicalPosition::new(x as i32, y as i32)))
}
