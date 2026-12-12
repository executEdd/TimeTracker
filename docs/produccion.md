# Puesta en producción

El sistema es el mismo en una laptop y en un servidor multisesión (Escritorio Remoto); solo cambia dónde se instala el agente (decisión 014).

| Pieza | Dónde corre |
|---|---|
| Agente y Dashboard | En el perfil de Windows de cada contador |
| Backend (NestJS) | Un solo proceso, con una dirección `https` que alcancen todas las computadoras |
| Web (opcional) | Cualquier hosting de archivos estáticos; el Dashboard del agente ya la incluye |
| Base de datos | PostgreSQL en Supabase |

Todavía no hay hospedaje del backend: se contrata cuando haya un cliente. Qué hay que pagar, en [costos.md](costos.md).

## Backend

`pnpm --filter backend build` y `node dist/main.js`, con las variables de `backend/.env.example`. Las que cambian en producción:

- `JWT_SECRET`: un valor aleatorio largo.
- `TRUST_PROXY`: cuántos proxies pone el hospedaje delante del backend (casi siempre 1). Sin esto, todos parecen entrar desde la misma dirección IP y comparten el límite de intentos de login.
- `CORS_ORIGINS`: la dirección de la web, si está en otro dominio que la API.
- `TELEGRAM_BOT_TOKEN`: en un solo backend encendido a la vez; si lo tienen dos, el bot contesta a veces.

Al desplegar una versión nueva, aplica las migraciones pendientes antes de arrancar el backend (`prisma migrate deploy`). Un minuto después de arrancar, y luego cada día, el backend **borra para siempre** el detalle más viejo que el plazo de Ajustes (90 días por omisión).

Lo primero que hace administración es entrar a la web y completar el aviso de privacidad en Ajustes: sin el nombre, el domicilio y el correo del despacho, los agentes no capturan.

## Agente

El instalador es por usuario y no pide permisos de administrador ([actualizaciones.md](actualizaciones.md)). Si falta WebView2, lo descarga.

- **Laptop:** se instala una vez en la cuenta de Windows del contador.
- **Servidor multisesión:** cada contador lo instala en su propia sesión. Los datos, la sesión y las actualizaciones de cada uno son independientes.

En los dos casos el agente se abre solo al iniciar sesión en Windows. El horario en que captura se cambia en la web (Ajustes) y llega a los agentes en unos 10 minutos.

Las carpetas de los clientes se buscan en la ruta que tenga el catálogo (por ejemplo `Z:\Clientes\...`): cada computadora debe verlas con esa misma ruta.

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| El agente dice "Sin conexión" | Que el backend responda y que `api_base_url` de `%LOCALAPPDATA%\TimeTracker\config.json` sea la correcta. Lo capturado se queda en la cola y se envía después |
| Dice "Sin registrar" | Falta iniciar sesión, que el contador acepte el aviso de privacidad o que administración lo complete en Ajustes |
| Dice "Fuera de horario" | El horario de captura en Ajustes |
| Un archivo de una unidad de red sale "Sin clasificar" justo al entrar | El agente reintenta cada 30 s mientras la unidad no esté conectada |
| Dos clientes tienen un archivo con el mismo nombre y sale "Sin clasificar" | El agente elige con los Recientes de Windows: que no esté activa la política "No conservar el historial de documentos abiertos recientemente" |
| "La cuenta está abierta en otra sesión" | Una cuenta, un agente (decisión 009): hay que cerrar sesión en el equipo que indica el aviso |
| "Demasiados intentos" al entrar | Son 10 cada 15 min por correo y dirección IP. Si le pasa a todos a la vez, falta `TRUST_PROXY` |
| No aparece Conti | Administración debe conectar una IA en Ajustes y, para los demás, encender "Todo el equipo puede usarla" |

## Pendientes

- [ ] Hospedar el backend con `https` (cuando haya un cliente) y publicar el primer release del agente.
- [ ] Firmar los ejecutables con Authenticode ([actualizaciones.md](actualizaciones.md)).
- [ ] Cambiar `JWT_SECRET` por un valor aleatorio largo y renovar la contraseña de la base de Supabase, pendiente desde la demo.
- [ ] Los pendientes legales de [privacidad.md](privacidad.md).
