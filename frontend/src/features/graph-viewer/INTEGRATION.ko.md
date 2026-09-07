# 다른 React 프로젝트에 GraphViewer 통합하기

이 문서는 **현재 노드 디자인과 skip connection 라우팅을 그대로 가져가는 방법**을 설명합니다.
권장 방법은 `graph-viewer` 폴더 전체를 대상 프로젝트에 복사하고, 공통 형식의 `Subgraph` 데이터를 props로 전달하는 것입니다.

## 1. 복사할 파일과 필요한 패키지

원본 폴더:

```text
C:/project/graph_viewer/frontend/src/features/graph-viewer/
```

대상 프로젝트 구조 예시:

```text
my-react-app/
  src/
    features/
      graph-viewer/         ← 폴더 전체 복사, CSS와 package.json도 포함
    sampleGraph.ts
    App.tsx
```

기존 앱의 `pages/GraphPage`, `stores`, `hooks`, `components/graph`, `config.ts`, `index.css`를 함께 복사할 필요는 없습니다.
뷰어가 사용하는 타입, 색상, 노드 스타일, 레이아웃 코드는 모두 복사한 폴더 안에 있습니다.
기존 프로젝트의 툴바·상세 패널·파일 열기 화면은 포함되지 않으므로 호스트 앱에서 연결합니다.

대상 React 프로젝트 루트에서 실행합니다.

```sh
npm install @xyflow/react@^12.11.2 elkjs@^0.11.1
```

- React와 React DOM은 대상 앱에서 제공해야 합니다. 모듈의 peer dependency 범위는 React 18~19이며, 현재 저장소에서는 React 19로 검증했습니다.
- TypeScript/TSX 및 CSS import를 처리하는 번들러가 필요합니다. 현재 저장소는 Vite를 사용합니다.
- `GraphViewer`가 React Flow provider와 CSS를 내부에서 불러옵니다. 별도의 provider로 감쌀 필요가 없습니다.
- 서버 렌더링을 사용하는 앱에서는 이 뷰어를 브라우저에서 실행되는 화면에 배치합니다.

## 2. 서버 없이 실행하는 최소 예제

먼저 `src/sampleGraph.ts`에 다음 코드를 넣습니다. `0→1→2→3(Add)`와 `0→3`의 직접 skip 예제입니다.

```ts
import type { Operation, Subgraph, Tensor } from './features/graph-viewer';

const operations: Operation[] = [
  { id: '0', index: 0, name: 'conv0', type: 'CONV_2D',
    inputs: ['input'], outputs: ['t0'], options: {} },
  { id: '1', index: 1, name: 'relu1', type: 'RELU',
    inputs: ['t0'], outputs: ['t1'], options: {} },
  { id: '2', index: 2, name: 'conv2', type: 'CONV_2D',
    inputs: ['t1'], outputs: ['t2'], options: {} },
  { id: '3', index: 3, name: 'residual_add', type: 'ADD',
    inputs: ['t2', 't0'], outputs: ['t3'], options: {} },
];

const tensors: Tensor[] = ['input', 't0', 't1', 't2', 't3'].map((id, index) => ({
  id, index, name: id, shape: [1, 64, 56, 56], dtype: 'FLOAT32',
  isConstant: false, bufferIndex: 0,
  producer: operations.find(op => op.outputs.includes(id))?.id ?? null,
  consumers: operations.filter(op => op.inputs.includes(id)).map(op => op.id),
  quantization: { scale: [], zeroPoint: [], quantizedDimension: null },
}));

export const sampleGraph: Subgraph = {
  id: 'main', name: 'Residual example',
  inputs: ['input'], outputs: ['t3'], operations, tensors,
};
```

`src/App.tsx`에서 렌더링합니다.

