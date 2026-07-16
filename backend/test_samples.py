"""
test_samples.py
PyTorch op name refinement 검증 스크립트.
adapter.py의 _clean_pytorch_names 로직이 정상 동작하는지 확인합니다.
"""

import json
import sys
import os
import re

# 백엔드 루트를 sys.path에 추가
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from services.adapter import GraphAdapter

SAMPLE_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..", "samples", "pt_json", "resnet50_pt.json"
)

PATTERN = re.compile(r"_default(?:_\d+)?$", re.IGNORECASE)


def check_no_default_suffix(value: str) -> bool:
    return PATTERN.search(value) is None


def main():
    print("=" * 60)
    print("PyTorch Op Name Refinement — Verification")
    print("=" * 60)

    sample_path = os.path.abspath(SAMPLE_PATH)
    print(f"\n[1] Loading sample: {sample_path}")
    with open(sample_path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    print("[2] Running GraphAdapter.adapt() ...")
    adapted = GraphAdapter.adapt(raw)

    print("\n[3] Schema validation:")
    assert "schemaVersion" in adapted, "FAIL: schemaVersion missing"
    assert "subgraphs" in adapted,     "FAIL: subgraphs missing"
    assert "model" in adapted,         "FAIL: model missing"
    print("    schemaVersion :", adapted["schemaVersion"])
    print("    model.name    :", adapted["model"].get("name"))
    print("    model.format  :", adapted["model"].get("format"))
    print("    subgraph count:", len(adapted["subgraphs"]))

    print("\n[4] Checking op name/type for residual '_DEFAULT' suffixes ...")
    dirty_names = []
    dirty_types = []
    sample_clean = []

    for sg in adapted["subgraphs"]:
        for op in sg.get("operations", []):
            name = op.get("name", "")
            typ  = op.get("type", "")
            if not check_no_default_suffix(name):
                dirty_names.append(name)
            if not check_no_default_suffix(typ):
                dirty_types.append(typ)
            if len(sample_clean) < 5:
                sample_clean.append((name, typ))

    if dirty_names:
        print(f"    FAIL: {len(dirty_names)} op name(s) still contain '_DEFAULT' suffix:")
        for n in dirty_names[:10]:
            print(f"      - {n}")
    else:
        print("    PASS: No residual '_DEFAULT' suffixes in op names.")

    if dirty_types:
        print(f"    FAIL: {len(dirty_types)} op type(s) still contain '_DEFAULT' suffix:")
        for t in dirty_types[:10]:
            print(f"      - {t}")
    else:
        print("    PASS: No residual '_DEFAULT' suffixes in op types.")

    print("\n[5] Sample cleaned ops (first 5):")
    for name, typ in sample_clean:
        print(f"    name={name!r:50s}  type={typ!r}")

    print("\n" + "=" * 60)
    if dirty_names or dirty_types:
        print("RESULT: FAILED — residual suffixes found.")
        sys.exit(1)
    else:
        print("RESULT: ALL CHECKS PASSED.")
    print("=" * 60)


if __name__ == "__main__":
    main()
