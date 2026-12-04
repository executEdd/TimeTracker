# TT-SERVER: cómo funciona el sistema en el servidor

Cómo queda TimeTracker instalado en TT-SERVER, en qué se distingue de las laptops de desarrollo y qué falta. Los pasos de instalación están en la guía de Dev 1 (`deploy/servidor/` y `docs/despliegue-rds.md`).

## Qué corre en el servidor

| Pieza | Dónde | Notas |
|---|---|---|
| Backend (Nest) | `C:\TimeTracker\backend`, puerto 3000 | Compilado (`dist\main.js`) |
| Web (React) | `C:\TimeTracker\frontend`, puerto 5173 | Compilada; `/api` se reenvía al backend |
| Agente | `C:\Program Files\TimeTracker\timetracker-session.exe` | Uno por sesión de cada contador |
| Base de datos | **Supabase** (fuera del servidor) | El servidor necesita internet |
| Carpetas de clientes | `C:\Despacho`, compartida como `Despacho` | Cada usuario la ve como `Z:` |
| Aspel simulado | `C:\Demo\NOI.exe` y `COI.exe` | Accesos en el Escritorio público |
| Logs | `C:\ProgramData\TimeTracker\logs\` | `backend.log` y `web.log` |

Los contadores entran por **Escritorio Remoto** (`mstsc` → IP del servidor) y dentro de su sesión usan el agente y la web en `http://localhost:5173`.

## Laptops de desarrollo y servidor

| | Laptops de los desarrolladores | TT-SERVER |
|---|---|---|
| Para qué | Escribir y probar código | Dejar el sistema funcionando para los contadores |
| Cómo se arranca | A mano: `pnpm dev:backend`, `pnpm dev:frontend` | Solo, con tareas programadas |
| Modo | Desarrollo: los cambios se ven al instante; más lento y pesado | Producción: se compila una vez (`build`); ligero y rápido. Un cambio se ve solo al recompilar |
| Código | Cada quien en su rama `feature/...` | Solo lo que entró a `develop` |
| Si se cierra la ventana | Se detiene | Sigue: no depende de ninguna sesión |
| Base de datos | La misma de Supabase | La misma de Supabase |

En las laptops se construye el sistema; en el servidor se usa. Un cambio llega al servidor cuando entra a `develop` y el servidor vuelve a compilar.

Como la base es la misma, las pruebas de las laptops aparecen en los datos del servidor (por ejemplo, actividad de `Code.exe` en `contador1`).

## Desarrollar en el servidor

Desde diciembre de 2026 también se desarrolla en TT-SERVER, en una copia aparte del repo para no tocar lo que usan los contadores:

| | Producción | Desarrollo |
|---|---|---|
| Carpeta | `C:\TimeTracker` (solo `develop`) | `C:\Dev\TimeTracker` (ramas `feature/...`) |
| Backend | Puerto 3000 | Puerto **3001** (`PORT=3001` en su `backend\.env`) |
| Web | Puerto 5173 | Puerto **5174** |
| Bot de Telegram | Activo | Apagado: `TELEGRAM_BOT_TOKEN` comentado en su `.env` (solo un backend puede tenerlo) |

Arrancar la copia de desarrollo (en dos terminales, desde `C:\Dev\TimeTracker`):

```bash
pnpm dev:backend                                                     # http://localhost:3001
cd frontend && API_URL=http://localhost:3001 pnpm exec vite --port 5174 --strictPort
```

La web de desarrollo queda en `http://localhost:5174`. `API_URL` le dice a la web a qué backend mandar `/api`; sin ella, usa el 3000 (producción).

Para compilar el agente ya están instalados Rust (la versión de `agent/rust-toolchain.toml`) y Visual Studio Build Tools 2022 con C++. `pnpm build:agent` deja el `.exe` en `agent\target\release\`; se instala con `deploy\servidor\instalar-agente.ps1 -Exe <ruta>`.

Cuidado: la base de datos es la misma de producción. Lo que se pruebe en desarrollo (confirmar bloques, cambiar tarifas) cambia los datos reales.

## Arranque automático

Al encender o reiniciar el equipo todo se levanta solo, sin iniciar sesión:

| Tarea programada | Se activa | Corre como | Qué hace |
|---|---|---|---|
| `TimeTracker-backend` | Al encender el equipo | SYSTEM | Backend en el 3000; si se cae, se reinicia en 5 s |
| `TimeTracker-web` | Al encender el equipo | SYSTEM | Web en el 5173; si se cae, se reinicia en 5 s |
| `TimeTracker` | Al iniciar sesión cada usuario | Ese usuario, sin elevar | Abre el agente en su sesión |

Además, `mapear-z.bat` (carpeta Inicio de todos los usuarios) conecta `Z:` al iniciar sesión.

Comprobar:

```powershell
Get-ScheduledTask TimeTracker* | Select-Object TaskName, State
# TimeTracker = Ready, TimeTracker-backend = Running, TimeTracker-web = Running
```

Condiciones:

- **Internet**: sin conexión a Supabase el backend se queda reintentando.
- **IP**: si el router le da otra IP al reiniciar, las laptops no lo encuentran. Revisar con `ipconfig` o reservar la IP en el router.
- **Suspensión**: apagar y reiniciar está cubierto; si el equipo se suspende, todo se detiene mientras duerme. Está configurado para no suspenderse con el cargador conectado; ese ajuste se hizo a mano en Opciones de energía y ningún script lo aplica, así que hay que repetirlo si se reinstala el servidor.

## Cómo registra el agente

- Captura la ventana activa cada 2 s y envía al backend cada 30 s, sin abrir el panel.
- Un tramo se envía cuando **cambia la ventana**, cuando el usuario queda inactivo o al cerrar sesión. Mientras sigue en la misma ventana, ese tiempo no aparece todavía en la web (el panel sí lo muestra en vivo). Pendiente para Dev 1: enviar el tramo abierto cada 1 o 2 minutos.
- No hay horario: registra a cualquier hora. La "jornada" de Ajustes solo es el total de horas contra el que se compara el día.
- Sesión bloqueada o desconectada cuenta como inactividad: cerrar la ventana de Escritorio Remoto sin cerrar sesión deja de registrar.

## Empaquetado

Hoy el servidor descarga el código y lo compila (`git pull` + `build`). Alternativas evaluadas:

| Opción | Decisión |
|---|---|
| Compilar en el servidor (actual) | Se queda: ya funciona y es la más fácil de automatizar con `develop` |
| Paquete `.zip` compilado por GitHub Actions | Más adelante, para un despacho real |
| Docker | No: complica Windows Server y no encaja con RDS |
| Servicio de Windows | No aporta frente a las tareas programadas |

## Pendientes

- [ ] Actualización automática: una tarea que revise `develop` cada 5 min y, si hay commits nuevos, corra `actualizar-sistema.ps1`. Falta decidir el acceso al repo privado: llave de despliegue de solo lectura o la cuenta de Administrador.
- [ ] Cambiar `JWT_SECRET` del `.env` del servidor por un valor aleatorio largo.
- [ ] Cambiar la contraseña de la base de Supabase después de la demo.
- [ ] Aceptar la licencia de Excel con cada usuario (Administrador, `contador1`, `contador2`).
- [ ] Probar un reinicio real del servidor.
- [ ] Desde fuera de la red: usar una VPN (por ejemplo Tailscale); no abrir el 3389 del router a internet.
