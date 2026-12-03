# Tareas del hackathon: cada quien abre su archivo y empieza

La autoridad es el **`CLAUDE.md` de la raíz**: si algo de aquí lo contradice, gana `CLAUDE.md`.

| Archivo | Persona | Primera tarea (no depende de nadie) |
|---|---|---|
| [dev1-agente-captura.md](dev1-agente-captura.md) | Dev 1 · Agente: captura | Leer la ventana activa e imprimirla |
| [dev2-agente-app.md](dev2-agente-app.md) | Dev 2 · Agente: app y datos | Ícono en la bandeja + mini panel con datos falsos |
| [dev3-backend.md](dev3-backend.md) | Dev 3 · Backend | Hora 0: contratos y esquema de base de datos |
| [dev4-web.md](dev4-web.md) | Dev 4 · Web | Rutas, login y "Revisión diaria" con datos simulados |
| [redes-infra.md](redes-infra.md) | Redes · Infra y demo | Descargar Windows Server 2025 y montar la VM |

## Preparar tu máquina (todos, 15 min)

| Herramienta | Versión | Cómo |
|---|---|---|
| Node | **26** (`.node-version`; el repo exige `>=26`) | `winget install OpenJS.NodeJS` o nvm-windows / fnm |
| pnpm | 12.15.0 | `corepack enable` (lo toma de `packageManager`) |
| Rust (Dev 1 y Dev 2) | la de `agent/rust-toolchain.toml` | `winget install Rustlang.Rustup`; la primera vez que corres `cargo` instala la correcta |
| Docker (Dev 3) | — | Para Postgres 17 de desarrollo |
| Plugins de Claude Code | karpathy-guidelines y commit | Declarados en `.claude/settings.json`: acepta instalarlos al abrir el repo |

```bash
git clone https://github.com/executEdd/TimeTracker.git && cd TimeTracker
git checkout develop
pnpm install
```

## Flujo de git (de `CLAUDE.md`)

- Ramas: `main` (probado) y `develop` (integración). **Nunca commit ni push directo a ninguna de las dos.**
- Cada tarea: `git checkout develop && git pull && git checkout -b feature/<id>-<nombre>` (ej. `feature/d1-1-ventana-activa`, `feature/b3-clasificacion`, `feature/w3-revision-diaria`).
- Commits **en inglés** con Conventional Commits (`feat:`, `fix:`, `test:`…). Documentación, comentarios y nombres de pruebas, en español; identificadores, en inglés.
- PR a `develop`; otra persona lo revisa rápido. `develop` pasa a `main` en los puntos de control, cuando funciona.
- Antes de abrir el PR, corre lo que corre la CI:
  - TS: `pnpm lint` y `pnpm test`
  - Rust: `cd agent && cargo fmt --all --check && cargo clippy --workspace --all-targets --locked -- -D warnings && cargo test --workspace --locked`

## Cómo se arranca (los primeros 60 minutos)

| Minuto | Dev 1 + Dev 2 | Dev 3 + Dev 4 | Redes |
|---|---|---|---|
| 0–10 | Leer `docs/Plan-Hackathon.pdf`, `CLAUDE.md` y su archivo de tareas | ← | Empezar la descarga del ISO (tarda) |
| 10–50 | Acordar la **interfaz interna del agente** (abajo) y revisar con Dev 3 el cambio del evento | Acordar **API y modelo de datos** (`dev3-backend.md`, T0) | Crear la máquina virtual |
| 50–60 | Dev 3 abre el PR `feature/t0-contratos` a `develop`; se aprueba y todos hacen `git pull` | ← | ← |
| 60+ | Cada quien en su archivo | ← | ← |

## Interfaz interna del agente (Dev 1 y Dev 2, hora 0)

Dev 1 produce y Dev 2 consume. Así no tocan los mismos archivos: Dev 1 solo trabaja en `capture/`, `spans.rs` e `idle/detector.rs`; Dev 2 en todo lo demás.

```rust
// capture/mod.rs: Dev 1
pub fn sample() -> Option<WindowInfo>;   // ventana activa ahora (None si no hay o es del propio agente)

// spans.rs: Dev 1 (lógica pura, sin Windows: se prueba en Linux en la CI)
pub struct SpanBuilder { /* … */ }
impl SpanBuilder {
    pub fn push(&mut self, sample: Option<WindowInfo>, now: DateTime<Utc>) -> Option<ActivityEvent>; // devuelve el tramo cerrado
    pub fn flush(&mut self, now: DateTime<Utc>) -> Option<ActivityEvent>;                            // cierra el tramo abierto
}

// idle/detector.rs: Dev 1
pub enum IdleState { Active, Idle { since: DateTime<Utc> }, Locked { since: DateTime<Utc> } }
pub fn current(threshold: Duration) -> IdleState;

// main.rs: Dev 2. Un hilo cada 2 s:
//   sample() → SpanBuilder::push → evento cerrado → storage (cola) → sync
//   current() pasa a Idle/Locked → flush() → al volver: ventana "idle"
```

El código que llama a Windows va bajo `#[cfg(windows)]`: las pruebas de Rust corren en Linux. Mientras Dev 1 no termina, Dev 2 usa un `sample()` falso.

## Reglas para que funcione en el servidor RDS

Están en `CLAUDE.md` ("Multiusuario en RDS"). En corto: datos solo en `%LOCALAPPDATA%\TimeTracker\`, una instancia por sesión, URL del backend desde la configuración, sin administrador, DPAPI de usuario, y bloqueo o desconexión cuentan como inactividad.

## Puntos de control

| Hora | Qué se prueba | Quién manda |
|---|---|---|
| 8 | Un evento real del agente (PC de Dev 1 o Dev 2) llega al backend (laptop de Dev 3) y se ve en "Revisión diaria". `develop` → `main`. | Dev 3 |
| 14 | Lo mismo, desde el servidor RDS con `contador1` y `contador2` a la vez. `develop` → `main`. | Redes |
| 20 | Se congela: solo se corrigen errores | Todos |
