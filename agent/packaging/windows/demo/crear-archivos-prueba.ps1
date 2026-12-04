# R4 · Archivos de prueba para la demo (spec §3: regla de ruta y de alias).
#
# Ejecutar en TT-SERVER, PowerShell como Administrador (usa Excel por COM):
#   powershell -ExecutionPolicy Bypass -File .\crear-archivos-prueba.ps1
#
# Crea, por cada cliente del seed (backend/prisma/seed.ts), en
# C:\Despacho\Clientes\<CARPETA>\2026\12_Diciembre\ (= Z:\Clientes\... para los contadores):
#   Prenomina_<ALIAS>.xlsx, Papel_Trabajo_Impuestos_<ALIAS>_Dic2026.xlsx,
#   Recibos_Nomina_<ALIAS>.pdf y Factura_<ALIAS>_A1001.xml
# Y 2 archivos sin cliente en C:\Despacho\Pendientes\ para mostrar "Sin clasificar".
# Se puede volver a ejecutar: sobrescribe los archivos.

param(
    [string]$Raiz = 'C:\Despacho'
)

$ErrorActionPreference = 'Stop'

# Carpeta = folderPaths del seed; Alias = palabra que el backend reconoce como cliente.
$clientes = @(
    @{ Carpeta = 'BS_ECOLOGICO';    Alias = 'BS';              Razon = 'BS ECOLOGICO SA DE CV' },
    @{ Carpeta = 'PLANETA';         Alias = 'PLANETA';         Razon = 'PLANETA SA DE CV' },
    @{ Carpeta = 'RENACIDO';        Alias = 'RENACIDO';        Razon = 'RENACIDO SC' },
    @{ Carpeta = 'LUIS_FERNANDEZ';  Alias = 'LUIS_FERNANDEZ';  Razon = 'LUIS FERNANDEZ' },
    @{ Carpeta = 'VERONICA_TELLEZ'; Alias = 'VERONICA_TELLEZ'; Razon = 'VERONICA TELLEZ' }
)

function New-Libro {
    param($Excel, [string]$Ruta, [string[][]]$Filas, [string]$Pdf)
    $libro = $Excel.Workbooks.Add()
    $hoja = $libro.Worksheets.Item(1)
    for ($i = 0; $i -lt $Filas.Count; $i++) {
        for ($j = 0; $j -lt $Filas[$i].Count; $j++) {
            $hoja.Cells.Item($i + 1, $j + 1) = $Filas[$i][$j]
        }
    }
    $hoja.Columns.AutoFit() | Out-Null
    if (Test-Path $Ruta) { Remove-Item $Ruta -Force }
    $libro.SaveAs($Ruta, 51)                      # 51 = xlOpenXMLWorkbook (.xlsx)
    if ($Pdf) {
        if (Test-Path $Pdf) { Remove-Item $Pdf -Force }
        $libro.ExportAsFixedFormat(0, $Pdf)       # 0 = xlTypePDF
    }
    $libro.Close($false)
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($hoja)
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($libro)
}

function New-FacturaXml {
    param([string]$Ruta, [string]$Razon)
    $xml = @"
<?xml version="1.0" encoding="UTF-8"?>
<!-- CFDI de ejemplo para la demo de TimeTracker. No es un comprobante real. -->
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Serie="A" Folio="1001"
    Fecha="2026-12-01T10:00:00" SubTotal="10000.00" Total="11600.00" Moneda="MXN" TipoDeComprobante="I">
  <cfdi:Emisor Rfc="EKU9003173C9" Nombre="DESPACHO CONTABLE DEMO" RegimenFiscal="601" />
  <cfdi:Receptor Rfc="XAXX010101000" Nombre="$Razon" UsoCFDI="G03" />
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="84111500" Cantidad="1" ClaveUnidad="E48" Descripcion="Servicios contables diciembre 2026" ValorUnitario="10000.00" Importe="10000.00" />
  </cfdi:Conceptos>
</cfdi:Comprobante>
"@
    # UTF-8 sin BOM
    [IO.File]::WriteAllText($Ruta, $xml, (New-Object Text.UTF8Encoding($false)))
}

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
try {
    foreach ($c in $clientes) {
        $dir = Join-Path $Raiz "Clientes\$($c.Carpeta)\2026\12_Diciembre"
        New-Item $dir -ItemType Directory -Force | Out-Null
        $a = $c.Alias

        New-Libro $excel (Join-Path $dir "Prenomina_$a.xlsx") @(
            @('Prenomina diciembre 2026', $c.Razon),
            @('Empleado', 'Dias', 'Sueldo diario', 'Percepciones'),
            @('Empleado 1', '15', '450.00', '6750.00'),
            @('Empleado 2', '15', '380.00', '5700.00'),
            @('Empleado 3', '15', '520.00', '7800.00')
        )

        New-Libro $excel (Join-Path $dir "Papel_Trabajo_Impuestos_${a}_Dic2026.xlsx") @(
            @('Papel de trabajo - determinacion de impuestos', $c.Razon),
            @('Concepto', 'Importe'),
            @('Ingresos del mes', '250000.00'),
            @('Deducciones autorizadas', '180000.00'),
            @('Base ISR', '70000.00'),
            @('IVA trasladado', '40000.00'),
            @('IVA acreditable', '28800.00')
        )

        # El PDF se exporta desde un libro temporal, que no se guarda.
        $tmp = Join-Path $env:TEMP "recibos_$a.xlsx"
        New-Libro $excel $tmp @(
            @('Recibos de nomina diciembre 2026', $c.Razon),
            @('Empleado', 'Neto pagado'),
            @('Empleado 1', '6210.00'),
            @('Empleado 2', '5244.00'),
            @('Empleado 3', '7176.00')
        ) -Pdf (Join-Path $dir "Recibos_Nomina_$a.pdf")
        Remove-Item $tmp -Force

        New-FacturaXml (Join-Path $dir "Factura_${a}_A1001.xml") $c.Razon
        Write-Host "OK $($c.Carpeta)"
    }

    # Sin nombre de cliente en la ruta ni en el archivo: deben quedar "Sin clasificar".
    $pend = Join-Path $Raiz 'Pendientes'
    New-Item $pend -ItemType Directory -Force | Out-Null
    New-Libro $excel (Join-Path $pend 'Reporte_Semanal.xlsx') @(
        @('Reporte semanal', ''), @('Tarea', 'Estado'), @('Revisar pendientes', 'En curso')
    )
    New-Libro $excel (Join-Path $pend 'Notas_Varias.xlsx') @(
        @('Notas varias', ''), @('Tema', 'Nota'), @('Agenda', 'Llamar el lunes')
    )
    Write-Host 'OK Pendientes (sin clasificar)'
}
finally {
    $excel.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
    [GC]::Collect()
}

Write-Host "`nListo. Los contadores lo ven en Z:\Clientes\ y Z:\Pendientes\"
