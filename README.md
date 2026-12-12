# TimeTracker

Registro automático del tiempo de trabajo en Windows, en la laptop de cada contador o en un servidor multisesión (Escritorio Remoto). Un agente en cada sesión de usuario captura en qué se trabaja; el backend lo clasifica por cliente y actividad, y cada usuario revisa y confirma su día.

Arquitectura y flujo de datos: [docs/arquitectura.md](docs/arquitectura.md). Puesta en producción: [docs/produccion.md](docs/produccion.md).

## Usarlo con clientes

Hoy se prueba con el backend y la base en la propia computadora, sin costo. Para un cliente hay que hospedarlos: unos **32 dólares al mes** (backend 7 y base de datos 25, aproximados), más la firma del instalador y la revisión legal. Detalle, opciones y orden de los pasos en [docs/costos.md](docs/costos.md).

## Estructura

```
agent/      Rust · app Tauri, una por sesión de Windows
backend/    NestJS + Prisma (PostgreSQL en Supabase)
frontend/   React + Vite: revisión diaria, catálogo, reportes
shared/     Contratos: evento (JSON Schema) y API (OpenAPI)
docs/       Arquitectura, decisiones, despliegue y privacidad
```

## Stack

**Agente (solo Windows)**

| Pieza | Tecnología | Versión |
|---|---|---|
| Lenguaje | Rust (fijado en `agent/rust-toolchain.toml`) | 1.100.1 |
| APIs de Windows (WTS, ventana, UI Automation, inactividad, DPAPI) | windows | 0.101.0 |
| App por sesión | Tauri + tauri-specta | 2.13.0 · 2.0.0-rc.29 |
| UI del agente | React + TypeScript + Tailwind | 19.3.1 · 7.0.2 · 4.3.5 |
| Base local (payload cifrado con DPAPI) | rusqlite (`bundled`) | 0.43.0 |
| Async, HTTP, JSON | tokio · reqwest · serde | 1.54.1 · 0.13.5 · 1.0.229 |
| Utilidades | uuid · chrono · thiserror · tracing | 1.29.3 · 0.4.45 · 2.0.21 · 0.1.44 |
| Instalador y actualizaciones | NSIS por usuario (Tauri) + tauri-plugin-updater ([docs/actualizaciones.md](docs/actualizaciones.md)) | 2.14.1 |

**Backend**

| Pieza | Tecnología | Versión |
|---|---|---|
| Framework | NestJS (+ config, jwt, passport, swagger) | 12.6.3 |
| Auth | passport-jwt | 4.0.1 |
| Validación | class-validator | 0.15.1 |
| Seguridad (encabezados y límite de intentos de login) | helmet · @nestjs/throttler | 9.0.0 · 6.8.0 |
| ORM | Prisma + @prisma/adapter-pg + pg | 7.10.1 · 7.10.1 · 8.23.1 |
| Base de datos | PostgreSQL en Supabase (pooler 6543 + SSL) | — |
| Pruebas | Jest + @nestjs/testing | 30.5.2 · 12.6.3 |
| TypeScript | ver [decisión 002](docs/decision-registro.md) | 6.0.x |

**Frontend**

| Pieza | Tecnología | Versión |
|---|---|---|
| UI | React + TypeScript + Vite + Tailwind | 19.3.1 · 7.0.2 · 8.4.1 · 4.3.5 |
| Rutas | React Router ([decisión 004](docs/decision-registro.md)) | 8.5.3 |
| Cliente de la API | openapi-typescript (tipos desde `shared/api.openapi.yaml`) + openapi-fetch | 7.13.0 · 0.17.0 |
| Pruebas | Vitest | 5.1.2 |

**Herramientas**

| Pieza | Tecnología | Versión |
|---|---|---|
| Node | fijado en `.node-version` | 26 |
| Paquetes | pnpm (`packageManager` en `package.json`) | 12.15.0 |
| Formato y lint de TS, JSON y CSS | Biome ([decisión 003](docs/decision-registro.md)) | 2.6.9 |
| Formato y lint de Rust | rustfmt · clippy (`-D warnings`) | los de Rust 1.100.1 |

## Requisitos

