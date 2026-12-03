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
