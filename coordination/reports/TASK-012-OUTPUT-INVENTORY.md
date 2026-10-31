# TASK-012 — Play 빌드 출력·공유 쓰기 경계 감사

**판정 범위: 저장소/설치된 의존성 소스의 정적 감사와 신규 합성 fixture. `BLOCKED_NATIVE_ISOLATION` / `NO_GO_SIGNING_WRAPPER`. 실제 Gradle·서명·Firebase 입력·AAB 제작은 실행하지 않았다.** 기존 출력, 캐시, 외부 파일의 존재·내용·해시·권한을 조사한 기록이 아니다. 아래 경로는 코드에서 도출한 저장소 상대 경로 또는 명시적인 자리표시자다. 외부 비밀의 실제 위치는 기록하지 않는다.

## 기존 wrapper의 순서와 충돌 지점

감사 기준은 TASK-012 시작 커밋의 `scripts/buildAndroidPlayBundle.ps1`다. 당시 기본 Mode는 `Build`였고, 출력 루트의 신규성·독점성·link·기존 파일 검사가 없었다. `VerifyConfig`도 읽기 전용 검사가 아니었다.

| 단계 | 기존 동작과 입력/출력 | 충돌·보안 의미 |
| --- | --- | --- |
| PowerShell 매개변수/진입 | 기본 외부 서명 입력 경로 계산, signing 환경변수 저장 | 파일 검증 전에도 환경의 자격 관련 값을 읽었다. 신규 Preflight는 이 구간에 진입하지 않아야 한다. |
| 서명 파일 접근 전 | flag 의존성, 내부 versionCode/Firebase 입력 지정 여부, app.json/appVersion/Gradle 버전 일치 검사 | 소스 값 검사는 있으나 경로 격리·새 출력 예약 검사는 없었다. |
| 외부 입력 접근 | 외부 upload key/암호 파일 존재 검사·SHA256·DPAPI 복호화, 공개 signing 정책 로드, 프로세스 signing 환경 설정 | `Build`와 `VerifyConfig` 모두 접근. 이번 작업에서는 이 분기를 실행하지 않았다. 원본 파일/비밀번호/해시·certificate 실제 일치는 `NOT_VERIFIED`. |
| Gradle 시작 | `android/gradlew.bat -p android`에 bundle 또는 verify task, offline/no-daemon/no-configuration-cache | offline은 파일 쓰기 금지가 아니다. project cache/output/user cache/포함 build/native 격리 인자가 없었다. |
| Settings/configuration | RN/Expo autolinking, 포함 Gradle plugin build/configure, 각 프로젝트 설정 | app signing taskGraph 검증보다 먼저 캐시·generated metadata에 쓸 수 있다. 잘못된 signer로 최종 실패해도 이전 출력이 그대로라는 보장이 없다. |
| taskGraph 준비 | upload key의 PKCS12/alias/private entry/certificate 유효기간·SHA256 검증, cache/debug logging 금지, variant/auth 조건 검사 | 기존 검증을 유지해야 한다. 이것은 settings 단계 쓰기를 되돌리거나 여러 프로세스의 출력 충돌을 막지 않는다. |
| 실행 작업 | Firebase resource generation, codegen/JS/Hermes/Android/native compilation, bundle signing | `VerifyConfig`는 AAB task가 아니지만 앞선 Gradle 초기화·캐시는 공유한다. 실제 실행 taskGraph는 이번에 만들지 않았다. |
| Gradle 종료 직후 | 고정 로그 디렉터리 `New-Item -Force`, `gradle-redacted.log` `WriteAllText` | **Gradle 실패여도** 로그를 먼저 덮어쓴 뒤 exit code를 검사했다. plaintext 암호 치환만으로 외부 경로/기타 모든 민감 정보의 비노출을 증명할 수 없다. 원본 로그는 열지 않았다. |
| Build 성공 후 | key/암호 hash 재검사, JAR signature·upload fingerprint·merged manifest 검사, 고정 `identity.json` 기록 | AAB/intermediate는 이미 생성된 뒤다. 마지막 identity가 실패해도 기존 출력 원자적 보존·실패 rollback을 제공하지 않는다. |

## 출력 및 공유 입력 목록

`<project>`는 app/라이브러리/포함 plugin의 각 프로젝트이며, `<variant>`는 이 작업에서 `internalPlayRelease`만 허용하는 후보 계약이다. 동적 ABI/AGP hash/작업별 하위 이름은 정적 소스만으로 열거할 수 없으므로 미확정으로 표시한다. 기존 산출물을 열어 이름을 추측하지 않았다.

