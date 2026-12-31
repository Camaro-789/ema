<#
    verificar_todo.ps1 — Chequeo real del proyecto (backend + islas React).

    Uso:
        cd d:\Desktop\VS\ema
        powershell -ExecutionPolicy Bypass -File .\scripts\verificar_todo.ps1

    Qué hace:
      1. Busca un Python con FastAPI.
      2. Corre la suite Pytest (BD sintética; no toca backend/tachira_maps.db).
      3. Compila las islas React con Vite.
      4. Resume OK / fallos.

    Opciones:
        -SkipTests   no corre Pytest
        -SkipBuild   no compila las islas
#>
param(
    [switch]$SkipTests,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $raiz 'frontend'
$resultados = @()

function Titulo($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }

# La consola de Windows puede estar en cp1252 y romper los acentos.
$env:PYTHONIOENCODING = 'utf-8'

# ── 1. Python con FastAPI ────────────────────────────────────────────────────
Titulo 'Buscando un Python con FastAPI'
$candidatos = @('python', (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python314\python.exe'))
$py = $null
foreach ($c in $candidatos) {
    & $c -c "import fastapi" 2>$null
    if ($LASTEXITCODE -eq 0) { $py = $c; break }
}
if (-not $py) {
    Write-Host 'No se encontró un Python con FastAPI.' -ForegroundColor Red
    Write-Host 'Instala: pip install -r backend\requirements.txt' -ForegroundColor Yellow
    exit 1
}
Write-Host "Python: $py" -ForegroundColor Green

# ── 2. Backend (Pytest) ──────────────────────────────────────────────────────
if (-not $SkipTests) {
    Titulo 'Backend: suite Pytest (BD sintética)'
    Push-Location $raiz
    $log = Join-Path $env:TEMP 'fibermap_ultima_verificacion.txt'
    & $py -m pytest backend/tests 2>&1 |
        Tee-Object -FilePath $log |
        Select-Object -Last 8
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -eq 0) {
        Write-Host '  [OK ] Pytest' -ForegroundColor Green
    } else {
        Write-Host "  [X]   Pytest (ver $log)" -ForegroundColor Red
    }
    $resultados += [pscustomobject]@{ Prueba = 'pytest'; OK = ($code -eq 0) }
}

# ── 3. Frontend islas (Vite) ─────────────────────────────────────────────────
if (-not $SkipBuild) {
    Titulo 'Frontend: build de cliente React + TypeScript'
    if (-not (Test-Path (Join-Path $frontend 'package.json'))) {
        Write-Host '  [--]  frontend/package.json no existe: se omite el build.' -ForegroundColor Yellow
    } else {
        Push-Location $frontend
        # Usamos cmd.exe para capturar stdout+stderr en archivo y evitar que
        # PowerShell pinte los avisos de Vite como errores rojos. El exit code
        # que se evalua es el real de npm.
        $buildLog = Join-Path $env:TEMP 'fibermap_ultimo_build.txt'
        & cmd.exe /c "chcp 65001 >nul & npm run build > `"$buildLog`" 2>&1"
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -ne 0) {
            Get-Content $buildLog -Encoding utf8 -Tail 30 | ForEach-Object { Write-Host $_ }
        }
        if ($code -eq 0) {
            Write-Host '  [OK ] npm run build' -ForegroundColor Green
        } else {
            Write-Host '  [X]   npm run build' -ForegroundColor Red
        }
        $resultados += [pscustomobject]@{ Prueba = 'npm build'; OK = ($code -eq 0) }
    }
}

# ── 4. Resumen ───────────────────────────────────────────────────────────────
Titulo 'RESUMEN'
$ok = @($resultados | Where-Object { $_.OK }).Count
$fallos = @($resultados | Where-Object { -not $_.OK }).Count
Write-Host ("  Correctas: $ok    Con fallos: $fallos") -ForegroundColor Cyan
if ($fallos -eq 0) {
    Write-Host '  TODO EN VERDE.' -ForegroundColor Green
    exit 0
}

Write-Host '  Revisa las pruebas marcadas con [X].' -ForegroundColor Red
$resultados | Where-Object { -not $_.OK } | ForEach-Object { Write-Host ("   - " + $_.Prueba) -ForegroundColor Red }
exit 1
