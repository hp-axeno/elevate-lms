@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Elevate LMS - local
rem ===========================================================================
rem  Elevate LMS - one-click local start for Windows (CMD)
rem
rem    start-elevate.bat           start everything (first run installs + seeds)
rem    start-elevate.bat reset     wipe the local database and reload the sample data
rem    start-elevate.bat stop      stop the local Supabase containers
rem
rem  Needs: Node.js 20.6+ and Docker Desktop (running). Put this file in the
rem  elevate-lms folder (next to package.json).
rem ===========================================================================

cd /d "%~dp0"
set "MODE=%~1"

if not exist "package.json" (
  echo [X] package.json not found. Put this .bat file inside the elevate-lms folder.
  goto :fail
)

if /i "%MODE%"=="stop" (
  echo Stopping local Supabase...
  call npx --yes supabase stop
  echo Done.
  goto :end
)

rem ---------------------------------------------------------------- 1. checks
echo.
echo [1/6] Checking prerequisites...
where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js is not installed. Install Node.js 20 LTS or newer from https://nodejs.org and run this again.
  goto :fail
)
for /f "tokens=1,2 delims=v." %%a in ('node -v') do (set "NODE_MAJOR=%%a" & set "NODE_MINOR=%%b")
set "NODE_OK=0"
if !NODE_MAJOR! GTR 20 set "NODE_OK=1"
if !NODE_MAJOR! EQU 20 if !NODE_MINOR! GEQ 6 set "NODE_OK=1"
if "!NODE_OK!"=="0" (
  echo [X] Node.js 20.6 or newer is required. You have:
  node -v
  goto :fail
)
echo     Node.js OK

where docker >nul 2>&1
if errorlevel 1 (
  echo [X] Docker is not installed. Install Docker Desktop from https://www.docker.com/products/docker-desktop and run this again.
  goto :fail
)
docker info >nul 2>&1
if not errorlevel 1 goto :dockerok
echo     Docker Desktop is not running. Trying to start it...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set /a WAITED=0
:waitdocker
timeout /t 5 /nobreak >nul
set /a WAITED+=5
docker info >nul 2>&1
if not errorlevel 1 goto :dockerok
if !WAITED! GEQ 180 (
  echo [X] Docker did not start within 3 minutes. Start Docker Desktop manually, wait until it shows Running, then run this again.
  goto :fail
)
echo     ...waiting for Docker, !WAITED! seconds
goto :waitdocker
:dockerok
echo     Docker OK

rem ---------------------------------------------------------------- 2. npm install
echo.
echo [2/6] Installing dependencies...
set "NEED_INSTALL=0"
for %%m in (next pdf-lib fast-xml-parser) do if not exist "node_modules\%%m" set "NEED_INSTALL=1"
if "!NEED_INSTALL!"=="1" (
  call npm install
  if errorlevel 1 ( echo [X] npm install failed. & goto :fail )
) else (
  echo     Already installed.
)

rem ---------------------------------------------------------------- 3. supabase
echo.
echo [3/6] Starting local Supabase (first run downloads Docker images, can take 5-10 minutes)...
call npx --yes supabase start
if errorlevel 1 (
  echo [X] Supabase failed to start. If a port is busy, run:  npx supabase stop --all   and try again.
  goto :fail
)
if /i "%MODE%"=="reset" (
  echo     Resetting database...
  call npx --yes supabase db reset
  if errorlevel 1 ( echo [X] Database reset failed. & goto :fail )
  if exist ".seeded" del ".seeded"
)

rem ---------------------------------------------------------------- 4. env file
echo.
echo [4/6] Writing .env.local with the local keys...
set "API_URL=" & set "ANON_KEY=" & set "SERVICE_ROLE_KEY="
for /f "usebackq tokens=1,* delims==" %%a in (`npx --yes supabase status -o env 2^>nul`) do (
  set "K=%%a" & set "V=%%~b"
  if /i "!K!"=="API_URL" set "API_URL=!V!"
  if /i "!K!"=="ANON_KEY" set "ANON_KEY=!V!"
  if /i "!K!"=="SERVICE_ROLE_KEY" set "SERVICE_ROLE_KEY=!V!"
)
if not defined API_URL set "API_URL=http://127.0.0.1:54321"
if not defined ANON_KEY ( echo [X] Could not read the Supabase keys. Run  npx supabase status  to check. & goto :fail )
if not defined SERVICE_ROLE_KEY ( echo [X] Could not read the Supabase service key. & goto :fail )
(
  echo NEXT_PUBLIC_SUPABASE_URL=!API_URL!
  echo NEXT_PUBLIC_SUPABASE_ANON_KEY=!ANON_KEY!
  echo SUPABASE_SERVICE_ROLE_KEY=!SERVICE_ROLE_KEY!
  echo NEXT_PUBLIC_SITE_URL=http://localhost:3000
  echo NEXT_PUBLIC_DEFAULT_ORG_SLUG=jlr-india
  echo NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=true
  echo CRON_SECRET=local-cron-secret
) > ".env.local"
echo     Done.

rem ---------------------------------------------------------------- 5. seed
echo.
echo [5/6] Sample data...
if exist ".seeded" (
  echo     Already loaded. Use  start-elevate.bat reset  to start fresh.
) else (
  call node --env-file=.env.local --import tsx scripts\seed.ts
  if errorlevel 1 ( echo [X] Seeding failed. & goto :fail )
  echo seeded> ".seeded"
)

rem ---------------------------------------------------------------- 6. run
echo.
echo [6/6] Starting the web app...
echo.
echo   ============================================================
echo    App:            http://localhost:3000
echo    Password for sample accounts:  Elevate@2026   (pick one on the login page)
echo    Database UI:    http://127.0.0.1:54323
echo    Emails:         http://127.0.0.1:54324
echo    Stop:           Ctrl+C here, then  start-elevate.bat stop
echo   ============================================================
echo.
start "" cmd /c "timeout /t 12 /nobreak >nul & start http://localhost:3000"
call npm run dev
goto :end

:fail
echo.
echo Setup stopped. Fix the issue above and run start-elevate.bat again.
pause
exit /b 1

:end
endlocal
