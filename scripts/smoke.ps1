<#
.SYNOPSIS
  JARVIS smoke test (Milestone 0). Builds the server, checks migrations, starts the
  server, calls /health and expects the database to be connected, then stops it.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\smoke.ps1
  npm run smoke

.NOTES
  Works in Windows PowerShell 5.1 and PowerShell 7. Run from anywhere; paths are
  resolved from this script's folder. Needs server\.env (or DATABASE_URL set).
#>
[CmdletBinding()]
param(
  [int]$Port = 3000,
  [int]$TimeoutSeconds = 30,
  [switch]$SkipBuild,
  [switch]$SkipServiceCheck
)

$ErrorActionPreference = 'Stop'
# Show npm/Prisma's UTF-8 output correctly in Windows PowerShell 5.1.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$repo = Split-Path -Parent $PSScriptRoot
$server = Join-Path $repo 'server'
$failures = 0

function Pass([string]$msg) { Write-Host "[PASS] $msg" -ForegroundColor Green }
function Fail([string]$msg) { Write-Host "[FAIL] $msg" -ForegroundColor Red; $script:failures++ }
function Info([string]$msg) { Write-Host "       $msg" -ForegroundColor DarkGray }

Write-Host "JARVIS smoke test" -ForegroundColor Cyan

# 1. Node.js
$nodeVersion = (& node --version) 2>$null
if ($LASTEXITCODE -eq 0 -and $nodeVersion -match '^v(\d+)\.') {
  if ([int]$Matches[1] -ge 26) { Pass "Node.js $nodeVersion" } else { Fail "Node.js $nodeVersion is older than 26" }
} else {
  Fail "Node.js not found on PATH"
}

# 2. PostgreSQL service
if ($SkipServiceCheck) {
  Info "PostgreSQL service check skipped"
} else {
  $svc = Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Where-Object Status -eq 'Running' | Select-Object -First 1
  if ($svc) { Pass "PostgreSQL service '$($svc.Name)' is running" } else { Fail "No running PostgreSQL service (Get-Service postgresql*)" }
}

# 3. Configuration
$envFile = Join-Path $server '.env'
if (Test-Path $envFile) {
  Pass "server\.env exists"
} elseif ($env:DATABASE_URL) {
  Pass "DATABASE_URL is set in the environment"
} else {
  Fail "server\.env is missing (copy server\.env.example and fill it in)"
}

if ($failures -gt 0) {
  Write-Host "`nSmoke test FAILED before starting the server ($failures problem(s))." -ForegroundColor Red
  exit 1
}

Push-Location $repo
try {
  # 4. Build
  if (-not $SkipBuild) {
    Info "npm run build (shared, server, web)..."
    & npm run build --silent | Out-Host
    if ($LASTEXITCODE -ne 0) { Fail "npm run build exited with $LASTEXITCODE" } else { Pass "build" }
  }

  # 5. Migrations applied
  Push-Location $server
  try {
    # Run through cmd so Prisma's stderr lines ("Loaded Prisma config...") are plain text.
    # In Windows PowerShell 5.1, `2>&1` on a native command turns them into errors,
    # which $ErrorActionPreference = 'Stop' then throws.
    $status = (& cmd /c "npx prisma migrate status 2>&1") -join "`n"
    if ($LASTEXITCODE -eq 0 -and $status -match 'up to date') {
      Pass "database schema is up to date with committed migrations"
    } else {
      Fail "prisma migrate status reports pending or failed migrations"
      Info ($status -split "`n" | Select-Object -Last 6 | Out-String)
    }
  } finally { Pop-Location }

  if ($failures -gt 0) { throw "stopping before server start" }

  # 6. Start the server, call /health
  $log = Join-Path ([IO.Path]::GetTempPath()) "jarvis-smoke-$PID.log"
  $errLog = "$log.err"
  $env:PORT = "$Port"
  $proc = Start-Process -FilePath 'node' -ArgumentList 'dist/index.js' -WorkingDirectory $server `
    -RedirectStandardOutput $log -RedirectStandardError $errLog -PassThru -NoNewWindow
  try {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    $health = $null
    while ((Get-Date) -lt $deadline -and -not $proc.HasExited) {
      try {
        $health = Invoke-RestMethod -Uri "http://localhost:$Port/health" -TimeoutSec 5
        break
      } catch {
        Start-Sleep -Milliseconds 500
      }
    }

    if ($null -eq $health) {
      Fail "server did not answer /health within $TimeoutSeconds s"
      if (Test-Path $errLog) { Info ((Get-Content $errLog -Tail 15) -join "`n") }
      if (Test-Path $log) { Info ((Get-Content $log -Tail 15) -join "`n") }
    } else {
      Pass "server answered on http://localhost:$Port/health"
      if ($health.status -eq 'ok' -and $health.database.connected -eq $true) {
        Pass "/health reports the database connected ($($health.database.latencyMs) ms)"
      } else {
        Fail "/health status '$($health.status)', database error: $($health.database.error)"
      }
    }
  } finally {
    if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
    Remove-Item $log, $errLog -ErrorAction SilentlyContinue
  }
} catch {
  if ("$_" -ne 'stopping before server start') { Fail "$_" }
} finally {
  Pop-Location
}

if ($failures -eq 0) {
  Write-Host "`nSmoke test PASSED" -ForegroundColor Green
  exit 0
}
Write-Host "`nSmoke test FAILED ($failures problem(s))" -ForegroundColor Red
exit 1
