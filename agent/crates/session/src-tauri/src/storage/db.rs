//! SQLite y migraciones (ver schema.sql).

use std::path::Path;
use std::time::Duration;

use rusqlite::Connection;

use super::StorageError;

const SCHEMA: &str = include_str!("schema.sql");

/// Abre (o crea) la base en `path` y aplica el esquema.
///
/// Con WAL y una espera ante bloqueos, la sincronización (D2.5) puede abrir su propia
/// conexión al mismo archivo mientras el ciclo de captura encola.
pub fn open(path: &Path) -> Result<Connection, StorageError> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.execute_batch(SCHEMA)?;
    Ok(conn)
}

/// Base en memoria con el mismo esquema, para las pruebas.
#[cfg(test)]
pub fn open_in_memory() -> Result<Connection, StorageError> {
    let conn = Connection::open_in_memory()?;
    conn.execute_batch(SCHEMA)?;
    Ok(conn)
}
