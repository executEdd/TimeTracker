# Compila, firma y publica una version del agente en GitHub Releases (ver docs/actualizaciones.md).
#
#   powershell -ExecutionPolicy Bypass -File agent\packaging\windows\publicar-release.ps1 -ApiUrl https://api.ejemplo.com
#   ... -Publicar      # ademas crea el release; sin esto solo deja los archivos listos
#
# Antes: subir la version en agent\Cargo.toml y tauri.conf.json, y estar en main actualizado.

param(
    [Parameter(Mandatory = $true)] [ValidatePattern('^https://')] [string]$ApiUrl,
    [string]$Clave = "$env:USERPROFILE\.tauri\timetracker.key",
    [string]$Notas = '',
    [switch]$Publicar
)

$ErrorActionPreference = 'Stop'
$repo = 'executEdd/TimeTracker'
$raiz = (Resolve-Path "$PSScriptRoot\..\..\..").Path
Set-Location $raiz

$version = (Get-Content agent\crates\session\src-tauri\tauri.conf.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ((Get-Content agent\Cargo.toml -Raw) -notmatch "(?m)^version = `"$([regex]::Escape($version))`"") {
    throw "agent\Cargo.toml y tauri.conf.json no tienen la misma version ($version)."
}
# En GitHub Actions la clave llega en la variable; en un equipo, del archivo.
if (-not $env:TAURI_SIGNING_PRIVATE_KEY -and -not (Test-Path $Clave)) { throw "No esta la clave de firma en $Clave." }

if ($Publicar) {
    if (git status --porcelain) { throw 'Hay cambios sin commit.' }
    git fetch origin main --tags --quiet
    if ((git rev-parse HEAD) -ne (git rev-parse origin/main)) { throw 'Los releases salen de main actualizado.' }
    if (git tag --list "v$version") { throw "La version $version ya se publico: sube el numero." }
}

$env:TIMETRACKER_API_URL = $ApiUrl.TrimEnd('/')
if (-not $env:TAURI_SIGNING_PRIVATE_KEY) { $env:TAURI_SIGNING_PRIVATE_KEY = $Clave }
if ($null -eq $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) { $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '' }
try { pnpm --filter session-ui tauri build --ci } finally { Remove-Item Env:\TAURI_SIGNING_PRIVATE_KEY }
if ($LASTEXITCODE -ne 0) { throw 'Fallo la compilacion.' }

$salida = "$raiz\agent\target\release\bundle\nsis"
$exe = "TimeTracker_${version}_x64-setup.exe"
$latest = [ordered]@{
    version   = $version
    notes     = $Notas
    pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{
        'windows-x86_64' = [ordered]@{
            signature = (Get-Content "$salida\$exe.sig" -Raw).Trim()
            url       = "https://github.com/$repo/releases/download/v$version/$exe"
        }
    }
} | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText("$salida\latest.json", $latest, (New-Object Text.UTF8Encoding($false)))
Write-Host "Listo: $salida\$exe y latest.json"

if ($Publicar) {
    gh release create "v$version" "$salida\$exe" "$salida\latest.json" --repo $repo --target main --title "v$version" --notes "$Notas" --latest
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el release.' }
}
