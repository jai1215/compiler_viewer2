# Tensor Binary Comparator - 독립 모듈 이식 및 사용 가이드

이 문서는 **Tensor Binary Comparator (텐서 바이너리 비교기)** 기능을 현재 프로젝트에서 따로 분리하여 다른 React 프로젝트 또는 단독 애플리케이션으로 옮겨서 사용하는 방법을 설명합니다.

---

## 📁 1. 사용된 파일 리스트 (File List)

해당 기능은 **`frontend/src/features/tensor-comparator/`** 디렉토리 하나에 완전히 캡슐화되어 있습니다.

```
frontend/src/features/tensor-comparator/
├── index.ts                         # 외부 통합 진입점 (Export Entry)
├── types.ts                         # 텐서 타입, Dtype, 통계, 판정 인터페이스 정의
├── TensorComparatorPage.tsx         # 라우터 연결용 전체 화면 페이지 래퍼
├── README.md                        # 모듈 내 기본 문서
│
├── styles/
│   └── comparator.css               # 전용 다크 테마/글래스모피즘 CSS (.tc-* 네임스페이스)
│
├── utils/
│   ├── binaryParser.ts              # Dtype별 ArrayBuffer 파서 & (N,C,H,W) 좌표/스트라이드 변환
│   ├── statistics.ts                # MAE, RMSE, Cosine Sim, 히스토그램, 오차 심각도 판정 엔진
│   ├── patternDetector.ts           # Stride 주기성 감지, 채널별/공간별 오차 집중도 분석기
│   └── sampleGenerator.ts           # 7가지 시나리오별 검증 프리셋 바이너리 실시간 생성기
│
└── components/
    ├── TensorComparator.tsx         # 4개 탭 및 상태 파이프라인 통합 메인 컨테이너
    ├── InputSection.tsx             # 파일 업로드 / 서버 경로 / Dtype & Shape / 프리셋 선택
    ├── SummaryDashboard.tsx         # Executive Summary KPI 카드 & 판정 배지
    ├── HexDiffViewer.tsx            # Binary Address View (Hex Diff + Tensor Position 매핑)
    ├── TensorSemanticViewer.tsx     # Tensor Semantic View (N-D 슬라이서 + 2D Canvas Heatmap)
    └── PatternAnalysisView.tsx      # 오차 히스토그램 + Stride 주기성 + 채널별 에러 차트
```

### 선택적 백엔드 파일 (서버 로컬 파일 로딩이 필요한 경우):
- `backend/api/comparator.py`: 서버 로컬 경로의 바이너리 파일을 읽어서 base64로 반환하는 FastAPI 라우터
- `generate_test_binaries.py`: 테스트용 바이너리 7세트(14개 파일)를 자동 생성하는 파이썬 스크립트

---

## 📦 2. 다른 프로젝트로 이식하는 방법 (How to Port & Insert)

### Step 1: 의존성 패키지 확인
모듈은 외부 의존성을 최소화하여 React 및 `lucide-react` 아이콘만 필요합니다.
```bash
npm install lucide-react
```

### Step 2: 폴더 복사
`frontend/src/features/tensor-comparator/` 폴더 전체를 복사하여 대상 React 프로젝트의 `src/features/tensor-comparator/` 또는 `src/components/tensor-comparator/` 위치에 붙여넣습니다.

### Step 3: 프로젝트에 삽입 (2가지 방식)

#### 방식 A. React Router 페이지로 추가
기존 React Router (`react-router-dom`)를 사용하는 경우:

```tsx
// App.tsx 또는 라우터 설정 파일
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { TensorComparatorPage } from './features/tensor-comparator';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* 기존 라우트들... */}
        
        {/* Tensor Comparator 페이지 추가 */}
        <Route path="/util/comparator" element={<TensorComparatorPage />} />
      </Routes>
    </BrowserRouter>
  );
}
```

#### 방식 B. 특정 페이지/모달 내에 단독 컴포넌트로 삽입
페이지의 일부 영역이나 탭 컴포넌트로 직접 넣고 싶은 경우:

```tsx
import { TensorComparator } from './features/tensor-comparator';

export default function MyCustomPage() {
  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <TensorComparator />
    </div>
  );
}
```

#### 방식 C. 좌측 네비게이션 메뉴에 버튼 추가
메뉴 네비게이션에 링크를 추가합니다:
```tsx
<NavLink to="/util/comparator" className="menu-item">
  <FileDiff size={15} />
  <span>Tensor Comparator</span>
</NavLink>
```

---

## ⚡ 3. 핵심 기능 설명

