//! Almacenamiento local cifrado: cola de eventos pendientes de enviar al backend.

mod db;
mod keys;
mod queue;

pub use keys::{protect, unprotect};
pub use queue::Queue;

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("base local: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("carpeta de la base local: {0}")]
    Io(#[from] std::io::Error),
    #[error("evento: {0}")]
    Json(#[from] serde_json::Error),
    #[error("cifrado DPAPI: {0}")]
    Crypto(String),
}
