# 매일 오픽 — 협업 현재 상태 (2026-11-05 KST)

| 항목 | 현재 |
|---|---|
| **최우선 작업** | **RELEASE-004-A-UNBLOCK / READY — 실질 코드 수정 및 합성 검증 승인** |
| 사용자 최신 지시 | “해결하자” — 기존 runner 후속 최소 수정 권고 수용. **소스·모의 검증만 GO**, 실서명/키 읽기 등은 별도 |
| 승인서 | [RELEASE-004-A-UNBLOCK-AUTHORIZATION](reports/RELEASE-004-A-UNBLOCK-AUTHORIZATION.md) |
| 지시서 | [RELEASE-004-A-UNBLOCK](tasks/RELEASE-004-A-UNBLOCK.md) — GPT-6 Astra / Ultra |
| 앱88 원본 (불변) | release/minimal-88-20261103 @ `0e632c59d775e072936044d5dce247ae74fb8cc2` / `com.justspeak.app` 1.1.9(88); 개인정보 개정 P/E DRAFT/null |
| runner 수정 대상 | release/isolated-play-signing-20261104 @ **`7c97e82c1f1623a3f141a647ab0c8f903c2b6c55`**에서만 새 commit |
| 서버 (불변) | release/account-p0-completion-20261104 @ `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`; LIVE unchanged |
| 기준 결함 | 직접 자식 Kill로 **Java 손자 잔존·가짜 비밀 유지 재현6/6**; optional peer 설치 강제; Hermes Maven coordinate 구버전/그룹 불일치 |
| 공개 준비 | 검증된 분리 staging **4,891 files/313,196,121 bytes + BOM POM1개**. runnable Node+Maven closure 미완성, 재다운로드/복사 반복 금지 |
| **허용 코드 변경** | Windows race-free Job Object helper 1파일 + 필수 runner/보안 테스트 소수, source/fingerprint/manifest 검증. fake Gradle·Java·fake canary 합성 실행 가능 |
| **금지** | 실제 Play signer·DPAPI·Firebase 보호 파일 읽기·해시·복호화, Gradle/Java 앱 빌드, AAB 서명·기기 설치·Play 업로드/게시, Render live·고객 DB/실거래·유료 AI 변경 |
| AAB 승인 | **기존 QA signed AAB 최대1회 승인 그대로 0/1 미소진**, 현재 **AAB_READY=false**. 코드 합성 PASS를 signing GO로 주장 금지 |
| 트랙 B | **BLOCKED_PRECHECK/HOLD**. 독립 storage/owner/reviewer/비용/writer drain·키세대/격리 restore 미지정. 백업·복원 0/1 각각 미소진 |
| Play 계정 | 11/04 관찰: ACTIVE, **11/29 계정 삭제 경고 잔존·11/03 21:49 이의제기 제출됨**. Production 비활성. Alpha87/앱 정책 11/03 당시 확인, 현재 계정 해결 미확인 |
| TASK-026 / TASK-028 | **BLOCKED/HOLD** — Windows CI/native 실패 반복 및 Linux CI R3 재개 금지 |
| 목표 | 2026-11-10 공식 출시 조건부, **PRODUCTION_NO_GO** |

## Codex 즉시 착수 — 결과보고 전까지 불필요한 승인 요청 금지

1. 원격 현재 HEAD와 approval/task, AGENTS/PROTOCOL/STORAGE_POLICY, runner branch 7c97e82, 앱 source0e632c5 정확히 확인. 기존 수정 보존/clean 또는 영향 범위 분리.
2. **작동 가능한 source patch를 실제 작성**: `Invoke-PlayIsolatedProcess`의 Job 기반 전체 자손 수명 관리, optional peer 정확한 처리, 공식 RN0.86.3에 맞춘 Hermes/Node engine·toolchain 검사 수정. 다른 앱 기능/Gradle policy/lock 변화0.
3. Win32 Job helper/파워셸 5·7(fake Gradle→fake Java→grandchild) timeout/출력/강제종료·실패 부정 테스트, fake secret 잔여·handle leak 확인. 안전한 공개 dependency 추가 준비는 기존 승인·해시 범위에서만. 못 받는 artifact와 Firebase binding은 UNKNOWN 유지.
4. 소스 변경은 runner 격리 브랜치에만 commit/push, 협업에는 `RELEASE-004-A-UNBLOCK-RESULT.md` 및 CURRENT REVIEW. 원격 SHA 재확인. 실제 키·실 Gradle 빌드·AAB·Play/Render/운영 DB를 만지지 않고 멈춤.

**READY / SOURCE_FIX_GO / SYNTHETIC_TEST_GO / AAB_READY=false / AAB_ATTEMPT_USED=0/1 / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
