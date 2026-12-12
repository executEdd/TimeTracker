# Despliegue en TT-SERVER

Todo el sistema vive en el servidor: el backend, la web y el agente de cada sesión. Los empleados solo entran por Escritorio Remoto. La base de datos sigue en Supabase, o en un Postgres local (ver al final).

```
 Laptops ── Escritorio Remoto (3389) ──► TT-SERVER
                                         ├─ sesión contador1: Excel, Chrome, agente ─┐
                                         ├─ sesión contador2: Excel, Chrome, agente ─┼─► localhost:3000 backend ──► Supabase
                                         └─ tareas programadas (SYSTEM): backend :3000 y web :5173 ◄─┘
```

Los agentes encuentran el backend en `localhost`, su `config.json` por defecto: no hay que configurar nada por usuario ni abrir el puerto 3000.

Desde la versión 1.1, el backend también sale a internet a `api.anthropic.com` (Conti, la IA de la web, decisión 010) y a `api.telegram.org` (el bot para registrar actividades, decisión 011), solo si sus llaves están en el `.env`. El bot usa long polling: no hace falta IP pública ni abrir puertos.

## Lo que se pasa por privado (nunca por el repo)

| Qué | Lo da | Dónde va |
|---|---|---|
| `backend\.env` (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `PORT`) | Dev 1 | `C:\TimeTracker\backend\.env` |
| `ANTHROPIC_API_KEY`: llave de la Claude Console solo para el servidor (`TimeTracker TT-SERVER`). Sin ella, la web no muestra a Conti | Dev 1 | Una línea más en ese `.env` |
| `TELEGRAM_BOT_TOKEN`: token del bot (@BotFather). **Solo puede estar en un backend a la vez**: hay que quitarlo del `.env` de cualquier otra PC | Dev 3 | Una línea más en ese `.env` |

`GEMINI_API_KEY` se deja **vacía** en el servidor: con ella, las notas de voz del bot se mandan a Google (decisión 011). Sin ella, el bot pide que escriban o usen el dictado del teclado.

