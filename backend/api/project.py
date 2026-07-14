from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import json
from pathlib import Path
from services.file_service import find_graph_json, read_json_file

router = APIRouter(prefix="/api/project", tags=["project"])


class OpenProjectRequest(BaseModel):
    path: str


class ProjectInfo(BaseModel):
    path: str
    name: Optional[str] = None
    graph_json_path: Optional[str] = None
    manifest: Optional[dict] = None


@router.post("/open")
async def open_project(req: OpenProjectRequest) -> ProjectInfo:
    p = Path(req.path)
    if not p.exists():
        raise HTTPException(status_code=404, detail=f"Path not found: {req.path}")

    # If it's a JSON file directly, treat as graph.json
    if p.is_file() and p.suffix.lower() == ".json":
        return ProjectInfo(
            path=str(p.parent),
            name=p.stem,
            graph_json_path=str(p),
        )

    # Directory: look for manifest or default graph.json
    manifest = None
    name = p.name

    manifest_path = p / "viewer" / "manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        name = manifest.get("projectName", name)

    graph_path = find_graph_json(req.path)

    return ProjectInfo(
        path=req.path,
        name=name,
        graph_json_path=graph_path,
        manifest=manifest,
    )


@router.get("/list-json")
async def list_json_files(dir_path: str):
    """List JSON files in a directory for browsing."""
    p = Path(dir_path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Directory not found")
    files = [str(f) for f in p.rglob("*.json") if f.is_file()]
    return {"files": files[:100]}  # cap at 100
