# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **READY — 사용자 승인 확보 / GitHub Actions 수동 Debug 단발 시험, 조건부 GO** |
| 지시서 | [TASK-028](tasks/TASK-028.md) |
| 사용자 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** |
| 저장소·작업 브랜치 | guinevere-dk/just-speak / codex/isolated-learning-transfer |
| default branch | **p1-ai-quality-spike** — workflow 1파일과 필요 시 public input JSON 최소 등록만 승인 |
| CI source pin | **859b9c3e84fd6a8897b5c440f212b876206637fb** (기본 HEAD 최신값 사용 금지) |
| npm lock SHA256 | **5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997** |
| 이전 TASK | TASK-027 **PASS(설계만)**, TASK-026 **BLOCKED/HOLD(Windows 경로 재개 불허)** |
| 이전 precondition 보고 | [TASK-028-RESULT](reports/TASK-028-RESULT.md) — **READY 전에 쓴 미실행 보고; 현재 작업 완료 아님** |
| 설계 근거 | [TASK-027-CI-FEASIBILITY](reports/TASK-027-CI-FEASIBILITY.md) |
| 현재 workflow 작성 / CI / 다운로드 / Gradle / Debug 키 | **0 / 0 / 0 / 0 / 0** (이번 승인 후 아직 실행하지 않음) |
| 날짜 | 2026-11-02 Asia/Seoul |

## Codex — TASK-028 READY 실행

1. AGENTS.md, coordination/PROTOCOL.md, CURRENT.md, 새 TASK-028.md와 승인서, TASK-027 PASS/CI-FEASIBILITY, 기존 TASK-028 사전조건 RESULT 읽기. clean fetch/ff-only, 소스 PIN과 기본 브랜치 HEAD 확인.
2. GitHub-hosted Linux ubuntu-24.04의 **단일 수동 Debug AAB** workflow 및 공개 입력 allowlist/digest를 먼저 구현·정적 검증한다. **기본 브랜치 p1-ai-quality-spike에는 task028-debug-aab.yml 1파일과 필요한 TASK-028-CI-INPUTS.json만** 정확히 등록. 전체 협업 브랜치 병합, 앱/서명/Gradle/lock 수정 금지. action 검증 전체 SHA pin 및 Git checkout 최소 blob 경계 필수.
3. 실제 CI job/다운로드/빌드 전에 현 GitHub private repo의 **추가 청구 $0를 보장할 포함 compute credit/공유 저장량·초과 사용 차단 상태를 읽기 전용 실측**. 이 조건 또는 원본 입력/비밀 차단이 UNKNOWN이면 **workflow만 안전 등록할 수 있는 경우 등록 후 NO_DISPATCH/REVIEW로 중단**. 계정 billing 설정을 임의 변경하지 않는다.
4. GO라면 workflow_dispatch 최대1회, Ubuntu 표준 runner job≤60분, Gradle :app:bundleDebug 최대1회, 검증된 공개 npm/Gradle/Maven/NDK/CMake 취득, disposable Debug key1개, 공개 AAB/검증/정제 로그 합100MiB 이하 artifact1회·retention1일. 실패/도구 없음 시 재시도·자동 fallback 없이 STOP.
5. 기존 TASK-028-RESULT.md의 이전 BLOCKED 사전조건 보고를 보존하고 **후속 결과를 별도 섹션에 추가**. 실제 workflow/기본 브랜치 commit, run ID/url, source/hash·선행 GO 증거·로그·빌드/Debug 인증서·artifact/청구, 미확인·차단 사유 기록. CURRENT를 REVIEW로 별도 커밋하여 협업 브랜치에 일반 push, 원격 SHA 확인하고 중단.

## 승인·비용·보안 한계

- **새로 허용된 사항:** workflow 기본 브랜치 최소 등록 + 조건부 수동 Linux CI **최대1회** + 공개 의존성 취득 + disposable Debug 서명 + private artifact(≤100MiB, 1일).
- 실제 추가 청구 **$0 확인 실패면 job 시작 금지**. 60분 정가 $0.36은 $0 보증 아님.
- CI에서는 private repo 공개 허용 source blob만 지정 pin/allowlist로 취급하고 원치 않는 artifact/credential/blob 누출 위험에 STOP. 전체 Git pack 다운로드를 무조건 허용하지 않는다.
- Play Release 서명/업로드, Firebase 비밀, 실계정·AI·결제·RTDN·Render/운영·기기, TASK-026 Windows native/ACL/로컬 복사, 기존 보존 자료 삭제·SDK 외 다운로드, 유료 과금 활성화 모두 미승인.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

**TASK-029 자동 발행 금지.**
