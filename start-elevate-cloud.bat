@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Elevate LMS - local app + Supabase cloud
rem ===========================================================================
rem  Elevate LMS - run locally WITHOUT Docker, using a free Supabase cloud project.
rem
rem    start-elevate-cloud.bat          first run asks for your Supabase details, sets
rem                                     up the database and sample data, starts the app
rem    start-elevate-cloud.bat setup    ask for the Supabase details again
rem    start-elevate-cloud.bat reseed   reload the sample data
rem    start-elevate-cloud.bat reset    rebuild the database from the migrations, then reload
rem                                     the sample data (use after an upgrade; erases all data)
rem
rem  Needs: Node.js 20.6+. Put this file in the elevate-lms folder.
rem ===========================================================================

cd /d "%~dp0"
set "MODE=%~1"
if not exist "package.json" ( echo [X] Put this .bat file inside the elevate-lms folder, next to package.json. & goto :fail )

rem ---------------------------------------------------------------- 1. node
echo.
echo [1/6] Checking Node.js...
where node >nul 2>&1
if errorlevel 1 ( echo [X] Node.js is not installed. Install Node.js 20 LTS from https://nodejs.org and run this again. & goto :fail )
for /f "tokens=1,2 delims=v." %%a in ('node -v') do (set "NODE_MAJOR=%%a" & set "NODE_MINOR=%%b")
set "NODE_OK=0"
if !NODE_MAJOR! GTR 20 set "NODE_OK=1"
if !NODE_MAJOR! EQU 20 if !NODE_MINOR! GEQ 6 set "NODE_OK=1"
if "!NODE_OK!"=="0" ( echo [X] Node.js 20.6 or newer is required. & goto :fail )
echo     OK

rem ---------------------------------------------------------------- 2. npm install
echo.
echo [2/6] Installing dependencies...
set "NEED_INSTALL=0"
for %%m in (next pdf-lib fast-xml-parser) do if not exist "node_modules\%%m" set "NEED_INSTALL=1"
if "!NEED_INSTALL!"=="1" (
  call npm install
  if errorlevel 1 ( echo [X] npm install failed. & goto :fail )
) else ( echo     Already installed. )

rem ---------------------------------------------------------------- 3. details
echo.
echo [3/6] Supabase project details...
if exist ".env.local" if exist ".cloud-ready" if /i not "%MODE%"=="setup" (
  echo     Using saved settings in .env.local. Run  start-elevate-cloud.bat setup  to change them.
  if /i "%MODE%"=="reset" goto :reset_db
  goto :run_seed
)
echo.
echo   Open https://supabase.com/dashboard, create a free project (Region: Mumbai) and keep
echo   its database password simple: letters and numbers only. Then copy these values:
echo.
echo   - Project Settings - Data API:  Project URL
echo   - Project Settings - API Keys:  anon public key  and  service_role secret key
echo   - Connect button (top of the dashboard) - Session pooler - URI, with your password filled in
echo.
set /p "API_URL=Project URL (https://xxxx.supabase.co): "
set /p "ANON_KEY=anon public key: "
set /p "SERVICE_ROLE_KEY=service_role secret key: "
set /p "DB_URL=Session pooler connection string (postgresql://...): "
if "!API_URL!"=="" ( echo [X] Project URL is required. & goto :fail )
if "!ANON_KEY!"=="" ( echo [X] anon key is required. & goto :fail )
if "!SERVICE_ROLE_KEY!"=="" ( echo [X] service_role key is required. & goto :fail )
if "!DB_URL!"=="" ( echo [X] Connection string is required. & goto :fail )
echo !DB_URL! | find "[YOUR-PASSWORD]" >nul && ( echo [X] Replace [YOUR-PASSWORD] in the connection string with your database password. & goto :fail )

rem ---------------------------------------------------------------- 4. database
echo.
echo [4/6] Creating the database schema in your Supabase project...
call npx --yes supabase@latest db push --db-url "!DB_URL!" --include-all --yes
if errorlevel 1 (
  echo [X] Could not apply the schema. Check the connection string and password, and use the Session pooler URI.
  goto :fail
)
(
  echo NEXT_PUBLIC_SUPABASE_URL=!API_URL!
  echo NEXT_PUBLIC_SUPABASE_ANON_KEY=!ANON_KEY!
  echo SUPABASE_SERVICE_ROLE_KEY=!SERVICE_ROLE_KEY!
  echo NEXT_PUBLIC_SITE_URL=http://localhost:3000
  echo NEXT_PUBLIC_DEFAULT_ORG_SLUG=jlr-india
  echo NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=true
  echo CRON_SECRET=local-cron-secret
  echo SUPABASE_DB_URL=!DB_URL!
) > ".env.local"
echo ready> ".cloud-ready"
if exist ".seeded" del ".seeded"
echo     Schema created. Settings saved to .env.local

:reset_db
if /i not "%MODE%"=="reset" goto :run_seed
set "DB_URL="
for /f "usebackq tokens=1,* delims==" %%a in (".env.local") do if /i "%%a"=="SUPABASE_DB_URL" set "DB_URL=%%b"
if not defined DB_URL (
  echo [X] The database connection string is not saved yet. Run  start-elevate-cloud.bat setup  once, then  start-elevate-cloud.bat reset
  goto :fail
)
echo.
echo [4/6] Rebuilding the database from the migrations (this erases all data)...
call npx --yes supabase@latest db reset --db-url "!DB_URL!" --yes
if errorlevel 1 ( echo [X] Database reset failed. Check the connection string in .env.local. & goto :fail )
if exist ".seeded" del ".seeded"

:run_seed
rem ---------------------------------------------------------------- 5. seed
echo.
echo [5/6] Sample data...
if /i "%MODE%"=="reseed" if exist ".seeded" del ".seeded"
if exist ".seeded" (
  echo     Already loaded. Use  start-elevate-cloud.bat reseed  to reload it.
) else (
  call node --env-file=.env.local --import tsx scripts\seed.ts
  if errorlevel 1 ( echo [X] Loading sample data failed. Check the URL and service_role key in .env.local. & goto :fail )
  echo seeded> ".seeded"
)

rem ---------------------------------------------------------------- 6. run
echo.
echo [6/6] Starting the web app...
echo.
echo   ============================================================
echo    App:            http://localhost:3000
echo    Password for sample accounts:  Elevate@2026   (pick one on the login page)
echo    Stop:           Ctrl+C in this window
echo   ============================================================
echo.
start "" cmd /c "timeout /t 12 /nobreak >nul & start http://localhost:3000"
call npm run dev
goto :end

:fail
echo.
echo Setup stopped. Fix the issue above and run start-elevate-cloud.bat again.
pause
exit /b 1

:end
endlocal
