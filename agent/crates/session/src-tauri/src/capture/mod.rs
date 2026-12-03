//! Captura de la actividad en primer plano: solo metadatos (proceso, título, ruta y URL).
//! Nunca capturas de pantalla, teclas ni contenido de las ventanas.

mod browser;
mod file_path;
#[cfg(windows)]
mod window;

use timetracker_common::event::WindowInfo;

/// La ventana activa ahora. `None` si no hay ventana, si no se pudo leer, si su título está
/// vacío o si es del propio agente.
pub fn sample() -> Option<WindowInfo> {
    #[cfg(windows)]
    {
        let fg = window::foreground()?;
        if fg.pid == std::process::id() || fg.title.trim().is_empty() {
            return None;
        }
        Some(WindowInfo {
            process_name: fg.process_name,
            window_title: Some(fg.title),
            file_path: None,
            url: None,
            tab_title: None,
        })
    }

    // Las pruebas de la CI corren en Linux: ahí no hay ventanas que leer.
    #[cfg(not(windows))]
    {
        None
    }
}
