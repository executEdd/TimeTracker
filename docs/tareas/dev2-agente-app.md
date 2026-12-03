# Dev 2 · Agente: app, datos y sincronización (Rust + React)

**Tu misión:** la parte del agente que el contador ve y la que no pierde datos: el ícono en la bandeja, el mini panel, los botones rápidos, el aviso de inactividad, el login, la cola local cifrada y el envío al backend.

**Tus archivos:** `agent/crates/session/src-tauri/src/` (`main.rs`, `commands.rs`, `auth.rs`, `external.rs`, `idle/prompt.rs`, `storage/`, `sync/`), `agent/crates/session/ui/`.
**Recibes de Dev 1:** `sample()`, `SpanBuilder`, `IdleState` (interfaz en `README.md`). Mientras tanto, usa un `sample()` falso.
**Usas del backend (Dev 3):** `POST /auth/login`, `POST /ingest/events`, `POST /classification/preview`, `GET /agent/summary`, `GET /catalog/clients`, `GET /catalog/processes`, `POST /blocks`.

## Lo que ya existe (no lo rehagas)

- `tauri.conf.json` arranca **sin ventanas** (`"windows": []`), con CSP estricta.
- `ui/src/App.tsx` elige la vista según la **etiqueta de la ventana**: `tray` → `TrayMenu`, `idle` → `IdlePrompt`, `external` → `ExternalActivity`, `manual` → `ManualActivity` (en `ui/src/components/`, hoy vacíos). Tú creas cada ventana en tiempo de ejecución con esa etiqueta.
- Comandos Tauri: se registran en `commands.rs` con tauri-specta; `ui/src/bindings.ts` se regenera con `pnpm dev:agent` o `cargo test` y **va en el repo**. No lo edites a mano.
- `storage/schema.sql` ya define `pending_events` con `payload BLOB` (decisión 006).
- **Animaciones del agente:** `ui/src/aura/aura-cristal.js` es el personaje animado `<aura-cristal>` (componente web sin dependencias; abre `ui/src/aura/demo.html` en el navegador para ver todos sus estados y opciones). Cárgalo una vez con `import './aura/aura-cristal.js'` en `ui/src/main.tsx` y úsalo en las ventanas: `<aura-cristal state="idle" size="48px" no-shadow>`. Estados sugeridos:

  | Momento del agente | Estado | Tarea |
  |---|---|---|
  | Grabando normal | `idle` con `follow` (los ojos siguen el cursor) | D2.1 |
  | Al abrir el panel (salvo en pausa) o al iniciar sesión | `play('hello', 2500)` | D2.1 · D2.4 |
  | Cambia la actividad detectada ("Ahora" con otro cliente) | `play('talk', 1500)`: te lo cuenta | D2.8 |
  | Mouse sobre los botones rápidos; selector de cliente, login o actividad manual abiertos | `listen` | D2.1 · D2.4 · D2.7 · D2.9 |
  | Esperando `classification/preview`, sincronizando o iniciando sesión | `think` | D2.4 · D2.5 · D2.8 |
  | Reanudar, actividad guardada, sincronización exitosa | `play('happy', 2000)` | D2.1 · D2.5 · D2.7 · D2.9 |
  | Aviso de inactividad; sin conexión con muchos pendientes; sesión vencida (401) | `alert` | D2.5 · D2.6 |
  | En pausa, o inactivo o con la sesión bloqueada | `sleep` | D2.1 · D2.3 |

  Entre estados, `aura-cristal.js` elige el movimiento: **despertar** al salir de `sleep` (se estira y abre los ojos de a poco), **dormirse** al entrar (los ojos caen despacio), **sobresalto** al entrar en `alert` y **calmarse** al salir, **agacharse** antes de `happy`, **levantar la mirada** antes de `think` e **inclinarse** antes de `listen`. Los demás cambios se funden con un parpadeo.

  Notas: la CSP de Tauri ya permite sus estilos (`style-src 'unsafe-inline'`); en un fondo claro usa `glass="solid"`; el archivo está excluido de Biome (no lo reformatees). Para TypeScript, declara el elemento en un `aura.d.ts` (`JSX.IntrinsicElements['aura-cristal']`).
- **Listo cuando** de todas tus tareas incluye: `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` y `pnpm lint` en verde.

## El mini panel (ventana `tray`)

```
+--------------------------------+
| TimeTracker        o Grabando  |
| Ahora:                         |
|  BS Ecologico - Nominas        |
|  NOI.exe - Empresa 04          |
|  00:42:17                      |
| Hoy: 5h 12m  (3 sin clasificar)|
| [ Reunion ] [ Llamada ]        |
| [ Visita autoridad ] [ Pausa ] |
| + Actividad manual             |
| Ver mi dia en la web ->        |
+--------------------------------+
```

## Tareas en orden

