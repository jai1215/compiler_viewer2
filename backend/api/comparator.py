from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from pathlib import Path
import base64
import os

router = APIRouter(prefix="/api/comparator", tags=["comparator"])


class ReadBinaryRequest(BaseModel):
    file_path: str
    max_bytes: int = 100 * 1024 * 1024  # 100MB limit


@router.post("/read-binary")
async def read_binary_file(req: ReadBinaryRequest):
    """
    Reads a binary file from the local server path and returns it as base64.
    """
    path = Path(req.file_path.strip())
    if not path.is_file():
        # Try relative to workspace root if not absolute
        workspace_root = Path(__file__).parent.parent.parent
        alt_path = workspace_root / req.file_path.strip()
        if alt_path.is_file():
            path = alt_path
        else:
            raise HTTPException(status_code=404, detail=f"Binary file not found: {req.file_path}")

    file_size = path.stat().st_size
    if file_size > req.max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File size ({file_size} bytes) exceeds limit of {req.max_bytes} bytes",
        )

    try:
        data = path.read_bytes()
        b64_data = base64.b64encode(data).decode("ascii")
        return {
            "file_name": path.name,
            "file_size": file_size,
            "data_base64": b64_data,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read file: {str(e)}")


@router.get("/health")
async def comparator_health():
    return {"status": "ok", "module": "tensor-comparator"}
