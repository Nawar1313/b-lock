#requires -Version 5.1
<#
.SYNOPSIS
  One-shot setup for the Block Dashboard monorepo.
  No Docker, no database server: SQLite file is created/seeded by the Go
  process on first launch. This script just installs language toolchains
  and pulls the local LLM model.
#>

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

function Section($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }
function Ok($t)      { Write-Host "  ok " -NoNewline -ForegroundColor Green; Write-Host $t }
function Warn($t)    { Write-Host "  ! " -NoNewline -ForegroundColor Yellow; Write-Host $t }

# --- 1. .env at repo root ---------------------------------------------------
Section '.env'
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
  $secret = -join ((1..48) | ForEach-Object { [char](Get-Random -Min 33 -Max 126) })
  (Get-Content .env) -replace '^JWT_SECRET=.*', "JWT_SECRET=$secret" | Set-Content .env
  Ok 'created .env with random JWT_SECRET'
} else {
  Ok '.env already exists, leaving it alone'
}

# --- 2. SQLite directory ----------------------------------------------------
Section 'Database (SQLite)'
$dbDir = Join-Path $repo 'db'
if (-not (Test-Path $dbDir)) { New-Item -ItemType Directory -Path $dbDir | Out-Null }
Ok "db directory ready: $dbDir (Go will create block.db on first run)"

# --- 3. AI provider ---------------------------------------------------------
Section 'AI provider'
$providerLine = (Get-Content .env | Select-String '^AI_PROVIDER=' | Select-Object -First 1)
$provider = if ($providerLine) { $providerLine.ToString().Split('=', 2)[1].Trim() } else { 'gemini' }

if ($provider -eq 'gemini') {
  Ok "provider = gemini (hosted)"
  $keyLine = (Get-Content .env | Select-String '^GEMINI_API_KEY=' | Select-Object -First 1)
  $key = if ($keyLine) { $keyLine.ToString().Split('=', 2)[1].Trim() } else { '' }
  if (-not $key) {
    Warn 'GEMINI_API_KEY is empty. Get a free key at https://aistudio.google.com/apikey and add it to .env.'
  } else {
    Ok 'GEMINI_API_KEY is set'
  }
} else {
  $ollama = Get-Command ollama -ErrorAction SilentlyContinue
  if (-not $ollama) {
    Warn 'ollama not on PATH. Install from https://ollama.com/download/windows then re-run this script.'
  } else {
    Ok 'ollama installed'
    $modelLine = (Get-Content .env | Select-String '^OLLAMA_MODEL=' | Select-Object -First 1)
    $env:OLLAMA_MODEL = $modelLine.ToString().Split('=', 2)[1].Trim()
    $models = ollama list 2>$null
    if ($models -notmatch [regex]::Escape($env:OLLAMA_MODEL)) {
      Write-Host "  pulling $($env:OLLAMA_MODEL) (one-time, may take a while)..." -ForegroundColor DarkGray
      ollama pull $env:OLLAMA_MODEL
    }
    Ok "model $($env:OLLAMA_MODEL) ready"
  }
}

# --- 4. Frontend ------------------------------------------------------------
Section 'Frontend (npm install)'
Push-Location frontend
npm install
Pop-Location
Ok 'frontend deps installed'

# --- 5. Go backend ----------------------------------------------------------
Section 'Backend Go (go mod tidy)'
Push-Location backend-go
go mod tidy
Pop-Location
Ok 'go modules ready'

# --- 6. Python backend ------------------------------------------------------
Section 'Backend Python (venv + pip install)'
Push-Location backend-py
if (-not (Test-Path .venv)) { python -m venv .venv }
& .\.venv\Scripts\pip.exe install --upgrade pip --quiet
& .\.venv\Scripts\pip.exe install -r requirements.txt
Pop-Location
Ok 'python venv ready'

Section 'Done'
Write-Host 'Run: ./scripts/dev.ps1   to start all services.' -ForegroundColor Green
Write-Host "Default login: admin / admin123 (change after first login)." -ForegroundColor Yellow
