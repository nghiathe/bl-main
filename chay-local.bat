@echo off
chcp 65001 >nul
title Ban do so HVNH
cd /d "%~dp0backend"

where node >nul 2>nul
if errorlevel 1 (
    echo May nay chua cai Node.js. Tai tai https://nodejs.org roi chay lai file nay.
    pause
    exit /b 1
)
if not exist "node_modules\express" call npm install

echo Dang mo http://localhost:3000
echo Giu cua so nay mo. Dong cua so la tat trang.
start "" /min cmd /c "ping -n 4 127.0.0.1 >nul & start http://localhost:3000"
node server.js
pause
