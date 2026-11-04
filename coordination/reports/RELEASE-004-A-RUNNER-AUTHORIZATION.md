# RELEASE-004-A 격리 서명 실행기 최소 수정 — 사용자 승인

- 승인일: **2026-11-04 (Asia/Seoul)**.
- 상태: **OWNER_APPROVED_SOURCE_PATCH_ONLY**.
- 권장 실행 모델: **GPT-6 Astra / Ultra**. 초점: Windows PowerShell 빌드/서명 경계와 원본 데이터 보존.

## 사용자 명시 승인

> RELEASE-004 트랙 A의 격리 서명 실행기 최소 수정을 승인한다. 모델은 GPT-6 Astra / Ultra. 앱 후보 0e632c59d775e072936044d5dce247ae74fb8cc2를 기준으로 새로운 격리 브랜치에서만 빌드 스크립트의 명시적 격리 Gradle 경로 바인딩과 비밀 입력 접근 전 사전검사, 안전한 로그 경계에 필요한 최소 변경을 허용한다. 기존 앱 기능·의존성 버전·서명 인증서·보안 정책은 유지하고 회귀 테스트하라. 기존 앱 후보 브랜치와 원본 캐시는 변경하지 마라. 실제 Gradle 빌드·AAB 서명·기기 설치는 실행하지 말고 수정 결과를 REVIEW로 제출하라. 트랙 B 및 TASK-026/028 HOLD 유지.

## 대상과 변경 제한

- **변경 대상 브랜치 `release/isolated-play-signing-20261104`**, GitHub에서 앱 기준 commit **`0e632c59d775e072936044d5dce247ae74fb8cc2`**에 정확히 생성했다. 현재 새 브랜치 HEAD는 기준 commit이며 아직 코드 수정 없음. **`release/minimal-88-20261103`와 `codex/isolated-learning-transfer`의 제품 코드, 원본 cache/Gradle home, AAB/서명키·DPAPI·Firebase/고객 자료는 수정·복사·삭제 금지**.
- 허용 코드 파일: 격리 브랜치의 `scripts/buildAndroidPlayBundle.ps1`에 필요한 **작은 명시적 경로 매개변수 및 사전검증/로그 안전 경계**; 최소 검사 헬퍼와 `tests/security/internalPlayBuildWrapper.test.ts`, `tests/security/androidSigning.test.ts` 같은 직접 관련 회귀 테스트. 다른 앱/Gradle/서명 정책·자산/패키지·실기능/앱 버전/Android 메타데이터는 변경 금지.
- 기존 signer 정책 `android/play-upload-signing-policy.json`, 인증서 fingerprint **`E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`**, `com.justspeak.app` 1.1.9(88), 내부 Play 5개 selector/ARM64, `--offline --no-daemon --no-configuration-cache`, Firebase project/package/OAuth 검증, 민감 로그 억제·실제 키 보호를 **약화하지 않는다**.
- 원본 `scripts/buildAndroidPlayBundle.ps1`은 `$env:GRADLE_USER_HOME = Join-Path $env:USERPROFILE '.gradle'`를 비밀 키 복호화 이후 강제한다. 이번 승인으로 **격리 경로를 제공하는 새 명시적 opt-in** 및 **비밀 접근 전 검증**까지만 허용. 통상 기존 Play 경로의 기본 동작은 유지하며, 사용자 기본 Gradle home/USERPROFILE 가장·임의 `JAVA_OPTS`·심볼릭 링크 우회 금지.

## 중단·보고

- 이번 단계의 허가 대상은 오직 **소스 변경 + mock/합성/정적 보안 회귀 테스트**. **Gradle/Java/native/AAB 빌드·Play signing/keytool/jarsigner, 실제 upload signing key·DPAPI·Firebase 내용 읽기·암호 해독·기기 설치·Play 게시·서버 배포·실구매·유료 AI는 각0회**.
- 새 실행기의 방어를 검증할 수 없거나 과거 정상 서명 경로의 인증서/보안 차단을 약화해야 하면 원인/최소 추가 승인을 보고하고 STOP. 기존 빌드 실행 승인 **AAB 1회는 미소진 상태 유지**하며 이번 단계에서 자동 사용하지 않는다.
- RELEASE-004 트랙 B는 별도 encrypted storage/책임자·비용·writer fence/키 보호 미확정으로 **BLOCKED_PRECHECK**, 실제 DB/키·backup/restore 0회. TASK-026/028 HOLD 유지, 새로운 CI/빌드 우회 금지.
- 새 격리 브랜치에 코드·검사 commit, 테스트 통과/미실행 범위를 정확히 기록하고, 협업 브랜치에 `coordination/reports/RELEASE-004-A-RUNNER-RESULT.md` 및 CURRENT REVIEW로 일반 push 후 정확한 remote SHA 확인하고 중단. **빌드·서명 가능 확정/PRODUCTION_GO 주장은 금지**.

**SOURCE_PATCH_APPROVED / BUILD_SIGN_INSTALL_NOT_APPROVED_THIS_STAGE / NO_LIVE_DEPLOY / NO_PLAY_PUBLISH / TASK-026 HOLD / TASK-028 HOLD.**
