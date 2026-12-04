# Deja el backend y la web de TimeTracker corriendo en TT-SERVER y arrancando solos al encender el
# servidor. Los agentes de todas las sesiones los encuentran en localhost (su config.json por
# defecto), así que no hay que configurar nada por usuario ni abrir el puerto 3000.
#
# Ejecutar como Administrador, con el repo en C:\TimeTracker y backend\.env ya copiado:
#   powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\instalar-sistema.ps1
#   ...\instalar-sistema.ps1 -AbrirWebEnRed   además abre el 5173 para ver la web desde otras laptops
#   ...\instalar-sistema.ps1 -Quitar          detiene y elimina las dos tareas
#
# Revisa los requisitos (Node 26, pnpm, .env, conexión a la base), instala, compila y registra dos
# tareas programadas "Al iniciar el sistema" que corren como SYSTEM: TimeTracker-backend (puerto
# 3000) y TimeTracker-web (5173). Se puede volver a ejecutar.

param([switch]$AbrirWebEnRed, [switch]$Quitar)

. "$PSScriptRoot\comun.ps1"
Assert-Administrador

if ($Quitar) {
    Stop-Sistema
    foreach ($s in $Servicios.Keys) {
        Unregister-ScheduledTask -TaskName "TimeTracker-$s" -Confirm:$false -ErrorAction SilentlyContinue
    }
    Write-Host 'Tareas TimeTracker-backend y TimeTracker-web eliminadas.'
    return
}

Write-Paso 'Requisitos'
$node = Get-Node
Write-Host "Node $((& $node -v).Trim()) en $node"
$pnpm = Get-Pnpm
Write-Host "pnpm $(((& $pnpm -v) | Out-String).Trim())"

$archivoEnv = Join-Path $Repo 'backend\.env'
if (-not (Test-Path $archivoEnv)) {
    throw "Falta $archivoEnv. Copia ahi el .env que te paso Dev 1 por privado (nunca va en el repo)."
}
$contenido = Get-Content $archivoEnv -Raw
foreach ($variable in 'DATABASE_URL', 'JWT_SECRET') {
    if ($contenido -notmatch "(?m)^\s*$variable\s*=") { throw "backend\.env no tiene $variable." }
}
# Host y puerto de DATABASE_URL (la contraseña no se muestra). La red puede bloquear el 6543.
if ($contenido -match '(?m)^\s*DATABASE_URL\s*=\s*"?[^@\s]+@([^:/\s]+):(\d+)') {
    $servidorDb = $Matches[1]
    $puertoDb = [int]$Matches[2]
    if (-not (Test-NetConnection $servidorDb -Port $puertoDb -InformationLevel Quiet -WarningAction SilentlyContinue)) {
        throw "El servidor no llega a la base de datos (${servidorDb}:$puertoDb). La red puede estar bloqueando ese puerto: prueba otra red o usa Postgres local (docs\despliegue-rds.md)."
    }
    Write-Host "Base de datos alcanzable: ${servidorDb}:$puertoDb"
}
Test-Opcionales

Write-Paso 'Deteniendo lo que este corriendo'
Stop-Sistema

Write-Paso 'Instalando dependencias y compilando (unos minutos)'
Build-Sistema $pnpm

Write-Paso 'Tareas programadas (arrancan solas al encender el servidor)'
$powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$script = Join-Path $PSScriptRoot 'servicio.ps1'
foreach ($s in $Servicios.Keys) {
    $accion = New-ScheduledTaskAction -Execute $powershell `
        -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Servicio $s -Node `"$node`""
    $disparador = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
    $ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable `
        -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName "TimeTracker-$s" -Action $accion -Trigger $disparador -Principal $principal `
        -Settings $ajustes -Description "TimeTracker: $s en el puerto $($Servicios[$s])." -Force | Out-Null
    Write-Host "OK   TimeTracker-$s (puerto $($Servicios[$s]))"
}

if ($AbrirWebEnRed) {
    $regla = 'TimeTracker web (5173)'
    if (-not (Get-NetFirewallRule -DisplayName $regla -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName $regla -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow | Out-Null
    }
    Write-Host "Firewall: abierto el 5173 ($regla)"
}

Write-Paso 'Arrancando y comprobando'
Start-Sistema
Test-Sistema

$ips = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' }).IPAddress
Write-Host "`nListo. En las sesiones de los contadores: http://localhost:5173" -ForegroundColor Green
if ($AbrirWebEnRed) { $ips | ForEach-Object { Write-Host "Desde otras laptops (con la IP, no con el nombre): http://${_}:5173" } }
Write-Host "Logs: $Logs"
