@echo off
echo Starting Compiler Viewer...
echo.

call "%~dp0stop.bat" >nul 2>&1

echo [1/2] Starting Backend (FastAPI on port 8801)...
start "Compiler Viewer - Backend" cmd /k "cd /d %~dp0 && backend\venv\Scripts\python backend\main.py"
timeout /t 2 /nobreak >nul

echo [2/2] Starting Frontend (Vite on port 8800)...
start "Compiler Viewer - Frontend" cmd /k "cd /d %~dp0\frontend && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ====================================================
echo  Compiler Viewer is starting up...
echo  Frontend: http://localhost:8800
echo  Backend:  http://localhost:8801
echo  API Docs: http://localhost:8801/docs
echo ====================================================
echo.
echo Sample data: samples\comp_json\test.json
echo.
start http://localhost:8800
