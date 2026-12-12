# Arquitectura

## Componentes

| Componente | Dónde corre | Qué hace |
|---|---|---|
| `agent/crates/session` | Una instancia por sesión de Windows (Tauri), en una laptop o en un servidor multisesión. Se abre sola al iniciar sesión | Captura la ventana activa, la ruta del archivo y la URL. Junta las muestras en eventos con inicio y fin, los guarda cifrados y los sincroniza. Muestra el ícono, el aviso de inactividad, las actividades externas y la ventana Dashboard. |
| `backend` | NestJS + Prisma sobre PostgreSQL (Supabase) | Recibe los eventos, los clasifica por cliente y actividad, los consolida en bloques y produce los reportes. |
| `frontend` | Navegador y ventana Dashboard del agente (React) | Revisión diaria, catálogo, usuarios y tarifas, reportes y ajustes; Conti (IA) y la vinculación con Telegram. |
| `shared` | — | Contrato del evento (`events.schema.json`) y de la API (`api.openapi.yaml`). |

## Flujo de un evento

1. **Captura** (`capture/`): solo si el usuario aceptó el aviso de privacidad vigente (`privacy.rs`, decisión 015) y encendió el registro, que empieza en pausa (decisión 018). Cada 2 s, proceso y título de la ventana activa, ruta del archivo (el nombre del título buscado en las carpetas de clientes y en los Recientes de Windows) y URL de la pestaña (UI Automation).
2. **Tramos** (`spans.rs`): las muestras iguales seguidas se juntan en un evento con inicio y fin en UTC; un tramo largo se guarda cada 5 min.
3. **Horario e inactividad** (`schedule.rs`, `idle/`): fuera del horario que fija el administrador en Ajustes (por omisión, lunes a viernes de 8:00 a 19:00, hora de Ciudad de México) no se lee ninguna ventana. Dentro de él, tras 5 min sin entrada (configurable de 1 a 10), o con bloqueo, desconexión o suspensión, el agente pregunta si descartar, mantener o reasignar ese tiempo. La ausencia termina al cierre del horario: la noche no cuenta.
4. **Cola local** (`storage/`): SQLite normal; el payload de cada evento se cifra con DPAPI de usuario.
5. **Sincronización** (`sync/`): lotes por HTTPS a `POST /ingest/events`, con reintentos 1 s → 5 s → 30 s → 5 min. El backend deduplica por `event_id`, y solo se saca de la cola lo que el backend confirma.
6. **Clasificación** (`classification/rules`): por ruta de carpeta, encabezado del software, alias y cercanía temporal.
7. **Consolidación** (`consolidation/`): un bloque por `[Usuario + Fecha + Cliente + Actividad]`.
8. **Revisión** (`blocks/`): el usuario confirma, reasigna, fusiona, divide o descarta bloques; marca reprocesos.
9. **Borrado** (`retention/`): una vez al día se borran los eventos de más de 90 días (configurable). Los bloques se conservan y ya no se recalculan.
10. **Salida** (`reports/`): rentabilidad (solo ADMIN y SUPERUSER, decisión 012), horas, actividad top, tiempo no registrado y reprocesos. El envío a la plataforma del despacho (`platform-adapter/`) quedó fuera del alcance.

## Sin conexión

El agente sigue registrando sin internet el tiempo que haga falta y envía todo al volver. En `%LOCALAPPDATA%\TimeTracker\` quedan, además de la cola (`agent.db`), los últimos Ajustes (`settings.json`) y las carpetas de los clientes (`folders.bin`, cifrado con DPAPI), para respetar el horario y reconocer las rutas aunque la computadora arranque sin red. En el backend, cada día de un usuario se consolida de uno en uno: un lote reenviado mientras el anterior sigue en proceso no cuenta dos veces.

## Ventana Dashboard

El agente lleva dentro el build de `frontend/` y lo abre en su propia ventana desde la bandeja ("Dashboard"), "Ver mi día" y el menú Inicio. Con `--background` (al iniciar Windows y tras actualizarse) el agente arranca solo con el ícono. Es la misma web, con estas diferencias (`agent/crates/session/src-tauri/src/dashboard.rs` y `frontend/src/desktop/`):

- **Sesión:** usa la del agente. El token se entrega por un comando que solo responde a esa ventana y React lo guarda en memoria, nunca en `localStorage`. Si el backend lo rechaza (401), el agente cierra la sesión y pide entrar en la bandeja. No hay botón "Salir", porque cerrar la sesión también detiene el envío. Sin sesión, el login se hace aquí y vale también para la bandeja (decisión 018).
- **Servidor:** la URL de la API es la de `config.json`. La CSP solo deja llamar a ese servidor y el backend acepta el origen `http://tauri.localhost`; los demás orígenes van en `CORS_ORIGINS`.
- **Navegación:** las rutas van en el `#` y los enlaces externos se abren en el navegador.
- **Cerrar** la ventana la oculta; al abrirla de nuevo se recarga.

Aparte del flujo: la IA de la web (`ai/`, decisión 010) solo sugiere, y el bot de Telegram (`telegram/`, decisión 011) registra actividades fuera de la computadora como eventos `manual`.
