# Arquitectura

## Componentes

| Componente | Dónde corre | Qué hace |
|---|---|---|
| `agent/crates/session` | Una instancia por sesión de usuario (Tauri), abierta por una tarea programada "Al iniciar sesión" | Captura la ventana activa, la ruta del archivo y la URL. Junta las muestras en eventos con inicio y fin, los guarda cifrados y los sincroniza. Muestra el ícono, el aviso de inactividad y las actividades externas. |
| `backend` | NestJS + Prisma sobre PostgreSQL (Supabase) | Recibe los eventos, los clasifica por cliente y actividad, los consolida en bloques y produce los reportes. |
| `frontend` | Navegador (React) | Revisión diaria, catálogo, usuarios y tarifas, reportes y ajustes; Conti (IA) y la vinculación con Telegram. |
| `shared` | — | Contrato del evento (`events.schema.json`) y de la API (`api.openapi.yaml`). |

## Flujo de un evento

1. **Captura** (`capture/`): cada 2 s, proceso y título de la ventana activa, ruta del archivo (el nombre del título buscado en las carpetas de clientes y en los Recientes de Windows) y URL de la pestaña (UI Automation).
2. **Tramos** (`spans.rs`): las muestras iguales seguidas se juntan en un evento con inicio y fin en UTC; un tramo largo se guarda cada 5 min.
3. **Inactividad** (`idle/`): tras 5 min sin entrada (configurable de 3 a 10), o con bloqueo o desconexión, el agente pregunta si descartar, mantener o reasignar ese tiempo.
4. **Cola local** (`storage/`): SQLite normal; el payload de cada evento se cifra con DPAPI de usuario.
5. **Sincronización** (`sync/`): lotes por HTTPS a `POST /ingest/events`, con reintentos 1 s → 5 s → 30 s → 5 min. El backend deduplica por `event_id`.
6. **Clasificación** (`classification/rules`): por ruta de carpeta, encabezado del software, alias y cercanía temporal.
7. **Consolidación** (`consolidation/`): un bloque por `[Usuario + Fecha + Cliente + Actividad]`.
8. **Revisión** (`blocks/`): el usuario confirma, reasigna, fusiona, divide o descarta bloques; marca reprocesos.
9. **Salida** (`reports/`): rentabilidad (solo ADMIN y SUPERUSER, decisión 012), horas, actividad top, tiempo no registrado y reprocesos. El envío a la plataforma del despacho (`platform-adapter/`) quedó fuera del alcance.

Aparte del flujo: la IA de la web (`ai/`, decisión 010) solo sugiere, y el bot de Telegram (`telegram/`, decisión 011) registra actividades fuera de la computadora como eventos `manual`.
