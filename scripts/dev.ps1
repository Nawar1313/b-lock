#requires -Version 5.1
<#
.SYNOPSIS
  Boots the full Block Dashboard dev environment.
  No database server required - Go opens the local SQLite file directly,
  creates the schema on first run, and seeds demo data.
  Opens three PowerShell windows for Vite, Go, and Uvicorn so logs stay
  readable.
#>

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

function Section($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }

# --- Database (SQLite, file-based) ------------------------------------------
Section 'Database'
$dbDir = Join-Path $repo 'db'
if (-not (Test-Path $dbDir)) { New-Item -ItemType Directory -Path $dbDir | Out-Null }
$dbFile = Join-Path $dbDir 'block.db'
if (Test-Path $dbFile) {
  Write-Host "  using existing SQLite file: $dbFile" -ForegroundColor DarkGray
} else {
  Write-Host "  no SQLite file yet - Go will create + seed it on first launch." -ForegroundColor DarkGray
}

# --- Ollama (local install, must be running) --------------------------------
Section 'Ollama'
try {
  $h = Invoke-WebRequest -Uri 'http://127.0.0.1:11434/api/tags' -UseBasicParsing -TimeoutSec 2
  if ($h.StatusCode -eq 200) { Write-Host '  Ollama responding on :11434' -ForegroundColor DarkGray }
} catch {
  Write-Warning '  Ollama not responding. Start it with `ollama serve` (or launch the app).'
}

# --- Spawn services in separate consoles ------------------------------------
Section 'Services'
Write-Host '  Vite (frontend) -> http://localhost:5173' -ForegroundColor DarkGray
Write-Host '  Go API          -> http://localhost:8080' -ForegroundColor DarkGray
Write-Host '  Python AI       -> http://localhost:8001' -ForegroundColor DarkGray

Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$repo\frontend'; npm run dev"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$repo\backend-go'; go run ./cmd/server"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$repo\backend-py'; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload --port 8001"

Write-Host "`nAll services started in separate windows. Close them to stop." -ForegroundColor Green
