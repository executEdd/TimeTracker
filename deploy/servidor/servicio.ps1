# Corre el backend o la web de TimeTracker y los vuelve a levantar si se caen.
# No se ejecuta a mano: lo abren las tareas programadas TimeTracker-backend y TimeTracker-web
# que registra instalar-sistema.ps1. La salida queda en C:\ProgramData\TimeTracker\logs\.

param(
    [Parameter(Mandatory = $true)] [ValidateSet('backend', 'web')] [string]$Servicio,
    [Parameter(Mandatory = $true)] [string]$Node
)

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logs = Join-Path $env:ProgramData 'TimeTracker\logs'
New-Item $logs -ItemType Directory -Force | Out-Null
$log = Join-Path $logs "$Servicio.log"

if ($Servicio -eq 'backend') {
    # Nest lee backend\.env de la carpeta actual.
    $carpeta = Join-Path $repo 'backend'
    $argumentos = 'dist\main.js'
}
else {
    # La web compilada; /api se reenvía al backend (proxy de vite.config.ts), igual que en desarrollo.
    $carpeta = Join-Path $repo 'frontend'
    $argumentos = 'node_modules\vite\bin\vite.js preview --host --port 5173 --strictPort'
}

while ($true) {
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 10MB) { Move-Item $log "$log.anterior" -Force }
    Add-Content $log "$(Get-Date -Format s) arranca $Servicio" -Encoding UTF8
    # cmd hace la redirección: así la salida de node queda tal cual en el log.
    $proceso = Start-Process "$env:SystemRoot\System32\cmd.exe" -WorkingDirectory $carpeta -NoNewWindow -Wait -PassThru `
        -ArgumentList "/d /s /c `"`"$Node`" $argumentos >> `"$log`" 2>&1`""
    Add-Content $log "$(Get-Date -Format s) $Servicio se detuvo (codigo $($proceso.ExitCode)); se reinicia en 5 s" -Encoding UTF8
    Start-Sleep -Seconds 5
}
