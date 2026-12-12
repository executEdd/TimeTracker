# Instala o actualiza el agente en TT-SERVER. Es el camino probado; el MSI (agent\packaging\windows\installer.wxs, D2.10) hace lo mismo pero aún no se prueba:
#   1. instala WebView2 si falta (sin él, el agente no abre);
#   2. copia el .exe a C:\Program Files\TimeTracker\ (si está abierto en alguna sesión, lo cierra);
#   3. crea el acceso "TimeTracker" en el menú Inicio, para volver a abrirlo si alguien lo cierra;
#   4. registra la tarea "Al iniciar sesión" con registrar-agente.ps1 (R7).
#
# Ejecutar como Administrador, con el .exe que compiló Dev 1 (pnpm build:agent):
#   powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\instalar-agente.ps1 -Exe C:\Users\Administrador\Downloads\timetracker-session.exe
#
# config.json no hace falta: si el backend corre en este mismo servidor, los valores por defecto
# (localhost:3000 y localhost:5173) ya son los correctos.

param([Parameter(Mandatory = $true)] [string]$Exe)

. "$PSScriptRoot\comun.ps1"
Assert-Administrador
if (-not (Test-Path $Exe)) { throw "No existe $Exe" }

Write-Paso 'WebView2'
$id = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$version = $null
foreach ($clave in "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$id", "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$id") {
    $pv = (Get-ItemProperty $clave -ErrorAction SilentlyContinue).pv
    if ($pv -and $pv -ne '0.0.0.0') { $version = $pv }
}
if ($version) {
    Write-Host "Ya instalado ($version)"
}
else {
    Write-Host 'Instalando WebView2 Runtime...'
    $instalador = Join-Path $env:TEMP 'MicrosoftEdgeWebview2Setup.exe'
    Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $instalador -UseBasicParsing
    $p = Start-Process $instalador -ArgumentList '/silent', '/install' -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "El instalador de WebView2 termino con codigo $($p.ExitCode)." }
    Write-Host 'Listo.'
}

Write-Paso 'Copiando el agente'
$carpeta = Join-Path $env:ProgramFiles 'TimeTracker'
$destino = Join-Path $carpeta 'timetracker-session.exe'
$abiertos = @(Get-Process timetracker-session -ErrorAction SilentlyContinue)
if ($abiertos.Count -gt 0) {
    Write-Warning "El agente esta abierto en $($abiertos.Count) sesion(es): se cierra para reemplazarlo. Lo que ya estaba en su cola local no se pierde; cada contador lo vuelve a abrir desde Inicio > TimeTracker."
    $abiertos | Stop-Process -Force
    Start-Sleep -Seconds 2
}
New-Item $carpeta -ItemType Directory -Force | Out-Null
Copy-Item $Exe $destino -Force
# Un .exe descargado trae la marca de "viene de internet" y Windows avisaria a cada usuario al abrirlo.
Unblock-File $destino
Write-Host "OK   $destino"

Write-Paso 'Acceso en el menu Inicio'
$acceso = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\TimeTracker.lnk'
$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($acceso)
$lnk.TargetPath = $destino
$lnk.WorkingDirectory = $carpeta
$lnk.Save()
Write-Host "OK   $acceso"

Write-Paso 'Tarea "Al iniciar sesion"'
& (Join-Path $Repo 'agent\packaging\windows\registrar-agente.ps1') -Exe $destino

Write-Host "`nListo. Cada contador: cerrar sesion y volver a entrar (o abrir Inicio > TimeTracker) e iniciar sesion en el agente con contadorN@timetracker.test." -ForegroundColor Green
