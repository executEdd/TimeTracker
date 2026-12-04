# Funciones de los scripts del servidor. Se carga con:  . "$PSScriptRoot\comun.ps1"
# Los mensajes van sin acentos: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Logs = Join-Path $env:ProgramData 'TimeTracker\logs'
# Una tarea programada por servicio: TimeTracker-backend y TimeTracker-web.
$Servicios = [ordered]@{ backend = 3000; web = 5173 }

function Assert-Administrador {
    $yo = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not $yo.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Abre PowerShell como Administrador y vuelve a ejecutar.'
    }
}

function Write-Paso([string]$Texto) { Write-Host "`n== $Texto" -ForegroundColor Cyan }

# Ejecuta un programa (git, pnpm, npm) y se detiene si falla: en PowerShell 5.1 un código de salida
# distinto de 0 no detiene el script. Función simple (sin [Parameter]) para que "-g" o
# "--frozen-lockfile" lleguen al programa y PowerShell no los tome como parámetros.
function Invoke-Comando {
    $programa = $args[0]
    $resto = @($args | Select-Object -Skip 1)
    & $programa @resto
    if ($LASTEXITCODE -ne 0) { throw "Fallo: $programa $($resto -join ' ') (codigo $LASTEXITCODE)" }
}

# node.exe instalado para todas las cuentas: las tareas corren como SYSTEM.
function Get-Node {
    $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
    if (-not $node) {
        throw 'Falta Node.js 26 (LTS): instalalo desde https://nodejs.org y abre otra ventana de PowerShell.'
    }
    $version = (& $node -v).Trim()
    if ([int](($version -replace '^v', '').Split('.')[0]) -lt 26) {
        throw "Hay Node $version; se necesita la 26 o mayor (https://nodejs.org)."
    }
    if ($node -like "$env:USERPROFILE*") {
        throw "Node esta instalado solo para este usuario ($node): instalalo para todos con el instalador de nodejs.org."
    }
    return $node
}

# pnpm en la versión exacta de package.json ("packageManager"). Node 26 ya no trae corepack.
function Get-Pnpm {
    $version = ((Get-Content (Join-Path $Repo 'package.json') -Raw | ConvertFrom-Json).packageManager) -replace '^pnpm@', ''
    $npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
    if (-not $npm) { throw 'Falta npm: reinstala Node.js 26 desde https://nodejs.org.' }
    $pnpm = Join-Path ((& $npm prefix -g) | Out-String).Trim() 'pnpm.cmd'
    $actual = if (Test-Path $pnpm) { ((& $pnpm -v) | Out-String).Trim() } else { '' }
    if ($actual -ne $version) {
        Write-Host "Instalando pnpm $version..."
        # Out-Host: si no, la salida de npm se suma al valor que devuelve la función.
        Invoke-Comando $npm install -g "pnpm@$version" | Out-Host
    }
    return $pnpm
}

# Instala dependencias y compila el backend y la web (unos minutos).
function Build-Sistema([string]$Pnpm) {
    Push-Location $Repo
    try {
        Invoke-Comando $Pnpm install --frozen-lockfile
        Invoke-Comando $Pnpm --filter backend prisma generate
        Invoke-Comando $Pnpm --filter backend build
        Invoke-Comando $Pnpm --filter frontend build
    }
    finally { Pop-Location }
}

function Stop-Sistema {
    foreach ($s in $Servicios.Keys) {
        if (Get-ScheduledTask -TaskName "TimeTracker-$s" -ErrorAction SilentlyContinue) {
            Stop-ScheduledTask -TaskName "TimeTracker-$s"
        }
    }
    # Detener la tarea no siempre cierra sus procesos hijos: se cierra el ciclo de servicio.ps1 y
    # lo que siga escuchando en los puertos, para que el siguiente arranque no choque.
    Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
        Where-Object { $_.CommandLine -like '*servicio.ps1*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    foreach ($puerto in $Servicios.Values) {
        Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue |
            ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    }
}

