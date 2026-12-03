//! Parte del agente de sesión que no depende de Tauri: captura de la ventana activa,
//! tramos e inactividad. La usan `main.rs` y los ejemplos de `examples/`.

pub mod capture;
pub mod idle;
pub mod spans;
