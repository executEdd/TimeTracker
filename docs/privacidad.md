# Privacidad

Qué datos captura el agente, cuáles llegan a Supabase y con qué autorización.

> Pendiente de completar y validar antes de instalar en producción.

| Dato | Origen | ¿Se envía a Supabase? | Autorización |
|---|---|---|---|
| Ejecutable de la ventana activa | `capture/window.rs` | Sí | Por definir |
| Título de la ventana | `capture/window.rs` | Sí | Por definir |
| Ruta del archivo | `capture/file_path.rs` | Sí | Por definir |
| URL y título de la pestaña | `capture/browser.rs` | Sí | Por definir |
| Periodos de inactividad | `idle/detector.rs` | Sí | Por definir |
| Usuario de Windows | `auth.rs` | Sí (como identidad del token) | Por definir |

## Almacenamiento local

La cola local se guarda en SQLite cifrado (SQLCipher). La llave se protege con DPAPI y solo la puede abrir el mismo usuario de Windows.
