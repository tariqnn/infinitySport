$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $PSScriptRoot 'start-local-production.ps1'
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
$shell = New-Object -ComObject WScript.Shell

function New-InfinityShortcut {
    param(
        [string]$Path,
        [string]$Arguments,
        [string]$Description,
        [string]$IconLocation
    )

    $shortcut = $shell.CreateShortcut($Path)
    $shortcut.TargetPath = $powershell
    $shortcut.Arguments = "-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" $Arguments"
    $shortcut.WorkingDirectory = $projectRoot
    $shortcut.Description = $Description
    $shortcut.IconLocation = $IconLocation
    $shortcut.Save()
}

$appIcon = Join-Path $projectRoot 'apps\portal\app\infinity-sports.ico'
$chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$icon = if (Test-Path -LiteralPath $appIcon) { "$appIcon,0" } elseif (Test-Path -LiteralPath $chrome) { "$chrome,0" } elseif (Test-Path -LiteralPath $edge) { "$edge,0" } else { "$powershell,0" }

New-InfinityShortcut `
    -Path (Join-Path $desktop 'Infinity Sports Admin.lnk') `
    -Arguments '-Open Admin' `
    -Description 'Open Infinity Sports Admin' `
    -IconLocation $icon

New-InfinityShortcut `
    -Path (Join-Path $desktop 'Infinity Sports Portal.lnk') `
    -Arguments '-Open Portal' `
    -Description 'Open Infinity Sports Portal' `
    -IconLocation $icon

New-InfinityShortcut `
    -Path (Join-Path $startup 'Infinity Sports Admin and Portal.lnk') `
    -Arguments '-Open Both' `
    -Description 'Start Infinity Sports Admin and Portal when Windows starts' `
    -IconLocation $icon

Write-Host 'Desktop and Windows startup shortcuts installed.' -ForegroundColor Green
