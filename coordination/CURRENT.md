# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REWORK — R2 사용자 승인 확보, 조건부 Linux 수동 CI 추가1회 실행 지시** |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** (GitHub Actions 공급망·워크플로 변경·과금/비밀 검증) |
| 지시서 | [TASK-028 마지막 R2 승인 섹션](tasks/TASK-028.md) |
| **R2 새 승인서** | [TASK-028-R2-AUTHORIZATION](reports/TASK-028-R2-AUTHORIZATION.md) |
| 기존 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) · [NETWORK-RISK-AUTHORIZATION](reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md) |
| CMake 초안 PASS | [TASK-028-CMAKE-DRAFT](reports/TASK-028-CMAKE-DRAFT.md) · [regression21개](reports/TASK-028-CMAKE-REGRESSION.py) |
| 검토 원격 SHA | b93df25b903e7885e44063382925377b4cd15963 |
| 기본 브랜치 | p1-ai-quality-spike @ **f09490205aeaff90438b8f08040acb50096432f7** (마지막 read-only 확인) |
| CI R1 | [run 41445402317](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317) **1/1회 소진**, Gradle0·Debug key0·AAB0 |
| CI R2 | **추가 owner 승인 최대 1회, 아직 미실행 — 모든 GO 통과 시에만 dispatch** |
| 변경 파일 | 기본 브랜치 기존 **.github/workflows/task028-debug-aab.yml** 한 파일만 |
| 변경 허용 | 검증된 CMake guard/derived driver hash + github.run_number2/attempt1 + 새 billing evidence SHA/시각 + 새 정확한 parent pin만 |
| immutable source | **859b9c3e84fd6a8897b5c440f212b876206637fb** |
| 공개 INPUTS | 344 paths/343 Git blobs, INPUTS SHA256 4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb — 수정금지 |
| 이번 추가 승인 후의 기본 브랜치 수정 / R2 dispatch / R2 Gradle | **0 / 0 / 0** (Codex 인계 전) |
| 선행 TASK-026 | **BLOCKED/HOLD** 유지, Windows native 재개 금지 |
| 갱신일 | 2026-11-02 Asia/Seoul |

## Codex 즉시 인계

1. Git clean/fetch/ff-only, 원격 CURRENT/TASK-028 **마지막 R2 승인 섹션** 및 승인서3개, CMake draft21 테스트, 기존 R1 CI 증거 읽기. 기본 브랜치 HEAD 예상 f094902...가 다르거나 R2 run 존재하면 수정·실행 전 STOP.
2. 기존 등록 workflow의 정확한 CMake stdout100bytes SHA pin + path/metadata/exit/stderr 가드만 수정하고 파생 driver SHA, run number2/attempt1, 현재 계정 실제 billing read-only evidence·새 parent SHA를 바꾼다. 최종 파일 하나만 바뀌는지 검사하고 새로운 YAML SHA/driver checksum/회귀21개/보안 정적 검증. INPUTS/앱 소스/lock/서명 정책 수정금지.
3. 등록 전과 **CI dispatch 직전** GitHub Actions 현재 포함 사용량/스토리지, Actions·Packages 초과 청구 **Usage blocked**를 읽기 전용 확인하고 **추가 청구 $0**를 입증. 60분 요율 계산만으로 PASS 선언 금지. 검증 실패 시 NO_DISPATCH·REPORT. 계정 설정 변경 불허.
4. 모든 GO 확인 후 기본 브랜치 p1-ai-quality-spike의 workflow **한 파일만** 등록하고 remote SHA/등록 바이트를 독립 확인. 외부 서비스 auto deploy/auto run 경계를 지킨다. R1 rerun 금지, 예상 run #2가 아니면 STOP.
5. 조건 통과 시 표준 ubuntu-24.04 workflow_dispatch **최대1회**, 단일 job≤60분, Gradle :app:bundleDebug 최대1회, Debug 키최대1개, private 비밀·실 Play 키/운영 제외. 빌드 성공 시 AAB SHA/package/version/debuggable/Hermes/ARM64/Debug cert 실측. 정제 artifact≤100MiB 보존1일, 업로드 최대1회. 실패하면 추가 재시도·fallback·세 번째 CI 금지.
6. 결과는 기존 TASK-028-RESULT.md에 별도 R2 후속 기록 및 CURRENT REVIEW 보고 commit; 기본 브랜치와 작업 브랜치 각각 원격 SHA 확인 후 중단. TASK-029 자동 발행 금지.

## 보호

기존 HTTPS/egress 잔여 위험 수용은 유지하되 강제 outbound 차단이 구현됐다는 주장은 금지. token 최소화·contents:read, 소스/lock/공개 입력 고정, 실제 추가 청구$0, Debug 전용·no Play/Release 및 TASK-026 HOLD 모두 유지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
