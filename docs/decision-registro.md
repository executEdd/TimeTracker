# Registro de decisiones

Cada entrada: fecha, decisión, motivo y estado.

## 001 · Nuevo stack · 2026-12-02

**Decisión:** el agente se reescribe en Rust (servicio de Windows + app Tauri por sesión). Backend en NestJS + Prisma sobre PostgreSQL en Supabase. Frontend en React + Vite.
**Motivo:** solo se apunta a Windows (servidores RDS); Rust + Tauri da un binario nativo pequeño, ícono en bandeja y WebView2 sin runtime extra.
**Estado:** aceptada. Se descartó el prototipo anterior en Python.

## 002 · TypeScript 6 en backend y en la generación de tipos · 2026-12-02

**Decisión:** frontend y UI del agente usan TypeScript 7.0.2. El backend y `openapi-typescript` (en la raíz) usan TypeScript 6.0.x.
**Motivo:** TypeScript 7 ya no expone la API de compilador en JavaScript, y las herramientas del backend la usan. `@nestjs/cli` trae su propio `typescript ~6.0.2`; `@nestjs/swagger` (`^5.5 || ^6`), `@nestjs/schematics` (`^6`) y `ts-jest` (`<7`) lo piden como dependencia par. `openapi-typescript` 7.13 pide `^5.x`, pero con la 6 genera el mismo `schema.d.ts`; ese aviso de pnpm se acepta en `pnpm-workspace.yaml` (`peerDependencyRules`).
**Estado:** propuesta. Revisar cuando esas herramientas soporten TypeScript 7.

## 003 · Biome para formato y lint de TypeScript · 2026-12-03

**Decisión:** Biome 2.6.9 formatea y revisa TypeScript, JSON y CSS en todo el repo (`biome.json`, `pnpm lint`). Rust sigue con rustfmt y clippy.
**Motivo:** typescript-eslint 8.74 exige `typescript < 6.1`, así que no puede revisar el frontend ni la UI del agente, que usan TS 7. Biome no depende del compilador de TypeScript y es un solo binario para todo el repo. En el backend se apaga `useImportType`: la inyección de dependencias de Nest necesita los imports de clases como valores.
**Estado:** propuesta.

## 004 · React Router en el frontend · 2026-12-03

**Decisión:** react-router 8.5.3 en modo datos (`createBrowserRouter`). Cada sección tiene su URL: `/revision`, `/reportes`, `/catalogo`, `/reglas`, `/ajustes`.
**Motivo:** enlaces directos y recarga sin perder la sección; el modo datos permite usar loaders cuando lleguen las llamadas a la API.
**Estado:** aceptada.

## 005 · Sin servicio de Windows: el agente arranca con una tarea programada · 2026-12-03

**Decisión:** el agente de sesión se abre con una tarea programada "Al iniciar sesión", una instancia por sesión (`tauri-plugin-single-instance`). `crates/service` sale del workspace (`exclude`) pero se conserva.
**Motivo:** el servicio exige lanzar procesos como el usuario desde SYSTEM (`WTSQueryUserToken` + `CreateProcessAsUser`), solo se prueba en un RDS real y casi no se ve en la demo. La app detecta por su cuenta el bloqueo y la desconexión (`WTSRegisterSessionNotification`). Se pierde el relanzamiento automático si el usuario cierra la app o esta falla.
**Estado:** aceptada. Revisar para producción si hace falta que el registro no se pueda saltar.

## 006 · SQLite normal con el payload cifrado con DPAPI · 2026-12-03

**Decisión:** `rusqlite` con `bundled` en lugar de SQLCipher. El payload de cada evento se guarda como BLOB cifrado con DPAPI de usuario; `event_id`, fechas y estado de sincronización quedan en claro.
**Motivo:** protege igual lo sensible (título, ruta, URL) frente a otros usuarios del servidor y quita la compilación de SQLCipher con OpenSSL en Windows. Un registro corrupto solo pierde ese evento.
**Estado:** aceptada.

## 009 · Motion y lucide-react en la UI del agente · 2026-12-03

**Decisión:** la UI del agente (`agent/crates/session/ui`) usa `motion` 14.14.0 (antes Framer Motion, import `motion/react`) para las animaciones del panel y `lucide-react` 1.85.0 para los íconos. Motion se carga con `LazyMotion` + `domAnimation` y `MotionConfig reducedMotion="user"`. La 007 y la 008 quedan para Dev 3 (T0.4).
**Motivo:** entradas, cambios de contenido (`AnimatePresence`), el cronómetro que sube dígito a dígito y la respuesta de los botones salen con poco código y respetando "reducir movimiento" de Windows; lucide da un solo set de íconos de línea. El paquete de la UI sube de ~77 KB a ~115 KB gzip, aceptable en una app de escritorio que lo carga localmente.
**Estado:** aceptada.

## 010 · La web en grafito oscuro, con Motion y Aura compartida · 2026-12-03

**Decisión:** el frontend web usa los mismos tokens de color del panel del agente (grafito oscuro, un acento dorado, positivo, negativo y aviso), componentes propios en `frontend/src/components/ui/` en lugar del vidrio y las píldoras, y `motion` 14.14.0 como la UI del agente (decisión 009). Aura se toma de `agent/crates/session/ui/src/aura` con el alias `@aura` de Vite, sin copiarla; se registra en `main.tsx` y no en las pruebas (que renderizan en Node).
**Motivo:** que la web y el agente se vean como un solo producto, quitar estilos repetidos y mezclados entre páginas, y reemplazar `window.confirm` por confirmaciones con el estilo de la app.
**Estado:** aceptada.
