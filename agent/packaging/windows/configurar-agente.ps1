# R8 · Escribe %LOCALAPPDATA%\TimeTracker\config.json de cada contador con la IP del backend.
#
# Ejecutar como Administrador en TT-SERVER:
#   powershell -ExecutionPolicy Bypass -File .\configurar-agente.ps1 -Backend http://192.168.1.50:3000 -Web http://192.168.1.50:5173
#
# Cada usuario debe haber iniciado sesión al menos una vez (para que exista su perfil).
# El JSON va en UTF-8 SIN BOM: con BOM el agente lo considera inválido y usa localhost.

param(
    [Parameter(Mandatory = $true)] [string]$Backend,
    [Parameter(Mandatory = $true)] [string]$Web,
    [string[]]$Usuarios = @('contador1', 'contador2'),
    [ValidateRange(3, 10)] [int]$MinutosInactividad = 5
)

$ErrorActionPreference = 'Stop'

$json = [ordered]@{
    api_base_url           = $Backend.TrimEnd('/')
    web_base_url           = $Web.TrimEnd('/')
    idle_threshold_minutes = $MinutosInactividad
} | ConvertTo-Json

foreach ($u in $Usuarios) {
    $perfil = "C:\Users\$u"
    if (-not (Test-Path $perfil)) {
        Write-Warning "$u no tiene perfil todavia: que inicie sesion una vez y vuelve a ejecutar."
        continue
    }
    # La carpeta hereda los permisos del perfil: el usuario puede escribir agent.db y token.bin.
    $dir = "$perfil\AppData\Local\TimeTracker"
    New-Item $dir -ItemType Directory -Force | Out-Null
    [IO.File]::WriteAllText("$dir\config.json", $json, (New-Object Text.UTF8Encoding($false)))
    Write-Host "OK $u -> $dir\config.json"
}

Write-Host "`nEl agente lee config.json al arrancar: cierra sesion y vuelve a entrar para aplicarlo."
