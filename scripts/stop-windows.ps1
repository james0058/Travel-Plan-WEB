$ErrorActionPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$PidFile = ".data\host-pids.json"
if (Test-Path $PidFile) {
  $pids = Get-Content -Raw $PidFile | ConvertFrom-Json
  foreach ($p in @($pids.tunnelPid, $pids.nextPid)) {
    if ($p) { Stop-Process -Id ([int]$p) -Force }
  }
  Remove-Item $PidFile -Force
}
Write-Host "Stopped PuffyTrip Windows Host processes."
