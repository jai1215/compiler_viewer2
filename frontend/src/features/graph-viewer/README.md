# React Graph Viewer

다른 프로젝트에 옮길 때는 [통합 가이드](./INTEGRATION.ko.md)를 먼저 읽으세요.
폴더 복사, 패키지 설치, 실행 가능한 skip 예제, Stage 데이터 변환, props/이벤트와 문제 해결을 설명합니다.

Stage0/Stage1에서 공통으로 사용하는 독립 React + TypeScript 뷰어입니다.
이 폴더를 다른 React 프로젝트에 복사해서 `index.ts`를 import할 수 있습니다.
Zustand, React Router, 서버 API, 앱의 전역 CSS가 필요하지 않습니다.
번들러가 TypeScript 소스를 처리하는 프로젝트에서는 이 폴더를 로컬 패키지로 설치할 수도 있습니다.

```sh
npm install @xyflow/react elkjs
```

```tsx
import { useState } from 'react';
import { GraphViewer, type GraphSelection, type Subgraph } from './graph-viewer';

export function ModelGraph({ subgraph }: { subgraph: Subgraph }) {
  const [selection, setSelection] = useState<GraphSelection | null>(null);
  return (
    <div style={{ height: 700 }}>
      <GraphViewer subgraph={subgraph} selection={selection} onSelect={setSelection} />
    </div>
  );
}
```

`GraphViewer`는 React Flow provider와 스타일을 포함하므로 여러 인스턴스를 함께 배치할 수 있습니다.
부모 요소에 높이를 지정하세요. 선택 상태는 호스트가 관리하며, 노드/선 클릭은 `onSelect`로 전달됩니다.
`viewerRef`의 `fit()`은 전체 그래프, `focus(selection)`은 선택 항목으로 이동합니다.
최초 표시에서는 그래프 시작 부분을 읽을 수 있는 배율로 보여줍니다.

## 데이터와 모듈 경계

- `types.ts`: 공통 `Subgraph`, `Operation`, `Tensor` 타입.
- `buildGraph.ts`: 순서가 있는 `Operation.inputs`를 연결로 변환. 같은 텐서의 반복 입력도 보존합니다.
- `layout.ts`: DOM 없이 실행되는 배치/라우팅과 SVG 경로 생성.
- `GraphNode.tsx`, `RoutedEdge.tsx`: 계산된 크기와 좌표 그대로 렌더링.
- `GraphViewer.tsx`: 확대/이동, 선택, 검색 강조, 미니맵과 비동기 상태 관리.
- 기존 앱의 `pages/GraphPage/index.tsx`: 전역 상태 및 상세 패널 연결만 담당합니다.

입력은 `GraphData.subgraphs[index]`입니다. 이 저장소의 원본 Compiler IR JSON은
기존 `backend/services/adapter.py`에서 공통 형식으로 변환합니다. 다른 앱에서는
같은 JSON 스키마를 공급하거나 자체 어댑터에서 이 타입으로 변환하면 됩니다.
React 컴포넌트가 로컬 파일 경로나 서버에 직접 접근하지 않습니다.

옵션: `showTensorsAsNodes`, `showConstantTensors`, `showLayers`, `minimapVisible`,
`searchQuery`, `opTypeFilter`, `highlightedOpIds`, `highlightedTensorIds`,
`highContrastColors`, `autoFitSelection`, `edgeStyle: 'rounded' | 'orthogonal'`.
`showLayers`는 부가적인 레이어 프레임 표시이며 기본값은 false입니다.

## 레이아웃 계약

1. 위에서 아래로 흐르는 layered layout과 orthogonal routing을 함께 계산합니다.
2. 모든 연결에 독립된 입력/출력 포트를 둡니다. 입력 번호는 포트 tooltip에 보존합니다.
   화면상 포트 순서는 교차를 줄이기 위해 ELK가 결정합니다.
3. 노드의 실제 폭/높이와 ELK의 폭/높이는 동일합니다. 긴 텍스트는 말줄임/tooltip을 사용합니다.
4. skip은 중간 노드를 피하는 통로를 사용합니다. 분기별 접점을 중앙으로 합치지 않습니다.
5. ELK start/bend/end 좌표를 그대로 렌더링하고 코너만 최대 6px 반경으로 둥글게 처리합니다.
6. 뷰어는 자동 배치를 유지하므로 노드를 드래그하지 않습니다. 수동 이동을 추가하려면
   장애물과 포트를 포함한 경로 전체를 다시 계산해야 합니다.
7. 실패 시 오류를 표시합니다. 임의의 일렬 배치로 성공처럼 표시하지 않습니다.
8. 이전 비동기 레이아웃 응답은 새 그래프 결과를 덮어쓰지 않습니다.

이 방식은 [Netron의 노드 크기와 edge points를 함께 사용하는 구조](https://github.com/lutzroeder/netron/blob/main/source/grapher.js)를 참고합니다.
라우팅 엔진은 기존 의존성인 ELK이며 [포트 제약](https://eclipse.dev/elk/reference/options/org-eclipse-elk-portConstraints.html)을 명시합니다.
일반 DAG는 평면 그래프가 아닐 수 있어 모든 교차의 제거를 보장하지 않습니다.
노드 관통과 여러 연결의 동일 구간 겹침을 회귀 테스트로 검사합니다.

## 검증

프로젝트 루트의 `start.bat`은 backend/main.py(8801)와 frontend의 `npm run dev`(8800)를 실행합니다.
`http://localhost:8800/?workspace=C%3A%2Fproject%2Fgraph_viewer%2Fcompiler_output`에서 Stage0/Stage1을 선택하세요.

```sh
cd frontend
npm run test:graph
npm run build
npm run lint
```

테스트 실행에는 Node 24 및 저장소의 backend/venv Python이 필요합니다.
직접 skip, Conv projection skip, 4-way concat, 중첩 skip, 반복 입력, 중간 모델 출력의
downstream 연결, 실제 Stage0/Stage1의 3가지 표시 모드를 검사합니다.
노드 사각형 충돌, 10px 여유 영역 침범, 포트 좌표, 직교 경로, 선의 동일 구간 겹침을 검증합니다.

## 다음 작업에 사용할 프롬프트

> React Flow 기반 신경망 DAG 뷰어를 구현해 줘. Netron처럼 위→아래 흐름으로,
> 노드 배치와 edge routing을 함께 계산해 줘. 입력에는 0→1→2→3(Add), 0→3 형태의
> identity skip과 0→4(Conv)→3 형태의 projection skip이 있으며, 3개 이상의 분기와
> Add/Concat 병합, 중첩 skip도 존재한다. 실제 노드 크기를 레이아웃 엔진과 일치시키고,
> 각 입력 슬롯에 독립 포트를 할당해 줘. 긴 연결은 중간 노드를 피해 예약된 측면 통로로
> 지나가야 한다. 엔진이 반환한 start/bend/end 좌표와 포트 위치를 그대로 사용하고,
> 이를 기본 Bezier/SmoothStep으로 다시 계산하거나 중앙 접점으로 합치지 마.
> 노드-선 충돌과 선의 동일 구간 겹침을 자동 검사하고 위 예제와 실제 Stage0/Stage1에서
> 검증해 줘. 일반 DAG에서 피할 수 없는 교차는 최소화하되 노드 관통과 혼동하지 마.
> 데이터 변환, 배치 엔진, React 렌더링을 분리하고 전역 store/router/API에 의존하지 않는
> GraphViewer 컴포넌트와 통합 예제를 산출해 줘.
