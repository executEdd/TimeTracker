<p align="center">
  <img src="docs/img/conti-banner.svg" alt="TimeTracker, con Conti: tu tiempo se registra solo" width="100%">
</p>

<p align="center">
  <a href="#cómo-funciona">Cómo funciona</a> ·
  <a href="#ya-hay-un-cliente">Ya hay un cliente</a> ·
  <a href="#primeros-pasos">Primeros pasos</a> ·
  <a href="https://github.com/executEdd/TimeTracker/releases">Descargas</a> ·
  <a href="#documentación">Documentación</a>
</p>

**TimeTracker** registra en qué trabaja cada contador, reconoce de qué cliente es y le dice al despacho cuánto deja cada uno. Funciona igual en una laptop que en un servidor con Escritorio Remoto.

## Cómo funciona

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="frontend/src/assets/onboarding/revision.webp" alt="Revisión diaria"><br>
      <b>1. Registra y clasifica</b><br>
      El agente anota el programa, el archivo o la página. Cada contador revisa su día y lo confirma.
    </td>
    <td width="50%" valign="top">
      <img src="frontend/src/assets/onboarding/reportes.webp" alt="Reportes"><br>
      <b>2. Muestra la rentabilidad</b><br>
      Horas por cliente y actividad y, solo para administración, costo, ingreso y margen.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="frontend/src/assets/onboarding/conti.webp" alt="Conti"><br>
      <b>3. Conti ayuda</b><br>
      Sugiere clientes y responde preguntas, con la IA que elija el despacho. Es opcional.
    </td>
    <td valign="top">
      <img src="frontend/src/assets/onboarding/ajustes.webp" alt="Ajustes"><br>
      <b>4. El despacho decide</b><br>
      Horario de captura, inactividad, quién usa la IA y cuánto se conserva el detalle.
    </td>
  </tr>
</table>

> **Privacidad:** sin capturas de pantalla, sin registrar teclas y sin leer archivos ni mensajes. El agente empieza en pausa y no registra nada hasta que el usuario acepta el aviso.

## Ya hay un cliente

> [!IMPORTANT]
> Hoy el backend y la base corren en la propia computadora, y eso **solo sirve para demostraciones**. Para un cliente deben estar encendidos siempre y en internet. Cuesta **unos 32 dólares al mes**, más la firma del instalador y el abogado.

| Qué se paga | Aproximado, en dólares |
|---|---|
| Backend siempre encendido | Desde 7 al mes |
| Base de datos: Supabase Pro | 25 al mes |
| Firma Authenticode del instalador | Por cotizar |
| Abogado, para el aviso de privacidad | Por cotizar, una vez |
| IA de Conti | Opcional; según el uso, con la llave del despacho |

Precios del 12 de diciembre de 2026. Fuentes, alternativas y opción sin mensualidad: [docs/costos.md](docs/costos.md).

### Los pasos, en orden

**Antes de empezar:** cotiza la firma y el abogado. Es lo que más puede tardar.

- [ ] **1. Contrata** Supabase Pro y el hospedaje del backend.
- [ ] **2. Cambia los secretos:** un `JWT_SECRET` nuevo, largo y aleatorio, y la contraseña de la base.
- [ ] **3. Respalda la base y aplica las migraciones** con `prisma migrate deploy`.
- [ ] **4. Enciende el backend** con sus variables ([docs/produccion.md](docs/produccion.md)) y comprueba que responda por `https`.
- [ ] **5. Firma y publica el instalador** con esa dirección y una versión nueva, 2.1.1 o mayor ([docs/actualizaciones.md](docs/actualizaciones.md)).
- [ ] **6. Entra como administración:** completa el aviso de privacidad en Ajustes, crea a los usuarios y carga clientes y tarifas. Si quieren, conecta la IA.
- [ ] **7. Prueba en una laptop:** registrar, trabajar sin internet, suspender y recibir una actualización.
- [ ] **8. Instálalo en las demás.**

> [!CAUTION]
> Un minuto después de encenderse, y luego cada día, el backend **borra para siempre** el detalle de más de 90 días. Respalda antes del paso 4, y nunca lo corras en desarrollo con un `.env` que apunte a la base de un cliente.

