param(
    [int]$Port = 8000,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-ProjectCommand {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE." }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Install Node.js 22.12 or newer, then run this launcher again.'
}

$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) {
    $pythonLauncher = Get-Command py -ErrorAction SilentlyContinue
    if (-not $pythonLauncher) { $pythonLauncher = Get-Command python -ErrorAction SilentlyContinue }
    if (-not $pythonLauncher) { throw 'Install Python 3.10 or newer, then run this launcher again.' }
    Invoke-ProjectCommand $pythonLauncher.Source @('-m', 'venv', '.venv')
}

Invoke-ProjectCommand $python @('-m', 'pip', 'install', '-r', 'backend\requirements.txt')
Push-Location (Join-Path $PSScriptRoot 'frontend')
try {
    if (-not (Test-Path 'node_modules')) { Invoke-ProjectCommand 'npm.cmd' @('ci') }
    Invoke-ProjectCommand 'npm.cmd' @('run', 'build')
} finally {
    Pop-Location
}

if ($Port -lt 1 -or $Port -gt 65535) { throw 'Port must be between 1 and 65535.' }
while ($true) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try { $listener.Start(); break }
    catch {
        if ($Port -ge 65535) { throw 'No available local port was found.' }
        $Port++
    } finally { $listener.Stop() }
}

$address = "http://127.0.0.1:$Port"
$server = Start-Process -FilePath $python -ArgumentList @('-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', "$Port") -NoNewWindow -PassThru
try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if ($server.HasExited) { throw "The weather server exited with code $($server.ExitCode)." }
        try {
            $health = Invoke-RestMethod "$address/api/health" -TimeoutSec 1
            if ($health.status -eq 'ok') { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $ready) { throw 'The weather server did not start in time.' }
    Write-Host "SkyCast is running at $address. Press Ctrl+C to stop." -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $address }
    $server.WaitForExit()
} finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id }
}
