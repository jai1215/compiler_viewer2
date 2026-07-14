@echo off
echo Starting Compiler Viewer...
echo.
echo [1/2] Starting Backend (FastAPI on port 8000)...
start "Compiler Viewer - Backend" cmd /k "cd /d %~dp0 && backend\venv\Scripts\python backend\main.py"
timeout /t 2 /nobreak >nul

echo [2/2] Starting Frontend (Vite on port 5173)...
start "Compiler Viewer - Frontend" cmd /k "cd /d %~dp0\frontend && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ====================================================
echo  Compiler Viewer is starting up...
echo  Frontend: http://localhost:5173
echo  Backend:  http://localhost:8000
echo  API Docs: http://localhost:8000/docs
echo ====================================================
echo.
echo Sample data: samples\resnet50\graph.json
echo.
start http://localhost:5173
