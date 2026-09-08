# DS / SS Layer 분석 모듈 연동 가이드

이 모듈은 생성된 C++ 펌웨어를 실행하지 않고 Layer별 base, subblock, MMU table/access, DMA, semaphore 연결을 JSON으로 복원한다. Python 분석기와 React 뷰어는 서로 독립적이며 JSON 계약으로 연결된다.

## 파일 구성

| 경로 | 역할 / 의존성 |
|---|---|
| `backend/compiler_analysis/` | Python 3.10+ 표준 라이브러리만 사용하는 분석기와 CLI |
| `backend/api/compiler_analysis.py` | 선택적 FastAPI adapter |
| `frontend/src/features/compiler-analysis/` | React 18+ / TypeScript / 자체 CSS / SVG 뷰어 |
| `frontend/src/pages/CompilerAnalysisPage.tsx` | 기존 workspace store, API, source viewer를 연결하는 호스트 페이지 |

분석기와 feature 폴더를 그대로 다른 프로젝트에 복사할 수 있다. React feature는 Router, Zustand, FastAPI, 기존 graph-viewer에 의존하지 않는다. CSS는 `.ca-` 접두사로 제한되어 있으며 자체 dark palette를 사용한다. 호스트에 포함할 때 화면 높이와 overflow를 제공한다. 별도 npm 패키지나 네트워크 서비스 설치는 필요 없다.

## 입력 디렉터리

```text
compiler_output3/
  ds/
    ds_types.h
    layer0/
      ds_layer0.cpp
      ds_layer0_format.h
      tm_layer0.cpp
  ss/
    ss_types.h
    layer0/
      ss_layer0.cpp
      ss_layer0_format.h
```

`ds`와 `ss`를 포함하는 상위 폴더를 입력한다. Layer 번호가 연속일 필요는 없으며 양쪽 폴더의 합집합을 자연수 순서로 검색한다. `.cpp`, `.h`, `.hpp`를 읽는다. 특정 Layer에 DS나 SS main이 없으면 진단을 남긴다. 빈 SS schedule도 표시한다. 입력 코드는 수정하지 않는다.

지원 dialect는 `StepInfo`, `GCE_CFC_StepInfo`, `SS_Info`, `DmaCmdParam`이다. 균형 괄호 스캔으로 중첩 초기화와 여러 줄 호출을 처리한다. `DmaCmdParam`은 inline 구조체와 `name[index]` pool 참조를 지원한다. 주석 안의 예시 호출은 실행 코드로 세지 않는다. `_mmu_init` 및 `_mmu_inint` 이름을 인식한다. main에서 호출되지 않은 subblock 파일은 `used=false`다.

일반 C++ compiler/전처리기가 아니다. 임의 매크로 확장, include 전이, 런타임 분기 평가, 템플릿, 함수 포인터, 모든 C++ 구문을 지원하는 것은 아니다. 생성기에서 구조체 순서나 함수 시그니처가 바뀌면 parser/profile과 테스트를 함께 갱신한다. 미해석 MMU 인자/구조체/DMA pool은 진단으로 남긴다.

## Python 직접 연동

```python
from compiler_analysis import list_layers, analyze_layer

root = r"C:\project\graph_viewer\compiler_output3"
index = list_layers(root)
analysis = analyze_layer(root, 0)
print(analysis["counts"])
```

`compiler_analysis`를 Python import path에 두면 된다. 이 저장소의 루트에서는 `from backend.compiler_analysis import ...`도 가능하다. 파일 변경 후 다시 호출하면 새 내용을 읽는다. 캐시나 전역 분석 상태는 없다. `FileNotFoundError`는 없는 workspace/layer, `ValueError`는 균형이 깨진 소스를 의미한다.

## CLI 및 전체 결과 내보내기

저장소 루트에서 실행한다.

```powershell
python -m backend.compiler_analysis compiler_output3 --layer 0 --output artifacts/compiler-analysis/layer0.json
python -m backend.compiler_analysis compiler_output3 --output artifacts/compiler-analysis/all-layers.json
```

다른 프로젝트에 패키지만 복사한 경우 `python -m compiler_analysis ...`를 사용한다. 단일 Layer 출력은 `Analysis` 객체이며, 전체 출력은 `{schema_version, layers: Analysis[]}`이다. 뷰어에는 그중 하나를 전달한다. 화면의 JSON 내보내기는 현재 Layer 전체 분석을 저장한다.

## React 직접 연동

```tsx
import { CompilerAnalysisViewer } from './features/compiler-analysis';
import type { Analysis } from './features/compiler-analysis';

export function EmbeddedAnalysis({ data }: { data: Analysis }) {
  return (
    <div style={{ height: '100vh', overflow: 'auto' }}>
      <CompilerAnalysisViewer
        key={data.layer}
        data={data}
        onSource={(source) => {
          // 호스트의 파일 뷰어를 열고 source.line으로 이동한다.
          console.log(source.file, source.line, source.text);
        }}
      />
    </div>
  );
}
```