```tsx
import { useRef, useState } from 'react';
import {
  GraphViewer,
  type GraphSelection,
  type GraphViewerHandle,
} from './features/graph-viewer';
import { sampleGraph } from './sampleGraph';

export default function App() {
  const viewer = useRef<GraphViewerHandle>(null);
  const [selection, setSelection] = useState<GraphSelection | null>(null);

  const selectedItem = selection?.kind === 'operation'
    ? sampleGraph.operations.find(op => op.id === selection.id)
    : selection?.kind === 'tensor'
      ? sampleGraph.tensors.find(t => t.id === selection.id)
      : null;

  return (
    <div>
      <button onClick={() => viewer.current?.fit()}>전체 보기</button>
      <button onClick={() => viewer.current?.focus({ kind: 'operation', id: '3' })}>
        Add로 이동
      </button>
      <div style={{ display: 'flex', height: 700 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <GraphViewer
            subgraph={sampleGraph}
            viewerRef={viewer}
            selection={selection}
            onSelect={setSelection}
            edgeStyle="rounded"
          />
        </div>
        <aside style={{ width: 280, overflow: 'auto' }}>
          <pre>{selectedItem ? JSON.stringify(selectedItem, null, 2) : '노드나 선을 선택하세요.'}</pre>
        </aside>
      </div>
    </div>
  );
}
```

**부모 요소의 높이가 있어야 합니다.** flex 레이아웃에서는 뷰어 영역의 `minHeight: 0`, `minWidth: 0`도 확인하세요.
`selection`은 호스트가 관리하는 상태입니다. `onSelect`만 처리하고 변경된 `selection`을 돌려주지 않으면 선택 강조가 유지되지 않습니다.

## 3. 실제 Stage0·Stage1 데이터를 연결하기

데이터 흐름은 다음과 같습니다.

```text
원본 compiler_output/stage0 또는 stage1/graph.json
  → 데이터 어댑터
  → GraphData { schemaVersion, model, subgraphs }
  → GraphViewer에 subgraphs[index] 전달
```

원본 Compiler IR의 `idx`, `input_tensor_idx` 등을 가진 JSON을 그대로 `subgraph`에 넘기면 안 됩니다.
현재 저장소에서는 `backend/services/adapter.py`의 `GraphAdapter.adapt(raw)`가 공통 형식으로 변환합니다.

통합 방식은 다음 중 하나를 선택합니다.

| 방식 | 호스트 앱에서 할 일 |
| --- | --- |
| 현재 백엔드 재사용 | 기존 API 응답에서 공통 `GraphData`를 받아 전달 |
| 다른 백엔드 사용 | 해당 서버에서 공통 데이터 스키마로 변환하는 어댑터 구현 |
| 정적 JSON 사용 | 미리 변환한 `GraphData` JSON을 호스트 앱에서 읽어 전달 |

현재 백엔드의 단일 파일 로드 API를 사용하는 예제입니다. 호출 URL은 호스트의 프록시 또는 API 주소에 맞춰 지정하세요.

```ts
import type { GraphData } from './features/graph-viewer';

export async function loadCompilerGraph(
  endpoint: string,
  serverFilePath: string,
  signal?: AbortSignal,
): Promise<GraphData> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: serverFilePath }),
    signal,
  });
  if (!response.ok) throw new Error(`그래프 로드 실패: ${response.status}`);
  const result = await response.json() as {
    data: GraphData;
    validationErrors: string[];
  };
  if (result.validationErrors.length) {
    throw new Error(result.validationErrors.join('\n'));
  }
  return result.data;
}

// endpoint 예: '/api/graph/load'
// serverFilePath 예: 'C:/project/graph_viewer/compiler_output/stage0/graph.json'
// 반환된 graphData.subgraphs[0]을 GraphViewer의 subgraph prop에 전달합니다.
```

`serverFilePath`는 **백엔드 컴퓨터의 경로**입니다. 브라우저가 사용자 PC의 경로를 직접 읽는 방식이 아닙니다.
위 API의 응답은 `{ data, path, validationErrors, format }`이고, 다른 API를 사용한다면 해당 응답 형식에 맞게 꺼내야 합니다.
호스트가 직접 파일을 선택받는 경우에는 파일 내용 파싱과 어댑터 호출도 호스트에서 담당합니다.

Stage 버튼을 바꿀 때는 새 데이터를 읽은 뒤 `subgraph`를 새 객체로 교체하고 `selection`을 `null`로 초기화하세요.
네트워크 요청은 `AbortController` 또는 요청 번호로 관리하여 오래된 응답이 최신 Stage를 덮어쓰지 않게 합니다.
뷰어 내부는 레이아웃 응답의 순서를 관리하지만, 호스트의 네트워크 응답 순서까지 관리하지는 않습니다.

