# R5 · Ventana con el título que se le pase, para simular Aspel NOI o COI sin Aspel.
#
# Se ejecuta con una copia de powershell.exe renombrada (C:\Demo\NOI.exe, C:\Demo\COI.exe),
# así el agente ve el ejecutable NOI.exe o COI.exe y el título de Aspel (spec §3, regla de
# encabezado). Los accesos directos los crea instalar-aspel-demo.ps1.
#
#   C:\Demo\NOI.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File C:\Demo\ventana.ps1 -Titulo "Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV"

param(
    [Parameter(Mandatory = $true)]
    [string]$Titulo
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$form = New-Object System.Windows.Forms.Form
$form.Text = $Titulo
$form.Size = New-Object System.Drawing.Size(900, 560)
$form.StartPosition = 'CenterScreen'
$form.BackColor = [System.Drawing.Color]::FromArgb(236, 240, 245)

$etiqueta = New-Object System.Windows.Forms.Label
$etiqueta.Text = "$Titulo`n`n(Simulacion para la demo de TimeTracker)"
$etiqueta.Dock = 'Fill'
$etiqueta.TextAlign = 'MiddleCenter'
$etiqueta.Font = New-Object System.Drawing.Font('Segoe UI', 14)
$form.Controls.Add($etiqueta)

[System.Windows.Forms.Application]::EnableVisualStyles()
[void]$form.ShowDialog()
