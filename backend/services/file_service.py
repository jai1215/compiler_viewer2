import os
import sys
import json
from pathlib import Path
from typing import Optional
import jsonschema
from services.adapter import GraphAdapter

# Make tools/ importable from within the backend process
_TOOLS_DIR = Path(__file__).parent.parent.parent / "tools"
if str(_TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(_TOOLS_DIR))

SCHEMA_PATH = Path(__file__).parent.parent.parent / "schemas" / "graph-schema.json"

_schema_cache: Optional[dict] = None


def _load_schema() -> Optional[dict]:
    global _schema_cache
    if _schema_cache is None:
        if SCHEMA_PATH.exists():
            with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
                _schema_cache = json.load(f)
    return _schema_cache


# ---------------------------------------------------------------------------
# JSON reader (original)
# ---------------------------------------------------------------------------

def read_json_file(path: str) -> dict:
    """Read and parse a JSON file from the given path."""
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"File not found: {path}")
    if not p.is_file():
        raise ValueError(f"Path is not a file: {path}")
    if p.suffix.lower() != ".json":
        raise ValueError(f"Not a JSON file: {path}")
    with open(p, "r", encoding="utf-8") as f:
        data = json.load(f)
        return GraphAdapter.adapt(data)


# ---------------------------------------------------------------------------
# Model-file reader: JSON | .pte | .pt
# ---------------------------------------------------------------------------

def read_model_file(path: str) -> dict:
    """
    Read a model file and return graph.json data.

    Supported formats:
      .json — read directly
      .pte  — ExecuTorch FlatBuffer; parsed in-process
      .pt   — PyTorch TorchScript/checkpoint; requires torch
    """
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"File not found: {path}")
    if not p.is_file():
        raise ValueError(f"Path is not a file: {path}")

    suffix = p.suffix.lower()

    if suffix == ".json":
        with open(p, "r", encoding="utf-8") as f:
            data = json.load(f)
            return GraphAdapter.adapt(data)

    if suffix in (".pte", ".pt"):
        data = _convert_model_to_graph(path)
        return GraphAdapter.adapt(data)

    raise ValueError(
        f"Unsupported file type '{suffix}'. "
        "Supported: .json, .pte (ExecuTorch), .pt (PyTorch)"
    )


def _convert_model_to_graph(model_path: str) -> dict:
    """
    Convert a .pte or .pt model file to graph.json in-memory.
    Uses executorch_to_json.py (from tools/) as a library.
    """
    try:
        from executorch_to_json import convert as _et_convert_fn
    except ImportError as e:
        raise RuntimeError(
            f"Could not import executorch_to_json: {e}. "
            f"Ensure {_TOOLS_DIR} is accessible."
        ) from e

    import tempfile
    suffix = Path(model_path).suffix.lower()

    # Write to a temp JSON file, then read back as dict
    with tempfile.NamedTemporaryFile(
        suffix=".json", delete=False, mode="w", encoding="utf-8"
    ) as tmp:
        tmp_path = tmp.name

    try:
        _et_convert_fn(model_path, tmp_path)
        with open(tmp_path, "r", encoding="utf-8") as f:
            return json.load(f)
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Project helpers
# ---------------------------------------------------------------------------

def find_graph_json(workspace_path: str) -> Optional[str]:
    """Try to find a graph file (JSON or model) in a workspace directory."""
    p = Path(workspace_path)
    if not p.exists():
        raise FileNotFoundError(f"Workspace not found: {workspace_path}")

    # Check for manifest first
    manifest_path = p / "viewer" / "manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if "artifacts" in manifest and "graph" in manifest["artifacts"]:
            candidate = p / manifest["artifacts"]["graph"]
            if candidate.exists():
                return str(candidate)

    # Default JSON location
    default_graph = p / "viewer" / "graph.json"
    if default_graph.exists():
        return str(default_graph)

    root_graph = p / "graph.json"
    if root_graph.exists():
        return str(root_graph)

    # ExecuTorch / PyTorch model files
    for ext in (".pte", ".pt"):
        candidates = list(p.glob(f"*{ext}"))
        if candidates:
            return str(candidates[0])

    return None


def validate_graph_json(data: dict) -> list[str]:
    """Validate graph JSON against schema. Returns list of errors."""
    schema = _load_schema()
    if schema is None:
        return []  # No schema file, skip validation
    errors = []
    try:
        jsonschema.validate(data, schema)
    except jsonschema.ValidationError as e:
        errors.append(str(e.message))
    except jsonschema.SchemaError as e:
        errors.append(f"Schema error: {e.message}")
    return errors
