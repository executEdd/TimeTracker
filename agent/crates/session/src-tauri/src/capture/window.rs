//! Proceso y título de la ventana activa.

use windows::Win32::Foundation::{CloseHandle, HWND};
use windows::Win32::System::Threading::{
    OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId,
};
use windows::core::PWSTR;

/// La ventana en primer plano. `hwnd` queda para las capturas que lo necesitan (URL del navegador).
pub(crate) struct Foreground {
    pub hwnd: HWND,
    pub pid: u32,
    pub process_name: String,
    pub title: String,
    /// Tipo interno de la ventana (`Shell_TrayWnd`…): no cambia con el idioma de Windows.
    pub class: String,
}

/// Lee la ventana en primer plano. `None` si no hay ninguna o no se pudo leer su proceso.
pub(crate) fn foreground() -> Option<Foreground> {
    // SAFETY: sin argumentos; devuelve un HWND nulo si no hay ventana activa.
    let hwnd = unsafe { GetForegroundWindow() };
    if hwnd.0.is_null() {
        return None;
    }

    let mut pid = 0u32;
    // SAFETY: `pid` vive durante la llamada.
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid as *mut u32)) };
    if pid == 0 {
        return None;
    }

    Some(Foreground {
        hwnd,
        pid,
        process_name: process_name(pid)?,
        title: window_title(hwnd),
        class: class_name(hwnd),
    })
}

fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    // SAFETY: el búfer vive durante la llamada; si la ventana ya se cerró, devuelve 0.
    let len = unsafe { GetClassNameW(hwnd, &mut buf) };
    String::from_utf16_lossy(&buf[..len.max(0) as usize])
}

fn window_title(hwnd: HWND) -> String {
    // SAFETY: `hwnd` viene de GetForegroundWindow; si ya se cerró, devuelve 0.
    let len = unsafe { GetWindowTextLengthW(hwnd) };
    if len <= 0 {
        return String::new();
    }
    let mut buf = vec![0u16; len as usize + 1];
    // SAFETY: el búfer tiene espacio para el título y el nulo final.
    let copied = unsafe { GetWindowTextW(hwnd, &mut buf) };
    String::from_utf16_lossy(&buf[..copied.max(0) as usize])
}

/// Nombre del ejecutable (`EXCEL.EXE`), sin la ruta.
fn process_name(pid: u32) -> Option<String> {
    // Basta con el acceso limitado: alcanza para procesos del mismo usuario sin ser administrador.
    // SAFETY: llamada sin punteros; el handle se cierra abajo.
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) }.ok()?;

    let mut buf = [0u16; 1024];
    let mut size = buf.len() as u32;
    // SAFETY: `buf` y `size` describen el mismo búfer y viven durante la llamada.
    let result = unsafe {
        QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
    };
    // SAFETY: `handle` es válido y no se vuelve a usar.
    let _ = unsafe { CloseHandle(handle) };
    result.ok()?;

    let path = String::from_utf16_lossy(&buf[..size as usize]);
    path.rsplit(['\\', '/']).next().map(str::to_owned)
}
