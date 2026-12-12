# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Registro automático del tiempo de trabajo para un despacho contable, en Windows: en la laptop de cada contador o en un servidor multisesión con Escritorio Remoto (RDS), con el mismo agente (decisión 014). Un agente en cada sesión captura qué programa, archivo y página usa cada contador; el backend detecta el **cliente** y el **proceso** (Nóminas, Impuestos…) y los consolida en bloques; cada contador revisa y confirma su día en el frontend, y los reportes muestran **la rentabilidad por cliente**. La especificación funcional es un PDF fuera del repo; el código la cita como "spec §N" (§2 captura, §3 clasificación, §4 consolidación, §5 inactividad/manual, §6 bandeja, §7 etapas).

El agente es **solo para Windows**: no propongas tecnología ni soporte para macOS. También quedan fuera del alcance el aprendizaje de correcciones, Google Calendar, Firebase y cualquier conexión al sistema del despacho (`platform-adapter` se queda con el mock). El bot de Telegram sí entró (decisión 011).

El sistema funciona de punta a punta: agente, backend, web, IA (decisión 010) y bot de Telegram (decisión 011). `docs/arquitectura.md` describe el diseño. Lo que falta para producción está en "Pendientes" de `docs/produccion.md` y, lo legal, en `docs/privacidad.md`.

## Comandos

Desde la raíz (monorepo pnpm: `backend`, `frontend`, `agent/crates/session/ui`):

```bash
pnpm install
docker compose up -d                  # Postgres 17 + Mailpit (solo desarrollo)
cp backend/.env.example backend/.env
pnpm --filter backend prisma migrate deploy && pnpm --filter backend prisma db seed

pnpm dev:backend        # Nest en :3000, Swagger en /docs
pnpm dev:frontend       # Vite en :5173; /api se reenvía al backend
pnpm dev:agent          # app Tauri de sesión (regenera ui/src/bindings.ts)
pnpm build:agent        # binarios de producción del agente

pnpm test               # jest (backend) + vitest (frontend)
pnpm lint               # Biome; pnpm lint:fix aplica arreglos
pnpm gen:api            # regenera frontend/src/api/schema.d.ts desde shared/api.openapi.yaml
```

Una sola prueba:

```bash
pnpm --filter backend exec jest src/ingest/event-contract.spec.ts -t 'note: null'
pnpm --filter backend test:e2e                      # test/*.e2e-spec.ts
pnpm --filter frontend exec vitest run src/routes.test.tsx -t reportes
cd agent && cargo test -p timetracker-common event::
```

Agente (desde `agent/`), antes de abrir un PR:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

Los tests de Rust corren en Linux; el código `cfg(windows)` de la app de sesión solo se comprueba compilando en Windows.

Las pruebas e2e del backend escriben y borran datos en la base de `DATABASE_URL`: córrelas solo contra el Postgres de `docker compose` (con la base migrada y el seed), nunca con el `.env` que apunta a Supabase.

## Arquitectura