> [!WARNING]
> El instalador de la [v2.1.0](https://github.com/executEdd/TimeTracker/releases/tag/v2.1.0) es de demostración: busca el backend en `localhost`. No lo entregues a un cliente.

## Primeros pasos

Para correrlo en tu computadora, sin costo.

**Necesitas**

- Node 26 y pnpm 12
- [rustup](https://rustup.rs): instala solo la versión de `agent/rust-toolchain.toml` la primera vez que corres `cargo`
- Docker (Postgres y Mailpit para desarrollo), usable sin `sudo`
- Para compilar el agente: Windows con WebView2

**Enciéndelo**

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

## Documentación

| Para | Documento |
|---|---|
| Entender el diseño | [docs/arquitectura.md](docs/arquitectura.md) |
| Saber por qué se decidió algo | [docs/decision-registro.md](docs/decision-registro.md) |
| Ponerlo en producción | [docs/produccion.md](docs/produccion.md) |
| Saber cuánto cuesta | [docs/costos.md](docs/costos.md) |
| Publicar versiones del agente | [docs/actualizaciones.md](docs/actualizaciones.md) |
| Revisar qué datos se guardan | [docs/privacidad.md](docs/privacidad.md) · [aviso para el personal](docs/aviso-privacidad.md) |

## Para quien desarrolla

```
agent/      Rust · app Tauri, una por sesión de Windows
backend/    NestJS + Prisma (PostgreSQL en Supabase)
frontend/   React + Vite: revisión diaria, catálogo, reportes
shared/     Contratos: evento (JSON Schema) y API (OpenAPI)
docs/       Arquitectura, decisiones, despliegue y privacidad
```

<details>
<summary><b>Tecnologías y versiones</b></summary>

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
| IA de Conti (la elige el despacho) | @anthropic-ai/sdk · openai | 1.16.0 · 7.72.0 |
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

</details>

<details>
<summary><b>Contratos entre componentes</b></summary>

- `shared/events.schema.json`: evento que envía el agente. Los ejemplos de `shared/fixtures/events/` lo amarran de los dos lados: el backend prueba que cumplen el esquema y el agente prueba que serializa exactamente esos archivos. Si cambias el evento, actualiza el esquema, los ejemplos y `agent/crates/common/src/event.rs`.
- `shared/api.openapi.yaml`: API del backend y fuente de verdad del contrato. Después de cambiarla, corre `pnpm gen:api` para regenerar `frontend/src/api/schema.d.ts` y súbelo; si después de correrlo `git status` muestra cambios, estaba desactualizado. El Swagger de `/docs` lo genera Nest desde el código y sirve para explorar, no es el contrato. `backend/test/api-contract.e2e-spec.ts` comprueba que las rutas de Nest y las del contrato sean las mismas (no necesita base de datos: `pnpm --filter backend test:e2e test/api-contract`); los cuerpos de las peticiones y respuestas todavía no se validan contra el contrato.
- `agent/crates/session/ui/src/bindings.ts`: tipos de los comandos de Tauri, generados por tauri-specta. Se regeneran con `pnpm dev:agent` o `cargo test` y van en el repo: si después de `cargo test` hay cambios, súbelos.

</details>

<details>
<summary><b>Actualizar versiones</b></summary>

- **Prisma:** `prisma`, `@prisma/client` y `@prisma/adapter-pg` van siempre en la misma versión. En npm, la etiqueta `latest` de `prisma` apunta a una RC de la 8: instala con versión explícita (`pnpm add -E prisma@7.x.y`), nunca con `--latest`.
- **Tauri:** el crate `tauri` y los paquetes `@tauri-apps/api` y `@tauri-apps/cli` deben compartir versión mayor.menor; se actualizan juntos. `tauri-specta` está fijado en una RC que exige una `specta` exacta (ver `agent/Cargo.toml`).
- **TypeScript:** backend y raíz siguen en 6.x hasta que sus herramientas soporten la 7 ([decisión 002](docs/decision-registro.md)).
- **Rust:** cambia `agent/rust-toolchain.toml`, corre `cargo clippy --workspace --all-targets` y corrige los avisos nuevos.
- **Paquetes recién publicados:** pnpm rechaza versiones con menos de un día en npm. Espera a que cumplan ese plazo en vez de agregar excepciones en `pnpm-workspace.yaml`.

</details>

<p align="center">
  <img src="frontend/public/conti.svg" alt="Conti" width="56">
</p>
