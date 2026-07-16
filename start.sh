#!/bin/bash

# Exit on error
set -e

echo "===================================================="
echo " Starting Compiler Viewer (Ubuntu / Linux)..."
echo "===================================================="
echo

# 1. Start Backend (FastAPI)
echo "[1/2] Starting Backend (FastAPI on port 8000)..."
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

# 2. Start Frontend (Vite)
echo "[2/2] Starting Frontend (Vite on port 5173)..."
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
echo " - Frontend:  http://localhost:5173"
echo " - Backend:   http://localhost:8000"
echo " - API Docs:  http://localhost:8000/docs"
echo "===================================================="
echo "Press Ctrl+C to stop both servers."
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
