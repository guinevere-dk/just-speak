# 매일 오픽 — 현재 협업 작업 (2026-11-04 KST)

| 항목 | 상태 |
|---|---|
| **현재 작업** | **RELEASE-004-A-RUNNER / READY — 격리 서명 실행기 최소 소스 수정·가짜 입력 회귀 검증** |
| 권장 모델 | **GPT-6 Astra / Ultra** — 보안·서명 경계. 단순 검사 위임 GPT-6.1 Sol / High 가능 |
| 사용자 승인 | [격리 실행기 소스 수정 승인서](reports/RELEASE-004-A-RUNNER-AUTHORIZATION.md) |
| Codex 작업 지시 | [RELEASE-004-A-RUNNER](tasks/RELEASE-004-A-RUNNER.md) |
| **신규 제품 격리 브랜치** | **release/isolated-play-signing-20261104 @ 0e632c59d775e072936044d5dce247ae74fb8cc2** — 원본 앱88 커밋의 정확한 자식 브랜치 생성만 완료, 코드 수정은 Codex 착수 대기 |
| 원본 앱 후보 | **release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2** — **변경 금지**. com.justspeak.app/1.1.9(88), 개인정보 고지 공개·시행일 P/E null DRAFT |
| 서버 P0 후보 | release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf — 보존/미배포 |
| 최근 트랙 A 공개 의존성 | [59fba478 결과](reports/RELEASE-004-A-PUBLIC-DEPS-RESULT.md): Gradle9.3.1/RN 일부 **3,911파일·308,572,701bytes** 물리 격리, SHA 검증. 전체 Node·Maven closure 미완료 |
| **기술적 차단** | legacy `buildAndroidPlayBundle.ps1`가 **owner Gradle Home 강제**·공개 preflight 전에 key/DPAPI 읽음·native log는 password 외 path/token sanitization 미완. 안전한 isolated opt-in 및 순서·로그 최소 수정 필요 |
| 빌드·서명 | **AAB_READY=false**, signed AAB0/Gradle0/실키0/기기 QA0. 기존 승인 **1회 미소진(0/1)**, 이번 runner 작업의 빌드/서명 사용 금지 |
| 트랙 B | **BLOCKED_PRECHECK/HOLD** — 독립 encrypted destination·owner/reviewer·비용·writer fence/키·복원 장소 미지정, 운영 DB/키 접근·backup/restore 각0 |
| Play 최근 직접 관찰 | 11/04 계정 ACTIVE이지만 **11/29 삭제경고·11/03 21:49 appeal 제출됨**. Production 화면 접근·비활성. Alpha87/앱 정책은11/03 직접 확인, 11/04 R2 탭 연결소실 후 추가 확인 없음 |
| TASK-026 / TASK-028 | **BLOCKED/HOLD** — 새 CI/Windows native 작업 금지 |
| 목표 공식 출시 | 2026-11-10 KST **조건부**. 현재 PRODUCTION_NO_GO |

## Codex 즉시 실행

1. 지정 모델 **GPT-6 Astra / Ultra**. AGENTS.md, 최신 원격 CURRENT, [승인서](reports/RELEASE-004-A-RUNNER-AUTHORIZATION.md), [지시서](tasks/RELEASE-004-A-RUNNER.md), 원본 signing wrapper·관련 Jest 테스트·공개 의존성 blocker를 읽고 원격 SHA/clean 확인.
2. 새 격리 제품 브랜치 **release/isolated-play-signing-20261104**에서만 legacy `scripts/buildAndroidPlayBundle.ps1`를 최소 수정: 명시적 격리 `GRADLE_USER_HOME` opt-in, 보안 경로·공개 Node/Maven/Gradle preflight를 **key/DPAPI·Firebase 내용 읽기 전**에 완료, 안전한 child environment·로그. 기존 Play signer/fingerprint/flags/보안 정책과 일반 기존 호출 동작 보존.
3. 합성 fake 키·모의 Gradle로 PowerShell5(가능하면 7)/Jest targeted 부정·정상 경로 및 필요 시 TypeScript/diff 회귀 검사만 실행. **실제 Gradle/Java/native/AAB 빌드·서명·기기 설치·기존 보호 키·원본 cache 접근·Play/Render 변경은 금지**. 공개 closure 아직 미완료이므로 안전하게 검증되지 않으면 AAB_READY=false를 유지.
4. 수정 코드는 새 격리 브랜치에만 일반 commit/push하고 원격 SHA 검증. 협업 브랜치에는 `coordination/reports/RELEASE-004-A-RUNNER-RESULT.md`와 CURRENT REVIEW 및 공개 증거만 반영. 기존 원본 앱 후보/서버·트랙 B/TASK-026/028 변경 금지. 완료 후 중단.

**RUNNER_SOURCE_PATCH_READY / AAB_EXECUTION_NOT_APPROVED_THIS_STAGE / PRODUCTION_NO_GO / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / NO_REAL_PURCHASE / NO_PAID_AI / TASK-026 HOLD / TASK-028 HOLD.**
