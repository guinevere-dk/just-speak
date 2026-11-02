# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REWORK — 사용자 HTTPS redirect/egress 잔여 위험 승인 완료, 기존 CI 단발은 선행 GO 조건부** |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** — CI 보안·공급망/권한 검토 |
| 지시서 | [TASK-028 최신 REWORK](tasks/TASK-028.md) 마지막 2026-11-02 추가 승인 섹션 |
| **이번 추가 승인** | [NETWORK-RISK-AUTHORIZATION](reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md) |
| 기존 조건부 CI 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) (workflow/CI 1회, 비용$0, Play 제외) |
| 최근 구현 | 0e49d3e21f953984de17c5f6f1ed2e8619806c91 |
| 선행 REVIEW | e8044f26d28b1affcb06c0db65cab3cd621319cf |
| 관련 보고 | [IMPLEMENTATION](reports/TASK-028-IMPLEMENTATION.md) · [VALIDATION](reports/TASK-028-VALIDATION.json) · [누적 RESULT](reports/TASK-028-RESULT.md) |
| 개발 branch | codex/isolated-learning-transfer |
| 기본 브랜치 | **p1-ai-quality-spike** — 승인 workflow/INPUTS 최소 등록 외 파일 변경 금지 |
| CI 고정 source | 859b9c3e84fd6a8897b5c440f212b876206637fb |
| 공개 입력 | 기존 검토 **344경로 / 343 Git blob**; 변경·전송 검증 필요 |
| workflow 등록 / dispatch / dependency download / Gradle / Debug key | **0 / 0 / 0 / 0 / 0** (추가 승인 시점) |
| TASK-026 | **BLOCKED/HOLD**, Windows native 시험 재개 금지 |
| 날짜 | 2026-11-02 KST |

## 추가 승인과 실제 보안 경계

- 사용자가 이번 **비밀 없는 단발 Linux Debug CI**의 공개 의존성 HTTPS redirect 최종 호스트를 강제 제한하지 못하는 점, 표준 hosted runner와 제3자 빌드 코드의 잔여 외부 통신 및 private 앱 소스 일부 노출 가능성을 **명시 승인**함.
- **보안 통제 미구현은 여전히 사실**: NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED. 대신 ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED로 별도 구분. redirect host 전체 제한이 구현됐다고 기록 금지.
- 기존 공개 저장소 출처/HTTPS, npm lock SHA512, Gradle distribution SHA, source/INPUTS pinned SHA, 최소 contents:read, build 단계의 사용자 비밀·Play 키·Firebase private 차단, 수동1 job ≤60분/Gradle Debug 최대1회/Debug key 최대1개/정제 artifact ≤100MiB·1일 유지.
- **실제 추가 청구 $0를 dispatch 직전에 읽기 전용 재확인**. 기존 관측 Actions compute $0/$12, storage0/0.5GB, Usage blocked는 과거 시점 snapshot이다. 검증 불가능하면 CI를 dispatch하지 않는다. 계정 예산·과금 설정 변경 금지.

## Codex 재개 지시

1. 최신 원격 ff-only, AGENTS/PROTOCOL/CURRENT/이 TASK-028의 마지막 승인 및 **기존+추가 승인서**와 IMPLEMENTATION·VALIDATION·RESULT 확인.
2. 기존 manifest 344 공개 경로와 workflow draft SHA를 고정하여 실제 network-risk acceptance를 통제 PASS로 위장하지 않는 최소 코드 변경과 집중 정적 검증. 비밀 없는 Git 토큰 취득 단계와 빌드 단계 구분, 공개 URL/TLS/해시 검사 보존.
3. 모든 조건 통과 시 승인 파일만 기본 브랜치에 안전 등록. **실행 조건 불충족이면 기본 등록만으로 성공 아님**. dispatch 직전 $0/runner/source/input/secret 정책 재확인; 하나라도 UNKNOWN이면 NO_DISPATCH.
4. GO이면 수동 job1회, Debug Gradle1회 한정. 실제 AAB manifest/Hermes/ARM64/Debug 서명 검증, 비용·upload·횟수 기록. 실패 시 retry/Windows fallback/다른 브랜치 or root/보안 우회 금지.
5. 기존 사전조건·redirect 차단 이력 보존한 TASK-028-RESULT 후속 섹션과 CURRENT REVIEW를 분리 커밋·일반 push/remote SHA 확인 후 중단. TASK-029 미시작.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
