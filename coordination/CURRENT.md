# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-027** |
| 상태 | **PASS — CI 타당성 문서 검토 완료 / 실제 CI 사용자 승인 대기** |
| ChatGPT 판정 | **PASS — FEASIBLE_CONDITIONAL 문서 한정**, Debug AAB/CI 성공 아님 |
| 설계 커밋 | 9d3185ab2fb935a3b6e630766cfa022f0ef0759c |
| REVIEW 원격 SHA | 7aa4f67124739a4b337c12f895e2b3bc32202c43 |
| 후속 권장 모델 | **GPT-6 Astra / Ultra** (CI 보안 및 workflow 설계) |
| 지시서 | [TASK-027 PASS](tasks/TASK-027.md) |
| 보고서 | [CI-FEASIBILITY](reports/TASK-027-CI-FEASIBILITY.md) · [RESULT](reports/TASK-027-RESULT.md) |
| 선행 Windows TASK-026 | **BLOCKED/HOLD**, 재시도 금지 |
| 실제 workflow 생성 / CI / download / Gradle / Debug 키 | **0 / 0 / 0 / 0 / 0** |
| 다음 TASK | **TASK-028 미발행 — 추가 CI 승인 대기** |
| 갱신일 | 2026-11-02 Asia/Seoul |

## 채택 방향

- GitHub-hosted 표준 Linux ubuntu-24.04에서 immutable 공개 source 기준 한 번의 수동 workflow_dispatch Debug AAB 시험을 **조건부 권장**. 이번 PASS는 설계 범위뿐이다.
- 이 저장소는 private, 기본 브랜치는 p1-ai-quality-spike. workflow_dispatch 수동 실행 파일은 기본 브랜치에 존재해야 하므로, 기본 브랜치의 최소 workflow 등록 자체부터 별도 사용자 승인 대상.
- 후속 승인 범위 제안: 검토된 workflow/input manifest 파일의 최소 추가, immutable source SHA 859b9c3e84fd6a8897b5c440f212b876206637fb, 공개 npm/Gradle/Maven/SDK 취득, 지정 hosted Linux runner의 CI 단일 job 최대60분, Gradle Debug 호출 최대1회, 검증 및 비밀 없는 disposable Debug key, 최대100MiB/private artifact 1일 보존.
- 런타임 Node/npm·JDK17/21·SDK/NDK/CMake 및 14GB SSD/8GB RAM의 실제 설치 가용성, npm ignore-scripts 완결성, Github source 전달 경계/인터넷 egress, 계정 포함 compute credit/스토리지 및 **추가 청구 $0 보장 수단**은 아직 미검증. 공식 private Linux 표준 2vCPU/8GB/14GB, $0.006/분; 60분 정가 예시 $0.36이 실제 계정 청구액이라는 뜻은 아님.
- 조건 미확정 상태에서는 workflow 파일 생성/수정·dispatch/다운로드·유료 자원 활성화·새 Debug 키/업로드를 수행하지 않는다. TASK-026 기존 승인도 CI에 전용하지 않는다.
- 사용자 추가 승인을 받으면 새 TASK-028 READY에서 action 전체 SHA, workflow YAML/source allowlist/비용/중단 조건을 검토·구현한다. 자동 재실행/Windows fallback, Play release 서명·업로드·Firebase 비밀/실계정·운영 변경 금지.

## 출시 보호 상태

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
