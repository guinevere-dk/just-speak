# TASK-017 — 짧은 임시 복사본에서 실제 Gradle 빌드 및 검증용 AAB 시도

- 작성: ChatGPT / 2026-11-01 KST
- 상태: **PASS (로컬 dev APK 생성·ARM64/서명 검증 한정; debug AAB BLOCKED)**
- **권장 Codex 모델: GPT-6.1 Sol / High.** 일반 Windows/Gradle 빌드 실행·진단 작업. 실제 개인 서명키/결제·운영 DB를 만져야 하는 별도 고위험 단계에는 Astra/Ultra 재평가.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- **사용자 승인 배경**: 기존 하나의 개발 프로젝트를 유지하고 별도 **짧은 임시 복사본에서 정상적인 Gradle 빌드 후 AAB를 검증하는 간단한 방식**으로 진행하자는 제안에 사용자가 "좋아. 그렇게 진행하자"라고 명시 동의. 이는 **새 임시 빌드 폴더 생성, 공개 프로젝트 입력의 물리 복사 및 통제된 로컬 비서명/디버그 Android 빌드**까지의 작업 승인이다. Play upload **실제 서명키/DPAPI/Firebase 비밀 입력 사용**, Play 업로드·게시, 실계정/결제·RTDN·AI, Render/운영 변경, 개인 기기 설치·개인 파일 삭제는 승인으로 해석하지 않는다.
- **목표는 실제 동작하는 빌드 결과/정확한 실패 원인이지 보안 테스트 숫자 늘리기가 아니다.** 기존 `scripts/androidPlayDependencyIsolation.cjs` 등 bespoke hook/lock 엔진을 Play build launcher로 사용하지 않는다.
- **현재 RELEASE/PRODUCTION GO 아님**: `SIGNED_PLAY_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`. 기존 `buildAndroidPlayBundle.ps1`의 `Build/VerifyConfig` 차단은 유지.

## 결과 목표와 실행 우선순위

**하나의 실제 임시 로컬 빌드 흐름**을 실행한다.

1. 기존 canonical workspace의 검증된 Git HEAD에서 공개 Android 앱 소스+로컬에 설치된 공개 node_modules를 **새 짧은 작업공간**에 값 복사. 원본은 여전히 유일한 수정/커밋 대상. 보존된 과거 `ee29...` TASK-013 clone, 기존 개인 파일·AAB·Gradle outputs, 과거 후보는 일절 재사용/변경·정리하지 않는다.
2. 새 복사본에서 **기존 Gradle 일반 작업** `:app:assembleDevLocal`을 로컬에서 실제 실행해 dev APK를 만든다. 성공하면 `:app:bundleDebug`도 1회 시도해 **디버그/검증용 AAB**가 가능한지 확인한다. 둘은 Play 제출용 서명 `internalPlayRelease`와 다르다. 번들을 만들지 못하면 정확한 빌드 오류와 최소 다음 조치만 기록한다. 실제 Gradle task 미실행을 성공이라고 보고 금지.
3. 빌드 성공 파일에 SHA256/크기/source SHA/Gradle task/패키지·version/manifest·네이티브 ABI/서명 유형을 가능한 검증 도구로 기록. **debug/devLocal APK와 debug AAB는 Play 내부테스트 업로드 후보가 아니다.** 이 경우에도 `SIGNED_PLAY_AAB=false`.

