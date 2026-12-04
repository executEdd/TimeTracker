# R5 · Instala la simulación de Aspel NOI y COI en TT-SERVER.
#
# Ejecutar como Administrador desde esta carpeta (junto a ventana.ps1):
#   powershell -ExecutionPolicy Bypass -File .\instalar-aspel-demo.ps1
#
# 1. Copia powershell.exe a C:\Demo\NOI.exe y C:\Demo\COI.exe (seed: NOI.exe = Nómina, COI.exe = Contabilidad).
# 2. Copia ventana.ps1 a C:\Demo.
# 3. Crea los accesos directos en el Escritorio público: los ven contador1 y contador2.

$ErrorActionPreference = 'Stop'

$demo = 'C:\Demo'
New-Item $demo -ItemType Directory -Force | Out-Null

$ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
Copy-Item $ps "$demo\NOI.exe" -Force
Copy-Item $ps "$demo\COI.exe" -Force
Copy-Item (Join-Path $PSScriptRoot 'ventana.ps1') "$demo\ventana.ps1" -Force

# Los títulos imitan los de Aspel. "Empresa 04" es la empresa Aspel de BS Ecológico en el seed;
# PLANETA se reconoce por su alias. El último no tiene cliente: debe quedar "Sin clasificar".
$accesos = @(
    @{ Nombre = 'Aspel NOI - BS Ecologico'; Exe = 'NOI.exe'; Titulo = 'Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV' },
    @{ Nombre = 'Aspel COI - BS Ecologico'; Exe = 'COI.exe'; Titulo = 'Aspel COI 10.0 - Empresa 04 - BS ECOLOGICO SA DE CV' },
    @{ Nombre = 'Aspel NOI - Planeta';      Exe = 'NOI.exe'; Titulo = 'Aspel NOI 11.0 - Empresa 07 - PLANETA SA DE CV' },
    @{ Nombre = 'Aspel COI - Sin cliente';  Exe = 'COI.exe'; Titulo = 'Aspel COI 10.0 - Empresa 99 - DEMOSTRACION' }
)

$escritorio = [Environment]::GetFolderPath('CommonDesktopDirectory')
$shell = New-Object -ComObject WScript.Shell
foreach ($a in $accesos) {
    $lnk = $shell.CreateShortcut((Join-Path $escritorio "$($a.Nombre).lnk"))
    $lnk.TargetPath = "$demo\$($a.Exe)"
    $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$demo\ventana.ps1`" -Titulo `"$($a.Titulo)`""
    $lnk.WorkingDirectory = $demo
    $lnk.IconLocation = "$env:SystemRoot\System32\imageres.dll,109"
    $lnk.Save()
    Write-Host "OK $($a.Nombre)"
}

Write-Host "`nListo. Prueba: abre un acceso directo y en el Administrador de tareas (Detalles) debe verse NOI.exe o COI.exe."
