# Plan del hackathon: análisis y tareas

24 horas · 4 desarrolladores + 1 de redes · con ayuda de IA.
Ante cualquier duda manda el [`CLAUDE.md`](../CLAUDE.md) de la raíz. Decisiones en [decision-registro.md](decision-registro.md); arquitectura en [arquitectura.md](arquitectura.md). **Las tareas vigentes de cada persona están en [`docs/tareas/`](tareas/README.md).**

---

## 1. Análisis

### 1.1 El problema del despacho

Lo que dijeron en la junta, en orden de importancia:

1. **Rentabilidad por cliente.** Cobran una cuota mensual y no saben si cubre las horas que le dedican. "Cobro 2 pesos y quizá gasto 4".
2. **Reprocesos.** Quieren saber cuántas veces rehacen algo (por ejemplo, una nómina con incidencias que llegaron tarde) y si la causa fue el cliente o el despacho.
3. **Fortalezas del equipo.** Cuál es la actividad top del despacho y en qué es más fuerte cada contador.
4. **No depender de la memoria.** Hoy capturan a mano al final del día y se les olvida. Lo quieren automático, incluido el trabajo fuera de la computadora (llamadas, juntas, visitas de la autoridad).

### 1.2 Fuentes y en qué se contradicen

| Tema | Especificación (PDF) | Junta | Qué hacemos |
|---|---|---|---|
| Dónde corre el agente | PCs con Windows y macOS | Trabajan en un servidor por Escritorio Remoto | **Servidor RDS**, una instancia por sesión. Solo Windows. |
| Clasificación | Reglas en 4 niveles | "La IA de LIA" agrupa | **Reglas**, y la IA solo sugiere en lo que no se clasificó |
| Fuera de pantalla | Aviso de inactividad + captura manual | Lo más automático posible: botón "en reunión", chatbot | Aviso + **botones rápidos** + manual. Chatbot al final. |
| IA | No la menciona | La quieren, pero les preocupan el costo y la ley de datos personales | Mínima y solo con títulos de ventana, nunca contenido |
| Reprocesos | No aparecen | Segundo problema más importante | **Entran** |
| Rentabilidad | Se da por hecha en "la plataforma" | Es el problema número 1 | **Entra**: tarifa por cliente y costo por hora |
| A dónde van los datos | A "la plataforma del despacho" | A su sistema actual | **Plataforma propia en Supabase.** No tenemos acceso a su Firebase. |

### 1.3 Qué tomamos de su sistema (`Contability_Project`)

Solo como referencia, sin conectarnos:

- **Roles:** `OPERATOR`, `SUPERVISOR`, `ADMIN`, `SUPERUSER` (en `src/models/index.ts`).
- **Cliente:** nombre, tipo (persona física o moral), estado, régimen, responsable.
- **Tarifa por cliente con vigencia** (`ClientRate`) y **costo por hora por usuario** (`UserCost`, que solo ven Administrador y Superusuario).
- **Rentabilidad:** horas × costo frente a horas × tarifa (`src/modules/reports/profitability.ts`).
- Lo que **no** tienen y nosotros sí: detectar cliente y proceso, consolidar por [cliente + proceso], captura fuera del navegador, reprocesos.

### 1.4 Cómo se ve la solución

```
 Servidor RDS (Windows Server)                    Nuestro backend               Navegador
 ┌───────────────────────────────┐               ┌───────────────────┐         ┌─────────────────┐
 │ Sesión contador1              │  HTTPS + JWT  │ NestJS + Prisma   │  REST   │ Web React       │
 │  Agente Rust/Tauri ──────────────────────────▶│  ingest           │◀────────│  Mi día         │
 │   captura · tramos · inactiv. │               │  clasificación    │         │  Catálogos      │
 │   SQLite + DPAPI · sync       │               │  consolidación    │         │  Usuarios       │
 │   ícono + mini panel          │               │  conciliación     │         │  Tarifas        │
 ├───────────────────────────────┤               │  reportes         │         │  Reportes       │
 │ Sesión contador2 (igual)      │               └────────┬──────────┘         └─────────────────┘
 └───────────────────────────────┘                        │
                                                   PostgreSQL (Supabase)
```