| 분류 | 기존 경로/범위 | 정적 근거와 신규성 보장 상태 |
| --- | --- | --- |
| RN settings autolinking | `android/build/generated/autolinking/autolinking.json`, 같은 폴더의 `yarn.lock.sha`, `package-lock.json.sha`, `package.json.sha`, `react-native.config.js.sha` | `android/settings.gradle`의 `autolinkLibrariesFromCommand`; RN `ReactSettingsExtension.kt` 25–28, 56–73, 181–188. **settings root의 고정 경로**, project buildDirectory 설정 이전에 mkdir/config/hash 갱신 가능. |
| app/라이브러리/포함 build | `android/app/build/**`, `android/build/**`, `node_modules/<library>/android/build/**`, `node_modules/<included-plugin>/**/build/**` | app 기본 Gradle 출력, RN/Expo 포함 build. 기존 wrapper는 모두 그대로 사용한다. 실제 포함 프로젝트 집합·추가 plugin 쓰기는 실행 검증 안 함. |
| Gradle/Kotlin metadata | `android/.gradle/**`, 포함 build의 `.gradle/**`, 프로젝트 `.kotlin/**` 등 Kotlin 지속 cache | 기존 wrapper에 `--project-cache-dir`·Kotlin persistence override 없음. plugin/버전별 세부 파일은 미확정. |
| Gradle 사용자 cache | `<Gradle 사용자 홈>/caches/**`, `daemon/**`, `native/**`, `wrapper/**` 등 | 기존 wrapper가 사용자 Gradle 홈을 지정한다. `--offline`/`--no-daemon`이어도 읽기 전용·비공유를 뜻하지 않는다. 실제 외부 홈을 탐색하지 않음. |
| Firebase generated resources | `android/app/build/generated/res/veroryFirebaseClient/values/values.xml`, 생성 시 고유 `.pending` 후 rename | `firebase-client-config.gradle` 82–95와 `firebaseAndroidClientConfig.cjs`의 출력 검증/교체. layout.buildDirectory 기반이나 **저장소 android 내부 경로에 `build` component와 정확한 suffix** 요구. 단순히 저장소 밖 tmp로 바꾸면 실패한다. 외부 config는 별도 승인 필요. |
| RN app/library codegen | `<project buildDirectory>/generated/source/codegen/**` (schema/Java/JNI/CMake) | RN `ReactPlugin.kt` 147–149, 213–247. producer는 buildDirectory를 따르지만 아래 consumer가 모두 같은 경로로 이동하지 않는다. |
| RN app autolinking generated Java/JNI | `android/app/build/generated/autolinking/src/main/java/**`, `.../jni/**` | RN `ReactPlugin.kt` 256–297. input은 rootProject.buildDirectory의 autolinking JSON을 기대하여 settings 고정 출력과 경로 불일치 가능. |
| safe-area CMake codegen input | `node_modules/react-native-safe-area-context/android/build/generated/source/codegen/jni/**` | `android/src/main/jni/CMakeLists.txt` 8–9는 `LIB_ANDROID_DIR/build/...` 고정. custom buildDirectory의 새 producer와 불일치하면 기존 generated 입력을 읽거나 생성 실패 가능. |
| native CMake/Ninja | `android/app/.cxx/**`, 라이브러리 `<project>/.cxx/**`; app native override 지정 시 그 지정 목적지; `<project buildDirectory>/intermediates/cxx/**` 등 | app `build.gradle` 91–95의 `veroryNativeBuildStagingDirectory`는 **앱 CMake만** 조정한다. 라이브러리/포함 build와 CMake 경로 입력을 일괄 격리하지 않는다. ABI/hash별 정확한 생성 목록 미검증. |
| Expo/Metro/Hermes | `android/app/build/generated/assets/react/internalPlayRelease/index.android.bundle`, `generated/res/react/internalPlayRelease/**`, `generated/sourcemaps/react/internalPlayRelease/**`, `intermediates/sourcemaps/react/internalPlayRelease/**` | RN `TaskConfiguration.kt` 29–39, `BundleHermesCTask.kt` 84–108. app Gradle은 Expo `export:embed`, Hermes 사용, package main `index.ts`→`App`; devLocal만 Metro debug 예외. |
| Metro/임시 compiler cache | `<프로세스 임시 루트>/metro-cache/**` 등 Metro/Expo/compiler별 cache | Metro 기본 `metro-config/src/defaults/index.js` 170–172. wrapper가 고유 TEMP/Metro cache를 강제하지 않는다. 실제 Expo override·전체 임시 쓰기는 미검증. |
| Android resource/compile/package | `<project buildDirectory>/generated/**`, `intermediates/**`, `tmp/**`, `outputs/**` | AGP pipeline 영역. manifest만 옮겨서 리소스·DEX·native·bundle 입력 전체가 이동했다고 주장할 수 없다. taskGraph/full output 집합 미검증. |
| 최종 merged manifest | `android/app/build/intermediates/merged_manifests/internalPlayRelease/processInternalPlayReleaseManifest/AndroidManifest.xml` | wrapper가 bundle 성공 후 이 고정 파일의 package/version/debuggable를 검사한다. exact binary AAB를 독립 파싱한 증거와 구별한다. |
| 최종 AAB | `android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab` | wrapper 고정 조회·검증 대상. 다른 곳에 마지막 AAB를 복사해도 그 이전 출력 충돌은 남는다. |
| 로그/identity | `.local-beta/verification-client-20261017/signed/{gradle-redacted.log,identity.json}` | verification client 분기. 다른 legacy 분기는 `.local-beta/internal-play-transfer/signed`, `.local-beta/internal-play-canary/signed`, `.local-beta/09b-a/play-aab`도 고정 사용. 어떤 실제 파일도 열거나 덮어쓰지 않았다. |
| 보존 snapshot/기존 QA 자료 | 기존 `.local-beta/**`, `artifacts/**`, Android output/cache 및 외부 signing/Firebase 원본 | 신규 도구의 입력/백업 원본으로 재활용하지 않는다. 충돌 검사는 **이번 새 synthetic fixture**의 AAB/identity/log/intermediate/snapshot sentinel만으로 실시한다. |

