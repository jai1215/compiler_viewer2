#!/bin/bash
echo "===================================================="
echo " Stopping Compiler Viewer Servers (8800 / 8801)..."
echo "===================================================="

# Kill process on port 8800 (Frontend)
PID_FRONT=$(lsof -t -i:8800 2>/dev/null || true)
if [ -n "$PID_FRONT" ]; then
    echo "Killing Frontend on port 8800 (PID: $PID_FRONT)..."
    kill -9 $PID_FRONT 2>/dev/null || true
fi

# Kill process on port 8801 (Backend)
PID_BACK=$(lsof -t -i:8801 2>/dev/null || true)
if [ -n "$PID_BACK" ]; then
    echo "Killing Backend on port 8801 (PID: $PID_BACK)..."
    kill -9 $PID_BACK 2>/dev/null || true
fi

# Fallback pattern kill
pkill -f "backend/main.py" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true

echo "Compiler Viewer servers have been stopped."
