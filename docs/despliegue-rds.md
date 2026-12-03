# Despliegue en servidores RDS

> Pendiente de completar.

## Requisitos del servidor

- Windows Server con Remote Desktop Services.
- Runtime de WebView2 (no viene en todas las versiones de Windows Server; el MSI debe instalarlo o comprobarlo).

## Instalación

```powershell
msiexec /i TimeTracker.msi /qn
```

El MSI es per-machine (`ALLUSERS=1`): instala el servicio `TimeTrackerService` como SYSTEM y la app de sesión en `Program Files\TimeTracker`.

## Verificación

- El servicio está en ejecución: `Get-Service TimeTrackerService`.
- Cada usuario conectado por RDP tiene su propio proceso `timetracker-session.exe`.

## Actualización y desinstalación

Pendiente.
