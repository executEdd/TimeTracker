//! Captura de la actividad en primer plano: solo metadatos (proceso, título, ruta y URL).
//! Nunca capturas de pantalla, teclas ni contenido de las ventanas.

mod browser;
pub mod file_path;
#[cfg(windows)]
mod window;

pub use file_path::set_client_folders;
use timetracker_common::event::WindowInfo;

/// La ventana activa ahora. `None` si no hay ventana, si no se pudo leer, si su título está
/// vacío o si es del propio agente. En navegadores incluye la URL y el título de la pestaña.
pub fn sample() -> Option<WindowInfo> {
    #[cfg(windows)]
    {
        let fg = window::foreground()?;
        if fg.pid == std::process::id() || fg.title.trim().is_empty() {
            return None;
        }
        let (url, tab_title, file_path) = if browser::is_browser(&fg.process_name) {
            let url = cached_url(fg.hwnd, &fg.title);
            // Un PDF abierto en el navegador trae su ruta en la URL (file:///…).
            let file_path = url.as_deref().and_then(file_path::from_file_url);
            (url, Some(browser::tab_title(&fg.title)), file_path)
        } else {
            let file_path = file_path::resolve(&fg.process_name, &fg.title);
            (None, None, file_path)
        };
        Some(WindowInfo {
            process_name: fg.process_name,
            window_title: Some(fg.title),
            file_path,
            url,
            tab_title,
        })
    }

    // Las pruebas de la CI corren en Linux: ahí no hay ventanas que leer.
    #[cfg(not(windows))]
    {
        None
    }
}

/// Si la ventana en primer plano es de paso: el panel del propio agente o la interfaz de
/// Windows (barra de tareas, iconos ocultos, Inicio, Alt+Tab, notificaciones). En esos casos el
/// ciclo sigue contando lo que se estaba haciendo, en lugar de cortar el tramo.
pub fn focus_is_transient() -> bool {
    #[cfg(windows)]
    {
        window::foreground().is_some_and(|fg| {
            fg.pid == std::process::id() || is_shell_ui(&fg.process_name, &fg.class)
        })
    }

    #[cfg(not(windows))]
    {
        false
    }
}

/// Tipos de ventana de la interfaz de Windows (no dependen del idioma).
const SHELL_CLASSES: [&str; 8] = [
    "Shell_TrayWnd",                       // barra de tareas
    "Shell_SecondaryTrayWnd",              // barra de tareas de otro monitor
    "NotifyIconOverflowWindow",            // iconos ocultos (Windows 10)
    "TopLevelWindowForOverflowXamlIsland", // iconos ocultos (Windows 11)
    "XamlExplorerHostIslandWindow",        // Alt+Tab y vistas de la barra (Windows 11)
    "MultitaskingViewFrame",               // Alt+Tab (Windows 10)
    "TaskListThumbnailWnd",                // miniaturas de la barra de tareas
    "ForegroundStaging",                   // transición al cambiar de ventana
];

/// Procesos de la interfaz de Windows: Inicio, búsqueda, centro de notificaciones.
const SHELL_PROCESSES: [&str; 5] = [
    "startmenuexperiencehost.exe",
    "searchhost.exe",
    "searchapp.exe",
    "shellexperiencehost.exe",
    "shellhost.exe",
];

#[cfg_attr(not(windows), allow(dead_code))]
fn is_shell_ui(process_name: &str, class: &str) -> bool {
    SHELL_CLASSES.contains(&class)
        || SHELL_PROCESSES
            .iter()
            .any(|p| p.eq_ignore_ascii_case(process_name))
}

/// Lee la URL solo cuando cambia la ventana o el título de la pestaña: consultar la barra de
/// direcciones en cada muestra (cada 2 s) sería lento.
#[cfg(windows)]
fn cached_url(hwnd: windows::Win32::Foundation::HWND, title: &str) -> Option<String> {
    use std::cell::RefCell;

    thread_local! {
        static LAST: RefCell<Option<(isize, String, Option<String>)>> = const { RefCell::new(None) };
    }

    let key = hwnd.0 as isize;
    LAST.with_borrow_mut(|last| {
        if let Some((k, t, url)) = last.as_ref()
            && *k == key
            && t == title
        {
            return url.clone();
        }
        let url = browser::read_url(hwnd);
        *last = Some((key, title.to_owned(), url.clone()));
        url
    })
}

#[cfg(test)]
mod tests {
    use super::is_shell_ui;

    #[test]
    fn la_interfaz_de_windows_es_de_paso() {
        // "Ventana de desbordamiento de la bandeja del sistema": abrir el agente desde "^".
        assert!(is_shell_ui(
            "explorer.exe",
            "TopLevelWindowForOverflowXamlIsland"
        ));
        assert!(is_shell_ui("explorer.exe", "Shell_TrayWnd"));
        assert!(is_shell_ui(
            "StartMenuExperienceHost.exe",
            "Windows.UI.Core.CoreWindow"
        ));
    }

    #[test]
    fn las_ventanas_de_trabajo_no_son_de_paso() {
        // El Explorador de archivos es trabajo (carpetas de clientes), no interfaz de Windows.
        assert!(!is_shell_ui("explorer.exe", "CabinetWClass"));
        assert!(!is_shell_ui("EXCEL.EXE", "XLMAIN"));
        assert!(!is_shell_ui("chrome.exe", "Chrome_WidgetWin_1"));
    }
}