- **`agent/crates/session`**: app Tauri, una instancia por sesión (`tauri-plugin-single-instance`), abierta al iniciar sesión por la clave `Run` del usuario, con ícono en la bandeja y sin ventanas al arrancar (`"windows": []`). Las ventanas se crean en tiempo de ejecución y la UI elige qué mostrar según la *etiqueta* de la ventana (`ui/src/App.tsx`); hoy el agente crea `tray` (el panel, donde también van la reunión y la actividad manual), `idle` (el aviso de Aura) y `dashboard` (`dashboard.rs`), que no usa esa UI sino el build de `frontend/`, con la sesión del agente. Flujo: `capture/` (ventana activa, ruta de archivo, URL) → `spans.rs` (junta muestras en tramos con inicio y fin en UTC) → `storage/` (cola en SQLite normal; el payload de cada evento va cifrado con DPAPI de usuario, decisión 006) → `sync/` (lotes a `POST /ingest/events` con reintentos; el backend deduplica por `event_id`). `schedule.rs` limita la captura al horario de los Ajustes e `idle/` pregunta qué hacer con el tiempo inactivo.
- **`agent/crates/common`**: tipos que no dependen de la app de sesión (`ActivityEvent`, `AgentConfig`, logging).
- **`backend`** (NestJS + Prisma): un módulo por etapa del flujo: `ingest` → `classification` (reglas por ruta de carpeta, encabezado del software, alias y cercanía temporal) → `consolidation` (un bloque por usuario + fecha + cliente + actividad) → `blocks` (revisión del usuario: confirmar, unir, dividir, descartar, reprocesos) → `reports`. Aparte: `auth`, `admin`, `catalog`, `agent`, `ai` (decisión 010), `telegram` (decisión 011), `privacy` (aviso y su aceptación), `profile` (foto) y `retention` (borrado del detalle antiguo, decisión 015). `reconciliation`, `reprocessing` y `learning` son módulos vacíos, y nadie llama a `platform-adapter` (mock). Prisma 7 usa el generador `prisma-client` con salida en `src/generated/prisma` (CJS) y el adaptador `@prisma/adapter-pg`. La app usa `DATABASE_URL` (pooler de Supabase, puerto 6543) y las migraciones usan `DIRECT_URL` (ver `prisma.config.ts`).
- **`frontend`** (React + Vite + React Router): las secciones están en `src/pages/index.ts`, que alimenta tanto las rutas (`src/routes.tsx`) como el menú. Las llamadas a la API pasan por el cliente `api` de `src/api/client.ts` (openapi-fetch, tipado con el contrato). Corre en el navegador y en la ventana Dashboard del agente: lo propio del agente está en `src/desktop/` y se distingue con `isDesktop()`.

## Decisiones del sistema

- **Plataforma propia en Supabase** con login propio: JWT del backend (`passport-jwt`, `bcryptjs`). Roles: `OPERATOR`, `SUPERVISOR`, `ADMIN`, `SUPERUSER`.
- **Clasificación por reglas**, en este orden: ruta de carpeta → encabezado de Aspel o del portal (empresa o RFC) → alias como palabra completa → herencia temporal (±5 min, para WhatsApp y correo). La IA, del proveedor que elija administración (decisión 016), solo **sugiere** y nunca guarda sola (decisión 010): cliente y proceso de los "Sin clasificar", notas de bloque, explicación de la rentabilidad y preguntas sobre reportes. Recibe títulos, ejecutables, dominios, notas (con RFC, CURP y correos tapados) y cifras ya sumadas, nunca contenido.
- **Consolidación:** un bloque por [usuario + día local `America/Mexico_City` + cliente + proceso]. Los bloques `CONFIRMED` nunca se recalculan.

## Reglas obligatorias

**Privacidad (la exige el despacho):** sin capturas de pantalla, sin hooks de teclado y sin leer el contenido de celdas, mensajes ni formularios. Solo proceso, título, ruta y URL.

