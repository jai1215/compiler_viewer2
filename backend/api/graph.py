from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.file_service import read_json_file, validate_graph_json

router = APIRouter(prefix="/api/graph", tags=["graph"])


class LoadGraphRequest(BaseModel):
    path: str


@router.post("/load")
async def load_graph(req: LoadGraphRequest):
    try:
        data = read_json_file(req.path)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except (ValueError, Exception) as e:
        raise HTTPException(status_code=400, detail=str(e))

    validation_errors = validate_graph_json(data)
    return {
        "data": data,
        "path": req.path,
        "validationErrors": validation_errors,
    }
