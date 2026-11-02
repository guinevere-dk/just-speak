# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REVIEW — R2 1회 종료 / BUILD_FAILED / 추가 실행 중단** |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** (GitHub Actions 공급망·워크플로 변경·과금/비밀 검증) |
| 지시서 | [TASK-028 마지막 R2 승인 섹션](tasks/TASK-028.md) |
| **R2 새 승인서** | [TASK-028-R2-AUTHORIZATION](reports/TASK-028-R2-AUTHORIZATION.md) |
| 기존 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) · [NETWORK-RISK-AUTHORIZATION](reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md) |
| CMake 초안 PASS | [TASK-028-CMAKE-DRAFT](reports/TASK-028-CMAKE-DRAFT.md) · [regression21개](reports/TASK-028-CMAKE-REGRESSION.py) |
| 지시 기준 원격 SHA | b7e30ae56af609654fdf7f9bb3b9d3771d7716f5 |
| 구현·검증 기록 커밋 | **843a46773aa61802b518b492b234104ede920285** |
| 기본 브랜치 workflow 등록 | p1-ai-quality-spike @ **70d25af9c569f5d7f52d8dd9f64a16d196e339d2** |
| 등록 단일 부모 | f09490205aeaff90438b8f08040acb50096432f7 |
| CI R1 | [run 41445402317](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317) **1/1회 소진**, Gradle0·Debug key0·AAB0 |
| CI R2 | [run 41537598436](https://github.com/guinevere-dk/just-speak/actions/runs/41537598436) **run2/attempt1, failure, 1/1회 소진** |
| R2 결과 | CMake 통과 / Gradle1(exit1) / Debug key1 / 검증·업로드 AAB0 / artifact upload1 |
| 중단 원인 | COMMAND_FAILED_GRADLE_BUNDLE_DEBUG; raw Gradle 오류문 미보존으로 근본원인 UNKNOWN |
| 결과보고서 | [TASK-028-RESULT R2 절](reports/TASK-028-RESULT.md) · [R2 플랫폼 증거](reports/TASK-028-R2-CI-EVIDENCE.json) |
| 사전 검증 | [회귀21개·실행 번호5개·AST·보안 검사 통과](reports/TASK-028-R2-VALIDATION.json) |
| ChatGPT 검토 결과 | **대기 — Codex 자체 PASS 없음** |
| 변경 파일 | 기본 브랜치 기존 **.github/workflows/task028-debug-aab.yml** 한 파일만 |
| 변경 허용 | 검증된 CMake guard/derived driver hash + github.run_number2/attempt1 + 새 billing evidence SHA/시각 + 새 정확한 parent pin만 |
| immutable source | **859b9c3e84fd6a8897b5c440f212b876206637fb** |
| 공개 INPUTS | 344 paths/343 Git blobs, INPUTS SHA256 4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb — 수정금지 |
| 이번 추가 승인 후의 기본 브랜치 수정 / R2 dispatch / R2 Gradle | **1 / 1 / 1**; 재시도0 |
| 선행 TASK-026 | **BLOCKED/HOLD** 유지, Windows native 재개 금지 |
| 갱신일 | 2026-11-03 Asia/Seoul |

## 검토 대기 / 추가 실행 금지

R1과 R2는 각각 승인된 CI 1회를 소진했다. R2 CMake 실물 검사는 통과했고 Gradle Debug 1회가 exit1로 종료했다. 실패한 runner의 AAB/부분 파일 생성 여부는 UNKNOWN이며 검증·업로드 AAB0과 구분한다. package/version/Hermes/ARM64/certificate 검증은 미도달이다.

등록 전과 실행 직전 실제 계정에서 Actions/Packages 청구$0·포함 잔량·예산$0/Usage blocked를 읽기 전용 확인했다. [직전 증거](reports/TASK-028-R2-PREDISPATCH.json). 실행 후 화면도 billable$0이나 집계 지연 가능성이 있어 최종 청구서로 주장하지 않는다.

[정제 runner JSON](reports/TASK-028-R2-CI-VERIFICATION.json)과 [로그](reports/TASK-028-R2-CI-SANITIZED.log)를 Git에 보존했다. raw Gradle stdout/stderr는 해시만 남아 상세 원인 미확정. 새로운 검토·지시·필요한 승인 전에는 workflow 추가 수정, dispatch/rerun, Gradle, TASK-026 재개를 하지 않는다. TASK-029를 발행하지 않는다.

## 보호

기존 HTTPS/egress 잔여 위험 수용은 유지하되 강제 outbound 차단이 구현됐다는 주장은 금지. token 최소화·contents:read, 소스/lock/공개 입력 고정, 실제 추가 청구$0, Debug 전용·no Play/Release 및 TASK-026 HOLD 모두 유지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