## A. 빌드 전 원본·환경 확인 (개별 수백 테스트 재발명 금지)
- `AGENTS.md`·`docs/WORKSPACE.md` **2026-11-01 중앙 디스크 정리 업데이트**·`coordination/PROTOCOL.md`·`CURRENT.md`, TASK-015/016 승인 범위와 기존 source read-only evidence 확인. `workspace:check`, `git status`, branch/remote fetch→ff-only. 원본에 기존 변경/충돌 있으면 덮어쓰거나 stash/clean/reset하지 않고 BLOCKED.
- 이번 빌드 소스: `com.justspeak.app`, 1.1.9(88), Expo 57/RN0.86.x, `android/gradle/wrapper/gradle-wrapper.properties` pinned **Gradle 9.3.1**, 실제 환경의 설치된 JDK/Node/Android SDK 확인(공개 버전/경로의 존재 여부만). SDK 자체와 사용자 Gradle cache 삭제/업그레이드·자동 라이선스 수락 금지.
- **임시 폴더는 `C:\opbuild\myopic-<sourceSHA앞8자리>\`** 형태의 **새 경로 딱 한 개**를 우선한다. 사용자는 짧은 별도 복사본으로 진행하는 데 동의했다. `C:\opbuild` 상위가 없으면 일반 신규 폴더로 생성 가능, 기존 상위가 있다면 real directory인지 확인하고 다른 항목을 건드리지 않는다. 후보 경로 자체가 이미 있거나 symlink/junction/reparse, ACL/쓰기 권한/디스크 공간이 불안하면 **기존 폴더 절대 재사용·삭제하지 않고 STOP**. 임의 다른 드라이브/외부 사용자의 위치로 fallback하지 않는다.
- 사용 가능한 C: 공간을 먼저 확인하고, 새 작업공간 + isolated Gradle/cache/native 출력 예상 **최대10GiB**, 빌드 후 **최소8GiB 여유**를 보호한다. 공간/쓰기 실패면 즉시 STOP, 사용자 기존 프로젝트/cache/증거를 정리해 공간을 만들지 않는다. 완성/실패 임시 작업공간은 검증 증거이므로 승인 없는 자동 삭제/cleanup 금지.
- 소스 복사에 사용자 음성, DB, `.env`, `google-services.json`, `local.properties`, Play/upload/DPAPI/DKSoft signing keys, 기존 `android/**/build`, `.local-beta`, `artifacts`, Git 기록/백업을 끌어오지 않는다. **Git 추적 공개 앱 source**(root Expo/Metro/Babel configs, `index*`, `App*`, `src`, `assets`, `android`, 빌드에 필요한 `scripts/firebaseAndroidClientConfig.cjs` 등)만 경로·확장자·출처로 선별해 Git blob bytes로 복사한다. 개발 빌드에서 사용하는 **Git 추적 합성 테스트 음원 `src/dev/fixtures/synthetic-tone.m4a`은 개인 녹음과 구분하여 유일한 공개 synthetic source로 포함 가능**. 새로 발견한 다른 음원/credential/개인 파일은 자동 복사하지 말고 source closure blocker로 기록.
- 설치 `node_modules`는 **현재 canonical 프로젝트에 설치된 공개 로컬 dependencies만** 물리 복사한다. 짧은 디버그 빌드에는 과거 TASK-014의 공식 tarball 단위 2만여 파일별 인증이 필수라는 가정을 강제하지 않는다. 대신 일반 비파괴 Windows `robocopy`/명시 copy: **`/MIR`, `/PURGE`, `/MOVE`, `/MOV`, 재시도 무한, 삭제/원본 변경/링크 타깃 따라가기 금지**. `/XJ` 및 link/reparse guard, known generated mutable Gradle/.cxx/cache·potential secret 영역은 제외하고, **배포되는 `build/index.js`를 디렉터리 이름만으로 통째 제외하지 않는다**. 비밀 가능 경계, 불확실한 link, 복사 실패 또는 필요한 공개 module 누락은 정확한 blocker를 보고하고 STOP. 기존 npm 설치본을 통째로 신뢰된 서명용 dependency provenance라고 선언하지 않음.
- 최소 확인: 복사된 `package.json`/`package-lock.json`/app.json/build.gradle/Gradle wrapper SHA256과 source SHA 기록, 주요 공개 RN/Expo/Gradle package.json 버전·resolved path가 **복사본 내부**인지 `node -p require.resolve(...)`로 확인. **실제 설치 package script 실행**은 이 최소 확인에 포함하지 않는다. 원본 SHA/mtime 선택 표본·Git 상태를 복사 전후 비교. 복제본 안에서 소스 코드 변경/별도 개발 시작 금지.

## B. 실제 로컬 Gradle — 단순하고 제한된 일반 명령
- Gradle/Node/Expo의 **표준 로더·Gradle wrapper**만 사용한다. 기존 TASK-014 custom `registerHooks`, TASK-012 sign-Preflight wrapper는 **빌드 런처로 사용하지 않는다**. `android/app/internal-play-canary.gradle`, signing 정책, Firebase 생성기를 변경하거나 우회하지 않는다.
- 새 후보 내부에서 `GRADLE_USER_HOME`, `TEMP/TMP`, `USERPROFILE`(실행에 문제가 없을 때), `ANDROID_USER_HOME`, npm/Metro cache, Gradle project cache, 작업 로그를 후보 내부에 국한하도록 설정. `EXPO_OFFLINE=1`, `EXPO_NO_DOTENV=1`, `EXPO_NO_TELEMETRY=1`; Node/Java loader injection 및 `PLAY_UPLOAD_*`, `DKSOFT_SIGNING_*`, `GOOGLE_*` secret 환경변수와 real Firebase 설정은 자식에 전달하지 않는다. JDK/기존 Android SDK는 이미 설치된 도구로 사용 가능하지만 **SDK 추가 설치/설정 변경은 하지 않는다**. 전체 OS 수준 쓰기 봉쇄가 입증됐다고 주장하지 않는다.
- 첫 목표는 정확히 **`:app:assembleDevLocal`** (기본 `com.justspeak.app.dev`, auth/AI/billing OFF)이며 `--no-daemon --no-configuration-cache --max-workers=2 --console=plain`, 가능하면 `--offline` 우선. Gradle 캐시/배포본은 2026-11-01 중앙 정리 후 제거됐을 수 있으므로 **없다고 즉시 전체 작업을 포기하지 않는다**.
- 필요할 때 오직 공식 `gradle-9.3.1-bin.zip` 및 프로젝트가 선언한 Gradle/Android/Kotlin 공개 repository(Gradle Distribution/Google Maven/Maven Central/기존 JitPack)로부터 **무료 공개 의존성만 통제된 네트워크 재다운로드**를 허용한다. 유료 EAS/클라우드·OAuth·Firebase/Google Play 실서비스, 다른 software update/임의 npm install/`npm ci`, SDK component 다운로드/라이선스 자동 동의는 금지. 총 다운로드/clone cache 사용량의 무제한 증가는 금지하고 위 디스크 예산 보호. 의존성 버전/lock/source upgrade 금지. 다운로드 오류·인증 요구·SDK 누락은 별도 허가 없이 임의 workaround 하지 말고 보고.
- **개발 디버그 서명 키**가 기존 원본 외부 secret 없이 필요하면 **복사본 내부의 새 disposable Android debug keystore만** 일반 알려진 debug 자격으로 생성 가능; Play/DKSoft upload private key/DPAPI 접근·복사/서명은 금지. 어느 경우에도 signing key 내용을 Git/채팅/로그에 싣지 않는다.
- `assembleDevLocal`이 성공하고 디스크/입력 검증을 유지하면 다음 **`:app:bundleDebug`** 1회로 JS/Hermes가 포함되는 **디버그 AAB**를 시도한다. `devLocal`의 bundle은 기존 Gradle 정책상 금지, `internalPlayRelease`의 정상 signed build는 Firebase 승인 입력·업로드 key가 필요하므로 **시도하지 않는다**. `bundleDebug`가 기존 signing 검증을 예기치 않게 요구하거나 경로/환경 조건 위반이면 **정책을 수정/우회하지 않고 STOP**.
- 빌드 로그에서 원문 private path, 계정·token/API key·암호 관련 문자열을 Git 보고서에 보존하지 않는다. raw 로그는 새 임시 root 안에 유지하고 공개 비식별 요약/sha256만 Git에 제출. 유료 API/실기기/앱 설치/실제 구매·환불·RTDN·AI 호출0.
- `assembleDevLocal` 또는 `bundleDebug`를 실패했으면 예외 명령/시간대/exit code·문제된 공개 dependency/Gradle task·SDK 버전, **소스 문제 vs missing toolchain/caches**를 구별. `git reset/clean`/사용자 오래된 보관 파일 삭제/Gradle signing 차단 해제/원본 소스 수정으로 우회하지 않는다. 한 번의 local build 진단으로 최대한 진전하고 재실행은 재시도 이유가 명확한 비파괴 환경 오류에 한해 제한한다.

## C. 반드시 실제 확인할 결과
- APK/AAB **만들었다면** 고정 source HEAD, Gradle variant, packageId(DevLocal `com.justspeak.app.dev`, Debug AAB `com.justspeak.app`), versionName/versionCode, debuggable, 활성화 flags, JS bundling 여부, 실제 ARM64 ABI 포함 여부, 서명 유형/debug cert, 파일 bytes/SHA256와 새 short root 상대 경로를 검증. Manifest/ABI는 설치된 `aapt2`, `bundletool`, `jar`/Gradle merged manifest 등 검증 가능한 실제 증거만 사용; 모르면 `NOT_VERIFIED`.
- **debug AAB가 만들어져도 Play에 업로드 가능한 1.1.9(88) signed AAB라고 쓰지 말 것.** `SIGNED_PLAY_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`. 1.1.9(88) 내부 Play 최종 signed variant는 Firebase/서명/owner/legal/실서비스 P0 별도.
- 원본 workspace Git HEAD/status 및 선택 공개 source hash, 기존 AAB/QA 자료/보존 후보 비접근/비변경을 결과보고. OS 전체 쓰기 불변 보장을 주장하지 않음.
- 반드시 실제 파일 build 성공(최소 APK 또는 AAB)이면 `LOCAL_NATIVE_SMOKE_PASS`, 실패면 `LOCAL_NATIVE_SMOKE_BLOCKED`로 기록. 테스트/정적 preflight PASS만으로 빌드 성공으로 보고하지 않는다.

## D. 산출물과 협업
- `coordination/reports/TASK-017-BUILD-PROCEDURE.md`: 이번 표준 빌드에서 **실제 실행한** 원본 선택·복사 방식, 임시 root, Gradle 명령/variant·환경 allowlist, 가용 공간/기존 보존·재실행 조건만 간단히 정리한다. 기존 bespoke security engine 추가 작성 금지.
- `coordination/reports/TASK-017-RESULT.md`: source SHA, 정확한 Build 결과 **실행 여부/성공·실패**, APK/AAB SHA256·버전/flags/ABI·signed 여부, 실패한다면 첫 blocker와 다음 최소 행동, 원본 보존·가격/개인정보/서명 정책 변경0. 실제 구체적 키/비밀 경로·민감 환경값 절대 공개하지 않음.
- `coordination/reports/TASK-017-VALIDATION.json`: 실행 명령·exit code·시간·Gradle/JDK/Android SDK 공개 버전, artifact 해시·bytes, built flags/type, 로컬 raw 로그의 해시/비밀 비포함 요약, 보호 선택 source 전후 및 예상 스토리지 사용량. 이전 TASK-016 230개를 재실행하지 않았다면 신규 PASS 수에 가산하지 말 것.
- 최소 검증: 원본 `npm run workspace:check`, `npx --no-install tsc --noEmit`(가능한 경우), Android/Gradle policy 서명 차단이 **원본에서 변경되지 않았음**을 SHA로 비교. 정상 빌드 성공이 목적이라 **새 Jest/수백 synthetic test 추가는 필요 없다**. 원본 source/server/billing/price/privacy 정책 코드 변경 금지.
- 협업 프로토콜: 준비한 작은 빌드 지시/스크립트가 있으면 우선 implementation/procedure commit, 실제 로컬 실행 후 RESULT/VALIDATION/CURRENT **REVIEW** 별도 commit 및 일반 push/remote SHA 확인. **출시 PASS/GO 선언·TASK-018 시작은 Codex 금지**. 생성한 로컬 임시 산출물은 필요 시 사용자가 검증 가능하도록 보존, Git에 APK/AAB/키/개인자료/원시 로그를 넣지 않는다.
- 제품·운영 P0: SideClock의 지급 알림은 별도 사안으로 반복 조사하지 않음. 매일 오픽 자체 개인정보 실제 시행일/기존 Alpha87 고지·미성년 구매/유료 계정 탈퇴·법적 보존, 실제 Play signed ARM64 AAB/최신 versionCode, 승인 Firebase/키, Play 유료 구매·RTDN·AI/환불, Render 신규 코드/전역 writer fence/독립 backup/동일 키·Linux runtime은 별도 미해결이다.

## 강제 금지 (좁고 명확하게)
- 원본 `C:\Users\Guiny\Documents\ChatGPT\just-speak` 소스·`.git`·node_modules/Gradle caches·출력·모든 user data의 변경/삭제/초기화. 기존 보존 candidate/개인 음성/DB/AAB/키/Firebase/DPAPI를 임시 복사본으로 들여오지 않음.
- **실제 Play release/internalPlayRelease signed** task, 기존 `buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 해제·호출, DKSoft/Play 키·Firebase 실입력 읽기/서명, Play upload/publish/판매자/상품/테스터 설정 변경, 실제 계정/유료 AI/RTDN·실결제/환불/실삭제, Render/Cloudflare/OpenAI 운영 배포/변경, 기기 설치·데이터 변경, SDK/new npm install, 유료/클라우드 빌드, 강제 Git/reset/clean, 기존 파일 덮어쓰기/정리/임의 삭제 금지.