function Start-Sistema {
    foreach ($s in $Servicios.Keys) { Start-ScheduledTask -TaskName "TimeTracker-$s" }
}

# Código HTTP de una dirección (0 si no responde). Un 401 o 404 del backend también cuenta como vivo.
function Get-CodigoHttp([string]$Url) {
    try { return [int](Invoke-WebRequest $Url -UseBasicParsing -TimeoutSec 5).StatusCode }
    catch {
        if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
        return 0
    }
}

# Espera hasta 2 min a que respondan el backend, la web y la web reenviando /api al backend.
function Test-Sistema {
    $pruebas = @(
        @{ Nombre = 'Backend          '; Url = 'http://localhost:3000/settings' },
        @{ Nombre = 'Web              '; Url = 'http://localhost:5173/' },
        @{ Nombre = 'Web -> backend   '; Url = 'http://localhost:5173/api/settings' }
    )
    $todoBien = $true
    foreach ($p in $pruebas) {
        $limite = (Get-Date).AddMinutes(2)
        do {
            $codigo = Get-CodigoHttp $p.Url
            if ($codigo -ge 200 -and $codigo -lt 500) { break }
            Start-Sleep -Seconds 3
        } while ((Get-Date) -lt $limite)
        if ($codigo -ge 200 -and $codigo -lt 500) {
            Write-Host "OK   $($p.Nombre) $($p.Url)" -ForegroundColor Green
        }
        else {
            Write-Host "MAL  $($p.Nombre) $($p.Url) no responde" -ForegroundColor Red
            $todoBien = $false
        }
    }
    if (-not $todoBien) { throw "El sistema no quedo arriba: revisa los logs en $Logs" }
}

# Llaves opcionales de backend\.env (decisiones 010 y 011): la IA de la web (Conti), el bot de
# Telegram y las notas de voz con Gemini. Solo avisa: sin ellas el sistema funciona igual.
function Test-Opcionales {
    $archivo = Join-Path $Repo 'backend\.env'
    if (-not (Test-Path $archivo)) { return }
    $contenido = Get-Content $archivo -Raw
    $valor = {
        param([string]$Nombre)
        if ($contenido -match "(?m)^\s*$Nombre\s*=\s*`"?([^`"\r\n]*)`"?") { return $Matches[1].Trim() }
        return ''
    }
    $alcanza = {
        param([string]$Servidor)
        Test-NetConnection $Servidor -Port 443 -InformationLevel Quiet -WarningAction SilentlyContinue
    }

    if (& $valor 'ANTHROPIC_API_KEY') {
        if (& $alcanza 'api.anthropic.com') { Write-Host 'OK   IA (Conti): llave puesta y api.anthropic.com alcanzable' -ForegroundColor Green }
        else { Write-Warning 'IA (Conti): la llave esta puesta pero no se alcanza api.anthropic.com:443. Conti respondera "Sin conexion".' }
    }
    else { Write-Host '--   IA (Conti): sin ANTHROPIC_API_KEY, la web no muestra a Conti' }

    if (& $valor 'TELEGRAM_BOT_TOKEN') {
        if (& $alcanza 'api.telegram.org') { Write-Host 'OK   Bot de Telegram: token puesto y api.telegram.org alcanzable' -ForegroundColor Green }
        else { Write-Warning 'Bot de Telegram: el token esta puesto pero no se alcanza api.telegram.org:443.' }
        Write-Host '     Ese token solo debe estar en ESTE backend: si otro equipo lo usa, se reparten los mensajes.'
    }
    else { Write-Host '--   Bot de Telegram: sin TELEGRAM_BOT_TOKEN, el bot no arranca' }

    if (& $valor 'GEMINI_API_KEY') {
        Write-Warning 'GEMINI_API_KEY esta puesta: las notas de voz del bot se mandan a Google. Con datos reales de clientes dejala vacia (decision 011).'
    }
}
