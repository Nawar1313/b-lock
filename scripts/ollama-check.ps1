#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$model = (Get-Content "$repo\.env" | Select-String '^OLLAMA_MODEL=').ToString().Split('=')[1]

try {
  $tags = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 5
  if ($tags.models | Where-Object { $_.name -eq $model }) {
    Write-Host "OK: Ollama is running and '$model' is available." -ForegroundColor Green
    exit 0
  }
  Write-Warning "Ollama is running but model '$model' is not pulled. Run: ollama pull $model"
  exit 2
} catch {
  Write-Error "Cannot reach Ollama at http://127.0.0.1:11434. Start it with: ollama serve"
  exit 1
}
