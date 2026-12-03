//! Comandos Tauri que llama la UI. Sus tipos de TypeScript los genera tauri-specta en
//! `ui/src/bindings.ts`, que va en el repo: se regenera con `pnpm dev:agent` o `cargo test`,
//! y la CI falla si quedó desactualizado.

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![])
}

/// Escribe los tipos de TypeScript de los comandos en `ui/src/bindings.ts`.
pub fn export_bindings(builder: &tauri_specta::Builder<tauri::Wry>) {
    builder
        .export(
            specta_typescript::Typescript::default(),
            concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/bindings.ts"),
        )
        .expect("no se pudieron exportar los tipos de TypeScript");
}

#[cfg(test)]
mod tests {
    #[test]
    fn exporta_los_tipos_de_typescript() {
        super::export_bindings(&super::builder());
    }
}
