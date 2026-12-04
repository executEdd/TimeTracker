# R3 · Comparte C:\Despacho como \\<servidor>\Despacho y mapea Z: para cada usuario al iniciar sesión,
# así los contadores ven Z:\Clientes\... (las carpetas de los clientes en el seed).
#
# Ejecutar como Administrador, antes de demo\crear-archivos-prueba.ps1:
#   powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\unidad-z.ps1
# Se puede volver a ejecutar.

param([string]$Raiz = 'C:\Despacho')

. "$PSScriptRoot\comun.ps1"
Assert-Administrador

New-Item (Join-Path $Raiz 'Clientes'), (Join-Path $Raiz 'Pendientes') -ItemType Directory -Force | Out-Null

# Grupos por SID, para que funcione con Windows en español o en inglés.
$escritorioRemoto = (New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-555').Translate([Security.Principal.NTAccount]).Value
$administradores = (New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-544').Translate([Security.Principal.NTAccount]).Value

if (-not (Get-SmbShare -Name 'Despacho' -ErrorAction SilentlyContinue)) {
    New-SmbShare -Name 'Despacho' -Path $Raiz -ChangeAccess $escritorioRemoto -FullAccess $administradores | Out-Null
}
# Permiso de modificar en la carpeta para "Usuarios de escritorio remoto" (contador1 y contador2).
Invoke-Comando icacls $Raiz /grant '*S-1-5-32-555:(OI)(CI)M' /q
Write-Host "OK   \\$env:COMPUTERNAME\Despacho -> $Raiz"

# Persistente: Windows la vuelve a conectar al iniciar sesión, antes de que el agente indexe las
# carpetas de los clientes. Si ya existe, net use falla en silencio.
$inicio = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\StartUp\mapear-z.bat'
Set-Content $inicio "@net use Z: \\%COMPUTERNAME%\Despacho /persistent:yes >nul 2>&1" -Encoding ASCII
Write-Host "OK   $inicio (Z: para cada usuario al iniciar sesion)"

Write-Host "`nListo. Los contadores ven Z:\Clientes\ desde su siguiente inicio de sesion." -ForegroundColor Green
