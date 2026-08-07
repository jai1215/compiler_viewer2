from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import json
from pathlib import Path
from services.file_service import find_graph_json, read_json_file

router = APIRouter(prefix="/api/project", tags=["project"])

# File types that can be loaded directly as a project
MODEL_EXTENSIONS = {".json", ".pte", ".pt"}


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

    # If it's a model file directly, treat it as the graph source
    if p.is_file() and p.suffix.lower() in MODEL_EXTENSIONS:
        return ProjectInfo(
            path=str(p.parent),
            name=p.stem,
            graph_json_path=str(p),
        )

    # Directory: look for manifest or default graph.json / model file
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
    """List graph-compatible files (JSON, .pte, .pt) in a directory."""
    p = Path(dir_path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Directory not found")

    files: list[str] = []
    for ext in ("*.json", "*.pte", "*.pt"):
        files.extend(str(f) for f in p.rglob(ext) if f.is_file())

    # Deduplicate and sort
    files = sorted(set(files))
    return {"files": files[:100]}  # cap at 100


@router.get("/stages")
async def get_project_stages(path: str):
    p = Path(path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Workspace directory not found")

    stages = {}
    for stage in ["stage0", "stage1", "stage2", "stage3"]:
        filename = "graph.json" if stage in ("stage0", "stage1") else ("hw_result.json" if stage == "stage2" else "cmd_plans.json")
        stage_file = p / stage / filename
        stages[stage] = stage_file.exists()

    return {"stages": stages}


@router.get("/stage-data")
async def get_stage_data(path: str, stage: str):
    p = Path(path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Workspace directory not found")

    if stage not in ("stage0", "stage1", "stage2", "stage3"):
        raise HTTPException(status_code=400, detail="Invalid stage identifier")

    filename = "graph.json" if stage in ("stage0", "stage1") else ("hw_result.json" if stage == "stage2" else "cmd_plans.json")
    stage_file = p / stage / filename

    if not stage_file.exists():
        raise HTTPException(status_code=404, detail=f"Stage file not found: {stage}/{filename}")

    try:
        data = json.loads(stage_file.read_text(encoding="utf-8"))
        if stage in ("stage0", "stage1"):
            # Adapt compiler IR graphs to standard format
            from services.adapter import GraphAdapter
            data = GraphAdapter.adapt(data)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read stage data: {str(e)}")


@router.get("/code-tree")
async def get_code_tree(path: str):
    import re
    p = Path(path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Workspace directory not found")

    def build_tree(dir_path: Path, base_path: Path) -> list:
        if not dir_path.exists() or not dir_path.is_dir():
            return []

        def natural_sort_key(item: Path):
            is_dir_val = 0 if item.is_dir() else 1
            parts = re.split(r'(\d+)', item.name)
            parts = [int(x) if x.isdigit() else x.lower() for x in parts]
            return (is_dir_val, parts)

        try:
            entries = sorted(dir_path.iterdir(), key=natural_sort_key)
        except Exception:
            try:
                entries = sorted(dir_path.iterdir(), key=lambda x: (not x.is_dir(), x.name))
            except Exception:
                return []

        items = []
        for entry in entries:
            if entry.name == "__pycache__" or entry.name.startswith("."):
                continue
            rel_path = entry.relative_to(base_path).as_posix()
            if entry.is_dir():
                children = build_tree(entry, base_path)
                # Include folders
                items.append({
                    "type": "directory",
                    "name": entry.name,
                    "rel_path": rel_path,
                    "children": children
                })
            else:
                if entry.suffix.lower() in (".cpp", ".h", ".hpp", ".c", ".cc"):
                    items.append({
                        "type": "file",
                        "name": entry.name,
                        "rel_path": rel_path
                    })
        return items

    ds_path = p / "ds"
    ss_path = p / "ss"

    return {
        "ds": build_tree(ds_path, p),
        "ss": build_tree(ss_path, p)
    }


@router.get("/code-content")
async def get_code_content(path: str, rel_path: str):
    p = Path(path)
    if not p.exists() or not p.is_dir():
        raise HTTPException(status_code=404, detail="Workspace directory not found")

    file_path = p / rel_path
    
    # Security check: prevent directory traversal
    try:
        resolved_base = p.resolve()
        resolved_file = file_path.resolve()
        if not str(resolved_file).startswith(str(resolved_base)):
            raise HTTPException(status_code=403, detail="Access denied")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid path")

    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail=f"File not found: {rel_path}")

    try:
        content = file_path.read_text(encoding="utf-8", errors="replace")
        return {
            "rel_path": rel_path,
            "name": file_path.name,
            "content": content
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read file: {str(e)}")


