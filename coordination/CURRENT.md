# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| ChatGPT 판정 | **REWORK — CMake 정적 초안 PASS / R2_OWNER_APPROVAL_REQUIRED** |
| 지시서 | [TASK-028 마지막 ChatGPT 검토](tasks/TASK-028.md) |
| 초안·검증 | [CMAKE-DRAFT](reports/TASK-028-CMAKE-DRAFT.md) · [CMAKE-REGRESSION.py](reports/TASK-028-CMAKE-REGRESSION.py) — 21 PASS/0 FAIL, 실제 CI 미실행 |
| 검토 원격 SHA | **2b89fa459177c4661747740d8c2c1b12fa1cc825** |
| 초안 문서 커밋 | fb3bb80788e3c331c98b79ef1e919f2d197953dd |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** (향후 GitHub workflow 수정/CI 보안), 정적 작은 코드 검사는 GPT-6.1 Sol / High |
| 이전 CI | [R1 41445402317](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317) — 1/1회 실행 소진, Gradle0, Debug key0, AAB0 |
| 기본 브랜치 | p1-ai-quality-spike @ **f09490205aeaff90438b8f08040acb50096432f7**, R1 이후 workflow 수정 없음 |
| 검증된 변경 | 기존 CMake stdout 100bytes SHA256 90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99와 정확히 일치하는 버전3.22.1-g37088a8만 허용 |
| 실행 권한 | **R2 workflow 수정·CI dispatch 미승인 / NO_DISPATCH** |
| 고정 앱 입력 | source 859b9c3e84fd6a8897b5c440f212b876206637fb / public344 paths·343 blobs 및 lock 불변 |
| 이전 보호 | TASK-026 BLOCKED/HOLD / SIGNED_PLAY_AAB=false, PLAY_UPLOAD=false, PRODUCTION_GO=false |
| 날짜 | 2026-11-02 Asia/Seoul |

## 검토 결론

- 수정 초안은 R1 실패 원인에 대한 정확한 stdout SHA·버전/metadata/path/exit/stderr 검사만 보완하고, 정상1·부정20 단위 합성 시험을 통과했다. **초안 PASS이며 TASK-028 전체 CI PASS는 아니다.**
- 회귀검증 Python은 ignored 로컬 YAML을 입력으로 요구한다. 새로운 기본 브랜치 patch 승인 후 반드시 원본 workflow와 보고 diff로 후보를 재구성해 정확한 SHA 검증 후 회귀/AST 및 security 검사를 독립적으로 수행해야 한다.
- 현재 job if의 run_number==1, old workflow parent 및 과거 billing pin으로는 두 번째 정상 CI가 허용되지 않는다. R2 승인 시 **기존 기본 브랜치 workflow 한 파일만** CMake 변경 + run_number2/attempt1/parent pin/신규 billing 증거로 최소 변경.
- **추가 사용자 승인 전** 기본 브랜치 수정, workflow dispatch/rerun, 공개 다운로드, Gradle, Debug 키·서명/업로드, 기존 산출물 삭제 모두0 유지. 이미 만든 초안을 재작업만 반복하지 말 것.
- 사용자가 R2를 새로 승인한 경우에만 같은 TASK-028로 절차 진행. 표준 ubuntu-24.04 1 job≤60분/Gradle1회, exact pinned source/input, 기존 비밀·Play 제외와 NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED + 명시적 residual risk 수용 유지. **추가 청구 $0 여부는 dispatch 직전 현재 계정에서 재확인**. 조건 미달 시 중단·재시도 금지. TASK-029 자동 발행 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
