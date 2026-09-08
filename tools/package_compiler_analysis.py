"""Create an embeddable source bundle (no app runtime or external dependencies)."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=root / "artifacts/compiler-analysis/compiler-analysis-module.zip")
args = parser.parse_args()
args.output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(args.output, "w", ZIP_DEFLATED) as bundle:
    for source, destination, suffixes in [
        (root / "backend/compiler_analysis", "python/compiler_analysis", {".py"}),
        (root / "frontend/src/features/compiler-analysis", "react/compiler-analysis", {".ts", ".tsx", ".css"}),
        (root / "docs/compiler-analysis", "docs", {".md"}),
    ]:
        for file in sorted(source.iterdir()):
            if file.is_file() and file.suffix in suffixes:
                bundle.write(file, f"{destination}/{file.name}")
    bundle.write(root / "backend/api/compiler_analysis.py", "adapters/fastapi_router.py")
print(args.output)
