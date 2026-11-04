# RELEASE-004-A-RUNNER — 격리 Play 서명 실행기 최소 수정 및 합성 회귀

**상태: READY / SOURCE_PATCH_ONLY.** 2026-11-04 KST. 모델 **GPT-6 Astra / Ultra**로 구현과 최종 보안 검토; 반복 단순 fixture·문서 검사는 GPT-6.1 Sol / High 위임 가능.
근거: [사용자 승인](../reports/RELEASE-004-A-RUNNER-AUTHORIZATION.md), [RELEASE-004 공개 의존성 결과](../reports/RELEASE-004-A-PUBLIC-DEPS-RESULT.md), [서명 preflight](../reports/RELEASE-004-SIGNING-PREFLIGHT.md).

## 정확한 구현 대상

- **GitHub에서 생성 검증됨:** 제품 코드 브랜치 `release/isolated-play-signing-20261104` @ `0e632c59d775e072936044d5dce247ae74fb8cc2`, 부모는 QA 후보 앱88 `release/minimal-88-20261103`의 동일 SHA. 제품 코드 변경은 이 **새 격리 브랜치에서만**. 원본 앱88 branch/커밋과 원본 캐시·owner standard Gradle home·보호 입력에는 **쓰기 0**.
- 현재 script `scripts/buildAndroidPlayBundle.ps1`는 `$env:GRADLE_USER_HOME=Join-Path $env:USERPROFILE '.gradle'`를 암호 복호화 후 강제로 지정. 그보다 앞에서 key/DPAPI `Get-FileHash`와 `ConvertTo-SecureString`을 실행한다. 격리 public dependency staging의 Gradle9.3.1 ZIP+314 extracted, RN0.86.3 선택3595파일은 검증됐으나 Node 10,855 선택파일·lodash2종·Maven React Android/Hermes/Foojay closure가 미완료. **실제 AAB_READY=false를 유지**.
- 기존 Windows fake-Gradle/가짜 password 테스트 `tests/security/internalPlayBuildWrapper.test.ts`, upload 인증서 불변 `tests/security/androidSigning.test.ts`, `android/play-upload-signing-policy.json`, source `android/gradle/wrapper/gradle-wrapper.properties`, `android/settings.gradle` 확인 후 구현. 소스 root는 작업 중인 checkout의 확정된 source; 과거 archives/candidate를 제품 원본으로 복사 금지.

## 허용할 최소 수정

