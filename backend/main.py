from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import sys

# Ensure backend package root is on path
sys.path.insert(0, str(Path(__file__).parent))

from api.project import router as project_router
from api.graph import router as graph_router
from api.system import router as system_router
from api.comparator import router as comparator_router
from api.compiler_analysis import router as compiler_analysis_router
from services.access_log_service import log_access

app = FastAPI(
    title="Compiler Viewer API",
    description="Backend API for Compiler Viewer - reads graph JSON from shared workspace",
    version="0.1.0",
)

# Access Logging Middleware
@app.middleware("http")
async def access_logging_middleware(request: Request, call_next):
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        client_ip = forwarded.split(",")[0].strip()
    else:
        client_ip = request.client.host if request.client else "127.0.0.1"

    user_agent = request.headers.get("User-Agent", "Unknown")
    response = await call_next(request)

    try:
        log_access(
            ip=client_ip,
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            user_agent=user_agent,
        )
    except Exception:
        pass

    return response


# CORS: allow all origins with credentials support
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*|null",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(project_router)
app.include_router(graph_router)
app.include_router(system_router)
app.include_router(comparator_router)
app.include_router(compiler_analysis_router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "compiler-viewer-api"}


# Serve React static build (for production)
dist_path = Path(__file__).parent.parent / "frontend" / "dist"
if dist_path.exists():
    app.mount("/", StaticFiles(directory=str(dist_path), html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8801,
        reload=True,
        reload_dirs=[str(Path(__file__).parent)],
    )