---

## 2. Hora 0: contratos (los 4 devs juntos, 1 hora máximo)

Sin esto nadie puede trabajar en paralelo. **Responsable de cerrarlo: Dev 3.** Al terminar, PR `feature/t0-contratos` a `develop`; se aprueba y todos hacen pull.

### T0.1 Ampliar el evento (`shared/events.schema.json` + `agent/crates/common/src/event.rs`)

Al contrato actual le faltan campos para la captura manual, los botones rápidos y el resultado del aviso de inactividad. Agregar:

| Campo | Tipo | Para qué |
|---|---|---|
| `client_id` | uuid, opcional | Actividad manual, botón rápido o tiempo inactivo reasignado: el usuario eligió el cliente |
| `process_id` | uuid, opcional | Igual, el proceso elegido |
| `idle_resolution` | `discard` · `keep` · `reassign`, obligatorio si `kind = idle` | Qué decidió el usuario en el aviso de inactividad |

Reglas: con `discard`, el backend guarda el evento pero no le suma tiempo a ningún bloque. Con `keep`, el tiempo se suma al bloque anterior. Con `reassign`, el tiempo va al `client_id` + `process_id` del evento.
Listo cuando: `cargo test -p timetracker-common` pasa con un caso nuevo por cada `kind`.

### T0.2 Fijar la API (`shared/api.openapi.yaml`)

Escribir **solo las rutas y los esquemas**, sin implementar. Después, `pnpm gen:api`.

| Método y ruta | Quién la usa | Qué hace |
|---|---|---|
| `POST /auth/login` | Agente, web | `{email, password}` → `{access_token, user}` |
| `GET /me` | Agente, web | Usuario actual con su rol |
| `POST /ingest/events` | Agente | Ya existe. Lote de eventos, idempotente. |
| `POST /classification/preview` | Agente | `{window}` → `{client, process}`, para mostrar en el mini panel qué se detecta ahora |
| `GET /agent/summary?date=` | Agente | `{total_seconds, unclassified_blocks}` para "Hoy: 5h 12m (3 sin clasificar)" |
| `GET /catalog/clients` · `POST` · `PATCH /:id` | Web, agente | Clientes, con `aliases[]`, `folder_paths[]`, `aspel_companies[]` y `rfc` |
| `GET /catalog/processes` · `POST` · `PATCH /:id` | Web, agente | Procesos, con `executables[]`, `keywords[]`, `url_patterns[]` |
| `GET /users` · `POST` · `PATCH /:id` | Web (Administrador) | Usuarios y roles |
| `PUT /users/:id/cost` | Web (Administrador) | Costo por hora |
| `GET /rates` · `POST` · `DELETE /:id` | Web (Administrador) | Tarifas por cliente con vigencia |
| `GET /blocks?date=&user_id=` | Web | Bloques del día. Un operador solo ve los suyos. |
| `GET /blocks/:id/events` | Web | Trazabilidad: archivos, URLs y programas del bloque |
| `POST /blocks` | Web, agente | Actividad manual |
| `PATCH /blocks/:id` | Web | Reasignar cliente o proceso, ajustar tiempo con motivo, notas, marcar reproceso |
| `POST /blocks/confirm` | Web | `{ids}` o `{date}` para confirmar todo el día |
| `POST /blocks/merge` | Web | `{ids}` → un solo bloque |
| `POST /blocks/:id/split` | Web | `{seconds, client_id, process_id}` → dos bloques |
| `POST /blocks/:id/discard` | Web | Descartar |
| `GET /reports/profitability?from=&to=` | Web | Por cliente: horas, costo, ingreso y margen |
| `GET /reports/hours?from=&to=&group_by=client\|process\|user` | Web | Horas confirmadas agrupadas |
| `GET /reports/top-activities?from=&to=` | Web | Ranking de procesos por horas, total y por contador |
| `GET /reports/unregistered?from=&to=` | Web | Horas registradas frente a la jornada (8 h) por contador y día |
| `GET /reports/rework?from=&to=` | Web | Reprocesos por cliente y por causa (cliente o despacho) |

### T0.3 Modelo de datos (Prisma, base para Dev 3)