1. **명시적 opt-in 격리 경로:** `buildAndroidPlayBundle.ps1`에 명확한 새 parameter (예: `-IsolatedGradleUserHome`, 필요 시 `-PublicDependencyManifest`·`-ExpectedSourceSha` 또는 독립 공개 preflight helper)를 추가. 기존 호출의 기본 동작은 보존; 격리 모드에선 표준 사용자 home을 강제로 덮어쓰지 않고 검증된 격리 경로만 사용. 출처·파일해시·고정 버전·Gradle wrapper9.3.1·해결 노드/module/프로세스 출력 경계가 충족되지 않으면 **fail-closed**. 이 신규 경로를 실제 signing/Gradle 실행 없이 mock으로 시험.
2. **실제 키 읽기 전에 선행 검사:** target branch source/head/clean·패키지/버전·정확한5개 internal flags와 arm64, Gradle Home 실재/완전한 공개 dependency manifest(빠진 Node/Maven transitive edge 포함), `--offline` bootstrap 배포본 유무, 입력 경로가 외부로 탈출하는 junction/symlink/reparse/relative/`..`/UNC·공유캐시 alias 여부, 고정 빈번한 쓰기 위치·출력 충돌/로그 경로를 검사. 사전검사가 거부하는 동안 **key, DPAPI, 보호 Firebase 내용/해시·복호화, Gradle/Java 실행 모두 0회**. 기존 key 존재 확인도 가급적 이 공개 preflight 뒤로 이동. source SHA는 **새 수정 branch의 최종 HEAD**와 대조하고 앱의 기능 blob은 원본88과 동일함을 보장.
3. **격리된 자식 환경과 안전한 로그:** 기존 wrapper는 암호 치환 외에 private-path/토큰/Git/사용자 정보 비식별 로그 경계가 약함. 새 opt-in 실행 경로의 환경/도구·`PATH`/HOME/TMP/JDK/SDK·Gradle user home 및 secrets 허용 목록을 명확히 검증하고 untrusted injection 거부. 공개 report/terminal에 원시 native stdout/stderr나 실명·로컬 private path·키/credential/Firebase를 출력하지 않도록 sanitization/allowlist/synthetic negative 테스트. 비밀값을 stdout 또는 git에 저장하지 않는다. 기존 환경 원상복구 `finally`와 원시 password 0화/해제 동작 보존.
4. **제품·서명 불변:** `android/play-upload-signing-policy.json`·기존 certificate SHA256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`, package `com.justspeak.app`, version 1.1.9(88), 내부 Play flags 5개·arm64, `--offline --no-daemon --no-configuration-cache`, 기존 Gradle signing verification, Firebase project/package/OAuth 검사, Play AAB signature validation 모두 보존. `App.tsx`, feature/account/commerce/db/recording, `android/app/src/main`, Gradle policy files·package-lock·deps·asset/버전/개정 고지 P/E는 수정하지 않는다.
5. 변경 파일은 기본적으로 **wrapper 1개 + 꼭 필요한 공개 preflight helper + 기존 2개 security Jest 테스트의 좁은 보강**. 규모를 키우지 말고 최소 diff. 원본 signing wrapper 강제 NO_GO barrier/canonical CI/TASK-026/028 변경 금지. 별도 build variant, CLI OS 사용자 home 가장, source/cache/protected file 원본 교체·hardlink·junction 생성 금지.

## 보안/회귀 검증 (실제 서명 비밀·Gradle 실행 절대 금지)

- 테스트는 **synthetic-only fake key/password/Firebase/Gradle fixture**, 임시 독립 경로와 가짜 `gradlew.bat` 사용. 실제 Play 키·DPAPI·Firebase client JSON 본문 열람 금지. 기존 테스트 실행만 허용하고, real Gradle/Java/native/AAB signing/AVD/ADB는 사용하지 않는다. Windows PowerShell 5 및 가능하면 PowerShell7 parser/타입 테스트, Jest targeted, TypeScript `--noEmit`, `git diff --check`·blob 비교.
- 필수 부정 사례: 미설정/비상대·외부 경로/리파스/`..`, 올바르지 않은 SHA·출처·Gradle 버전, 필수 Node/Maven closure 누락, 수정된 source/dirty tree, 빈/충돌 출력·불명확한 Firebase, 외부 env injection, raw log/secret leak → **비밀 읽기0·fake Gradle 호출0**. 사전검사 통과의 **synthetic** case는 fake Gradle에 전달된 격리 `GRADLE_USER_HOME`과 정확한 flags 확인, 기존 기본 Play 호출의 동일성 검증.
- 실제 키가 없을 때도 preflight FAIL 원인을 정확한 코드로 제공하되 **실사용자 전체 절대경로·비밀값·개인정보 출력 금지**. 기존 tests/security/androidSigning 와 internalPlayBuildWrapper 테스트의 기대값을 방어 약화 없이 충족. 기존 성공한 legacy flow는 기능적으로 그대로 남아야 한다.
- Node/Maven 공개 closure가 아직 미완성이면 **실제 AAB_READY=false, WRAPPER_PATCH_TESTED=true**로 보고. mock 성공을 실제 서명/빌드 가능으로 주장 금지. 소스만 변경해도 필요한 보호 Firebase binding과 실제 native/toolchain 평가·로그 경계는 추가 검증 사항.

## STOP·보고 조건

- 승인된 격리 브랜치에만 코드/테스트 일반 commit/push, remote SHA 확인. **협업 브랜치 `codex/isolated-learning-transfer`에는 문서/보고/CURRENT만** 기록. `RELEASE-004-A-RUNNER-RESULT.md`에 각 변경 파일·회귀 명령/실제 실행 결과·기본 서명 정책 보존·미해결 closure/Firebase/안전성·현재 AAB_READY 판정/STOP을 보고.
- 검증 중 signing 비밀 읽기·실제 Gradle/Java 실행/빌드, 기존 앱 candidate/source/cache/owner home/키 변경, private 정보 log, source branch policy 완화가 필요해지면 **즉시 STOP/REWORK**. 기존 AAB 시도 승인 1회는 **이번 작업에서 사용 금지, 0/1 유지**.
- 트랙 B 외부 backup 위치/담당자·비용·writer fence·키/격리 복원 미확정으로 BLOCKED_PRECHECK. Play 탭 탐색 중단, 실구매·유료 AI·Play 게시·Render 배포 없음. TASK-026/028 HOLD. `RELEASE-004 REVIEW`와 정확한 branch/source/remote SHA 기록하고 종료. 다른 TASK 자동 발행 금지.

**SOURCE_PATCH_READY / NO_REAL_GRADLE / NO_AAB_SIGN / NO_INSTALL / NO_LIVE_DEPLOY / NO_PLAY_PUBLISH / PRODUCTION_NO_GO / TASK-026 HOLD / TASK-028 HOLD.**