| 기능 영역 | 주요 특징 |
|---|---|
| **입력 지원** | • 브라우저 로컬 파일 Drag & Drop 및 File Selector (클라이언트 사이드 즉각 파싱)<br>• 서버 파일 경로 입력 (`/api/comparator/read-binary`)<br>• 7가지 검증용 프리셋 원클릭 로드 |
| **지원 Dtype** | • `int8` (기본), `uint8`<br>• `int4`, `uint4` (1바이트당 2개 nibble 패킹/언패킹)<br>• `int16`, `uint16`, `int32`, `uint32`<br>• `float32`, `float16` (half precision), `bfloat16` (Brain Float) |
| **다차원 Shape** | • 1D ~ 5D 자유 입력 (예: `[1, 64, 56, 56]`, `[32, 128]`) |
| **Executive Summary** | • 100% 일치율, 불일치 원소/바이트 수<br>• 판정 배지 (`100% IDENTICAL`, `QUANTIZATION TOLERANCE (±1, ±2)`, `LOCALIZED ERROR`, `SIGNIFICANT DIFF`)<br>• MAE, RMSE, Cosine Similarity, PSNR(dB) |
| **Binary Address View** | • 메모리 주소(Hex Offset) 기준 바이트 단위 Hex Dump Side-by-Side 비교<br>• **행별 Tensor Position (`(N,C,H,W)`) 범위 표시**<br>• **특정 바이트 마우스 호버 시 실시간 (N,C,H,W) 좌표/인덱스/값/오차 인스펙터**<br>• `Prev Diff` / `Next Diff` 빠른 이동 및 특정 Hex Offset 검색 |
| **Tensor Semantic View** | • 다차원 슬라이스 컨트롤러 (Batch, Channel 선택)<br>• 2D Canvas Heatmap (Abs Diff, Error Mask, Ref 값, Target 값)<br>• 픽셀 호버 시 다차원 좌표 & 바이너리 오프셋 툴팁 연동 |
| **Pattern Analysis** | • 오차 크기 히스토그램 (0, ±1, ±2, 3~5, 6~15, >15)<br>• Stride 주기성 패턴 감지 (메모리 정렬/패딩 불일치 주기 자동 감지)<br>• 채널별 결함 집중도(Channel-wise Mismatch Rate & MAE) 프로파일 |

---

## 🧪 4. 테스트 데이터셋 생성 및 검증

### 테스트 바이너리 생성 스크립트 실행
프로젝트 루트에서 다음 명령을 실행하면 `samples/tensor_tests/` 디렉토리에 7가지 시나리오의 테스트 바이너리가 생성됩니다:
```bash
python generate_test_binaries.py
```

### 테스트 데이터 세트 목록:
1. **Set 1: 완전 동일 (Identical)**
   - `samples/tensor_tests/set1_identical_ref.bin` vs `set1_identical_target.bin`
   - Dtype: `int8`, Shape: `[1, 16, 28, 28]` (100% 일치)
2. **Set 2: 양자화 오차 (Quantization Noise)**
   - `samples/tensor_tests/set2_quant_ref.bin` vs `set2_quant_target.bin`
   - Dtype: `int8`, Shape: `[1, 32, 14, 14]` (모든 오차가 ±1, ±2 이내)
3. **Set 3: 특정 채널 오염 (Channel Outlier)**
   - `samples/tensor_tests/set3_channel_ref.bin` vs `set3_channel_target.bin`
   - Dtype: `int8`, Shape: `[1, 8, 32, 32]` (Channel #3, #7만 심각한 오차)
4. **Set 4: 주기적 스트라이드 결함 (Periodic Stride)**
   - `samples/tensor_tests/set4_stride_ref.bin` vs `set4_stride_target.bin`
   - Dtype: `int16`, Shape: `[1, 4, 32, 32]` (매 16개 원소마다 일정한 간격으로 오류 발생)
5. **Set 5: 2D 코너 블록 오차 (Spatial Tile Block)**
   - `samples/tensor_tests/set5_spatial_ref.bin` vs `set5_spatial_target.bin`
   - Dtype: `float32`, Shape: `[1, 4, 16, 16]` (우하단 2D 타일 영역에만 오차 집중)
6. **Set 6: 4-bit 패킹 (int4 Packed)**
   - `samples/tensor_tests/set6_int4_ref.bin` vs `set6_int4_target.bin`
   - Dtype: `int4`, Shape: `[1, 16, 16, 16]`
7. **Set 7: BFloat16 부동소수점 (bfloat16)**
   - `samples/tensor_tests/set7_bf16_ref.bin` vs `set7_bf16_target.bin`
   - Dtype: `bfloat16`, Shape: `[1, 8, 16, 16]`
