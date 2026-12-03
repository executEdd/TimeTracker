-- Base local cifrada (SQLCipher). Cola de eventos pendientes de enviar al backend.
CREATE TABLE IF NOT EXISTS pending_events (
    event_id    TEXT PRIMARY KEY,           -- UUID; el backend deduplica con él
    payload     TEXT NOT NULL,              -- JSON según shared/events.schema.json
    created_at  TEXT NOT NULL,              -- UTC, RFC 3339
    attempts    INTEGER NOT NULL DEFAULT 0,
    next_try_at TEXT                        -- UTC; NULL = enviar ya
);
