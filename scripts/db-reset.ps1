#requires -Version 5.1
<#
.SYNOPSIS
  Deletes the local SQLite file (and its WAL/SHM siblings) so the next
  Go boot recreates the schema and re-seeds the demo data.
  Use after editing models or seed data in backend-go/internal/db/.
#>

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$dbFile = Join-Path $repo 'db\block.db'

if (-not (Test-Path $dbFile)) {
  Write-Host 'No SQLite file found - nothing to reset.' -ForegroundColor DarkGray
  Write-Host 'It will be created the next time the Go service starts.' -ForegroundColor DarkGray
  exit 0
}

Write-Host "This will DELETE: $dbFile" -ForegroundColor Yellow
$confirm = Read-Host 'Type "yes" to continue'
if ($confirm -ne 'yes') { Write-Host 'aborted.'; exit 1 }

# WAL + shared-memory files are recreated automatically; just remove them too.
Remove-Item -Path $dbFile -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$dbFile-wal" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$dbFile-shm" -Force -ErrorAction SilentlyContinue

Write-Host 'SQLite file removed. Start the Go service to recreate + reseed.' -ForegroundColor Green
