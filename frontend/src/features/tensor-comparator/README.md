# Tensor Binary Comparator (독립형 텐서 바이너리 비교 모듈)

이 모듈은 두 개의 바이너리 텐서 데이터를 바이너리 주소(Hex Diff), 텐서 좌표계(N-D Semantic Heatmap), 통계 및 주기성 패턴 분석(Stride/Channel Outlier) 관점에서 완벽하게 비교 및 검증할 수 있는 독립형 React 컴포넌트입니다.

---

## 📦 다른 React 프로젝트로 이식하는 방법 (How to Port)

이 모듈은 외부 의존성을 최소화하여 설계되었습니다 (`lucide-react`, `react`만 필요).

1. `src/features/tensor-comparator/` 폴더 전체를 복사하여 대상 프로젝트의 `src/features/` 또는 `src/components/` 위치에 붙여넣습니다.
2. 대상 프로젝트의 라우터 또는 컴포넌트에 다음과 같이 import하여 사용합니다:

```tsx
import { TensorComparatorPage } from './features/tensor-comparator';

// React Router Route에 추가
<Route path="/util/comparator" element={<TensorComparatorPage />} />

// 또는 단독 컴포넌트로 삽입
import { TensorComparator } from './features/tensor-comparator';
function MyPage() {
  return <TensorComparator />;
}
```

---

## 🚀 주요 기능

1. **다양한 Dtype 지원**:
   - `int8` (기본), `uint8`
   - `int4` / `uint4` (1바이트에 2개 니블 패킹 처리)
   - `int16`, `uint16`, `int32`, `uint32`
   - `float32`, `float16` (half precision), `bfloat16` (Brain Float)
   - Little Endian / Big Endian 지원
2. **다차원 Shape 지원 (1D ~ 5D)**:
   - 예: `[1, 64, 56, 56]`, `[32, 128]` 등
3. **바이너리 주소 뷰어 (Binary Address View)**:
   - Hex Offset 주소, 바이트별 Hex Diff 하이라이팅, Mismatch 빠른 이동(Next/Prev Diff), 오프셋 점프
4. **텐서 시맨틱 뷰어 (Tensor Semantic View)**:
   - 다차원 N-D 슬라이서 컨트롤러
   - 2D Canvas Heatmap (Abs Diff, Error Mask, Value A, Value B)
   - 마우스 호버 시 `(N, C, H, W)` 좌표, Flatten Index, Hex Offset, 실제 텐서 값 및 오차 실시간 툴팁
5. **통계 및 패턴 감지기 (Pattern & Stride Analysis)**:
   - 양자화 오차(±1, ±2) 비율 검증
   - MAE, RMSE, Cosine Similarity, PSNR (dB)
   - Stride / Periodic Memory Alignment 결함 자동 탐지
   - Channel-wise 결함 집중도 프로파일링
6. **7가지 검증용 프리셋 내장**:
   - 1. Identical Tensor (int8)
   - 2. Quantization Tolerance (±1, ±2)
   - 3. Channel Outlier (Channel #3 & #7)
   - 4. Periodic Stride Error (Every 16 elems)
   - 5. Spatial Corner Block Mismatch (float32)
   - 6. Packed 4-Bit Tensor (int4)
   - 7. BFloat16 Tensor Comparison
