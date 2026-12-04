# Preparar TT-SERVER para la demo

Todo se ejecuta en el servidor, en **PowerShell como Administrador**, desde la carpeta del repo o desde una copia de `agent/packaging/windows/`. Los scripts no usan nada fuera de Windows Server 2025 y Excel.

| Paso | Script | Qué deja listo |
|---|---|---|
| R3 | `deploy\servidor\unidad-z.ps1` (en la raíz del repo) | `C:\Despacho` compartido como `Despacho`, con permiso de modificar para "Usuarios de escritorio remoto", y `mapear-z.bat` en el Inicio de todos los usuarios: cada sesión conecta `Z:`. |
| R4 | `demo\crear-archivos-prueba.ps1` | Por cada cliente del seed, en `Z:\Clientes\<CLIENTE>\2026\12_Diciembre\`: prenómina, papel de trabajo (xlsx), recibos (pdf) y factura (xml). En `Z:\Pendientes\`, 2 archivos sin cliente ("Sin clasificar"). Usa Excel por COM. |
| R5 | `demo\instalar-aspel-demo.ps1` | `C:\Demo\NOI.exe` y `C:\Demo\COI.exe` (copias de `powershell.exe`), `C:\Demo\ventana.ps1` y 4 accesos directos de "Aspel" en el Escritorio público. |
| R7 | `registrar-agente.ps1` | Tarea programada "TimeTracker": al iniciar sesión cualquier usuario abre el agente como ese usuario, sin elevar. `-Quitar` la elimina. |
| R8 | `configurar-agente.ps1 -Backend http://<ip>:3000 -Web http://<ip>:5173` | `config.json` de `contador1` y `contador2` con la IP del backend (UTF-8 sin BOM). |

```powershell
powershell -ExecutionPolicy Bypass -File <repo>\deploy\servidor\unidad-z.ps1
cd <repo>\agent\packaging\windows
powershell -ExecutionPolicy Bypass -File .\demo\crear-archivos-prueba.ps1
powershell -ExecutionPolicy Bypass -File .\demo\instalar-aspel-demo.ps1
# El agente lo instala <repo>\deploy\servidor\instalar-agente.ps1, que ya llama a registrar-agente.ps1.
# configurar-agente.ps1 solo hace falta si el backend corre en otra máquina:
powershell -ExecutionPolicy Bypass -File .\configurar-agente.ps1 -Backend http://<ip>:3000 -Web http://<ip>:5173
```

## Qué debe detectar el backend (casos de `CLAUDE.md`)

| El contador abre | Cliente · proceso esperado | Regla |
|---|---|---|
| `Z:\Clientes\BS_ECOLOGICO\...\Prenomina_BS.xlsx` | BS Ecológico · Nómina | ruta (y alias `BS`) |
| Acceso "Aspel NOI - BS Ecologico" (`NOI.exe`, título con `Empresa 04`) | BS Ecológico · Nómina | encabezado de Aspel |
| Acceso "Aspel NOI - Planeta" | Planeta · Nómina | alias `PLANETA` en el título |
| `Z:\Pendientes\Reporte_Semanal.xlsx` o "Aspel COI - Sin cliente" | Sin clasificar | ninguna |

## Comprobar

- R3: `contador1` cierra sesión, vuelve a entrar y en el Explorador ve `Z:\Clientes\`.
- R4: `contador1` abre `Z:\Clientes\BS_ECOLOGICO\2026\12_Diciembre\` y ve los 4 archivos.
- R5: al abrir un acceso directo, el Administrador de tareas (pestaña Detalles) muestra `NOI.exe` o `COI.exe`. Dev 1 confirma que el agente lo lee con su título.
- R7: `Get-ScheduledTask -TaskName TimeTracker`; al entrar `contador2`, su ícono aparece en la bandeja, y cada sesión tiene su propio `timetracker-session.exe`.
