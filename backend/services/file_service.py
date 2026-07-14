import os
import json
from pathlib import Path
from typing import Optional
import jsonschema


SCHEMA_PATH = Path(__file__).parent.parent.parent / "schemas" / "graph-schema.json"

_schema_cache: Optional[dict] = None


def _load_schema() -> Optional[dict]:
    global _schema_cache
    if _schema_cache is None:
        if SCHEMA_PATH.exists():
            with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
                _schema_cache = json.load(f)
    return _schema_cache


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
        return json.load(f)


def find_graph_json(workspace_path: str) -> Optional[str]:
    """Try to find graph.json in a workspace directory."""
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

    # Default location
    default_graph = p / "viewer" / "graph.json"
    if default_graph.exists():
        return str(default_graph)

    # Try root-level
    root_graph = p / "graph.json"
    if root_graph.exists():
        return str(root_graph)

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
