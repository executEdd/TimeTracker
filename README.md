# TimeTracker

Registro automático del tiempo de trabajo en servidores Windows con Escritorio Remoto (RDS). Un agente en cada sesión de usuario captura en qué se trabaja; el backend lo clasifica por cliente y actividad, y cada usuario revisa y confirma su día.

Arquitectura y flujo de datos: [docs/arquitectura.md](docs/arquitectura.md).

## Estructura

```
agent/      Rust · servicio de Windows + app Tauri por sesión
backend/    NestJS + Prisma (PostgreSQL en Supabase)
frontend/   React + Vite: revisión diaria, catálogo, reportes
shared/     Contratos: evento (JSON Schema) y API (OpenAPI)
docs/       Arquitectura, decisiones, despliegue y privacidad
```

## Stack

**Agente (solo Windows)**

| Pieza | Tecnología | Versión |
|---|---|---|
| Lenguaje | Rust stable | `rustup update` |
| Servicio SYSTEM | windows-service | 0.8.1 |
| APIs de Windows (WTS, ventana, UI Automation, inactividad, DPAPI) | windows | 0.101.0 |
| App por sesión | Tauri + tauri-specta | 2.13.0 · 2.0.0-rc.29 |
| UI del agente | React + TypeScript + Tailwind | 19.3.1 · 7.0.2 · 4.3.5 |
| Base local cifrada | rusqlite (`bundled-sqlcipher-vendored-openssl`) | 0.43.0 |
| Async, HTTP, JSON | tokio · reqwest · serde | 1.54.1 · 0.13.5 · 1.0.229 |
| Utilidades | uuid · chrono · thiserror · tracing | 1.29.3 · 0.4.45 · 2.0.21 · 0.1.44 |
| Instalador | MSI per-machine (WiX, `ALLUSERS=1`) | — |

**Backend**

| Pieza | Tecnología | Versión |
|---|---|---|
| Framework | NestJS (+ config, jwt, passport, swagger) | 12.6.3 |
| Auth | passport-jwt | 4.0.1 |
| Validación | class-validator | 0.15.1 |
| ORM | Prisma + @prisma/adapter-pg + pg | 7.10.1 · 7.10.1 · 8.23.1 |
| Base de datos | PostgreSQL en Supabase (pooler 6543 + SSL) | — |
| Pruebas | Jest + @nestjs/testing | 30.5.2 · 12.6.3 |
| TypeScript | ver [decisión 002](docs/decision-registro.md) | 6.0.x |

**Frontend**

| Pieza | Tecnología | Versión |
|---|---|---|
| UI | React + TypeScript + Vite + Tailwind | 19.3.1 · 7.0.2 · 8.4.1 · 4.3.5 |
| Cliente de la API | openapi-typescript (tipos desde `shared/api.openapi.yaml`) | 7.13.0 |
| Pruebas | Vitest | 5.1.2 |

## Requisitos

- Node 26 y pnpm 12
- Rust stable
- Docker (Postgres y Mailpit para desarrollo)
- Para compilar el agente: Windows con WebView2 y WiX (para el MSI)

## Primeros pasos

```bash
pnpm install
docker compose up -d
cp backend/.env.example backend/.env

pnpm --filter backend prisma migrate dev
pnpm dev:backend      # http://localhost:3000, documentación en /docs
pnpm dev:frontend     # http://localhost:5173
```

Agente (en Windows):

```bash
pnpm dev:agent                       # app de sesión con recarga
cd agent && cargo test --workspace
```

## Contratos

- `shared/events.schema.json`: evento que envía el agente. El tipo en Rust (`agent/crates/common/src/event.rs`) debe coincidir.
- `shared/api.openapi.yaml`: API del backend. Después de cambiarla, corre `pnpm gen:api` para regenerar `frontend/src/api/schema.d.ts`; la CI falla si quedó desactualizado.
