# Dev 4 · Web (React + Vite + React Router + Tailwind)

**Tu misión:** la pantalla donde el contador revisa y confirma su día, y donde el jefe ve si cada cliente deja ganancia o pérdida. Es lo que más se ve en la demo.

**Tus archivos:** `frontend/src/`.
**Dependes de:** Dev 3 para la API real. **No lo esperes:** trabaja con datos simulados desde el minuto 60.

## Lo que ya existe (no lo rehagas)

- **React Router** en modo datos (decisión 004): `src/pages/index.ts` define las secciones (ruta, nombre y página) y alimenta tanto `src/routes.tsx` como el menú de `App.tsx`. Para agregar o quitar una sección, solo se toca `pages/index.ts` (y su prueba `routes.test.tsx`).
- **Cliente de la API:** `api` en `src/api/client.ts` (openapi-fetch, tipado con `schema.d.ts`). En desarrollo, `/api` se reenvía al backend (`vite.config.ts`). No edites `schema.d.ts` a mano: lo regenera Dev 3 con `pnpm gen:api`.
- Componentes vacíos para empezar: `components/BlockTable.tsx`, `ClientSelect.tsx`, `TimeEditor.tsx`.
- **Listo cuando** de todas tus tareas incluye: `pnpm --filter frontend test` y `pnpm lint` en verde.

## Hora 0 (con Dev 3)
Revisen juntos `shared/api.openapi.yaml`. Tú defiendes lo que necesita la pantalla: que `GET /blocks` traiga nombres de cliente y proceso, el color del proceso, `tools[]`, `origin`, `status`, `is_rework` y `rework_cause`.

## Tareas en orden

### W1 · Secciones, token y simulación — 1.5 h · `feature/w1-base`
- `pages/index.ts`: quitar **Reglas aprendidas** (`/reglas`, `LearnedRules.tsx`: el aprendizaje quedó fuera) y agregar **Usuarios y tarifas** (`/usuarios`). Actualizar `routes.test.tsx`.
- Middleware de `api` (`api.use({ onRequest })`) que agrega `Authorization: Bearer <token>`, y que con 401 manda al login.
- Simulación: si `VITE_MOCK=1`, un middleware que responde con datos de ejemplo de `src/api/mock.ts` (un día con 10 bloques, 2 "Sin clasificar").
- Menú según el rol: "Usuarios y tarifas" solo para `ADMIN` y `SUPERUSER`.
- ✅ Navega entre secciones con datos simulados.

### W2 · Login — 45 min · `feature/w2-login`
Ruta `/login` (fuera del menú): correo y contraseña → `POST /auth/login`; token en `localStorage`; sin token, redirige a `/login`.
- ✅ Con `contador1` no aparece "Usuarios y tarifas".

### W3 · Revisión diaria: la bandeja de conciliación (`/revision`) — 3 h ⭐ · `feature/w3-revision-diaria`
`BlockTable.tsx`, una fila por bloque:

| Columna | Comportamiento |
|---|---|
| ☐ | Selección múltiple |
| Cliente | Nombre, o **"Sin clasificar" en ámbar** con selector rápido (`ClientSelect.tsx`) |
| Proceso | Selector, con un punto del color del proceso |
| Trazabilidad | Íconos de las herramientas (Excel, NOI, Chrome, Teléfono); al expandir, archivos y URLs (`GET /blocks/:id/events`) |
| Tiempo | `HH:MM`; al hacer clic se edita y pide el motivo (`TimeEditor.tsx`) |
| Origen | Automático · Ajustado · Manual |
| Reproceso | ☐, y si se marca: "¿Quién lo causó? Cliente / Despacho" |

Arriba: selector de fecha, total del día frente a 8 h y "N sin clasificar". Los bloques confirmados se ven atenuados y no se editan.
- ✅ Reasignar, editar el tiempo y marcar reproceso funcionan con datos simulados.

### W4 · Acciones de la bandeja — 2 h ⭐ · `feature/w4-acciones`
- Barra al seleccionar: **Confirmar**, **Unir** (2 o más), **Dividir** (1; modal con minutos + cliente + proceso de la parte nueva), **Descartar**.
- Fijos: **Confirmar todo el día** y **+ Actividad manual** (cliente, proceso, fecha, duración h:mm, notas).
- ✅ Funciona contra el backend real (sin `VITE_MOCK`) en cuanto Dev 3 avise.

**→ Punto de control hora 8:** "Revisión diaria" muestra los bloques reales del agente.

### W5 · Catálogo (`/catalogo`) — 2 h · `feature/w5-catalogo`
- **Clientes:** nombre, RFC, tipo, responsable y listas editables (chips) de **alias**, **carpetas** y **empresas Aspel**.
- **Procesos:** nombre, color, **ejecutables**, **palabras clave** y **URLs**.

### W6 · Usuarios, costos y tarifas (`/usuarios`) — 1.5 h · `feature/w6-usuarios`
Usuarios (alta, rol, activo), costo por hora de cada usuario y tarifas por cliente con vigencia.

### W7 · Reportes (`/reportes`) — 3 h ⭐ · `feature/w7-reportes`
Filtro de fechas y pestañas:
1. **Rentabilidad:** por cliente, horas, costo, ingreso y margen (verde o rojo). Es lo primero de la demo.
2. **Actividad top:** barras horizontales de horas por proceso, con filtro por contador.
3. **Horas:** por cliente, proceso o contador.
4. **Tiempo no registrado:** por contador y día, frente a 8 h.
5. **Reprocesos:** por cliente, cuántos fueron del cliente y cuántos del despacho.

Gráficas con SVG propio o `recharts` (versión fija; si pnpm toca `minimumReleaseAgeExclude`, revierte y usa una anterior).

### W8 · Ajustes (`/ajustes`) — 30 min · `feature/w8-ajustes`
Umbral de inactividad (3 a 10 min) y jornada (horas).

### W9 · Si hay tiempo
Botón "Sugerir cliente con IA" en las filas "Sin clasificar" (B9 de Dev 3).
