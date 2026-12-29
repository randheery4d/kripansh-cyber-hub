@echo off
title Kripyansh Cyber Hub & Stationary - Local Server
cd /d "%~dp0"
echo Starting Kripyansh Cyber Hub & Stationary server at http://127.0.0.1:3000/index.html ...
start "" /min cmd /c "node backend/server.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:3000/index.html"
echo.
echo Website opened! Keep the minimized Node.js window running while browsing locally.
pause
