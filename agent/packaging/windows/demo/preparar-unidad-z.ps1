# R3 · Carpeta compartida del despacho y unidad Z: para cada usuario (spec §3: regla de ruta).
#
# Ejecutar en TT-SERVER, PowerShell como Administrador:
#   powershell -ExecutionPolicy Bypass -File .\preparar-unidad-z.ps1
#
# 1. Crea C:\Despacho\Clientes y comparte C:\Despacho como "Despacho".
# 2. Da permiso de modificar a "Usuarios de escritorio remoto" (contador1, contador2) en el
#    recurso compartido y en NTFS.
# 3. Deja mapear-z.bat en la carpeta Inicio de todos los usuarios: al iniciar sesión cada
#    usuario conecta Z: = \\<servidor>\Despacho, así ve Z:\Clientes\... como en el seed.
# Se puede volver a ejecutar.

param(
    [string]$Raiz = 'C:\Despacho',
    [string]$Recurso = 'Despacho'
)

$ErrorActionPreference = 'Stop'

# Grupos por SID, así funciona con Windows en español o inglés.
$admins = (New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-544').Translate([Security.Principal.NTAccount]).Value
$escritorioRemoto = (New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-555').Translate([Security.Principal.NTAccount]).Value

New-Item (Join-Path $Raiz 'Clientes') -ItemType Directory -Force | Out-Null

if (-not (Get-SmbShare -Name $Recurso -ErrorAction SilentlyContinue)) {
    New-SmbShare -Name $Recurso -Path $Raiz -FullAccess $admins -ChangeAccess $escritorioRemoto | Out-Null
    Write-Host "OK recurso \\$env:COMPUTERNAME\$Recurso creado"
}
else {
    Grant-SmbShareAccess -Name $Recurso -AccountName $escritorioRemoto -AccessRight Change -Force | Out-Null
    Write-Host "OK recurso \\$env:COMPUTERNAME\$Recurso ya existia; permiso de cambio confirmado"
}

# Modificar en NTFS, heredado por carpetas y archivos.
icacls $Raiz /grant '*S-1-5-32-555:(OI)(CI)M' | Out-Null
if ($LASTEXITCODE -ne 0) { throw "icacls fallo con codigo $LASTEXITCODE" }
Write-Host "OK NTFS: $escritorioRemoto puede modificar $Raiz"

# Si Z: ya existe en la sesión (p. ej. al reconectar), no se vuelve a mapear.
$bat = "@echo off`r`nif not exist Z:\Clientes net use Z: \\%COMPUTERNAME%\$Recurso /persistent:no`r`n"
$inicio = [Environment]::GetFolderPath('CommonStartup')
[IO.File]::WriteAllText((Join-Path $inicio 'mapear-z.bat'), $bat, [Text.Encoding]::ASCII)
Write-Host "OK $inicio\mapear-z.bat"

Write-Host "`nListo. Cada usuario ve Z:\Clientes\ desde su siguiente inicio de sesion."