## 4. 데이터 작성 규칙

전체 타입은 [types.ts](./types.ts), 외부 공개 항목은 [index.ts](./index.ts)를 확인하세요.

| 항목 | 규칙 |
| --- | --- |
| `Operation.id`, `Tensor.id` | 문자열 ID. 각각의 목록 안에서 중복 없이 유지 |
| `Operation.inputs`, `outputs` | 노드 ID가 아닌 **텐서 ID** 목록 |
| `Subgraph.inputs`, `outputs` | 모델 경계의 텐서 ID 목록 |
| `Operation.inputs` 순서 | 입력 슬롯 순서. 동일 텐서가 반복 입력돼도 제거하지 않음 |
| `Tensor.producer`, `consumers` | 연산 ID. 입출력 목록과 일관되게 작성 |
| `Tensor.shape` | 숫자 배열. 스칼라는 빈 배열로 표현 |
| `Tensor.isConstant` | 상수 여부. 모델 입력은 producer가 없어도 상수가 아님 |
| `layers` | 선택 사항. 현재 레이어 프레임은 `op_idx`를 문자열로 바꿔 연산 ID와 연결 |

연결 생성은 `Operation.inputs/outputs`를 기준으로 합니다. `producer/consumers`는 선택된 텐서의 연산으로 이동할 때도 사용하므로 일관성이 필요합니다.
`tensor:<텐서 ID>`와 `layer-<레이어 번호>`는 화면 노드 ID로 사용됩니다. 연산 ID에는 이 형식과 충돌하는 값을 사용하지 마세요.
문자열 연산 ID가 숫자 인덱스와 다르다면 `showLayers={false}`로 두거나 레이어 ID 매핑을 호스트 스키마에 맞게 변경하세요.

## 5. props와 이벤트

| prop | 기본값 | 용도 |
| --- | --- | --- |
| `subgraph` | 없음 | 표시할 공통 그래프. null이면 빈 화면 |
| `selection`, `onSelect` | 없음 | 선택 상태와 변경 콜백 |
| `viewerRef` | 없음 | `fit()` 및 `focus(selection)` 호출 |
| `showTensorsAsNodes` | false | 중간 텐서를 별도 노드로 표시 |
| `showConstantTensors` | false | 텐서 보기에서 상수도 표시 |
| `showLayers` | false | 레이어 프레임 표시 |
| `minimapVisible` | true | 미니맵 표시 |
| `highContrastColors` | true | 텐서 노드의 대비 옵션 |
| `autoFitSelection` | true | 선택 시 해당 노드로 이동 |
| `locateTrigger` | 없음 | 값을 변경하면 같은 선택 항목으로 다시 이동 |
| `edgeStyle` | rounded | `rounded` 또는 `orthogonal`. 둘 다 계산된 경로 유지 |
| `searchQuery` | 없음 | 연산·텐서 검색. 불일치 항목을 흐리게 표시 |
| `opTypeFilter` | 없음 | 연산 타입 배열. 불일치 항목을 흐리게 표시 |
| `highlightedOpIds` | 없음 | 강조할 연산 ID의 `ReadonlySet<string>` |
| `highlightedTensorIds` | 없음 | 강조할 텐서 ID의 `ReadonlySet<string>` |
| `onLayoutReady` | 없음 | 배치 시작 시 false, 완료 시 true |
| `onError` | 없음 | 레이아웃 실패 시 Error 전달. 네트워크 실패는 호스트가 처리 |

선택 콜백의 값:

```ts
{ kind: 'operation', id: '17' } // 연산 클릭
{ kind: 'tensor', id: '234' }   // 텐서 노드 또는 연결선 클릭
{ kind: 'layer', id: '16' }     // 레이어 프레임 클릭
null                          // 캔버스 빈 곳 클릭
```

검색/타입 필터는 토폴로지를 제거하지 않고 강조만 변경합니다.
`subgraph` 및 강조 Set은 내부 내용을 직접 수정하지 말고 변경 시 새 객체로 전달하세요.
반대로 데이터가 변하지 않았다면 같은 `subgraph` 객체를 유지하여 불필요한 재배치를 피합니다.