- Node 26 y pnpm 12
- [rustup](https://rustup.rs): instala solo la versión de `agent/rust-toolchain.toml` la primera vez que corres `cargo`
- Docker (Postgres y Mailpit para desarrollo), usable sin `sudo`
- Para compilar el agente: Windows con WebView2

## Primeros pasos

```bash
pnpm install
docker compose up -d
cp backend/.env.example backend/.env

pnpm --filter backend prisma migrate deploy
pnpm --filter backend prisma db seed   # usuarios, catálogo y datos del despacho de ejemplo
pnpm dev:backend      # http://localhost:3000, documentación en /docs
pnpm dev:frontend     # http://localhost:5173

pnpm test             # pruebas de backend y frontend
pnpm lint             # Biome; `pnpm lint:fix` aplica los arreglos
```

El frontend usa rutas del navegador (`/revision`, `/reportes`…): en producción, el hosting debe responder `index.html` en cualquier ruta que no sea un archivo. Fuera de desarrollo, define `VITE_API_URL` (ver `frontend/.env.example`) y, si la web queda en otro dominio que la API, agrégalo a `CORS_ORIGINS` del backend. Para compilarla hace falta el `pnpm install` de la raíz: usa archivos de la UI del agente (`@aura`, `@agent`).

El mismo frontend va dentro del agente, en la ventana **Dashboard** (`frontend/src/desktop/`): `pnpm build:agent` lo compila con `build:desktop` y `pnpm dev:agent` lo sirve con recarga.

Agente (en Windows):

```bash
pnpm dev:agent                       # app de sesión y dashboard con recarga
cd agent && cargo test --workspace   # también corre en Linux
pnpm build:agent                     # binarios de producción en agent/target/release
```

Compila el agente para producción con `pnpm build:agent`, no con `cargo build --release`: sin la CLI de Tauri, la app de sesión queda en modo desarrollo y carga `http://localhost:1420` en vez de la UI empaquetada. El instalador lo arma `agent/packaging/windows/publicar-release.ps1`.

## Contratos

- `shared/events.schema.json`: evento que envía el agente. Los ejemplos de `shared/fixtures/events/` lo amarran de los dos lados: el backend prueba que cumplen el esquema y el agente prueba que serializa exactamente esos archivos. Si cambias el evento, actualiza el esquema, los ejemplos y `agent/crates/common/src/event.rs`.
- `shared/api.openapi.yaml`: API del backend y fuente de verdad del contrato. Después de cambiarla, corre `pnpm gen:api` para regenerar `frontend/src/api/schema.d.ts` y súbelo; si después de correrlo `git status` muestra cambios, estaba desactualizado. El Swagger de `/docs` lo genera Nest desde el código y sirve para explorar, no es el contrato. `backend/test/api-contract.e2e-spec.ts` comprueba que las rutas de Nest y las del contrato sean las mismas (no necesita base de datos: `pnpm --filter backend test:e2e test/api-contract`); los cuerpos de las peticiones y respuestas todavía no se validan contra el contrato.
- `agent/crates/session/ui/src/bindings.ts`: tipos de los comandos de Tauri, generados por tauri-specta. Se regeneran con `pnpm dev:agent` o `cargo test` y van en el repo: si después de `cargo test` hay cambios, súbelos.

## Actualizar versiones

- **Prisma:** `prisma`, `@prisma/client` y `@prisma/adapter-pg` van siempre en la misma versión. En npm, la etiqueta `latest` de `prisma` apunta a una RC de la 8: instala con versión explícita (`pnpm add -E prisma@7.x.y`), nunca con `--latest`.
- **Tauri:** el crate `tauri` y los paquetes `@tauri-apps/api` y `@tauri-apps/cli` deben compartir versión mayor.menor; se actualizan juntos. `tauri-specta` está fijado en una RC que exige una `specta` exacta (ver `agent/Cargo.toml`).
- **TypeScript:** backend y raíz siguen en 6.x hasta que sus herramientas soporten la 7 ([decisión 002](docs/decision-registro.md)).
- **Rust:** cambia `agent/rust-toolchain.toml`, corre `cargo clippy --workspace --all-targets` y corrige los avisos nuevos.
- **Paquetes recién publicados:** pnpm rechaza versiones con menos de un día en npm. Espera a que cumplan ese plazo en vez de agregar excepciones en `pnpm-workspace.yaml`.
