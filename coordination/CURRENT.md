# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-028** |
| 상태 | **REVIEW — BLOCKED_PRECHECK / NO_REGISTRATION / NO_DISPATCH** |
| 지시서 | [TASK-028](tasks/TASK-028.md) |
| 사용자 승인 | [TASK-028-AUTHORIZATION](reports/TASK-028-AUTHORIZATION.md) |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** |
| 저장소·작업 브랜치 | guinevere-dk/just-speak / codex/isolated-learning-transfer |
| default branch | **p1-ai-quality-spike** — 등록0, SHA bbe6075cb5134ac173442c5f17fcd02e749ccae5 유지 |
| CI source pin | **859b9c3e84fd6a8897b5c440f212b876206637fb** (기본 HEAD 최신값 사용 금지) |
| npm lock SHA256 | **5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997** |
| 이전 TASK | TASK-027 **PASS(설계만)**, TASK-026 **BLOCKED/HOLD(Windows 경로 재개 불허)** |
| 누적 결과보고 | [TASK-028-RESULT](reports/TASK-028-RESULT.md) — READY 이전 기록 보존 및 승인 후 구현·중단 결과 추가 |
| 구현·검증 커밋 | **0e49d3e21f953984de17c5f6f1ed2e8619806c91** |
| 구현·검증 보고 | [IMPLEMENTATION](reports/TASK-028-IMPLEMENTATION.md) · [VALIDATION](reports/TASK-028-VALIDATION.json) |
| ChatGPT 검토 | **대기**. Codex 자체 PASS/REWORK 없음 |
| 설계 근거 | [TASK-027-CI-FEASIBILITY](reports/TASK-027-CI-FEASIBILITY.md) |
| 로컬 초안 / 기본 등록 / CI / 다운로드 / Gradle / Debug 키 | **1 / 0 / 0 / 0 / 0 / 0** (manifest 초안1개 별도) |
| 날짜 | 2026-11-02 Asia/Seoul |

## TASK-028 검토 대기

1. 최신 READY/승인 기록을 읽고 고정 source의 공개344경로/343blob 및 각 해시를 검증했다. lock의 LF Git 표현과 승인 CRLF 표현은 명세에서 둘 다 고정했다. Git 소스 변경 없음.
2. 단일 수동 Linux workflow·공개 입력 JSON 초안을 구현하고 정적 검토했다. 원문과 digest는 IMPLEMENTATION 보고서에 보존한다. 협업 브랜치에 활성 workflow 파일을 추가하지 않았다.
3. 실제 계정 화면에서 Actions compute$0/$12, storage0GB/0.5GB, account Actions·Packages$0/Usage blocked를 확인했다. 과금 설정 변경0. 필요했던 Render 연결 metadata만 읽어 두 서비스의 별도 브랜치·자동배포Off를 확인했으며 운영 실행/변경 없음.
4. **미충족 조건:** npm/sdkmanager/Gradle 내부 다운로드의 승인 외 redirect 호스트 차단을 검증하지 못했다. 선언 repository/lock checksum만으로 충족했다고 간주하지 않았다. 실행 전 hard-block을 유지하고 **기본 브랜치 등록0 / dispatch0**으로 중단했다.
5. YAML/Python AST·입력·토큰 단계 분리 등 정적 검사 통과와 Linux/Gradle 실제 실행 미검증을 구분했다. 보안 전체 PASS·Debug AAB 성공 판정 없음. ChatGPT의 TASK-028 검토/구체적 REWORK 이전에 등록·실행을 재개하지 않는다.

## 승인·비용·보안 한계

- **새로 허용된 사항:** workflow 기본 브랜치 최소 등록 + 조건부 수동 Linux CI **최대1회** + 공개 의존성 취득 + disposable Debug 서명 + private artifact(≤100MiB, 1일).
- 위 조건부 승인 기록은 보존하되 이번 REVIEW 상태에서 자동 실행하지 않는다. 남은 redirect 경계를 해소하고 실행 직전 모든 조건을 다시 확인해야 한다.
- 실제 추가 청구 **$0 확인 실패면 job 시작 금지**. 60분 정가 $0.36은 $0 보증 아님.
- CI에서는 private repo 공개 허용 source blob만 지정 pin/allowlist로 취급하고 원치 않는 artifact/credential/blob 누출 위험에 STOP. 전체 Git pack 다운로드를 무조건 허용하지 않는다.
- Play Release 서명/업로드, Firebase 비밀, 실계정·AI·결제·RTDN·Render/운영·기기, TASK-026 Windows native/ACL/로컬 복사, 기존 보존 자료 삭제·SDK 외 다운로드, 유료 과금 활성화 모두 미승인.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

**TASK-029 자동 발행 금지.**
