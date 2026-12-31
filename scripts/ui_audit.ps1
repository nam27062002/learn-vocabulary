# Automated UI & Design System Audit Runner (Windows PowerShell 5.1)
& .\.venv\Scripts\python.exe scripts\ui_audit.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& .\.venv\Scripts\python.exe manage.py check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& .\.venv\Scripts\ruff.exe check .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "All UI audit, Django check, and Ruff gates passed."
