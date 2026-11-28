@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   NEURAL HARNESS 3D - Local Server Launcher
echo ========================================================
where node >nul 2>nul || (
  echo [ERROR] Chua cai Node.js 22+ tren may! Tai tai https://nodejs.org
  pause
  exit /b 1
)
node -v
echo Starting Node.js server on http://127.0.0.1:8787 ...
start /b powershell -NoProfile -Command "for($i=0;$i -lt 30;$i++){ try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8787/health' -TimeoutSec 1; if($r.StatusCode -eq 200){ Start-Process 'http://127.0.0.1:8787'; break } } catch {} Start-Sleep -Milliseconds 400 }"
node server/index.mjs
echo.
echo [Server stopped] Press any key to close...
pause
