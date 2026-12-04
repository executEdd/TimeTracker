# Despliegue en TT-SERVER

Todo el sistema vive en el servidor: el backend, la web y el agente de cada sesión. Los empleados solo entran por Escritorio Remoto. La base de datos sigue en Supabase, o en un Postgres local (ver al final).

```
 Laptops ── Escritorio Remoto (3389) ──► TT-SERVER
                                         ├─ sesión contador1: Excel, Chrome, agente ─┐
                                         ├─ sesión contador2: Excel, Chrome, agente ─┼─► localhost:3000 backend ──► Supabase
                                         └─ tareas programadas (SYSTEM): backend :3000 y web :5173 ◄─┘
```

Los agentes encuentran el backend en `localhost`, su `config.json` por defecto: no hay que configurar nada por usuario ni abrir el puerto 3000.

## Lo que se pasa por privado (nunca por el repo)

| Qué | Lo da | Dónde va |
|---|---|---|
| `backend\.env` (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `PORT`) | Dev 1 | `C:\TimeTracker\backend\.env` |
| `timetracker-session.exe` (lo compila Dev 1 con `pnpm build:agent`) | Dev 1 | Cualquier carpeta, por ejemplo Descargas: `instalar-agente.ps1` lo copia |

## Paso a paso

Todo en **PowerShell como Administrador**.

**0. Requisitos:** Windows Server 2025 con Escritorio Remoto y los usuarios `contador1` y `contador2` (R1 y R2), **Git for Windows**, **Node.js 26 LTS** (instalador de nodejs.org), Chrome y Excel. Abre Excel una vez con la cuenta de Administrador y acepta la licencia: `crear-archivos-prueba.ps1` lo usa.

**1. Clonar el repo** (pide iniciar sesión en GitHub, porque el repo es privado):
```powershell
git clone -b develop https://github.com/executEdd/TimeTracker.git C:\TimeTracker
```

**2. Copiar el `.env`** que te pasó Dev 1 a `C:\TimeTracker\backend\.env`.

**3. Backend y web.** Revisa los requisitos y la conexión a la base, compila y deja dos tareas que arrancan solas al encender el servidor. Termina con 3 líneas `OK`:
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

**6. Agente.** Instala WebView2 si falta, copia el `.exe` a `C:\Program Files\TimeTracker\`, crea el acceso en Inicio y registra la tarea "Al iniciar sesión" (`registrar-agente.ps1`):
```powershell
powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\instalar-agente.ps1 -Exe C:\Users\Administrador\Downloads\timetracker-session.exe
```
`configurar-agente.ps1` solo hace falta si el backend corre en otra máquina.

**7. Probar** con `contador1` y `contador2` entrando **a la vez**:
- A cada uno le aparece el ícono en la bandeja e inicia sesión en el agente con `contadorN@timetracker.test` / `demo123`.
- Cada uno abre su prenómina en `Z:\Clientes\...` y un acceso de Aspel.
- Cada uno revisa su día en `http://localhost:5173` y ve **solo lo suyo**.
- Al reiniciar el servidor, todo vuelve a arrancar solo.

## Actualizar

- **Backend y web**, con lo último de `develop` (de 1 a 3 minutos; mientras tanto, los agentes guardan en su cola):
  ```powershell
  powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\actualizar-sistema.ps1
  ```
- **Agente:** Dev 1 pasa el `.exe` nuevo y se corre otra vez `instalar-agente.ps1 -Exe ...`. Cierra los agentes abiertos y cada contador lo vuelve a abrir desde **Inicio > TimeTracker**.

## Si algo falla

| Síntoma | Qué hacer |
|---|---|
| `instalar-sistema.ps1`: "no llega a la base de datos" | La red bloquea el puerto de Supabase (6543). Prueba otra red, como el hotspot de un teléfono, o usa Postgres local (abajo) |
| Una línea `MAL` al comprobar | Revisa `C:\ProgramData\TimeTracker\logs\backend.log` o `web.log` |
| El agente no abre | Falta WebView2: vuelve a correr `instalar-agente.ps1` |
| El agente dice "Sin conexión" | El backend está caído (vuelve a correr `instalar-sistema.ps1`), o el `config.json` del usuario apunta a otra dirección: bórralo (`%LOCALAPPDATA%\TimeTracker\config.json`) y se vuelve a crear con `localhost` |
| La web no abre desde otra laptop | Hace falta `-AbrirWebEnRed` y entrar con la IP: con el nombre del equipo, Vite responde 403 |
| Un archivo de `Z:` sale "Sin clasificar" justo al entrar | El agente lee las carpetas de los clientes al arrancar y cada 10 min: si `Z:` aún no estaba conectada, espera o reabre el agente |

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
