from fastapi import APIRouter, HTTPException, Query
from compiler_analysis import analyze_layer, list_layers

router = APIRouter(prefix="/api/compiler-analysis", tags=["compiler-analysis"])


@router.get("/layers")
def layers(path: str):
    try:
        return {"schema_version": "1.0", "layers": list_layers(path)}
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.get("/layer")
def layer(path: str, layer: int = Query(ge=0)):
    try:
        return analyze_layer(path, layer)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
