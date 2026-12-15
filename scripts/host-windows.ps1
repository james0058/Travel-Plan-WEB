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

# Stop previous tracked instances cleanly
if (Test-Path $PidFile) {
  try {
    $old = Get-Content -Raw $PidFile | ConvertFrom-Json
    foreach ($p in @($old.nextPid, $old.tunnelPid)) {
      if ($p) { Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }
    }
  } catch {}
}

# Build Next.js production bundle if .next\BUILD_ID is missing
if (!(Test-Path ".next\BUILD_ID")) {
  Write-Host "Building Next.js production app..."
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
}

$NodeExe = (Get-Command node).Source
$NextCli = Join-Path $Root "node_modules\next\dist\bin\next"
$NextOutLog = Join-Path $Root ".data\logs\next-out.log"
$NextErrLog = Join-Path $Root ".data\logs\next-err.log"

$nextProc = Start-Process -FilePath $NodeExe `
  -ArgumentList "`"$NextCli`" start -p 3200 -H 127.0.0.1" `
  -WorkingDirectory $Root `
  -WindowStyle Hidden `
  -RedirectStandardOutput $NextOutLog `
  -RedirectStandardError $NextErrLog `
  -PassThru

# Wait up to 20s for Next.js localhost:3200/api/health
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 750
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
$tunnelPid = $null

if ((Test-Path $CloudflaredExe) -and $TunnelToken) {
  $CfOutLog = Join-Path $Root ".data\logs\cloudflared-out.log"
  $CfErrLog = Join-Path $Root ".data\logs\cloudflared-err.log"
  $cfProc = Start-Process -FilePath $CloudflaredExe `
    -ArgumentList "tunnel --no-autoupdate run --token $TunnelToken" `
    -WorkingDirectory $Root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $CfOutLog `
    -RedirectStandardError $CfErrLog `
    -PassThru
  $tunnelPid = $cfProc.Id
}

@{
  nextPid = $nextProc.Id
  tunnelPid = $tunnelPid
  startedAt = (Get-Date).ToString("o")
} | ConvertTo-Json | Set-Content -Path $PidFile -Encoding UTF8

Write-Host "PuffyTrip Windows Host is RUNNING! nextPid=$($nextProc.Id) tunnelPid=$tunnelPid"
