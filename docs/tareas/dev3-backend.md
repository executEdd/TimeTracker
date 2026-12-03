# Dev 3 · Backend (NestJS + Prisma + PostgreSQL)

**Tu misión:** el cerebro. Recibe los eventos, decide cliente y proceso, arma los bloques, permite revisarlos y calcula los reportes. Además eres el **dueño de los contratos** (`shared/`): los cambios pasan por ti.

**Tus archivos:** `backend/`, `shared/`, y en la hora 0 `agent/crates/common/src/event.rs` (con Dev 1 y Dev 2).
**Referencia (solo lectura):** `../Contability_Project/src/models/index.ts` (roles, cliente, tarifas, costos) y `../Contability_Project/src/modules/reports/profitability.ts`.

## Antes de empezar

```bash
docker compose up -d
cp backend/.env.example backend/.env
pnpm dev:backend                 # http://localhost:3000/docs
```

- Prisma 7: generador `prisma-client` con salida en `src/generated/prisma` (no se edita a mano). `prisma`, `@prisma/client` y `@prisma/adapter-pg` siempre en la misma versión; instala con versión explícita (`latest` apunta a una RC de la 8).
- `bcryptjs`: `pnpm --filter backend add bcryptjs` con versión fija. Si pnpm agrega `minimumReleaseAgeExclude` a `pnpm-workspace.yaml`, revierte y elige una versión anterior.
- Biome tiene apagado `useImportType` en el backend: los imports de clases que inyecta Nest van como valores.
- **Listo cuando** de todas tus tareas incluye: `pnpm --filter backend test` y `pnpm lint` en verde.

## Hora 0 · rama `feature/t0-contratos` → PR a `develop`

### T0.1 · Evento: los 3 lados del contrato
Agregar `client_id` (uuid, opcional), `process_id` (uuid, opcional) e `idle_resolution` (`discard`·`keep`·`reassign`, obligatorio si `kind = idle`). Cambiar el contrato exige tocar **todos** sus lados:
1. `shared/events.schema.json`
2. `agent/crates/common/src/event.rs` (el campo en `Idle`, `External` y `Manual`)
3. `shared/fixtures/events/`: `idle.json` con `idle_resolution: "discard"`, uno nuevo `idle-reasignado.json` con `reassign` + `client_id` + `process_id`, y `client_id` + `process_id` en `external.json` y `manual.json`. Agrega cada ejemplo nuevo a la prueba de `event.rs`.
- ✅ `cd agent && cargo test -p timetracker-common event::` y `pnpm --filter backend exec jest src/ingest/event-contract.spec.ts`.

### T0.2 · API (`shared/api.openapi.yaml`)
Solo rutas y esquemas (tabla completa en `docs/plan-hackathon.md`, sección 2). Que `GET /blocks` traiga lo que pide Dev 4: nombres de cliente y proceso, color, `tools[]`, `origin`, `status`, `is_rework` y `rework_cause`. Después: `pnpm gen:api` y sube `schema.d.ts`.
- ✅ La CI no marca `schema.d.ts` desactualizado.

### T0.3 · Esquema Prisma
Tablas `User`, `UserCost`, `Client`, `ClientRate`, `Process`, `Event`, `Block` y `Setting` (columnas en `docs/plan-hackathon.md`, T0.3).
- ✅ `pnpm --filter backend prisma migrate dev --name inicial`

### T0.4 · Registrar las decisiones que faltan
`docs/decision-registro.md` llega hasta la 006. Agrega la **007** (plataforma propia en Supabase con login JWT, sin Firebase ni conexión al sistema del despacho) y la **008** (alcance del hackathon), tal como ya las resume `CLAUDE.md`.

## Tareas en orden

### B1 · Seed, login y roles — 2 h · `feature/b1-login-roles`
- `prisma/seed.ts` con los datos de demo de `CLAUDE.md` (5 clientes, 8 procesos con ejecutables y palabras clave, `admin`/`contador1`/`contador2` con `demo123`, tarifas y costos para que un cliente dé pérdida).
- `POST /auth/login` (bcryptjs), `GET /me`, guard JWT, decorador `@Roles()` + `RolesGuard`. `AgentTokenGuard` deja de rechazar todo y valida el mismo JWT.
- ✅ Prueba e2e: un token de `contador1` recibe 403 en `GET /users`.

