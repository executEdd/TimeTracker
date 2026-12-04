# R7 · Arranque del agente en cada sesión (decisión 005).
#
# Ejecutar como Administrador en TT-SERVER, después de instalar el MSI:
#   powershell -ExecutionPolicy Bypass -File .\registrar-agente.ps1
#   powershell -ExecutionPolicy Bypass -File .\registrar-agente.ps1 -Quitar   # la elimina
#
# Crea la tarea programada "TimeTracker": al iniciar sesión cualquier usuario, abre
# timetracker-session.exe como ESE usuario, sin privilegios elevados. Cada sesión RDS tiene
# su propia instancia (MultipleInstances = Parallel); el agente evita duplicados dentro de
# la misma sesión con tauri-plugin-single-instance.

param(
    [string]$Exe = "$env:ProgramFiles\TimeTracker\timetracker-session.exe",
    [switch]$Quitar
)

$ErrorActionPreference = 'Stop'
$nombre = 'TimeTracker'

if ($Quitar) {
    Unregister-ScheduledTask -TaskName $nombre -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Tarea $nombre eliminada."
    return
}

if (-not (Test-Path $Exe)) {
    Write-Warning "No existe $Exe. La tarea se crea igual, pero falla hasta instalar el MSI."
}

# Grupo local "Usuarios" por su SID (S-1-5-32-545), así funciona con Windows en español o inglés.
$sid = New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-545'
$usuarios = $sid.Translate([Security.Principal.NTAccount]).Value

$accion = New-ScheduledTaskAction -Execute $Exe -WorkingDirectory (Split-Path $Exe)
$disparador = New-ScheduledTaskTrigger -AtLogOn                    # cualquier usuario
$principal = New-ScheduledTaskPrincipal -GroupId $usuarios -RunLevel Limited
$ajustes = New-ScheduledTaskSettingsSet `
    -MultipleInstances Parallel `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -Priority 7

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador `
    -Principal $principal -Settings $ajustes `
    -Description 'Abre el agente TimeTracker en la sesion de cada usuario.' -Force | Out-Null

Write-Host "Tarea $nombre registrada para '$usuarios'. Verifica con: Get-ScheduledTask -TaskName $nombre"
