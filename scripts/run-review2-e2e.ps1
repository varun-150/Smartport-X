# SmartPortX — repeatable Review-2 browser validation.
# Reads CI demo credentials into environment variables only; never prints them.
# Temporarily stops the dashboard container so Playwright's Vite webServer can bind port 3100.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ciPath = Join-Path $root '.github/workflows/ci.yml'

function Get-CiValue([string]$name) {
  $line = Get-Content $ciPath | Where-Object { $_ -match ('^\s*' + $name + ':\s*(.+)$') } | Select-Object -First 1
  if ($line) { return ($line -replace ('^\s*' + $name + ':\s*'), '').Trim() }
  return ''
}

$env:QA_ADMIN_USER = Get-CiValue 'QA_ADMIN_USER'
$env:QA_ADMIN_PASS = Get-CiValue 'QA_ADMIN_PASS'
$env:QA_VIEWER_USER = Get-CiValue 'QA_VIEWER_USER'
$env:QA_VIEWER_PASS = Get-CiValue 'QA_VIEWER_PASS'
$env:QA_API_URL = if ($env:QA_API_URL) { $env:QA_API_URL } else { 'http://localhost:8080' }
$env:QA_EVIDENCE_DIR = if ($env:QA_EVIDENCE_DIR) { $env:QA_EVIDENCE_DIR } else { Join-Path $env:TEMP 'smartportx-review2-e2e' }

$container = 'smartportx-dashboard'
$stopped = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
  $state = docker inspect --format '{{.State.Running}}' $container 2>$null
  if ($state -eq 'true') {
    docker stop $container | Out-Null
    $stopped = $true
  }
}

try {
  Set-Location (Join-Path $root 'smartportx-dashboard')
  npm.cmd run test:e2e
  $code = $LASTEXITCODE
}
finally {
  if ($stopped) { docker start $container | Out-Null }
}

exit $code
