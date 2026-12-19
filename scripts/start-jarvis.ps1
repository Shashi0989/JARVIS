<#
.SYNOPSIS
  Start JARVIS for development: opens two PowerShell windows (server and web app)
  in the repo folder, then prints the addresses to open on the PC and the phone.

.EXAMPLE
  Double-click scripts\start-jarvis.cmd, or run from any folder:
  powershell -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\dev\jarvis\scripts\start-jarvis.ps1"
#>
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot

foreach ($task in @('dev:server', 'dev:web')) {
  $command = "Set-Location -LiteralPath '$repo'; `$Host.UI.RawUI.WindowTitle = 'JARVIS $task'; npm run $task"
  Start-Process -FilePath 'powershell' -ArgumentList @('-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $command) -WorkingDirectory $repo
}

$ip = (Get-NetIPConfiguration | Where-Object IPv4DefaultGateway | Select-Object -First 1).IPv4Address.IPAddress
Write-Host "JARVIS is starting in two new windows. Close them (or press Ctrl+C in each) to stop." -ForegroundColor Cyan
Write-Host "  On this PC:  http://localhost:5173"
if ($ip) { Write-Host "  On the phone (same network): http://${ip}:5173" }
