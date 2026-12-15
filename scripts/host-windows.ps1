$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

# Load .env.local into process environment
$EnvFile = Join-Path $Root ".env.local"
if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line -match "^([A-Za-z0-9_]+)=(.*)$") {
      $key = $matches[1]
      $val = $matches[2].Trim()
      if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
        $val = $val.Substring(1, $val.Length - 2)
      }
      [Environment]::SetEnvironmentVariable($key, $val, "Process")
    }
  }
}

$env:PUFFYTRIP_STORAGE_MODE = "local"
$env:PORT = "3200"
$env:HOSTNAME = "127.0.0.1"

New-Item -ItemType Directory -Force -Path ".data\logs" | Out-Null
$PidFile = ".data\host-pids.json"

# Stop previous scheduled tasks & tracked instances cleanly
foreach ($taskName in @("PuffyTrip-NextHost", "PuffyTrip-Tunnel")) {
  try { Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue } catch {}
}
if (Test-Path $PidFile) {
  try {
    $old = Get-Content -Raw $PidFile | ConvertFrom-Json
    foreach ($p in @($old.tunnelPid, $old.nextPid)) {
      if ($p) { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }
    }
  } catch {}
}
# Ensure no orphaned node standalone server on port 3200 or failover cloudflared stays alive
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
  ($_.Name -eq "node.exe" -and $_.CommandLine -like "*Travel-Plan-WEB*server.js*") -or
  ($_.Name -eq "cloudflared.exe" -and $_.CommandLine -like "*tunnel --no-autoupdate*")
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 400

# Build Next.js production bundle if standalone server is missing
$StandaloneDir = Join-Path $Root ".next\standalone"
$StandaloneServer = Join-Path $StandaloneDir "server.js"
if (!(Test-Path $StandaloneServer)) {
  Write-Host "Building Next.js production app..."
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
}

# Sync static/public assets and ensure .next/standalone/.data points directly to Root/.data
function Ensure-Junction([string]$LinkPath, [string]$TargetPath) {
  if (!(Test-Path $TargetPath)) { return }
  if (Test-Path $LinkPath) {
    $item = Get-Item $LinkPath -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
      return
    }
    Remove-Item $LinkPath -Recurse -Force
  }
  $parent = Split-Path -Parent $LinkPath
  if (!(Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
  cmd /c mklink /J "`"$LinkPath`"" "`"$TargetPath`"" | Out-Null
}

Ensure-Junction (Join-Path $StandaloneDir ".data") (Join-Path $Root ".data")
Ensure-Junction (Join-Path $StandaloneDir ".next\static") (Join-Path $Root ".next\static")
Ensure-Junction (Join-Path $StandaloneDir "public") (Join-Path $Root "public")

$NodeExe = (Get-Command node).Source
$NextOutLog = Join-Path $Root ".data\logs\next-out.log"
$NextErrLog = Join-Path $Root ".data\logs\next-err.log"
$CfOutLog = Join-Path $Root ".data\logs\cloudflared-out.log"
$CfErrLog = Join-Path $Root ".data\logs\cloudflared-err.log"

$RunNextPs1 = Join-Path $Root ".data\run-next.ps1"
$NextRunnerBody = @"
`$ErrorActionPreference = "Continue"
`$Root = "$Root"
Set-Location `$Root
`$EnvFile = Join-Path `$Root ".env.local"
if (Test-Path `$EnvFile) {
  Get-Content `$EnvFile | ForEach-Object {
    `$line = `$_.Trim()
    if (`$line -and -not `$line.StartsWith("#") -and `$line -match "^([A-Za-z0-9_]+)=(.*)$") {
      `$key = `$matches[1]
      `$val = `$matches[2].Trim()
      if ((`$val.StartsWith('"') -and `$val.EndsWith('"')) -or (`$val.StartsWith("'") -and `$val.EndsWith("'"))) {
        `$val = `$val.Substring(1, `$val.Length - 2)
      }
      [Environment]::SetEnvironmentVariable(`$key, `$val, "Process")
    }
  }
}
`$env:PUFFYTRIP_STORAGE_MODE = "local"
`$env:PORT = "3200"
`$env:HOSTNAME = "127.0.0.1"
& "$NodeExe" "$StandaloneServer" 1> "$NextOutLog" 2> "$NextErrLog"
"@
Set-Content -Path $RunNextPs1 -Value $NextRunnerBody -Encoding UTF8

$TaskSettings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -StartWhenAvailable

$NextAction = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$RunNextPs1`"" `
  -WorkingDirectory $Root
Register-ScheduledTask -TaskName "PuffyTrip-NextHost" -Action $NextAction -Settings $TaskSettings -Force | Out-Null
Start-ScheduledTask -TaskName "PuffyTrip-NextHost"

# Wait up to 20s for Next.js localhost:3200/api/health
$ready = $false
for ($i = 0; $i -lt 25; $i++) {
  Start-Sleep -Milliseconds 600
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:3200/api/health" -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $ready = $true; break }
  } catch {}
}
if (-not $ready) {
  throw "Next.js server failed to start on 127.0.0.1:3200. Check $NextErrLog"
}

$CloudflaredExe = Join-Path $Root ".bin\cloudflared.exe"
$TunnelToken = $env:CLOUDFLARE_TUNNEL_TOKEN
if ((Test-Path $CloudflaredExe) -and $TunnelToken) {
  $RunTunnelPs1 = Join-Path $Root ".data\run-tunnel.ps1"
  $TunnelRunnerBody = @"
`$ErrorActionPreference = "Continue"
Set-Location "$Root"
& "$CloudflaredExe" tunnel --no-autoupdate run --token "$TunnelToken" 1> "$CfOutLog" 2> "$CfErrLog"
"@
  Set-Content -Path $RunTunnelPs1 -Value $TunnelRunnerBody -Encoding UTF8
  $TunnelAction = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$RunTunnelPs1`"" `
    -WorkingDirectory $Root
  Register-ScheduledTask -TaskName "PuffyTrip-Tunnel" -Action $TunnelAction -Settings $TaskSettings -Force | Out-Null
  Start-ScheduledTask -TaskName "PuffyTrip-Tunnel"
  Start-Sleep -Seconds 3
}

$nextProc = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
  $_.Name -eq "node.exe" -and $_.CommandLine -like "*server.js*"
} | Select-Object -First 1
$cfProc = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
  $_.Name -eq "cloudflared.exe" -and $_.CommandLine -like "*tunnel --no-autoupdate*"
} | Select-Object -First 1

$nextPid = if ($nextProc) { [int]$nextProc.ProcessId } else { $null }
$tunnelPid = if ($cfProc) { [int]$cfProc.ProcessId } else { $null }

@{
  nextPid = $nextPid
  tunnelPid = $tunnelPid
  mode = "scheduled-task-detached"
  startedAt = (Get-Date).ToString("o")
} | ConvertTo-Json | Set-Content -Path $PidFile -Encoding UTF8

Write-Host "PuffyTrip Windows Host is RUNNING! nextPid=$nextPid tunnelPid=$tunnelPid"