`data`는 API, 정적 JSON, 호스트가 만든 adapter 중 어느 방식으로 전달해도 된다. `onSource`는 선택적 콜백이다. 파일은 workspace 기준 상대 경로이며 line은 1부터 시작한다. 호스트가 해당 경로의 접근 정책을 결정해야 한다. 컴포넌트 자체는 파일을 읽거나 API를 호출하지 않는다. Layer를 바꿀 때 key를 바꾸어 필터/선택/재생 상태를 초기화한다. 타입 정의는 feature의 `types.ts`에 있다.

## FastAPI adapter

```python
from api.compiler_analysis import router
app.include_router(router)
```

| 요청 | 반환 |
|---|---|
| `GET /api/compiler-analysis/layers?path=...` | schema version 및 Layer index |
| `GET /api/compiler-analysis/layer?path=...&layer=0` | 단일 Layer `Analysis` |

없는 경로/Layer는 404, 음수 Layer 또는 잘못된 입력은 422다. 파일 분석은 sync endpoint를 통해 FastAPI worker thread에서 수행한다. 공개 서버에 삽입할 경우 호스트에서 workspace allowlist와 인증을 적용한다. 현재 API는 기존 viewer처럼 로컬 workspace 경로를 입력받는 구조다.

기존 UI에는 **Project → Layer Analysis · MMU / DMA**와 Generated Code의 분석 버튼을 추가했다. 코드만 있는 workspace도 Open Workspace에서 바로 분석 화면으로 이동한다. 직접 링크 예시는 다음과 같다.

```text
http://127.0.0.1:8800/project/analysis?path=C%3A%2Fproject%2Fgraph_viewer%2Fcompiler_output3
```

## JSON 핵심 필드

| 필드 | 의미 |
|---|---|
| `schema_version` | 현재 `1.0` |
| `bases` | DDR base 이름, 표현식, 평가 가능한 상수, source |
| `entrypoints`, `main_calls` | DS/SS 진입점과 main 내 호출 위치. loop의 반복 횟수가 아닌 정적 호출 지점 |
| `blocks` | main에서 사용되는 subblock, init/step, 관찰 semaphore, 레지스터 호출 |
| `steps` | 구조체 행의 원래 순서, action, local time_id, AND 조건, SS clear |
| `mmu_events` | init 및 runtime table/access 이벤트, master, CONFIG, mask/value, VA별 변화 |
| `initial_tables` | master별 32개 `{va, bank, enabled}`. 미설정은 null |
| `lane_final_tables` | time-zero baseline에서 해당 lane만 실행한 최종 table |
| `dma_commands` | DDR 수식/GPR/base/offset, TCM 주소와 VA/BANK 후보, shape, stride/control 원본, 완료 semaphore |
| `dependencies` | DMA 완료 index/mask와 SS wait mask의 교집합에 의한 후보 연결 |
| `warnings` | 미해석 코드, 누락 main, 빈 schedule, BANK/VA 불일치, lane 간 table 변경 등 |
| `sources`, `sync`, `profile` | 원본 파일 목록, handshake/clear 호출, 하드웨어 해석 가정 |

이벤트 ID는 한 번의 분석 결과 내부 참조용이다. 생성 코드 변경 후에도 안정적인 영구 ID는 아니다. 서로 다른 스레드의 `time_id`를 정렬하여 전역 순서를 만들면 안 된다.

## MMU 해석

`BASE_MMU_*` 접미사가 독립적인 master/table이다. 주소 매크로 정의인 `lnx_addr_map.h`는 제공된 corpus에 없으므로 숫자 MMIO base를 만들어내지 않고 기호를 유지한다.

Table update 인자는 `(address, select, packed)`이다. CONFIG k=0..6의 각 j=0..4에 대해:

```text
va = 5*k + j
if va < 32 and select & (1 << j):
    table[va].bank = (packed >> (5*j)) & 0x1f
```

CONFIG6의 유효 슬롯은 VA30/31뿐이다. select=0인 슬롯은 기존 값을 유지한다. Access control은 사용자 설명 및 생성 코드의 사용 패턴에 따라 `(address, selection_mask, enable_value)`로 해석한다. 구조체의 `action_val`, `action_mask`라는 이름과 실제 의미를 혼동하지 않는다.

```text
va = (config - 7)*16 + bit
if selection_mask & (1 << bit):
    table[va].enabled = bool(enable_value & (1 << bit))
```

