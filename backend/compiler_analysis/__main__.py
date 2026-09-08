import argparse
import json
from collections import Counter
from pathlib import Path
from . import analyze_layer, list_layers

parser = argparse.ArgumentParser(description="Reconstruct generated DS/SS firmware without executing it")
parser.add_argument("root", type=Path)
parser.add_argument("--layer", type=int)
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--summary", type=Path, help="Optional Markdown inventory and diagnostic counts")
args = parser.parse_args()
if args.layer is not None:
    data = analyze_layer(args.root, args.layer)
else:
    data = {"schema_version": "1.0", "layers": [analyze_layer(args.root, x["number"]) for x in list_layers(args.root)]}
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
print(args.output)
if args.summary:
    layers = data["layers"] if args.layer is None else [data]
    diagnostics = Counter(w["code"] for layer in layers for w in layer["warnings"])
    totals = {key: sum(layer["counts"][key] for layer in layers) for key in layers[0]["counts"]} if layers else {}
    lines = ["# compiler_output3 분석 집계", "", f"입력: `{args.root}`. 전체 {len(layers)}개 Layer를 정적 분석했다.", "",
             f"MMU 이벤트 {totals.get('mmu_events', 0):,}개, DMA {totals.get('dma_commands', 0):,}개, 스케줄 {totals.get('steps', 0):,}행이다.", "",
             "BANK 후보가 존재하는 것과 실제 실행 주소가 확정되는 것은 다르다. 아래 진단은 원본 코드의 모순과 분석의 경계를 드러낸다. 생성 코드는 수정하지 않았다.", "",
             "| 진단 | 건수 |", "|---|---:|"]
    lines += [f"| {code} | {count} |" for code, count in sorted(diagnostics.items())]
    lines += ["", "진단은 이벤트 단위이며 같은 원본 행의 두 access call을 각각 셀 수 있다. 물리 오류 개수와 동일하지 않다.", "",
              "## 확인된 사례", "",
              "- Layer0: TM semaphore ≥ 3에서 VA0/BANK10을 차단한다. 첫 DMA는 GPR2×4+ft0_base+0에서 TCM VA0/BANK0으로 32,768 bytes를 전송하고 lsema[1] bit0 완료 신호를 설정한다. Tensor shape는 1×768×20×20이다.",
              "- Layer33 gce_cfc_layer33.cpp:165의 packed 값은 VA0을 BANK20으로 설정하지만 같은 행 주석은 BANK15다. :167 DMA의 주석 VA는 0, TCM 주소 0x48000에서 32KiB profile로 계산한 VA는 9다. 뷰어는 BANK20을 주석 VA 기준 후보로 표시하고 물리 주소를 미확정으로 둔다.",
              "- 일부 Layer에는 SS 코드만 있고 DS main이 없다. 빈 SS table을 실행 작업이 있는 것으로 표시하지 않는다.", "",
              "## Layer별 집계", "", "| Layer | Main | 사용 block | MMU masters | MMU events | DMA | Steps | 진단 |", "|---:|---|---|---:|---:|---:|---:|---:|"]
    for layer in layers:
        c = layer["counts"]
        lines.append(f"| {layer['layer']} | {', '.join(e['thread'].upper() for e in layer['entrypoints'])} | {', '.join(b['name'] for b in layer['blocks'] if b['used']) or '—'} | {c['masters']} | {c['mmu_events']} | {c['dma_commands']} | {c['steps']} | {len(layer['warnings'])} |")
    lines += ["", "개별 base, 32-slot table, MMU 변화, DMA 원본 인자, source 위치는 JSON과 viewer에서 확인한다. 통합/해석 설명은 [INTEGRATION.ko.md](INTEGRATION.ko.md)를 참고한다.", ""]
    args.summary.parent.mkdir(parents=True, exist_ok=True)
    args.summary.write_text("\n".join(lines), encoding="utf-8")
