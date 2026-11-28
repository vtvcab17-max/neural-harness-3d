@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   NEURAL HARNESS 3D - Local Server Launcher
echo ========================================================
echo.
node -v
echo Starting Node.js server on http://127.0.0.1:8787 ...
start /b cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:8787"
node server/index.mjs
echo.
echo [ERROR / STOPPED] Copy or screenshot the text above!
pause
