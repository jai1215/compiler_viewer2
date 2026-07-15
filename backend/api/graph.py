from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.file_service import read_model_file, validate_graph_json

router = APIRouter(prefix="/api/graph", tags=["graph"])

# Supported file extensions
SUPPORTED_EXTENSIONS = {".json", ".pte", ".pt"}


class LoadGraphRequest(BaseModel):
    path: str


@router.post("/load")
async def load_graph(req: LoadGraphRequest):
    """
    Load a graph from a file path.

    Supported file types:
      .json — raw graph.json in Compiler Viewer format
      .pte  — ExecuTorch binary (converted on-the-fly)
      .pt   — PyTorch TorchScript/checkpoint (requires torch)
    """
    path = req.path.strip()
    if not path:
        raise HTTPException(status_code=400, detail="Path must not be empty")

    from pathlib import Path
    suffix = Path(path).suffix.lower()
    if suffix not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported file type '{suffix}'. "
                f"Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
            ),
        )

    try:
        data = read_model_file(path)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (ValueError, RuntimeError, Exception) as e:
        raise HTTPException(status_code=400, detail=str(e))

    validation_errors = validate_graph_json(data)
    return {
        "data": data,
        "path": path,
        "validationErrors": validation_errors,
        "format": data.get("model", {}).get("format", "Unknown"),
    }
