# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REVIEW — CI 1회 소진, CMAKE_RUNTIME_VERSION_DRIFT로 Gradle 이전 중단** |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** — CI 보안·공급망/권한 검토 |
| 지시서 | [TASK-028 최신 REWORK](tasks/TASK-028.md) 마지막 2026-11-02 추가 승인 섹션 |
| **이번 추가 승인** | [NETWORK-RISK-AUTHORIZATION](reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md) |
| 기존 조건부 CI 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) (workflow/CI 1회, 비용$0, Play 제외) |
| 최근 구현·검증 기록 | **4053e5e87a10a01a469230b61cfdaf0f95f543ca** |
| 기본 브랜치 등록 구현 | **f09490205aeaff90438b8f08040acb50096432f7** — 승인 파일2개만 추가 |
| 이전 구현 | 0e49d3e21f953984de17c5f6f1ed2e8619806c91 |
| 선행 REVIEW | e8044f26d28b1affcb06c0db65cab3cd621319cf |
| 결과보고서 | [누적 RESULT](reports/TASK-028-RESULT.md) — 기존 이력 보존, R1 실제 결과 추가 |
| R1 증거 | [구현](reports/TASK-028-R1-IMPLEMENTATION.md) · [실행 집계](reports/TASK-028-R1-CI-EVIDENCE.json) · [runner JSON](reports/TASK-028-R1-CI-VERIFICATION.json) · [정제 log](reports/TASK-028-R1-CI-SANITIZED.log) |
| ChatGPT 검토 | **대기 — Codex 자체 PASS 없음** |
| 개발 branch | codex/isolated-learning-transfer |
| 기본 브랜치 | **p1-ai-quality-spike** — 승인 workflow/INPUTS 최소 등록 외 파일 변경 금지 |
| CI 고정 source | 859b9c3e84fd6a8897b5c440f212b876206637fb |
| 공개 입력 | **344경로 / 343 Git blob**, 실제 source 전송·해시 검증 통과 |
| workflow 등록 / dispatch / job / 재실행 | **1 / 1 / 1 / 0** |
| npm ci / SDK install / Gradle ZIP | **1 / 1 / 1** |
| Gradle Debug / Debug key / AAB / 정제 artifact upload | **0 / 0 / 0 / 1** |
| CI run | [41445402317 — failure](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317), job179초 |
| 실제 중단 원인 | CMake version 명령 exit0이나 기대 첫 줄과 불일치. 실제 문자열은 미보존으로 UNKNOWN |
| TASK-026 | **BLOCKED/HOLD**, Windows native 시험 재개 금지 |
| 날짜 | 2026-11-02 KST |

## 추가 승인과 실제 보안 경계

- 사용자가 이번 **비밀 없는 단발 Linux Debug CI**의 공개 의존성 HTTPS redirect 최종 호스트를 강제 제한하지 못하는 점, 표준 hosted runner와 제3자 빌드 코드의 잔여 외부 통신 및 private 앱 소스 일부 노출 가능성을 **명시 승인**함.
- **보안 통제 미구현은 여전히 사실**: NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED. 대신 ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED로 별도 구분. redirect host 전체 제한이 구현됐다고 기록 금지.
- 기존 공개 저장소 출처/HTTPS, npm lock SHA512, Gradle distribution SHA, source/INPUTS pinned SHA, 최소 contents:read, build 단계의 사용자 비밀·Play 키·Firebase private 차단, 수동1 job ≤60분/Gradle Debug 최대1회/Debug key 최대1개/정제 artifact ≤100MiB·1일 유지.
- dispatch 직전12:30:15Z 실제 계정 재확인: Actions compute$0/$12·storage0/0.5GB, Packages storage0/0.5GB·transfer0/1GB, Actions/Packages account예산$0 및 Usage blocked. 실행 후 billable$0 관측, 최종 청구서/지연 집계는 미확정. 과금 설정 변경0. [실행 직전 기록](reports/TASK-028-R1-PREDISPATCH.json).

## 현재 중단 상태

1. 단발 CI는 소진됐다. CMake 가드 실패 뒤 우회·조건 완화·추가 probe·다운로드·재실행은 하지 않았다.
2. 실제 Gradle/AAB 검증은 미실행이다. CMake 출력 원문 및 runner image metadata 차이도 미확정으로 보고했다.
3. private 정제 artifact1개8,627bytes, 보존1일. 만료 전 JSON/log 원문을 협업 보고서로 별도 보존했다. 기존 보고서/초안/보호 자산 삭제0.
4. workflow/input/보안 정적 검사, 정책 함수11개, workspace 검사 통과. 통제 미구현·잔여 네트워크 위험은 그대로 명시한다.
5. ChatGPT의 검토를 기다린다. 새로운 명시 지시·승인 없이는 재실행하지 않는다. TASK-026 BLOCKED/HOLD 및 TASK-029 미시작을 유지한다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