## 6. 노드 디자인을 바꿀 때 유지할 조건

노드 디자인 파일은 `OperationNode.tsx`, `TensorNode.tsx`, `nodes.css`입니다.
`GraphNode.tsx`는 이 그림과 ELK 포트를 연결하는 바깥 컨테이너입니다.

색상, 글꼴, 표시 내용은 이 파일에서 수정할 수 있습니다. 다음 좌표 계약은 유지하세요.

- 실제 노드 외곽 크기는 `layout.ts`의 계산값과 같아야 합니다. 현재 기본 폭은 210px, 연산 높이는 76px, 텐서 높이는 58px이며 포트 수가 많으면 폭이 늘어납니다.
- 노드에 hover `transform`이나 추가 외곽 margin을 주어 접점만 이동시키지 않습니다.
- `GraphNode`의 포트 위치와 `RoutedEdge`의 start/bend/end 좌표를 유지합니다.
- node 크기를 바꾼다면 CSS만 수정하지 말고 레이아웃 크기도 함께 변경합니다.
- 수동 드래그는 비활성화되어 있습니다. 추가하려면 이동 후 장애물을 포함한 라우팅 전체를 다시 계산해야 합니다.

독립된 뷰어 여러 개를 동시에 표시할 수 있습니다. 각 인스턴스에 별도의 선택 상태를 전달하세요.

## 7. 통합 후 확인

1. 최소 예제가 표시되고 확대/이동/전체 보기가 동작하는지 확인합니다.
2. Add에 서로 다른 입력 접점이 있고 직접 skip이 중간 노드를 관통하지 않는지 확인합니다.
3. 노드/선 클릭 시 상세 패널과 선택 강조가 갱신되는지 확인합니다.
4. 실제 Stage0와 Stage1, 텐서 보기, 상수 포함 보기를 확인합니다.
5. Stage를 연속 전환했을 때 마지막으로 선택한 데이터가 남는지 확인합니다.

현재 저장소의 회귀 검증 명령은 다음과 같습니다.

```sh
cd frontend
npm run test:graph
npm run build
```

`test:graph`는 이 저장소의 실제 `compiler_output`과 `backend/venv`도 사용합니다.
뷰어 폴더만 복사한 대상 앱에는 이 테스트 명령이 자동으로 추가되지 않습니다.
테스트까지 옮기려면 `frontend/tests/graph-layout.test.mjs`와 fixture 로딩 부분을 대상 환경에 맞게 연결하세요.

| 현상 | 확인할 곳 |
| --- | --- |
| 그래프가 보이지 않음 | 부모 높이, `subgraph`가 원본 IR 대신 공통 스키마인지 확인 |
| 이전 Stage가 다시 표시됨 | 호스트에서 이전 네트워크 요청을 취소하거나 응답 번호 검사 |
| 클릭해도 선택 강조가 없음 | `onSelect`에서 받은 값을 `selection`으로 전달하는지 확인 |
| 노드 모양이 깨짐 | 두 CSS 파일을 복사했는지, 호스트의 전역 CSS가 덮어쓰는지 확인 |
| 선과 접점이 어긋남 | 노드 외곽 크기·margin·transform과 레이아웃 크기 비교 |
| 레이어 프레임이 안 나옴 | `showLayers`, `layers`, `op_idx`와 연산 ID의 대응 확인 |

## 8. 로컬 패키지로 가져오는 대안

폴더 복사 대신 소스 패키지를 설치할 수도 있습니다.

```sh
npm install C:/project/graph_viewer/frontend/src/features/graph-viewer
```

```tsx
import { GraphViewer } from '@compiler-viewer/graph-viewer';
```

이 패키지는 현재 `index.ts`를 export하는 **소스 패키지**입니다. 컴파일된 JS 배포본은 아니므로
대상 번들러가 의존 패키지의 TypeScript/TSX와 CSS를 처리해야 합니다.
팀/CI에서 사용하려면 개인 PC의 절대 경로 대신 저장소 내부의 workspace 패키지 또는 관리되는 상대 경로로 연결하세요.
