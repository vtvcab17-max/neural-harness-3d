@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   NEURAL HARNESS 3D - Cosmic AI Brain x Planetary Repo
echo ========================================================
echo.
where git >nul 2>nul && git pull --ff-only
echo.
echo Starting server on http://127.0.0.1:8787 ...
start "" "http://127.0.0.1:8787"
node server/index.mjs
echo.
echo [Server stopped] Press any key to close...
pause
