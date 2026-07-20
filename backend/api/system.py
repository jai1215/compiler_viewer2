import os
import signal
import asyncio
from fastapi import APIRouter, BackgroundTasks, Request
from services.access_log_service import get_recent_logs, get_hourly_summary

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/logs")
async def get_access_logs(limit: int = 100):
    """Return recent access logs and hourly aggregated summary."""
    logs = get_recent_logs(limit=limit)
    summary = get_hourly_summary()
    return {
        "logs": logs,
        "hourly_summary": summary,
        "total_logged": len(logs),
    }


def _kill_server():
    """Shutdown backend process cleanly."""
    os.kill(os.getpid(), signal.SIGTERM)


@router.post("/shutdown")
async def shutdown_server(background_tasks: BackgroundTasks):
    """Endpoint to trigger server shutdown."""
    background_tasks.add_task(asyncio.sleep, 0.5)
    background_tasks.add_task(_kill_server)
    return {"message": "Server shutting down..."}
