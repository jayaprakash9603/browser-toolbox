@echo off
cd /d "%~dp0"
echo Creates the first administrator (interactive email/password).
echo API should be running on http://127.0.0.1:8000
echo.
uv run python -m app.cli admin bootstrap
pause