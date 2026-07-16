import json
import re
from typing import Dict, Any, List

class GraphAdapter:
    """
    Compiler Viewer Adapter.
    이 클래스는 임의의 외부 JSON 포맷을 Compiler Viewer 공용 `graph.json` 스펙으로 변환합니다.
    Main Viewer(프론트엔드 및 백엔드 코어)의 소스코드는 그대로 둔 상태로,
    이 Adapter의 구현만 수정하여 다양한 종류의 JSON 포맷을 어댑터 처리하여 시각화할 수 있습니다.
    
    * 공용 Visualization 영역만 이 어댑터에서 기본 구현해두고,
    * 실제 다른 부분(약간의 표현이나 상세 옵션이 다른 부분)은 서버/특정 분석 환경에서 이 메서드를 오버라이드하여 구현하기에 용이하게 설계되었습니다.
    """

    @staticmethod
    def is_custom_format(data: Dict[str, Any]) -> bool:
        """
        입력된 데이터가 변환이 필요한 외부/커스텀 포맷인지 여부를 판별합니다.
        표준 graph.json 스키마에 필요한 핵심 필드인 'schemaVersion'과 'subgraphs'가 없으면 커스텀 포맷으로 인지합니다.
        """
        return not ("schemaVersion" in data and "subgraphs" in data)

    @staticmethod
    def _clean_pytorch_names(adapted_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        PyTorch 계열 포맷인 경우, op의 name 및 type 끝에 붙는
        아래 접미사 패턴을 정규식을 통해 정제합니다.
          - _DEFAULT, _DEFAULT_## (예: RELU_DEFAULT_0 -> RELU)
          - _TENSOR_##           (예: ADD_TENSOR_0   -> ADD)
          - _DIM_##              (예: MEAN_DIM_0     -> MEAN)
        고유 식별자(id)는 에지 무결성을 위해 보존합니다.
        """
        model_format = adapted_data.get("model", {}).get("format", "")
        is_pytorch = "pytorch" in model_format.lower() or "pt" in model_format.lower()
        if not is_pytorch:
            return adapted_data

        print("[Adapter] PyTorch model detected. Cleaning op name suffixes (_DEFAULT / _TENSOR_# / _DIM_#) ...")
        pattern = re.compile(
            r"(?:_default(?:_\d+)?|_tensor_\d+|_dim_\d+)$",
            re.IGNORECASE
        )

        for subgraph in adapted_data.get("subgraphs", []):
            for op in subgraph.get("operations", []):
                if "name" in op and op["name"]:
                    op["name"] = pattern.sub("", op["name"])
                if "type" in op and op["type"]:
                    op["type"] = pattern.sub("", op["type"])

        return adapted_data

    @staticmethod
    def adapt(data: Dict[str, Any]) -> Dict[str, Any]:
        """
        외부/커스텀 JSON 데이터를 표준 graph.json 스펙에 맞추어 변환합니다.
        """
        if not GraphAdapter.is_custom_format(data):
            # 이미 표준 포맷인 경우 이름 정제만 적용하여 반환
            return GraphAdapter._clean_pytorch_names(data)

        print("[Adapter] Custom JSON format detected. Adapting to standard graph.json...")

        # 1. 기본 메타데이터 구조 초기화
        adapted_data: Dict[str, Any] = {
            "schemaVersion": "1.0",
            "model": {
                "name": data.get("model_name", data.get("name", "Adapted Custom Model")),
                "format": data.get("model_format", data.get("format", "Custom-JSON"))
            },
            "subgraphs": []
        }

        # 2. subgraphs 파싱 시도
        raw_subgraphs = data.get("subgraphs", [])
        if not raw_subgraphs:
            # 단일 레벨 그래프 구조인 경우 (subgraphs 목록이 없고 바로 nodes/edges가 루트에 있는 경우)
            subgraph_id = "subgraph-0"
            subgraph_name = data.get("graph_name", "main_graph")
            
            inputs = data.get("inputs", [])
            outputs = data.get("outputs", [])
            
            operations: List[Dict[str, Any]] = []
            tensors: List[Dict[str, Any]] = []
            
            # nodes/operators 매핑
            raw_ops = data.get("nodes", data.get("operators", data.get("operations", [])))
            for idx, op in enumerate(raw_ops):
                op_id = op.get("id", f"op-{idx}")
                op_type = op.get("type", op.get("op", "UNKNOWN_OP"))
                op_name = op.get("name", f"{op_type}_{idx}")
                
                operations.append({
                    "id": op_id,
                    "index": op.get("index", idx),
                    "name": op_name,
                    "type": op_type,
                    "inputs": op.get("inputs", []),
                    "outputs": op.get("outputs", []),
                    "options": op.get("options", {})
                })
            
            # tensors/variables 매핑
            raw_tensors = data.get("tensors", data.get("variables", []))
            for idx, t in enumerate(raw_tensors):
                t_id = t.get("id", f"tensor-{idx}")
                tensors.append({
                    "id": t_id,
                    "index": t.get("index", idx),
                    "name": t.get("name", f"tensor_{idx}"),
                    "shape": t.get("shape", []),
                    "dtype": t.get("dtype", "FLOAT32"),
                    "isConstant": t.get("isConstant", t.get("constant", False)),
                    "bufferIndex": t.get("bufferIndex", 0),
                    "producer": t.get("producer", None),
                    "consumers": t.get("consumers", []),
                    "quantization": t.get("quantization", {
                        "scale": [],
                        "zeroPoint": [],
                        "quantizedDimension": None
                    })
                })
            
            # 만약 tensors 목록이 누락되어 있다면 operations의 inputs/outputs를 기반으로 기본 텐서 목록 자동 복원
            if not tensors:
                tensor_ids = set()
                for op in operations:
                    tensor_ids.update(op["inputs"])
                    tensor_ids.update(op["outputs"])
                
                for idx, tid in enumerate(sorted(tensor_ids)):
                    producer = None
                    consumers = []
                    for op in operations:
                        if tid in op["outputs"]:
                            producer = op["id"]
                        if tid in op["inputs"]:
                            consumers.append(op["id"])
                    
                    tensors.append({
                        "id": tid,
                        "index": idx,
                        "name": tid,
                        "shape": [],
                        "dtype": "FLOAT32",
                        "isConstant": producer is None,
                        "bufferIndex": 0,
                        "producer": producer,
                        "consumers": consumers,
                        "quantization": {
                            "scale": [],
                            "zeroPoint": [],
                            "quantizedDimension": None
                        }
                    })

            adapted_data["subgraphs"].append({
                "id": subgraph_id,
                "name": subgraph_name,
                "inputs": inputs,
                "outputs": outputs,
                "operations": operations,
                "tensors": tensors
            })
            
        else:
            # subgraphs 리스트가 있으나 필드 구조 등이 약간 다른 경우
            for sg_idx, sg in enumerate(raw_subgraphs):
                # 각 서브그래프 내의 inputs, outputs, operations, tensors 복사/복원
                operations = []
                for idx, op in enumerate(sg.get("operations", [])):
                    operations.append({
                        "id": op.get("id", f"op-{idx}"),
                        "index": op.get("index", idx),
                        "name": op.get("name", op.get("type", f"op_{idx}")),
                        "type": op.get("type", "UNKNOWN_OP"),
                        "inputs": op.get("inputs", []),
                        "outputs": op.get("outputs", []),
                        "options": op.get("options", {})
                    })
                
                tensors = []
                for idx, t in enumerate(sg.get("tensors", [])):
                    tensors.append({
                        "id": t.get("id", f"tensor-{idx}"),
                        "index": t.get("index", idx),
                        "name": t.get("name", f"tensor_{idx}"),
                        "shape": t.get("shape", []),
                        "dtype": t.get("dtype", "FLOAT32"),
                        "isConstant": t.get("isConstant", False),
                        "bufferIndex": t.get("bufferIndex", 0),
                        "producer": t.get("producer", None),
                        "consumers": t.get("consumers", []),
                        "quantization": t.get("quantization", {
                            "scale": [],
                            "zeroPoint": [],
                            "quantizedDimension": None
                        })
                    })

                adapted_data["subgraphs"].append({
                    "id": sg.get("id", f"subgraph-{sg_idx}"),
                    "name": sg.get("name", f"subgraph_{sg_idx}"),
                    "inputs": sg.get("inputs", []),
                    "outputs": sg.get("outputs", []),
                    "operations": operations,
                    "tensors": tensors
                })

        return GraphAdapter._clean_pytorch_names(adapted_data)
