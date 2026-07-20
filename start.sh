#!/bin/bash

# Exit on error
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"

echo "===================================================="
echo " Starting Compiler Viewer (Port 8800 / 8801)..."
echo "===================================================="
echo

# Clean up existing instances if running
if [ -f "$DIR/stop.sh" ]; then
    bash "$DIR/stop.sh" >/dev/null 2>&1 || true
fi

# 1. Start Backend (FastAPI on 8801)
echo "[1/2] Starting Backend (FastAPI on port 8801)..."
if [ -f "backend/venv/bin/python" ]; then
    echo "Using python from virtual environment: backend/venv"
    backend/venv/bin/python backend/main.py &
else
    echo "Virtual environment not found. Using system python3..."
    python3 backend/main.py &
fi
BACKEND_PID=$!

# Wait briefly to let the backend start
sleep 2

# 2. Start Frontend (Vite on 8800)
echo "[2/2] Starting Frontend (Vite on port 8800)..."
if [ -d "frontend" ]; then
    cd frontend
    npm run dev &
    FRONTEND_PID=$!
    cd ..
else
    echo "Error: frontend directory not found."
    kill $BACKEND_PID
    exit 1
fi

sleep 3

echo
echo "===================================================="
echo " Compiler Viewer is starting up..."
echo " - Frontend:  http://localhost:8800"
echo " - Backend:   http://localhost:8801"
echo " - API Docs:  http://localhost:8801/docs"
echo "===================================================="
echo "Press Ctrl+C to stop both servers (or run ./stop.sh)"
echo

# Clean up processes on exit
cleanup() {
    echo
    echo "Stopping Backend (PID: $BACKEND_PID) and Frontend (PID: $FRONTEND_PID)..."
    kill $BACKEND_PID || true
    kill $FRONTEND_PID || true
    echo "Done. Bye!"
    exit 0
}

# Trap SIGINT (Ctrl+C) and SIGTERM
trap cleanup SIGINT SIGTERM

# Keep the script running to monitor background processes
wait
