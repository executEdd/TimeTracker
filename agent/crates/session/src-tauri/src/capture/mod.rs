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

/// Si la ventana en primer plano es del propio agente (por ejemplo, su panel abierto). Así el
/// ciclo sigue contando lo que se estaba haciendo mientras se consulta el panel.
pub fn own_window_focused() -> bool {
    #[cfg(windows)]
    {
        window::foreground().is_some_and(|fg| fg.pid == std::process::id())
    }

    #[cfg(not(windows))]
    {
        false
    }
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
