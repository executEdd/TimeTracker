-- Base local (SQLite). Cola de eventos pendientes de enviar al backend.
CREATE TABLE IF NOT EXISTS pending_events (
    event_id    TEXT PRIMARY KEY,           -- UUID; el backend deduplica con él
    payload     BLOB NOT NULL,              -- JSON (shared/events.schema.json) cifrado con DPAPI de usuario
    created_at  TEXT NOT NULL,              -- UTC, RFC 3339
    attempts    INTEGER NOT NULL DEFAULT 0,
    next_try_at TEXT                        -- UTC; NULL = enviar ya
);
