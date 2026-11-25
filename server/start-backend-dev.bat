@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Browser Toolbox — local backend + MySQL + Ollama

cd /d "%~dp0"
if errorlevel 1 (
  echo Could not find server directory.
  pause
  exit /b 1
)

rem Local dev only — do not use in production.
set BT_MYSQL_ROOT_PASSWORD=123456
set BT_MYSQL_PASSWORD=123456

if not exist .env (
  (
    echo BT_ENV=development
    echo BT_MYSQL_ROOT_PASSWORD=123456
    echo BT_MYSQL_PASSWORD=123456
    echo BT_DATABASE_URL=mysql+aiomysql://root:123456@127.0.0.1:3306/browser_toolbox
  )> .env
  echo Created .env with MySQL root user and BT_DATABASE_URL.
) else (
  echo Using existing .env — ensure BT_MYSQL_ROOT_PASSWORD=123456 and BT_DATABASE_URL if you use MySQL.
)

echo [1/3] Starting MySQL and Ollama (Docker)...
docker compose --profile db --profile ai up -d mysql ollama
if errorlevel 1 (
  echo Docker compose failed. Is Docker Desktop running?
  pause
  exit /b 1
)

echo [2/3] Waiting for MySQL to be ready (up to ~60s)...
set /a tries=0
:wait_mysql
docker compose exec -T mysql mysqladmin ping -h 127.0.0.1 -uroot -p123456 --silent 2>nul
if %errorlevel%==0 goto mysql_ok
set /a tries+=1
if %tries% geq 30 (
  echo MySQL did not become ready in time. Check: docker compose --profile db logs mysql
  pause
  exit /b 1
)
timeout /t 2 /nobreak >nul
goto wait_mysql
:mysql_ok
echo MySQL is ready (user root, password 123456, database browser_toolbox).

echo [3/3] Starting API at http://127.0.0.1:8000 ...
echo        Tip: run this .bat from Windows Terminal so the API opens in a tab here, not a new window.

set API_IN_OTHER_TAB=0
where wt >nul 2>&1
if %errorlevel% equ 0 (
  rem Second tab in the same Terminal window (-w 0 = current window).
  set API_IN_OTHER_TAB=1
  wt -w 0 nt -d "%CD%" --title "Browser Toolbox API" cmd /k "uv run python -m app.cli serve --host 127.0.0.1 --port 8000"
  echo API started in a new tab in this window. Select the "Browser Toolbox API" tab for logs.
  goto :after_api
)

echo Windows Terminal ^(wt^) not found — starting API in this window. Press Ctrl+C to stop.
uv run python -m app.cli serve --host 127.0.0.1 --port 8000

:after_api
echo.
echo === Next steps (extension) ===
echo   1. Reload unpacked extension: dist\chromium
echo   2. Settings - Integrations - Backend URL: http://127.0.0.1:8000
echo   3. Save ^& connect (Integrations shows connection log + auto-retry)
echo   4. Register / Sign in
echo.
echo === Admin (first time) ===
echo   bootstrap-admin.bat
echo.
if "!API_IN_OTHER_TAB!"=="1" pause