# Despliegue en servidores RDS

> Pendiente de completar.

## Requisitos del servidor

- Windows Server con Remote Desktop Services.
- Runtime de WebView2 (no viene en todas las versiones de Windows Server; el MSI debe instalarlo o comprobarlo).

## Instalación

```powershell
msiexec /i TimeTracker.msi /qn
```

El MSI es per-machine (`ALLUSERS=1`): instala la app de sesión en `Program Files\TimeTracker` y una tarea programada "Al iniciar sesión" que la abre en cada sesión de usuario (decisión 005).

## Verificación

- La tarea programada existe: `Get-ScheduledTask -TaskName TimeTracker`.
- Cada usuario conectado por RDP tiene su propio proceso `timetracker-session.exe`.

## Actualización y desinstalación

Pendiente.
