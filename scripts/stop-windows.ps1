$ErrorActionPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

foreach ($taskName in @("PuffyTrip-Tunnel", "PuffyTrip-NextHost")) {
  Stop-ScheduledTask -TaskName $taskName
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
}

$PidFile = ".data\host-pids.json"
if (Test-Path $PidFile) {
  $pids = Get-Content -Raw $PidFile | ConvertFrom-Json
  foreach ($p in @($pids.tunnelPid, $pids.nextPid)) {
    if ($p) { Stop-Process -Id ([int]$p) -Force }
  }
  Remove-Item $PidFile -Force
}

Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq "node.exe" -and $_.CommandLine -like "*Travel-Plan-WEB*server.js*") -or
  ($_.Name -eq "cloudflared.exe" -and $_.CommandLine -like "*tunnel --no-autoupdate*")
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force
}

# Detach standalone directory junctions cleanly (never deletes target .data or public contents)
foreach ($jPath in @(
  (Join-Path $Root ".next\standalone\.data"),
  (Join-Path $Root ".next\standalone\.next\static"),
  (Join-Path $Root ".next\standalone\public")
)) {
  if (Test-Path $jPath) {
    $item = Get-Item $jPath -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
      [System.IO.Directory]::Delete($jPath)
    }
  }
}

Write-Host "Stopped PuffyTrip Windows Host processes and cleared scheduled tasks."