**Laptop o servidor multisesión** (el agente se prueba en un PC, pero en un servidor corre con varios usuarios a la vez):
1. Datos del usuario solo en `%LOCALAPPDATA%\TimeTracker\` (`agent.db`, `token.bin`, `config.json`, `settings.json`…).
2. Una instancia por **sesión** (`tauri-plugin-single-instance`); nunca un mutex `Global\`.
3. La URL del backend sale de `AgentConfig.api_base_url`; nunca `localhost` fijo.
4. Sin permisos de administrador. DPAPI de usuario, no de máquina.
5. Sesión bloqueada, desconectada o equipo suspendido = inactividad.
6. Sin conexión no se pierde nada: un evento sale de la cola solo cuando el backend lo confirma.
7. Fuera del horario de captura, o sin el aviso de privacidad aceptado (decisión 015), no se lee ninguna ventana.

**Borrado automático:** un backend encendido borra de su base los eventos de más de `retention_days` (90 por omisión) un minuto después de arrancar y luego cada día, sin vuelta atrás. También si se corre en desarrollo con un `.env` que apunta a Supabase.

**Nunca commitear** `.env`, cadenas de conexión de Supabase, tokens ni archivos `~$*`.

**Antes de dar una tarea por terminada:** compila, pasan las pruebas de lo que tocaste y se cumple su criterio de éxito.

## Datos de demo

Clientes: **BS Ecológico** (alias `BS`, carpeta `Z:\Clientes\BS_ECOLOGICO`, Aspel `Empresa 04`), **Planeta**, **Renacido**, **Luis Fernández**, **Verónica Téllez**. Procesos: las 14 actividades del despacho, con su número (`Process.code`), en `backend/prisma/seed.ts`: 1 Constancia de situación fiscal y 32-D, 2 Impuestos federales y estatales, 3 Nómina, 4 Facturación y complemento, 5 Informativa federal DIOT, 6 S.S. SUA-SIPARE-IDSE-Conciliación, 7 Movimientos IMSS, 8 Contabilidad electrónica, 9 Informativas S.S. ICSOE-SISUB-SIROC, 10 Estados financieros, 11 Contabilidad, 12 Papeles de trabajo - Determ. de impuestos, 13 Medios de defensa, 14 Atención a cliente - Reunión. En los casos de abajo, "Nóminas" = 3 e "Impuestos" = 2. Usuarios: `admin`, `contador1`, `contador2` (contraseña `demo123`). Las tarifas y los costos están puestos para que **un cliente salga con pérdida**.

Casos que deben pasar (spec §3 y §4):
- `Z:\Clientes\BS_ECOLOGICO\...` → BS Ecológico (regla de ruta).
- `Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV` → BS Ecológico · Nóminas (regla de encabezado).
- `Prenomina_BS.xlsx` → BS Ecológico · Nóminas (regla de alias); "OBSERVACIONES" **no** hace match con `BS`.
- Caso A: 30 + 35 min de Nóminas de A y 20 min de Facturación de B → 2 bloques (1:05 y 0:20).
- Caso B: 45 min de Nóminas de A y 50 min de Impuestos de A → 2 bloques del mismo cliente.

## Contratos entre componentes

Cambiar uno exige tocar todos sus lados; las pruebas lo comprueban:

- **Evento del agente:** `shared/events.schema.json` ↔ `agent/crates/common/src/event.rs` ↔ ejemplos en `shared/fixtures/events/*.json`. Rust prueba que serializa exactamente cada ejemplo; el backend (`backend/src/ingest/event-contract.spec.ts`, con ajv) prueba que cumplen el esquema.
- **API:** `shared/api.openapi.yaml` es la fuente de verdad. Después de cambiarlo, corre `pnpm gen:api` y sube `schema.d.ts`. El Swagger de `/docs` lo genera Nest desde el código y no es el contrato.
- **Comandos Tauri:** `agent/crates/session/ui/src/bindings.ts` lo genera tauri-specta. Se regenera con `cargo test` o `pnpm dev:agent` y va en el repo.

No edites a mano `backend/src/generated/`, `frontend/src/api/schema.d.ts` ni `bindings.ts`.

## Versiones: restricciones que no son obvias

- **Migraciones:** `prisma migrate dev` falla al crear una nueva, porque la migración de RLS toca `_prisma_migrations`, que no existe en la base temporal. Genera el SQL con `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` contra la base local, agrega el `ENABLE ROW LEVEL SECURITY` de las tablas nuevas y aplícalo con `prisma migrate deploy`.
- **Fija versiones exactas** cuando el usuario las indique. El stack y sus versiones están en `README.md`; las decisiones, en `docs/decision-registro.md`.
- **TypeScript dividido:** el frontend y la UI del agente usan TS 7. El backend y la raíz (`openapi-typescript`) siguen en TS 6, porque TS 7 no expone la API del compilador en JS y las herramientas de Nest, ts-jest y openapi-typescript la necesitan (decisión 002).
- **Lint con Biome, no ESLint:** typescript-eslint exige `typescript < 6.1` (decisión 003). En el backend está apagado `useImportType`, porque la inyección de dependencias de Nest necesita los imports de clases como valores.
- **Prisma:** `prisma`, `@prisma/client` y `@prisma/adapter-pg` van siempre en la misma versión. La etiqueta `latest` de npm apunta a una RC de la 8: instala con versión explícita.
- **Tauri:** el crate `tauri` y `@tauri-apps/api` y `@tauri-apps/cli` comparten versión mayor.menor. `tauri-specta` es una RC que exige una `specta` exacta.
- **Dos `windows` conviven:** la de Tauri (0.62) y la nuestra (0.101). Sus tipos no se mezclan: un `HWND` de Tauri se pasa como `HWND(hwnd.0)`.
- **Rust** está fijado en `agent/rust-toolchain.toml`. `[workspace.lints.cargo]` avisa de dependencias sin usar.
- **pnpm rechaza paquetes con menos de un día en npm** (`minimumReleaseAge`). Si un `pnpm add` agrega `minimumReleaseAgeExclude` a `pnpm-workspace.yaml`, revierte el cambio y elige una versión anterior.
- **Producción del agente:** compila con `pnpm build:agent` (CLI de Tauri, feature `custom-protocol`). Un `cargo build --release` directo deja la app de sesión cargando `http://localhost:1420`.

## Convenciones

- **Sin gastos hasta tener un cliente:** no se paga el hospedaje del backend, así que todavía no hay URL `https` de producción. No propongas contratar servicios de pago como paso siguiente ni publiques un release del agente para clientes: sin esa URL quedaría apuntando a `localhost`. Para demostraciones, solo como pre-release y si el usuario lo pide (`docs/actualizaciones.md`). Los costos están en `docs/costos.md`. El orden es: terminar las fases → PR a `develop` → PR a `main` → release.
- **Cada actualización del agente es un release:** todo cambio del agente o del frontend que deba llegar a las laptops sube la versión (`agent/Cargo.toml` y `tauri.conf.json`) y, ya en `main`, se publica en GitHub Releases con el workflow manual "Release del agente" (`.github/workflows/release-agente.yml`, que corre `publicar-release.ps1`). Los instaladores nunca van en Git, ni la clave de firma. Ver `docs/actualizaciones.md`.
- Antes de escribir, revisar o refactorizar código, carga la skill `andrej-karpathy-skills:karpathy-guidelines`. Si no está instalada, sigue igual: cambios mínimos y quirúrgicos, sin complicar de más, con supuestos explícitos y un criterio de éxito verificable.
- Commits: usa la skill `commit:commit`. Si no está instalada, haz el commit a mano con las mismas reglas: mensajes en inglés con prefijo de Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `refactor:`, `test:`…).
- Ramas: `main` (lo que está probado) y `develop` (integración). Cada feature va en su propia rama creada desde `develop` (`feature/<nombre>`), entra a `develop` por PR, y `develop` pasa a `main` por PR cuando funciona ahí. No hagas commits ni push directo a `main` ni a `develop`.
- Documentación, comentarios, mensajes y nombres de pruebas en español; identificadores de código en inglés.
- Finales de línea LF en todo el repo (`.gitattributes`), también en Windows.
- Los timestamps de los eventos van siempre en UTC (RFC 3339 terminado en `Z`).
- No hay CI (el único workflow es el de releases, a mano): los workflows de GitHub Actions se quitaron el 3 de diciembre de 2026 (commit `551b238`). Antes de abrir un PR corre a mano `pnpm lint`, `pnpm test`, las e2e del backend (contra Postgres local) y lo del agente. Para los contratos, `pnpm gen:api` y `cargo test` no deben dejar cambios en `git status`.
