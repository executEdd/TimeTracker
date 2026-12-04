# Pone en TT-SERVER lo último de develop: baja los cambios, compila y reinicia el backend y la web.
# Mientras reinicia (1 a 3 min) los agentes guardan lo capturado en su cola y lo mandan después.
#
# Ejecutar como Administrador:
#   powershell -ExecutionPolicy Bypass -File C:\TimeTracker\deploy\servidor\actualizar-sistema.ps1
#   ...\actualizar-sistema.ps1 -Rama main   otra rama
#   ...\actualizar-sistema.ps1 -Migrar      además aplica migraciones nuevas (solo con Postgres local,
#                                           o si Dev 3 no las aplicó ya en Supabase)
# El agente no se actualiza aquí: ver instalar-agente.ps1.

param([string]$Rama = 'develop', [switch]$Migrar)

. "$PSScriptRoot\comun.ps1"
Assert-Administrador
$null = Get-Node
$pnpm = Get-Pnpm

Write-Paso "Bajando $Rama"
Push-Location $Repo
try {
    Invoke-Comando git fetch origin
    Invoke-Comando git checkout $Rama
    Invoke-Comando git pull --ff-only origin $Rama
    Write-Host (git log --oneline -1)
}
finally { Pop-Location }

Write-Paso 'Llaves opcionales de backend\.env (IA y bot)'
Test-Opcionales

Write-Paso 'Deteniendo el backend y la web'
Stop-Sistema

Write-Paso 'Instalando dependencias y compilando'
Build-Sistema $pnpm
if ($Migrar) {
    Push-Location $Repo
    try { Invoke-Comando $pnpm --filter backend prisma migrate deploy }
    finally { Pop-Location }
}

Write-Paso 'Arrancando y comprobando'
Start-Sistema
Test-Sistema
Write-Host "`nListo." -ForegroundColor Green