의존성 근거 파일은 설치된 공개 코드만 읽었다. 위 RN 경로는 `node_modules/@react-native/gradle-plugin/{settings-plugin,react-native-gradle-plugin}/src/main/kotlin/com/facebook/react/` 아래 파일이다. 앱·서버 실행 소스, Gradle 정책, package/version, Firebase 허용 project/client/app, upload fingerprint·서명 알고리즘은 변경하지 않았다.

## 현재 차단과 미증명 경계

신규 경로 계획만으로 실제 Gradle 출력 격리를 승인하지 않는다. **기존 Build/VerifyConfig는 비밀 환경값·외부 파일·Gradle에 도달하기 전에 차단**하고, 별도 Preflight만 비변경 검사를 허용한다. Preflight exit0은 source/입력 형식/신규 후보 경로의 정적 적합성 결과이며 `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`다. 출력 루트의 비존재 확인은 예약·잠금이 아니며, 두 프로세스가 같은 미생성 경로를 동시에 검사해도 빌드 권한을 얻지 않는다. 실행 가능한 signed build 경로 자체가 계속 닫혀 있다.

`scripts/androidIsolatedQa.init.gradle`은 `:app:generateDevLocalResources` / `:app:assembleDevLocal`·모든 인증 flag OFF만 허용한다. 기존 autolinking cache를 미리 검사하고 새 프로젝트 출력으로 복사하는 방식이며, TASK-007의 safe-area 기존 codegen과 새 generated 14개 hash 일치는 그 당시 devLocal의 제한적 증거다. TASK-008의 x86_64 Debug 합성 화면도 Play ARM64·signed release의 출력 격리나 인증 성공 증거가 아니다. 이 init 파일을 Play variant에 재사용하거나 unsignedPreview/dummy config로 우회하지 않았다.

안전한 미래 Build에는 settings부터 포함 build·라이브러리·CMake generated consumer·Gradle/Metro/compiler cache 전체의 쓰기 경계를 실제로 격리하고, 하나의 새 root를 원자적으로 독점하며, 실패/중단 중에도 기존 출력 sentinel을 보존하는 별도 검증이 필요하다. `beforeProject { buildDirectory=... }`, app native staging 하나, 마지막 AAB copy만으로는 위 고정 경로를 해결하지 못한다. **이번에는 Play용 init/build 실행 계약을 완성했다고 주장하지 않고 `BLOCKED_NATIVE_ISOLATION`을 유지한다.** 기존 wrapper 바깥의 직접 Gradle 명령을 OS 권한으로 봉쇄한 것도 아니다.

합성 충돌·link·경로 정규화·동시 요청·source/출력 hash·mtime 보존의 실제 결과와 원본 로그 해시는 [TASK-012-TESTS.json](TASK-012-TESTS.json), 실행 가능한 안전 명령과 후보 경로 계획은 [TASK-012-PREFLIGHT.md](TASK-012-PREFLIGHT.md)에 기록한다. 실제 서명키/DPAPI/Firebase·Google 인증·upload fingerprint·Play 88 현재 가용성은 모두 `NOT_VERIFIED`다. TASK-009의 2026-10-31 당시 관찰은 현재 조회/버전 예약이 아니며, `docs/releases/1.1.8-87.json`도 과거 87판의 기록이다.
