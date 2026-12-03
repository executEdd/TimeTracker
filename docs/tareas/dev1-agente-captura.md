# Dev 1 · Agente: captura (Rust)

**Tu misión:** que el agente sepa, cada 2 segundos, qué programa, qué archivo y qué página está usando el contador, y cuándo está inactivo. Sin capturas de pantalla ni teclas: solo metadatos de ventanas.

**Tus archivos** (nadie más los toca): `agent/crates/session/src-tauri/src/capture/` (`mod.rs`, `window.rs`, `file_path.rs`, `browser.rs`), `spans.rs`, `idle/detector.rs`.
**Entregas a:** Dev 2, que lo conecta en `main.rs` (interfaz en `README.md`).

## Antes de empezar

- Rust se instala solo con la versión de `agent/rust-toolchain.toml`. `cd agent && cargo check --workspace` (la primera vez tarda unos 3 min).
- Usa la crate `windows` **0.101** del workspace, no la 0.62 que trae Tauri. Si te llega un `HWND` de Tauri: `HWND(hwnd.0)`.
- Lo que llama a Windows va bajo `#[cfg(windows)]`; la lógica pura (`spans.rs`) no, y sus pruebas corren también en Linux.
- Para probar sin Tauri: `src-tauri/examples/sonda.rs`, que imprime `sample()` cada 2 s, con `cargo run --example sonda`.
- **Listo cuando** de todas tus tareas incluye: `cargo fmt`, `cargo clippy -- -D warnings` y `cargo test` en verde.

## Tareas en orden

### D1.1 · Ventana activa (`capture/window.rs`) — 1 h · rama `feature/d1-1-ventana-activa`
- `GetForegroundWindow` → `GetWindowTextW` (título).
- `GetWindowThreadProcessId` → `OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` → `QueryFullProcessImageNameW` → solo el nombre (`EXCEL.EXE`).
- Ignorar las ventanas del propio agente y las de título vacío.
- ✅ `sonda` imprime `EXCEL.EXE | Prenomina_BS.xlsx - Excel` al cambiar de ventana.

### D1.2 · Tramos (`spans.rs`) — 1 h · `feature/d1-2-tramos`
- `SpanBuilder::push`: si la muestra es igual a la anterior (proceso, título, ruta y URL), extiende el tramo; si cambia, cierra el anterior como `ActivityEvent` con `EventKind::Window`, `event_id = Uuid::new_v4()` y fechas UTC, y abre otro.
- Descartar tramos de menos de 3 s (cambios accidentales).
- ✅ Pruebas: 3 muestras iguales + 1 distinta = 1 evento cerrado; una muestra `None` cierra el tramo; un tramo de 2 s no sale.

### D1.3 · Inactividad (`idle/detector.rs`) — 1 h · `feature/d1-3-inactividad`
- `GetLastInputInfo` + `GetTickCount64`: segundos sin mouse ni teclado (en RDS ya es por sesión).
- **Desconectada:** `WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSConnectState)` ≠ `WTSActive`.
- **Bloqueada:** `WTSQuerySessionInformationW(..., WTSSessionInfoEx)` → `SessionFlags == WTS_SESSIONSTATE_LOCK`.
- Con consultar cada 2 s basta. La decisión 005 menciona `WTSRegisterSessionNotification`: solo vale la pena si Dev 2 ya tiene una ventana oculta a la cual registrarla.
- Devuelve `IdleState` usando `AgentConfig::idle_threshold()`.
- ✅ Con el umbral en 1 min (solo para probar), a los 60 s sale `Idle`; con Win+L sale `Locked`.

**→ Punto de control hora 8:** D1.1 a D1.3 en `develop` y unidas por Dev 2.

### D1.4 · Ruta del archivo (`capture/file_path.rs`) — 2 h · `feature/d1-4-ruta-archivo`
1. **Primero, sin COM:** saca el nombre del título (`Prenomina_BS.xlsx - Excel` → `Prenomina_BS.xlsx`; igual con Word y Acrobat; en el Explorador de archivos el título ya es la carpeta). Búscalo en las carpetas de clientes (`GET /catalog/clients` → `folder_paths`, que te pasa Dev 2): índice en memoria, refrescado cada 10 min.
2. **Después, si sobra tiempo, COM de Excel:** `GetActiveObject` de `Excel.Application` → `IDispatch` → `ActiveWorkbook` → `FullName`. Funciona por sesión.
- ✅ Con `Z:\Clientes\BS_ECOLOGICO\2026\12_Diciembre\Prenomina_BS.xlsx` abierto, `file_path` trae esa ruta.

### D1.5 · URL de Chrome y Edge (`capture/browser.rs`) — 2 h · `feature/d1-5-url-navegador`
- Solo para `chrome.exe` y `msedge.exe`: `CoCreateInstance(CUIAutomation)` → `ElementFromHandle(hwnd)` → `FindFirst(TreeScope_Descendants, ControlType = Edit)` → `ValuePattern` → `CurrentValue`. `tab_title` = título sin " - Google Chrome".
- Solo cuando cambia la ventana o el título, no en cada muestra (es lento).
- **Plan B:** solo `tab_title`.
- ✅ Con `sat.gob.mx` abierto, `url` trae `https://www.sat.gob.mx/...`.

### D1.6 · Prueba en el servidor RDS (hora 14, con Redes)
- Dos sesiones a la vez: cada agente captura solo lo de su usuario; desconectar una sesión la marca como inactiva; el Aspel simulado (`NOI.exe`) se lee con su título.
- ✅ En "Revisión diaria" de `contador1` no aparece nada de `contador2`.

### D1.7 · Si te sobra tiempo
Ayudar a Dev 2 con los botones rápidos, o a Dev 3 con las reglas de clasificación usando títulos reales que tú capturaste.

## Privacidad
Nunca leer contenido de celdas, mensajes o formularios. Nunca `SetWindowsHookEx`. Solo proceso, título, ruta y URL.