따라서 Layer0 TM의 semaphore=3, CONFIG7, 인자 `(1,0)`은 VA0/BANK10 차단이다. `ACT_DMA_MMU_CTRL`은 dispatcher에 있는 두 번의 access call을 모두 이벤트로 복원한다. mask/value가 같은 경우 두 이벤트가 모두 enable일 수도 있다.

Init은 time_slot 0이다. DS/SS가 같은 초기 슬롯에 상충하는 값을 쓰면 `init_race`를 기록한다. 현재 corpus에는 그 충돌이 없다. 초기 합성 snapshot은 양쪽 init 완료 상태를 가정한 기준점이며 하드웨어 reset 상태를 뜻하지 않는다. Runtime은 각 lane의 소스 행 순서로만 replay한다. 다른 lane의 table write가 있으면 해당 mapping이 lane-local 후보임을 진단한다. SS mask는 bit 전체가 만족해야 하고, GCE/CFC는 두 threshold의 AND다. Threshold 0은 검사하지 않는다.

MMU 그래프의 X축은 semaphore 조건을 소스 순서로 나열한 범주축이고 Y축은 BANK 0..31이다. 동일 조건에 여러 이벤트가 있으면 나란히 표시한다. 물리 실행 시간/소요 시간을 뜻하지 않는다. 미확정 BANK 이벤트는 그래프에서 제외하되 이벤트 목록에는 보존한다.

## DMA 해석과 확정할 수 없는 값

직접 `dma_cmd`의 13개 인자는 다음 순서이며 `DmaCmdParam`에는 마지막 `gpr` 필드가 추가된다.

```text
ddr_addr, tcm_addr, wh, c,
ddr_st0, ddr_st1, tcm_st0, tcm_st1,
mode, mmu_sema, start, rdy_bit, sema_cnt [, gpr]
```

`DMA_ADDR_BASE_IF0/IF1/WT/OF0/OF1`을 `ft0_base/ft1_base/wt_base/of0_base/of1_base`로 연결한다. DDR은 `GPR*4 + base + offset`이다. 화면에 GPR을 입력하면 BigInt로 계산하여 32-bit 비트 연산의 절삭을 피한다. GPR 입력은 분석 데이터나 하드웨어를 변경하지 않는다.

현재 generator profile은 mode=0을 DDR→TCM, mode=1을 TCM→DDR로 분류한다. BANK 크기는 현재 생성된 flat chunk의 0x8000 간격을 기준으로 32KiB로 가정한다. `cmd.h` 실제 구현이 없으므로 다른 하드웨어에 이식할 때 반드시 이 profile을 맞춰야 한다. WH=0, stride 4개=0인 flat form만 `c+1` bytes로 제공한다. Strided 형태는 raw WH/C/stride를 제공하고 총 bytes는 null로 유지한다.

Shape는 생성 주석에 기록된 전체 텐서 shape다. Parameter tensor처럼 2차원 shape도 있다. 한 DMA chunk가 전체 tensor를 전송한다고 해석하지 않는다. 직접 호출의 `sema_bit=N`은 bit index로 읽고 `1<<N`으로 변환한다. Schedule 주석의 `sema_bit: 0x...`는 이미 mask이므로 그대로 사용한다. `mmu_sema`, start/rdy/count는 원본 레지스터 필드를 별도로 보존한다. 주석이 없으면 packed 비트를 임의로 추정하지 않고 미확정 진단을 남긴다.

`va`와 `master`는 생성 주석의 값이며 `bank`는 그 VA를 해당 lane의 복원 table에 대입한 후보이다. `address_va=tcm_address//32768`와 주석 VA가 다르면 `dma_address_va_conflict`, 물리 주소는 null이다. 원본 BANK 주석과 packed table 값이 다르면 `bank_comment_mismatch`를 표시한다. 주소, 주석, table 사이 모순을 자동으로 고치지 않는다. `TCM physical`은 profile/VA가 일치하고 mapping이 알려져 있을 때만 계산한 후보다.

DMA→SS 연결은 동일 semaphore index 및 겹치는 bit 기준이다. Ring에서 bit가 반복되면 여러 후보가 생길 수 있다. 실제 완료 시점이나 1:1 실행 관계를 확정한 trace가 아니다.

## 검증

```powershell
python -m unittest backend.compiler_analysis.test_analyzer -v
cd frontend
npm run build
```

테스트는 CONFIG6/8 경계, 부분 mask, init 미설정, 순서 역전 time_id, GCE/CFC 두 조건, SS 두 master와 clear sentinel, inline/pool DMA, stride 보존, 주석 제외, 안전한 상수식, 실제 Layer0 및 Layer33 모순을 확인한다. corpus가 있으면 39개 Layer의 DS 스케줄 원본 행 전체와 분석 행 수를 대조한다. 검증 결과 및 Layer별 집계는 `CORPUS.ko.md`를 참고한다.
