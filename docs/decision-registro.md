# Registro de decisiones

Cada entrada: fecha, decisión, motivo y estado.

## 001 · Nuevo stack · 2026-12-02

**Decisión:** el agente se reescribe en Rust (servicio de Windows + app Tauri por sesión). Backend en NestJS + Prisma sobre PostgreSQL en Supabase. Frontend en React + Vite.
**Motivo:** solo se apunta a Windows (servidores RDS); Rust + Tauri da un binario nativo pequeño, ícono en bandeja y WebView2 sin runtime extra.
**Estado:** aceptada. Se descartó el prototipo anterior en Python.

## 002 · TypeScript 6 en backend y en la generación de tipos · 2026-12-02

**Decisión:** frontend y UI del agente usan TypeScript 7.0.2. El backend y `openapi-typescript` (en la raíz) usan TypeScript 6.0.x.
**Motivo:** TypeScript 7 ya no expone la API de compilador en JavaScript. `@nestjs/cli`, `@nestjs/swagger`, `@nestjs/schematics`, `ts-jest` y `openapi-typescript` la necesitan y declaran `typescript` < 7.
**Estado:** propuesta. Revisar cuando esas herramientas soporten TypeScript 7.
