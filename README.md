# Compiler Viewer

그래프 뷰어를 다른 React 프로젝트에 포함하려면 [GraphViewer 통합 가이드](frontend/src/features/graph-viewer/INTEGRATION.ko.md)를 참고하세요.

DS/SS 생성 코드의 Layer별 동작·MMU·DMA 분석은 **Project → Layer Analysis · MMU / DMA**에서 확인할 수 있습니다. 독립 모듈 연동 방법은 [Layer 분석 통합 가이드](docs/compiler-analysis/INTEGRATION.ko.md), 실제 코드 진단은 [분석 집계](docs/compiler-analysis/CORPUS.ko.md)를 참고하세요.

> 컴파일러가 생성하는 그래프, 텐서, 중간 IR, 메모리, 프로파일링 결과 및 생성 코드를 웹에서 확인하는 통합 분석 도구
http://localhost:8800/graph?path=c:/project/graph_viewer/samples/resnet50/graph.json
---

## 시작하기

### 서버 시작

```bat
start.bat
```

또는 수동으로:

```bat
# 백엔드 (터미널 1)
backend\venv\Scripts\python backend\main.py

# 프론트엔드 (터미널 2)
cd frontend && npm run dev
```

- **Frontend**: http://localhost:5173
- **Frontend App**: http://localhost:8800
- **Backend API**: http://localhost:8801
- **API Docs**: http://localhost:8801/docs

### 운영 환경 배포 (Production Deployment)

프론트엔드를 정적 파일로 빌드한 후, FastAPI 백엔드에서 서빙하거나 별도의 웹 서버(Nginx 등)를 통해 배포할 수 있습니다.

#### 1. 프론트엔드 빌드
```bat
cd frontend
npm run build
```
빌드가 완료되면 `frontend/dist` 폴더에 배포용 정적 파일들이 생성됩니다.

#### 2. 서버 실행 환경 구성
- **Nginx/Apache 사용 시**: `frontend/dist` 폴더를 Document Root로 설정하여 프론트엔드를 서빙하고, `/api` 경로의 요청을 FastAPI 백엔드(`http://localhost:8000`)로 리버스 프록시(Reverse Proxy) 하도록 설정합니다.
- **FastAPI 통합 서빙 시**: FastAPI의 `StaticFiles`를 사용하여 `frontend/dist` 폴더를 루트(`/`) 경로에 마운트하여 단일 서버 포트로 운영할 수 있습니다.

> **주의**: 프론트엔드는 React Router를 사용하므로 웹 서버 설정 시 모든 경로에 대해 `index.html`을 반환하도록 Fallback 라우팅 설정이 필요합니다.

---

## 사용 방법

### 1. Workspace 열기

Project → Open Workspace 에서:
- **Workspace 디렉토리**: 프로젝트 폴더 경로를 입력하면 `viewer/graph.json`을 자동으로 찾습니다.
- **graph.json 직접 경로**: JSON 파일을 직접 경로로 지정합니다.

샘플 데이터:
```
samples/resnet50/graph.json
```

### 2. Graph 보기

Graph → Source Graph 에서:

| 기능 | 방법 |
|------|------|
| 노드 선택 | 클릭 |
| 이동/줌 | 드래그 / 스크롤 |
| 전체 보기 | ⊕ Fit View 버튼 |
| 검색 | 검색창에 Op 이름/타입 입력 |
| 타입 필터 | 상단 chip 클릭 |
| Upstream 강조 | 노드 선택 후 "↑ Upstream" |
| Downstream 강조 | 노드 선택 후 "↓ Downstream" |
| 엣지 클릭 | Tensor 상세 표시 |

### 3. Tensor 목록

Tensor → Tensor List 에서:
- 이름, Shape, ID로 검색
- Dtype 필터
- Constant/Activation 필터
- 클릭 시 상세 정보 (Shape, Dtype, Producer, Consumers, Quantization)
- "Locate in Graph" 버튼으로 그래프 이동

---

## 프로젝트 구조

```
compiler-viewer/
├─ frontend/                # React + TypeScript + Vite
│  └─ src/
│     ├─ api/               # Backend API 클라이언트
│     ├─ components/
│     │  ├─ detail/         # OperationDetail, TensorDetail
│     │  └─ graph/          # OperationNode, GraphToolbar
│     ├─ hooks/             # useElkLayout
│     ├─ layout/            # Header, MainMenu, DetailPanel
│     ├─ pages/             # ProjectPage, GraphPage, TensorPage
│     ├─ stores/            # Zustand stores
│     └─ types/             # TypeScript 타입 정의
│
├─ backend/                 # Python FastAPI
│  ├─ api/                  # project.py, graph.py
│  ├─ services/             # file_service.py
│  └─ main.py
│
├─ tools/
│  ├─ tflite_to_json.py     # TFLite → graph.json 변환기
│  └─ generate_resnet50_json.py  # ResNet-50 검증 데이터 생성
│
├─ schemas/
│  └─ graph-schema.json     # JSON 스키마 검증
│
├─ samples/
│  └─ resnet50/
│     └─ graph.json         # ResNet-50 검증 데이터
│
└─ start.bat                # 서버 시작 스크립트
```

---

## graph.json 형식

```json
{
  "schemaVersion": "1.0",
  "model": { "name": "resnet50", "format": "TFLite" },
  "subgraphs": [{
    "id": "subgraph-0",
    "inputs": ["tensor-0"],
    "outputs": ["tensor-182"],
    "operations": [
      {
        "id": "op-0",
        "index": 0,
        "type": "CONV_2D",
        "inputs": ["tensor-0", "tensor-1", "tensor-2"],
        "outputs": ["tensor-3"],
        "options": { "padding": "SAME", "strideH": 2 }
      }
    ],
    "tensors": [
      {
        "id": "tensor-0",
        "name": "input",
        "shape": [1, 224, 224, 3],
        "dtype": "FLOAT32",
        "producer": null,
        "consumers": ["op-0"]
      }
    ]
  }]
}
```

---

## TFLite 변환

실제 TFLite 모델을 graph.json으로 변환:

```bat
backend\venv\Scripts\python tools\tflite_to_json.py model.tflite output\graph.json
```

> Note: 변환 도구는 개발/검증 목적 전용입니다.

---

## Backend API

| Endpoint | Method | 설명 |
|---------|--------|------|
| `/api/health` | GET | 헬스 체크 |
| `/api/project/open` | POST | Workspace 또는 JSON 파일 열기 |
| `/api/graph/load` | POST | graph.json 로드 및 검증 |

---

## 이후 확장 메뉴 (Coming Soon)

- **Quantization** - 양자화 파라미터
- **Partition** - NPU Core 할당
- **Memory** - 메모리 주소 및 버퍼
- **Scheduling** - 실행 스케줄
- **Profiling** - 프로파일링 결과
- **Generated Code** - 생성된 C 코드
