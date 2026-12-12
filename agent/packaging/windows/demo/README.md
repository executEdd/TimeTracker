# Datos de prueba para el agente

Scripts para probar la detección de clientes en un equipo con Windows y Excel, sin Aspel ni archivos reales. Se ejecutan en **PowerShell como Administrador**, desde esta carpeta.

| Script | Qué deja listo |
|---|---|
| `crear-archivos-prueba.ps1` | Por cada cliente del seed, en `C:\Despacho\Clientes\<CLIENTE>\2026\12_Diciembre\`: prenómina, papel de trabajo (xlsx), recibos (pdf) y factura (xml). En `C:\Despacho\Pendientes\`, 2 archivos sin cliente ("Sin clasificar"). Usa Excel por COM. |
| `instalar-aspel-demo.ps1` | `C:\Demo\NOI.exe` y `C:\Demo\COI.exe` (copias de `powershell.exe`), `C:\Demo\ventana.ps1` y 4 accesos directos de "Aspel" en el Escritorio público. |

```powershell
powershell -ExecutionPolicy Bypass -File .\crear-archivos-prueba.ps1
powershell -ExecutionPolicy Bypass -File .\instalar-aspel-demo.ps1
```

El catálogo del seed busca las carpetas en `Z:\Clientes\...`. Conecta `Z:` a `C:\Despacho` en una ventana **sin** permisos de administrador, para que la vea el agente; dura hasta cerrar la sesión de Windows:

```powershell
subst Z: C:\Despacho
```

## Qué debe detectar el backend (casos de `CLAUDE.md`)

| El contador abre | Cliente · proceso esperado | Regla |
|---|---|---|
| `Z:\Clientes\BS_ECOLOGICO\...\Prenomina_BS.xlsx` | BS Ecológico · Nómina | ruta (y alias `BS`) |
| Acceso "Aspel NOI - BS Ecologico" (`NOI.exe`, título con `Empresa 04`) | BS Ecológico · Nómina | encabezado de Aspel |
| Acceso "Aspel NOI - Planeta" | Planeta · Nómina | alias `PLANETA` en el título |
| `Z:\Pendientes\Reporte_Semanal.xlsx` o "Aspel COI - Sin cliente" | Sin clasificar | ninguna |

Al abrir un acceso directo, el Administrador de tareas (pestaña Detalles) debe mostrar `NOI.exe` o `COI.exe`.
