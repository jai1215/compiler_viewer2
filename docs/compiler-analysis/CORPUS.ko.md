# compiler_output3 분석 집계

입력: `compiler_output3`. 전체 39개 Layer를 정적 분석했다.

MMU 이벤트 2,410개, DMA 699개, 스케줄 1,856행이다.

BANK 후보가 존재하는 것과 실제 실행 주소가 확정되는 것은 다르다. 아래 진단은 원본 코드의 모순과 분석의 경계를 드러낸다. 생성 코드는 수정하지 않았다.

| 진단 | 건수 |
|---|---:|
| bank_comment_mismatch | 429 |
| cross_lane_mapping | 128 |
| dma_address_va_conflict | 208 |
| empty_ss_schedule | 16 |
| missing_entrypoint | 15 |

진단은 이벤트 단위이며 같은 원본 행의 두 access call을 각각 셀 수 있다. 물리 오류 개수와 동일하지 않다.

## 확인된 사례

- Layer0: TM semaphore ≥ 3에서 VA0/BANK10을 차단한다. 첫 DMA는 GPR2×4+ft0_base+0에서 TCM VA0/BANK0으로 32,768 bytes를 전송하고 lsema[1] bit0 완료 신호를 설정한다. Tensor shape는 1×768×20×20이다.
- Layer33 gce_cfc_layer33.cpp:165의 packed 값은 VA0을 BANK20으로 설정하지만 같은 행 주석은 BANK15다. :167 DMA의 주석 VA는 0, TCM 주소 0x48000에서 32KiB profile로 계산한 VA는 9다. 뷰어는 BANK20을 주석 VA 기준 후보로 표시하고 물리 주소를 미확정으로 둔다.
- 일부 Layer에는 SS 코드만 있고 DS main이 없다. 빈 SS table을 실행 작업이 있는 것으로 표시하지 않는다.

## Layer별 집계

| Layer | Main | 사용 block | MMU masters | MMU events | DMA | Steps | 진단 |
|---:|---|---|---:|---:|---:|---:|---:|
| 0 | DS, SS | tm | 4 | 34 | 10 | 20 | 0 |
| 2 | DS, SS | gce_cfc | 12 | 101 | 30 | 87 | 0 |
| 3 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 5 | DS, SS | gce_cfc | 13 | 209 | 68 | 182 | 46 |
| 7 | DS, SS | gce_cfc | 12 | 107 | 35 | 109 | 20 |
| 8 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 9 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 11 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 12 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 13 | DS, SS | pve | 3 | 9 | 0 | 1 | 1 |
| 15 | DS, SS | gce_cfc | 12 | 30 | 4 | 7 | 0 |
| 17 | DS, SS | gce_cfc | 13 | 33 | 4 | 6 | 0 |
| 18 | DS, SS | pve | 5 | 22 | 4 | 9 | 0 |
| 19 | DS, SS | pve | 3 | 13 | 5 | 15 | 0 |
| 21 | DS, SS | gce_cfc | 15 | 88 | 28 | 65 | 10 |
| 23 | DS, SS | gce_cfc | 12 | 59 | 11 | 31 | 0 |
| 25 | DS, SS | gce_cfc | 14 | 61 | 21 | 36 | 0 |
| 26 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 28 | DS, SS | gce_cfc | 13 | 129 | 45 | 119 | 20 |
| 29 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 30 | DS, SS | tm | 4 | 67 | 38 | 76 | 0 |
| 31 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 33 | DS, SS | gce_cfc | 13 | 321 | 91 | 246 | 198 |
| 34 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 37 | DS, SS | gce_cfc | 13 | 75 | 23 | 53 | 0 |
| 38 | DS, SS | gce_cfc | 13 | 75 | 23 | 53 | 0 |
| 39 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 41 | DS, SS | gce_cfc | 13 | 75 | 23 | 53 | 0 |
| 42 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 45 | DS, SS | gce_cfc | 15 | 101 | 33 | 64 | 1 |
| 46 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 48 | DS, SS | gce_cfc | 13 | 75 | 23 | 53 | 0 |
| 49 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 52 | DS, SS | gce_cfc | 15 | 101 | 23 | 44 | 1 |
| 53 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 55 | DS, SS | gce_cfc | 13 | 101 | 24 | 46 | 2 |
| 56 | SS | — | 0 | 0 | 0 | 0 | 2 |
| 58 | DS, SS | gce_cfc | 13 | 490 | 113 | 441 | 467 |
| 59 | DS, SS | tm | 4 | 34 | 20 | 40 | 0 |

개별 base, 32-slot table, MMU 변화, DMA 원본 인자, source 위치는 JSON과 viewer에서 확인한다. 통합/해석 설명은 [INTEGRATION.ko.md](INTEGRATION.ko.md)를 참고한다.
