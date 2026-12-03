# Arquitectura

## Componentes

| Componente | Dónde corre | Qué hace |
|---|---|---|
| `agent/crates/service` | Servidor Windows, como SYSTEM en la sesión 0 | Detecta logon, bloqueo, desconexión y logoff (WTS). Lanza un agente por cada sesión RDP y lo relanza si se cierra. |
| `agent/crates/session` | Una instancia por usuario conectado (Tauri) | Captura la ventana activa, la ruta del archivo y la URL. Junta las muestras en eventos con inicio y fin, los guarda cifrados y los sincroniza. Muestra el ícono, el aviso de inactividad y las actividades externas. |
| `backend` | NestJS + Prisma sobre PostgreSQL (Supabase) | Recibe los eventos, los clasifica por cliente y actividad, los consolida en bloques y produce los reportes. |
| `frontend` | Navegador (React) | Revisión diaria, catálogo, reglas aprendidas, reportes y ajustes. |
| `shared` | — | Contrato del evento (`events.schema.json`) y de la API (`api.openapi.yaml`). |

## Flujo de un evento

1. **Captura** (`capture/`): cada pocos segundos, proceso y título de la ventana activa, ruta del archivo (COM de Excel + heurística) y URL de la pestaña (UI Automation).
2. **Tramos** (`spans.rs`): las muestras iguales seguidas se juntan en un evento con inicio y fin en UTC.
3. **Inactividad** (`idle/`): tras 5 min sin entrada (configurable de 3 a 10), o con bloqueo o desconexión, el agente pregunta si descartar, mantener o reasignar ese tiempo.
4. **Cola local** (`storage/`): SQLite cifrado con SQLCipher; la llave se protege con DPAPI por usuario.
5. **Sincronización** (`sync/`): lotes por HTTPS a `POST /ingest/events`, con reintentos 1 s → 5 s → 30 s → 5 min. El backend deduplica por `event_id`.
6. **Clasificación** (`classification/rules`): por ruta de carpeta, encabezado del software, alias y cercanía temporal.
7. **Consolidación** (`consolidation/`): un bloque por `[Usuario + Fecha + Cliente + Actividad]`.
8. **Revisión** (`reconciliation/`): el usuario confirma, reasigna, fusiona, divide o descarta bloques; marca reprocesos.
9. **Salida**: reportes y envío a la plataforma del cliente (`platform-adapter/`).