### B2 · Ingest — 1 h · `feature/b2-ingest`
- `POST /ingest/events`: validar contra el esquema (ajv, como `event-contract.spec.ts`), guardar con el `user_id` del token, deduplicar por `event_id` (`createMany` con `skipDuplicates`) y luego clasificar y consolidar ese usuario en esos días.
- ✅ El mismo lote 2 veces responde la segunda `{accepted: 0, duplicates: N}`.

**→ Punto de control hora 8:** eventos reales del agente visibles en `GET /blocks`, aunque sea como "Sin clasificar".

### B3 · Clasificación (`classification/`) — 3 h · `feature/b3-clasificacion`
Cliente, en orden; la primera regla que acierta gana y se guarda en `classified_by`:
1. `folder-path.rule.ts`: `file_path` empieza con algún `folder_paths` (sin importar mayúsculas ni el tipo de diagonal).
2. `software-header.rule.ts`: el título contiene un `aspel_companies` o el `rfc`.
3. `alias.rule.ts`: alias **como palabra completa**, sin acentos ni mayúsculas, separando por `_ - . espacio` (`Prenomina_BS.xlsx` sí; "OBSERVACIONES" no).
4. `temporal.rule.ts`: WhatsApp, Outlook o Gmail heredan el cliente del evento clasificado más cercano dentro de ±5 min.

Proceso: por ejecutable (`NOI.exe` → Nóminas, `COI.exe` → Impuestos), luego palabras clave (nómina, prenómina, timbrado, finiquito, aguinaldo, cuotas…), luego URL (`sat.gob.mx` → Impuestos; `idse`, `sua`, `infonavit` → Nóminas). Los eventos `external`, `manual` e `idle` con `reassign` usan el `client_id` y `process_id` que traen.
- ✅ Pruebas Jest con los casos de `CLAUDE.md` ("Casos que deben pasar").

### B4 · Consolidación (`consolidation/`) — 2 h · `feature/b4-consolidacion`
- Agrupar por [usuario + día local `America/Mexico_City` + cliente + proceso]: suma de segundos y `tools[]`. Sin cliente → "Sin clasificar" por proceso.
- `idle`: `discard` no suma; `keep` suma al bloque del evento anterior; `reassign` va a su cliente y proceso.
- Solo se recalculan bloques `PENDING`; los `CONFIRMED` no se tocan (un evento tardío abre un bloque pendiente nuevo).
- ✅ Casos A y B de `CLAUDE.md`.

### B5 · Endpoints del agente — 45 min · `feature/b5-agente`
`POST /classification/preview` (reglas sobre una ventana, sin guardar) y `GET /agent/summary?date=`.

### B6 · Conciliación (`blocks/`, `reconciliation/`, `reprocessing/`) — 2.5 h · `feature/b6-conciliacion`
- `GET /blocks`, `GET /blocks/:id/events`, `POST /blocks` (manual), `PATCH /blocks/:id` (cambiar el tiempo pone `origin = ADJUSTED` y exige motivo; `is_rework` + `rework_cause`), `POST /blocks/confirm`, `POST /blocks/merge`, `POST /blocks/:id/split`, `POST /blocks/:id/discard`.
- `OPERATOR` solo ve y toca lo suyo; `SUPERVISOR` o superior ve todo.
- ✅ Unir suma los tiempos; dividir conserva el total.

### B7 · Catálogos, usuarios, costos, tarifas y ajustes — 1.5 h · `feature/b7-catalogos`
CRUD de T0.2. Las tarifas de un mismo cliente no se traslapan. Costos y tarifas, solo `ADMIN` y `SUPERUSER`.

### B8 · Reportes (`reports/`) — 2 h · `feature/b8-reportes`
- Solo bloques `CONFIRMED`; tiempo = `adjusted_seconds ?? measured_seconds`.
- Rentabilidad por cliente (horas, costo = horas × costo del usuario, ingreso = horas × tarifa vigente ese día, margen y %), horas por cliente, proceso o usuario, actividad top, no registrado (frente a la jornada) y reprocesos por cliente y causa.
- ✅ Con el seed, un cliente sale con margen negativo.

### B9 · IA para "Sin clasificar" (solo si hay tiempo) — 1 h · `feature/b9-ia`
`POST /blocks/:id/suggest-client`: manda **solo** títulos y ejecutables + la lista de nombres de clientes; devuelve `{client_id, confianza}` y nunca asigna sola. Sin `AI_API_KEY` responde 404 y la web oculta el botón.