El agente ya no se pasa por privado: `timetracker-session.exe` se baja del [último Release](https://github.com/executEdd/TimeTracker/releases/latest) (hoy v2.0.0) (pide iniciar sesión en GitHub).

## Paso a paso

Todo en **PowerShell como Administrador**.

**0. Requisitos:** Windows Server 2025 con Escritorio Remoto y los usuarios `contador1` y `contador2` (R1 y R2), **Git for Windows**, **Node.js 26 LTS** (instalador de nodejs.org), Chrome y Excel. Abre Excel una vez con la cuenta de Administrador y acepta la licencia: `crear-archivos-prueba.ps1` lo usa.

**1. Clonar el repo** (pide iniciar sesión en GitHub, porque el repo es privado):
```powershell
git clone -b develop https://github.com/executEdd/TimeTracker.git C:\TimeTracker
```

**2. Copiar el `.env`** que te pasó Dev 1 a `C:\TimeTracker\backend\.env` y agregarle `ANTHROPIC_API_KEY` y `TELEGRAM_BOT_TOKEN` (arriba).

**3. Backend y web.** Revisa los requisitos, la conexión a la base y las llaves opcionales (Conti, bot y Gemini), compila y deja dos tareas que arrancan solas al encender el servidor. Termina con 3 líneas `OK`:
```powershell
powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\instalar-sistema.ps1
# con -AbrirWebEnRed, la web también se ve desde otras laptops en http://<IP>:5173 (con la IP, no con el nombre)
```

**4. Unidad `Z:`.** Comparte `C:\Despacho` y la mapea como `Z:` para cada usuario:
```powershell
powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\unidad-z.ps1
```

**5. Archivos de prueba y Aspel simulado** (R4 y R5):
```powershell
cd C:\TimeTracker\agent\packaging\windows
powershell -ExecutionPolicy Bypass -File .\demo\crear-archivos-prueba.ps1
powershell -ExecutionPolicy Bypass -File .\demo\instalar-aspel-demo.ps1
```

**6. Agente.** Baja `timetracker-session.exe` del último Release (hoy v2.0.0) a Descargas. El script instala WebView2 si falta, copia el `.exe` a `C:\Program Files\TimeTracker\`, crea el acceso en Inicio y registra la tarea "Al iniciar sesión" (`registrar-agente.ps1`):
```powershell
powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\instalar-agente.ps1 -Exe C:\Users\Administrador\Downloads\timetracker-session.exe
```
`configurar-agente.ps1` solo hace falta si el backend corre en otra máquina.

**7. Probar** con `contador1` y `contador2` entrando **a la vez**:
- A cada uno le aparece el ícono en la bandeja e inicia sesión en el agente con `contadorN@timetracker.test` / `demo123`.
- Cada uno abre su prenómina en `Z:\Clientes\...` y un acceso de Aspel.
- Cada uno revisa su día en `http://localhost:5173` y ve **solo lo suyo**.
- **Una cuenta, un agente:** si `contador1` intenta entrar al agente en la sesión de `contador2`, el agente avisa que la cuenta está abierta en otro equipo y usuario de Windows.
- **Conti:** el botón dorado abajo a la derecha de la web. Como `contador1`, "¿cuántas horas trabajé esta semana?" responde solo sus horas, y "¿cuál es el margen de Renacido?" dice que su cuenta no lo ve. Como `admin`, Reportes → Rentabilidad → "Explicar con Conti". En Revisión diaria, un bloque "Sin clasificar" → "Sugerir con Conti".
- **Bot de Telegram:** en la web, menú lateral → "Vincular Telegram"; en Telegram, mandarle al bot `/vincular <código>` y luego "Reunión con BS de 4 a 5". Aparece en Revisión diaria como actividad manual.
- **Reunión en el agente:** en el panel, Reunión → un cliente; usar la computadora 5 min seguidos → Aura pregunta "¿Sigues en la reunión?".
- Al reiniciar el servidor, todo vuelve a arrancar solo.

## Actualizar

- **Backend y web**, con lo último de `develop` (de 1 a 3 minutos; mientras tanto, los agentes guardan en su cola):
  ```powershell
  powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\actualizar-sistema.ps1
  ```
- **Agente:** se baja el `.exe` del Release nuevo y se corre otra vez `instalar-agente.ps1 -Exe ...`. Cierra los agentes abiertos y cada contador lo vuelve a abrir desde **Inicio > TimeTracker**.

### Pasar a la versión 1.1 un servidor que ya tiene la 1.0

La 1.1 trae Conti (IA en la web), el bot de Telegram, "una cuenta, un agente" (decisión 009) y las mejoras del agente. Las migraciones ya están aplicadas en Supabase.

1. Agrega `ANTHROPIC_API_KEY` y `TELEGRAM_BOT_TOKEN` a `C:\TimeTracker\backend\.env`, y deja `GEMINI_API_KEY` vacía.
2. Backend y web: `actualizar-sistema.ps1`. Revisa las llaves opcionales, instala lo nuevo (`grammy`, el SDK de Anthropic) y termina con 3 líneas `OK`.
3. Agente: baja el `.exe` del Release v1.1.0 y corre `instalar-agente.ps1 -Exe ...`.
4. Cada contador vuelve a iniciar sesión **una vez** en el agente y en la web: los tokens de la 1.0 dejan de servir (decisión 009).

## Si algo falla

| Síntoma | Qué hacer |
|---|---|
| `instalar-sistema.ps1`: "no llega a la base de datos" | La red bloquea el puerto de Supabase (6543). Prueba otra red, como el hotspot de un teléfono, o usa Postgres local (abajo) |
| Una línea `MAL` al comprobar | Revisa `C:\ProgramData\TimeTracker\logs\backend.log` o `web.log` |
| El agente no abre | Falta WebView2: vuelve a correr `instalar-agente.ps1` |
| El agente dice "Sin conexión" | El backend está caído (vuelve a correr `instalar-sistema.ps1`), o el `config.json` del usuario apunta a otra dirección: bórralo (`%LOCALAPPDATA%\TimeTracker\config.json`) y se vuelve a crear con `localhost` |
| La web no abre desde otra laptop | Hace falta `-AbrirWebEnRed` y entrar con la IP: con el nombre del equipo, Vite responde 403 |
| Un archivo de `Z:` sale "Sin clasificar" justo al entrar | El agente reintenta leer las carpetas de los clientes cada 30 s mientras `Z:` no esté conectada: espera medio minuto |
| Dos clientes tienen un archivo con el mismo nombre y sale "Sin clasificar" | El agente elige con los Recientes de Windows. Revisa que la política "No conservar el historial de documentos abiertos recientemente" esté apagada |
| La web no muestra a Conti (ni botones dorados) | Falta `ANTHROPIC_API_KEY` en el `.env`, o se agregó sin reiniciar: corre `actualizar-sistema.ps1` |
| Conti dice "Sin conexión con el servicio de IA" o "La llave de la IA no es válida" | El servidor no sale a `api.anthropic.com:443`, o la llave está mal o sin crédito (Claude Console → Billing) |
| El bot de Telegram no contesta o contesta a veces | El mismo `TELEGRAM_BOT_TOKEN` está en otro backend encendido (otra PC): quítalo de ahí |
| El agente dice que la cuenta está abierta en otra sesión | Es "una cuenta, un agente": cierra el agente ("Cerrar sesión") en la otra sesión de Windows que indica el aviso |

## Opción: base de datos local (sin internet)

Todo queda dentro del servidor, pero los respaldos quedan a cargo del equipo.

1. Instala **PostgreSQL 17** (instalador de postgresql.org) y crea la base `timetracker` con su usuario.
2. En `backend\.env`, pon `DATABASE_URL` y `DIRECT_URL` con `postgresql://<usuario>:<contraseña>@localhost:5432/timetracker`.
3. Carga las tablas, el catálogo y la historia de demo:
   ```powershell
   cd C:\TimeTracker
   pnpm --filter backend prisma migrate deploy
   pnpm --filter backend prisma db seed
   pnpm --filter backend demo
   ```
4. Corre `instalar-sistema.ps1` (paso 3).