## ChatGPT 검토
미검토. 실제 short clone 생성·standard Gradle task 실행 여부와 정확한 stdout/manifest/artifact SHA, 공용 Android SDK/Gradle·기존 보존 경계/예산, debug/devLocal AAB와 Play signed AAB의 구별, 미완료 실패가 '안전성 테스트 PASS'로 둔갑하지 않았는지 감사 후 PASS/REWORK 판정.


## ChatGPT 최종 검토 — 2026-11-01

- **판정: PASS — `LOCAL_NATIVE_SMOKE_PASS` (`assembleDevLocal` 실제 성공한 디버그 개발 APK, ARM64/패키지/버전/디버그 인증서 검증에 한정).** 본 TASK의 후속 `bundleDebug` 시도는 정상 실행됐지만 **기존 정책 차단으로 AAB 0개**이며 **AAB/JS-Hermes release packaging 검증은 BLOCKED**. **`SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`** 유지.
- 검토된 절차/source 핀 `297568d602abc664cb96af2fdb962c6dd2db79b5`, Codex 보고 커밋 `c318c72ef0f1e4eeebbf82825f8c9e8e4131068d`. 두 커밋의 원격 Git diff는 [`TASK-017-BUILD-PROCEDURE.md`](../reports/TASK-017-BUILD-PROCEDURE.md), RESULT, VALIDATION, CURRENT만. App/Main/src/Android/Gradle signing·Firebase/billing/가격·개인정보·정책 소스 변경 없음.
- **실제 산출물 증거**: Codex 실행 보고 `C:\opbuild\myopic-297568d6\android\app\build\outputs\apk\devLocal\app-devLocal.apk`, **56,415,059 bytes**, SHA256 **`c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`**. SDK36 `aapt badging`: `com.justspeak.app.dev`, `versionCode 88`, `versionName 1.1.9.local-dev`; `apksigner verify --print-certs` disposable debug signature PASS, 공개 debug cert SHA256 `747e288ec244b269195c55cab060e4277588e020218a21bb16e7597605d697bc`; APK ZIP에는 `lib/arm64-v8a/` 라이브러리 17개, 다른 ABI 보고 없음. BuildConfig에서는 devLocal true·auth/AI/billing/transfer false. `index.android.bundle` 0개인 Metro 개발판으로 오프라인 JS/로그인·결제/AI 실행 증명 불가. **APK는 사용자의 Windows PC에만 보존되며 GitHub 첨부 파일이나 이 대화의 검증된 다운로드 파일은 아니다.** ChatGPT가 원시 APK를 직접 로컬로 가져와 분석하거나 실기기 설치한 것은 아님.
- 실제 Gradle `:app:assembleDevLocal`은 Node24.15, Gradle9.3.1/JDK21 runtime·17 toolchain, Android SDK36/NDK27.1 사용 최종 **184 tasks, exit0**. 이전에 offline cache 부족, JDK auto-discovery 설정, 공개 Android signing-policy JSON2개 및 `expo.modules.sqlite`라는 공개 Maven publication 디렉터리를 이름만으로 DB 오분류한 입력 누락을 같은 고정 Git source/installed package bytes로 보완한 이력을 RESULT/VALIDATION에 기록; 추정된 다운로드/Gradle/source changes를 새 PASS로 셈하지 않는다. 최종 short candidate **5,422,313,046 bytes / 사용상한10GiB 이내**, 관찰 C: 잔여 **36,843,962,368 bytes** (min8GiB 충족). 원본 선택7개 file SHA/mtime 전후 동일, 원본 Git/기존 AAB·candidate/비밀 입력·고객 파일/AVD 보존 보고. OS 전체 write sandbox는 아님.
- **AAB blocker 코드 독립 확인**: `android/app/local-fast-development.gradle` 23~35행의 `gradle.taskGraph.whenReady`는 graph에 devLocal task가 하나라도 있고, `bundle`/release task 또는 금지된 auth 관련 property가 있으면 `LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK`를 던진다. `:app:bundleDebug` 실제 **1회 exit1**, 동일 sentinel; **어떤 devLocal task/edge가 graph에 나타났는지 아직 진단되지 않음**. 이것이 의도적인 혼합 작업 차단인지 불필요한 cross-variant 연결인지 증명 전에는 gate를 삭제/약화해서 AAB를 강제로 만들 수 없음. AAB package/manifest/ARM64/JS/서명/번들 파일 **NOT_VERIFIED**.
- **검사 경계**: `npm run workspace:check`, `npx --no-install tsc --noEmit` PASS는 Codex 현지 기록. 신규 Jest=0이고 TASK-016 230/TASK-014 583 테스트를 재집계하지 않음. `TASK-017-VALIDATION.json` APK 결과·source-preserved·build exit·AAB blocker와 보고서를 대조. 이 제한 PASS는 실제 사용자 PC raw APK 자체의 ChatGPT 직접 바이트 검증/설치 허가가 아님.
- **후속 TASK-018 방향**: 기존 짧은 독립 빌드 복사본은 보존. 먼저 `bundleDebug`의 정확한 graph에 왜 devLocal task가 포함되는지 **민감값 없는 task 이름과 dependency edge**로 진단. 진짜 혼합 변형/보호 정책 문제면 AAB는 BLOCKED로 두고 근거 보고. 기존 의도한 devLocal-isolation을 유지하는 **극히 작은 Gradle 정책 수정 및 음성/계정/AI/과금 기능 개발 제한 회귀**가 가능할 때에만 새 source SHA의 **새** 짧은 임시 복사본에서 `:app:bundleDebug` 1회 빌드·실제 JS/Hermes/패키지·ABI·디버그 서명 검증. 실키/DPAPI/Firebase/Play internalPlayRelease·업로드/Render/기기 설치 별도 승인 없으므로 이번 작업에서도 금지. 단순 mock test만 수백개 추가하는 방향 금지.
- 남은 매일 오픽 출시 P0: 실제 **signed internalPlayRelease ARM64 AAB**, 승인 Firebase/업로드 키, Play 업로드 직전 versionCode88 재확인, 알림과 별개 매일 오픽 실제 구매·RTDN/환불·AI E2E, 개인정보 시행일/기존 Alpha87 고지·미성년 결제·유료 삭제·법정 보존, Render 신규 코드/운영 전역 writer fence·독립 backup/동일 키/최신 결제·삭제 watermark·Linux runtime. SideClock 수익 지급 알림은 user 별도 처리로 이 앱의 P0가 아님.