| Tabla | Campos clave |
|---|---|
| `User` | id, name, email (único), password_hash, role (`OPERATOR`·`SUPERVISOR`·`ADMIN`·`SUPERUSER`), active |
| `UserCost` | user_id, hourly_cost (MXN) |
| `Client` | id, name, rfc, type, status, responsible_user_id, aliases[], folder_paths[], aspel_companies[] |
| `ClientRate` | id, client_id, hourly_rate (MXN), valid_from, valid_to (null = vigente) |
| `Process` | id, name, color, executables[], keywords[], url_patterns[], is_external, active |
| `Event` | id (= event_id del agente), user_id, kind, started_at, ended_at, process_name, window_title, file_path, url, tab_title, external_type, idle_resolution, note, client_id, process_id, classified_by (`FOLDER`·`HEADER`·`ALIAS`·`TEMPORAL`·`USER`·`AI`·`NONE`), block_id |
| `Block` | id, user_id, date (día local, zona `America/Mexico_City`), client_id, process_id, measured_seconds, adjusted_seconds, adjust_reason, origin (`AUTO`·`ADJUSTED`·`MANUAL`), status (`PENDING`·`CONFIRMED`·`DISCARDED`), tools[], notes, is_rework, rework_cause (`CLIENT`·`FIRM`), confirmed_at |
| `Setting` | key, value: umbral de inactividad (5 min), jornada (8 h) |

Un bloque **confirmado no se recalcula** aunque lleguen eventos tarde. Esos eventos abren un bloque nuevo pendiente.

### T0.4 Datos de demo (seed)

Clientes: **BS Ecológico** (alias "BS", carpeta `Z:\Clientes\BS_ECOLOGICO`, Aspel "Empresa 04"), **Planeta**, **Renacido**, **Luis Fernández**, **Verónica Téllez**.
Procesos: Nóminas, Impuestos, Facturación, Envío de información, Defensa fiscal, Reunión, Llamada, Visita de autoridad.
Usuarios: `admin`, `contador1`, `contador2`, con tarifas y costos distintos para que la rentabilidad muestre un cliente con ganancia y otro con pérdida.

---

## 3. Tareas por persona

Las tareas, con sus IDs, tiempos, ramas y criterios de éxito, están en un archivo por persona:

| Persona | Archivo |
|---|---|
| Dev 1 · Agente: captura | [tareas/dev1-agente-captura.md](tareas/dev1-agente-captura.md) |
| Dev 2 · Agente: app y datos | [tareas/dev2-agente-app.md](tareas/dev2-agente-app.md) |
| Dev 3 · Backend | [tareas/dev3-backend.md](tareas/dev3-backend.md) |
| Dev 4 · Web | [tareas/dev4-web.md](tareas/dev4-web.md) |
| Redes · Infra y demo | [tareas/redes-infra.md](tareas/redes-infra.md) |

---

## 4. Cronograma y puntos de control

| Hora | Qué | Quién verifica |
|---|---|---|
| 0–1 | Contratos T0 en `develop` | Dev 3 |
| 8 | **Integración 1:** un evento real del agente llega al backend y se ve en Mi día | Todos |
| 14 | **Integración 2:** en el servidor RDS con 2 usuarios; desconectar la red no pierde eventos | Redes + Devs 1 y 2 |
| 20 | **Congelar funciones**; desde aquí solo se corrigen errores | Todos |
| 22–24 | Presentación y ensayo | Todos |

## 5. Reglas de trabajo

- Rama `feature/<tarea>` desde `develop` y PR a `develop`; nunca push directo a `main` ni a `develop`. Commits en inglés con Conventional Commits. Revisión rápida de otra persona.
- **Los contratos de `shared/` solo los cambia Dev 3**, avisando al equipo. Después de cambiar la API: `pnpm gen:api`.
- Nada de secretos en el repo: `.env` solo local.
- Si una tarea lleva más de 1 h atorada, se avisa y se usa el plan B (están en el plan del equipo, sección de riesgos).
- Privacidad, por el documento: sin capturas de pantalla, sin registro de teclas y sin leer el contenido de celdas o mensajes. Solo metadatos de ventanas.
