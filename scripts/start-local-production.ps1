param(
    [ValidateSet('Both', 'Admin', 'Portal')]
    [string]$Open = 'Both',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.local-runtime'
$nodeDirectory = 'C:\Program Files\nodejs'
if (Test-Path -LiteralPath (Join-Path $nodeDirectory 'npm.cmd')) {
    $env:PATH = "$nodeDirectory;$env:PATH"
    $npmCommand = Join-Path $nodeDirectory 'npm.cmd'
} else {
    $npmCommand = (Get-Command npm.cmd -ErrorAction Stop).Source
}
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

Add-Type -AssemblyName System.Windows.Forms
$form = $null
$statusLabel = $null
function Set-LaunchStatus([string]$Message) { }
function Test-LocalPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(300)) { return $false }
        $client.EndConnect($async)
        return $true
    } catch { return $false } finally { $client.Dispose() }
}
function Start-InfinityService([string]$Name, [int]$Port, [string]$BuildMarker, [string]$NpmScript) {
    if (Test-LocalPort $Port) { return }
    if (-not (Test-Path -LiteralPath $BuildMarker)) {
        throw "$Name needs a production build. Run npm run build:$($Name.ToLower()) in the Infinity Sports folder."
    }
    $stdout = Join-Path $runtimeDir "$($Name.ToLower())-production.log"
    $stderr = Join-Path $runtimeDir "$($Name.ToLower())-production-error.log"
    $previousPortalBuildDir = $env:PORTAL_BUILD_DIR
    if ($Name -eq 'Portal') { $env:PORTAL_BUILD_DIR = '.next-portal-cinematic-v20' }
    try {
        Start-Process -FilePath $npmCommand -ArgumentList @('run', $NpmScript) -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr | Out-Null
    } finally {
        if ($null -eq $previousPortalBuildDir) { Remove-Item Env:PORTAL_BUILD_DIR -ErrorAction SilentlyContinue }
        else { $env:PORTAL_BUILD_DIR = $previousPortalBuildDir }
    }
}
function Wait-LocalPort([int]$Port, [int]$Seconds = 90) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-LocalPort $Port) { return $true }
        Start-Sleep -Milliseconds 400
        [System.Windows.Forms.Application]::DoEvents()
    }
    return $false
}
$apps = @()
if ($Open -in @('Both', 'Admin')) { $apps += @{ Name='Admin'; Port=3001; Marker=(Join-Path $projectRoot 'apps\admin\.next-admin-cinematic-v3\BUILD_ID'); Script='start:admin' } }
if ($Open -in @('Both', 'Portal')) { $apps += @{ Name='Portal'; Port=3002; Marker=(Join-Path $projectRoot 'apps\portal\.next-portal-cinematic-v20\BUILD_ID'); Script='start:portal' } }
try {
    foreach ($app in $apps) {
        Set-LaunchStatus "Starting $($app.Name)…"
        Start-InfinityService $app.Name $app.Port $app.Marker $app.Script
    }
    if ($NoBrowser) { exit 0 }
    $browser = @(
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
    foreach ($app in $apps) {
        Set-LaunchStatus "Loading $($app.Name)…"
        if (-not (Wait-LocalPort $app.Port)) { throw "$($app.Name) did not start. See .local-runtime\$($app.Name.ToLower())-production-error.log" }
        $url = "http://localhost:$($app.Port)"
        if ($browser) { Start-Process -FilePath $browser -ArgumentList "--app=$url" | Out-Null } else { Start-Process $url | Out-Null }
    }
} catch {
    if ($form) { $form.Close(); $form.Dispose(); $form = $null }
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Infinity Sports', 'OK', 'Error') | Out-Null
    exit 1
}
if ($form) { $form.Close(); $form.Dispose() }
