param(
    [ValidateSet('Offline', 'Online', 'Custom')]
    [string]$Cvat = 'Offline',
    [ValidateRange(1024, 65535)]
    [int]$Port = 8765
)

$ErrorActionPreference = 'Stop'
$m29Root = Split-Path -Parent $PSScriptRoot
$m29Venv = Join-Path $PSScriptRoot '.local/venv'
$m29Python = Join-Path $m29Venv 'Scripts/python.exe'
$m29Installed = Join-Path $m29Venv 'm29-requirements-installed'
if (-not (Test-Path -LiteralPath $m29Python)) {
    python -m venv $m29Venv
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create virtual environment. Install Python 3.11 or newer.' }
}
if (-not (Test-Path -LiteralPath $m29Installed)) {
    & $m29Python -m pip install -r (Join-Path $PSScriptRoot 'requirements.txt')
    if ($LASTEXITCODE -ne 0) { throw 'Could not install Python dependencies.' }
    New-Item -ItemType File -Path $m29Installed | Out-Null
}

if ($Cvat -ne 'Offline') {
    if ($Cvat -eq 'Online') { $env:M29_CVAT_URL = 'https://app.cvat.ai' }
    else { $env:M29_CVAT_URL = Read-Host 'CVAT base URL' }
    $env:M29_CVAT_ORG = Read-Host 'CVAT Organization slug'
    $env:M29_CVAT_USERS = Read-Host 'Three CVAT usernames separated by commas'
    $m29Secret = Read-Host 'CVAT Personal Access Token' -AsSecureString
    $env:M29_CVAT_TOKEN = [pscredential]::new('cvat', $m29Secret).GetNetworkCredential().Password
}

Push-Location -LiteralPath $m29Root
try {
    Write-Host "Open in your browser: http://127.0.0.1:$Port/"
    & $m29Python -B -m review_demo.app --port $Port
    if ($LASTEXITCODE -ne 0) { throw "The mini web exited with code $LASTEXITCODE." }
}
finally {
    if ($Cvat -ne 'Offline') { Remove-Item Env:M29_CVAT_TOKEN -ErrorAction SilentlyContinue }
    Pop-Location
}
