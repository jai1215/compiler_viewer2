from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import sys

# Ensure backend package root is on path
sys.path.insert(0, str(Path(__file__).parent))

from api.project import router as project_router
from api.graph import router as graph_router

app = FastAPI(
    title="Compiler Viewer API",
    description="Backend API for Compiler Viewer - reads graph JSON from shared workspace",
    version="0.1.0",
)

# CORS: allow Vite dev server and any frontend origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(project_router)
app.include_router(graph_router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "compiler-viewer-api"}


# Serve React static build (for production)
dist_path = Path(__file__).parent.parent / "frontend" / "dist"
if dist_path.exists():
    app.mount("/", StaticFiles(directory=str(dist_path), html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
