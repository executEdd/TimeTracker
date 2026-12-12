//! Parte del agente de sesión que no depende de Tauri: captura de la ventana activa,
//! tramos, horario, inactividad y la cola local cifrada. La usan `main.rs` y los ejemplos de `examples/`.

pub mod capture;
pub mod idle;
pub mod schedule;
pub mod spans;
pub mod storage;