### D2.1 · Ícono y mini panel con datos falsos — 2 h · `feature/d2-1-bandeja`
- Agregar `tauri-plugin-single-instance` (una instancia por sesión; su mutex no es `Global\`).
- `TrayIconBuilder`: clic izquierdo abre o muestra la ventana `tray` (sin bordes, 320×420, junto al reloj, oculta al perder el foco). Clic derecho: Abrir, Pausar, Salir.
- `TrayMenu.tsx` con Tailwind y datos falsos.
- ✅ `pnpm dev:agent` muestra el panel como el dibujo.

### D2.2 · Cola local cifrada (`storage/`) — 1.5 h · `feature/d2-2-cola-local`
- `%LOCALAPPDATA%\TimeTracker\agent.db` con `schema.sql`.
- `payload` = JSON del evento cifrado con `CryptProtectData` (DPAPI de usuario, sin `CRYPTPROTECT_LOCAL_MACHINE`) en `storage/keys.rs`. `event_id`, fechas e intentos van en claro.
- `enqueue(event)`, `next_batch(100)`, `mark_sent(ids)`, `mark_failed(ids, next_try_at)`.
- ✅ Al abrir `agent.db` con DB Browser no se lee ningún título ni ruta. Prueba: cifrar y descifrar devuelve el mismo evento.

### D2.3 · Ciclo principal (`main.rs`) — 1 h · `feature/d2-3-ciclo`
- Hilo cada 2 s: `sample()` → `SpanBuilder::push` → `enqueue`. Si `IdleState` pasa a `Idle` o `Locked`: `flush()`.
- Emitir a la UI el estado actual (evento Tauri) para el "Ahora".
- ✅ Al cambiar de ventanas aparecen filas en `agent.db`.

### D2.4 · Login y configuración (`auth.rs`) — 1 h · `feature/d2-4-login`
- `%LOCALAPPDATA%\TimeTracker\config.json` (`AgentConfig`): si no existe, se crea con valores por defecto. **Nunca** `localhost` fijo en el código.
- Sin token: el panel muestra correo y contraseña → `POST /auth/login`. Token cifrado con DPAPI en `token.bin`.
- ✅ Al cerrar y abrir el agente sigue con la sesión iniciada.

### D2.5 · Sincronización (`sync/`) — 1.5 h · `feature/d2-5-sync`
- Cada 30 s: `next_batch(100)` → `POST /ingest/events` con `Authorization: Bearer`. Si falla, reintentar a 1 s, 5 s, 30 s y 5 min (`next_try_at`). Con 401, volver a pedir login.
- ✅ Con el backend apagado se acumulan eventos; al prenderlo llegan todos y sin duplicados.

**→ Punto de control hora 8:** D2.1 a D2.5 + D1.1 a D1.3 = eventos reales en el backend.

### D2.6 · Aviso de inactividad (ventana `idle`, `IdlePrompt.tsx`, `idle/prompt.rs`) — 1.5 h · `feature/d2-6-aviso-inactividad`
- Al volver de `Idle` o `Locked`: "Estuviste inactivo durante XX minutos. ¿Qué deseas hacer con este tiempo?" → **Descartar**, **Mantener en la actividad anterior**, **Reasignar a llamada o reunión** (selector de cliente y proceso).
- Evento `kind: idle` con `idle_resolution` (+ `client_id` y `process_id` si se reasigna), según el contrato que Dev 3 cierra en T0.1.
- **Regla del clic en el aviso "¿Sigues ahí?"** (ya existe la burbuja: `idle_prompt.rs` + `IdlePrompt.tsx`): al hacer clic en Aura o en la burbuja, Aura se esconde, se cierra la ventana `idle` **y se abre el panel de la bandeja** (`tray::show_panel(app, None)`, con un comando Tauri nuevo, p. ej. `open_panel`, llamado al terminar la salida). El panel muestra a Aura **dormida** (`sleep`, porque el estado sigue en `idle` o `locked`) y la despierta sola cuando el ciclo de captura vuelve a `active`. Ahí mismo va la pregunta de este D2.6 sobre qué hacer con el tiempo inactivo.
- ✅ Las 3 opciones llegan bien al backend.

### D2.7 · Botones rápidos (ventana `external`, `ExternalActivity.tsx`, `external.rs`) — 1.5 h · `feature/d2-7-botones-rapidos`
- **Reunión / Llamada / Visita de autoridad:** selector de cliente → el panel muestra "En reunión con X · 00:12:30" y un botón **Terminar** → evento `kind: external` con `external_type`, `client_id` y `process_id`.
- **Pausa:** detiene la captura hasta reanudar.
- ✅ Una reunión de 2 min aparece como bloque "Reunión" del cliente elegido.

### D2.8 · Panel con datos reales — 1 h · `feature/d2-8-panel-real`
- "Ahora": `POST /classification/preview` al cambiar de ventana (como máximo cada 5 s). "Hoy": `GET /agent/summary` cada minuto. Pasa los `folder_paths` del catálogo a Dev 1 (D1.4).
- ✅ Al abrir el Excel de BS, el panel dice "BS Ecológico · Nóminas".

### D2.9 · Actividad manual (ventana `manual`, `ManualActivity.tsx`) — 45 min · `feature/d2-9-manual`
Cliente, proceso, fecha, duración (h:mm) y notas → `POST /blocks`.

### D2.10 · Binarios e instalador (hora 13–14) — 1 h · `feature/d2-10-instalador`
- `pnpm build:agent` (**no** `cargo build --release`: dejaría la app cargando `localhost:1420`).
- MSI con WiX: `wix build agent\packaging\windows\installer.wxs -arch x64 -d BinDir=agent\target\release -o TimeTracker.msi`. Pásaselo a Redes.
- ✅ Se instala en el servidor y abre en una sesión de usuario normal.
