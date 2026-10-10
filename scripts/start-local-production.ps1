param(
    [ValidateSet('Both', 'Admin', 'Portal')]
    [string]$Open = 'Both',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.local-runtime'
$npmCommand = (Get-Command npm.cmd -ErrorAction Stop).Source

New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

function Test-LocalPort {
    param([int]$Port)

    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(300)) { return $false }
        $client.EndConnect($async)
        return $true
    }
    catch {
        return $false
    }
    finally {
        $client.Dispose()
    }
}

function Start-InfinityService {
    param(
        [string]$Name,
        [int]$Port,
        [string]$BuildMarker,
        [string]$NpmScript
    )

    if (Test-LocalPort -Port $Port) { return }

    if (-not (Test-Path -LiteralPath $BuildMarker)) {
        Add-Type -AssemblyName PresentationFramework
        [System.Windows.MessageBox]::Show(
            "$Name needs a production build. Run 'npm run build:$($Name.ToLower())' in the Infinity Sports folder, then try again.",
            'Infinity Sports',
            'OK',
            'Warning'
        ) | Out-Null
        return
    }

    $stdout = Join-Path $runtimeDir "$($Name.ToLower())-production.log"
    $stderr = Join-Path $runtimeDir "$($Name.ToLower())-production-error.log"
    Start-Process -FilePath $npmCommand `
        -ArgumentList @('run', $NpmScript) `
        -WorkingDirectory $projectRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr | Out-Null
}

function Wait-LocalPort {
    param([int]$Port, [int]$Seconds = 45)

    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-LocalPort -Port $Port) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

$adminBuild = Join-Path $projectRoot 'apps\admin\.next-admin\BUILD_ID'
$portalBuild = Join-Path $projectRoot 'apps\portal\.next-portal-v2\BUILD_ID'

Start-InfinityService -Name 'Admin' -Port 3001 -BuildMarker $adminBuild -NpmScript 'start:admin'
Start-InfinityService -Name 'Portal' -Port 3002 -BuildMarker $portalBuild -NpmScript 'start:portal'

if ($NoBrowser) { exit 0 }

$browser = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1

function Open-InfinityApp {
    param([string]$Url, [int]$Port)

    if (-not (Wait-LocalPort -Port $Port)) { return }
    if ($browser) {
        Start-Process -FilePath $browser -ArgumentList "--app=$Url" | Out-Null
    }
    else {
        Start-Process $Url | Out-Null
    }
}

if ($Open -in @('Both', 'Admin')) { Open-InfinityApp -Url 'http://localhost:3001' -Port 3001 }
if ($Open -in @('Both', 'Portal')) { Open-InfinityApp -Url 'http://localhost:3002' -Port 3002 }
