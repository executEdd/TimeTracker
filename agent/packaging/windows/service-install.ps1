<#
.SYNOPSIS
  Instala o quita el servicio de TimeTracker sin el MSI (para desarrollo y pruebas).

.EXAMPLE
  .\service-install.ps1 -BinaryPath C:\TimeTracker\timetracker-service.exe

.EXAMPLE
  .\service-install.ps1 -Uninstall
#>
#Requires -RunAsAdministrator
param(
    [string]$BinaryPath,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$Name = 'TimeTrackerService'

if ($Uninstall) {
    if (Get-Service -Name $Name -ErrorAction SilentlyContinue) {
        Stop-Service -Name $Name -ErrorAction SilentlyContinue
        sc.exe delete $Name | Out-Null
        Write-Host "Servicio $Name eliminado."
    }
    return
}

if (-not $BinaryPath) {
    throw 'Indica -BinaryPath con la ruta a timetracker-service.exe.'
}
$BinaryPath = (Resolve-Path $BinaryPath).Path

New-Service -Name $Name `
    -BinaryPathName "`"$BinaryPath`"" `
    -DisplayName 'TimeTracker' `
    -Description 'Lanza y vigila el agente de TimeTracker en cada sesión de usuario.' `
    -StartupType Automatic | Out-Null

Start-Service -Name $Name
Write-Host "Servicio $Name instalado y en ejecución."
