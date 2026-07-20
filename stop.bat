@echo off
echo ====================================================
echo  Stopping Compiler Viewer Servers (8800 / 8801)...
echo ====================================================

for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8800 ^| findstr LISTENING') do (
    echo Killing process %%a on port 8800...
    taskkill /F /PID %%a >nul 2>&1
)

for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8801 ^| findstr LISTENING') do (
    echo Killing process %%a on port 8801...
    taskkill /F /PID %%a >nul 2>&1
)

echo.
echo Compiler Viewer servers have been stopped.
