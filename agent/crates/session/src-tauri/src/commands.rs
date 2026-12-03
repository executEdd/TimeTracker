//! Comandos Tauri que llama la UI. Sus tipos de TypeScript los genera tauri-specta.

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![])
}
