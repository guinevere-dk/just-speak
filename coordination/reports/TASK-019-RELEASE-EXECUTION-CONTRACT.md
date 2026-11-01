# TASK-019 — internalPlayRelease 실행 전 계약

2026-11-01. 계획 상태 **PLAN_READY_PENDING_OWNER_APPROVAL**. 실제 실행은 **BLOCKED_RELEASE_PATH / NO_GO_SIGNING_WRAPPER**다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`.

대상은 `com.justspeak.app`, **1.1.9(88)**, `internalPlayRelease`, **arm64-v8a** 하나다. 이 문서와 plan exit0는 실행 승인이나 외부 경로 예약이 아니다. 현재 wrapper의 Build/VerifyConfig 차단을 유지했다. 원격 READY 기준은 `45e2e0cd1d77d113244424a74b125d2e5cdf0a0a`; 제출 구현 SHA와 실제 계획의 고정 SHA는 RESULT/PLAN.json을 따른다. 향후 실행 시 최신 검토된 clean HEAD를 다시 핀하고 계획을 재생성해야 한다.

## Debug에서 재사용하는 것과 Release에서 추가되는 것

TASK-018 [RESULT](TASK-018-RESULT.md)·[VALIDATION](TASK-018-VALIDATION.json)의 실제 Debug AAB 근거: source `e091cb37019d3e8c5d5eed670aff44e1c74cbd28`, 28,239,394 bytes, SHA256 `39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`. ARM64 native 17개, Hermes magic, binary manifest와 disposable Debug 서명을 확인한 **과거 실행 증거**다. TASK-019에서 그 파일·외부 cache·root를 다시 열거나 해시하지 않았다. 기존 TASK-017 APK/raw log와 TASK-018 AAB/root를 보존하며 source나 cache로 재사용하지 않는다. TASK-018 진단이 과거 generated HTML을 변경한 한계도 그대로 유지한다.

| 항목 | 실제 Debug 근거 / 재사용 방법 | internalPlayRelease 차이 / 미검증 경계 |
| --- | --- | --- |
| Source/staging | canonical 고정 Git 공개 source, 독립 물리 node_modules, 표준 Node/Expo resolver로 실제 성공 | 새 SHA의 새 root에서 다시 manifest/동일 바이트 검사. 이전 candidate 재활용 금지 |
| Settings/autolinking | `android/settings.gradle`의 RN/Expo includeBuild와 `autolinkLibrariesFromCommand`, app의 `autolinkLibrariesWithApp()` 유지 | app buildDir만 이동하지 않고 전체 source/dependency tree를 옮겨 상대 경로 보존. Release graph/실제 쓰기는 NOT_VERIFIED |
| Variant/signing | `bundleDebug` / Debug signing / debuggable=true / auth·AI·billing·transfer false | `internal-play-canary.gradle`의 `internalPlayRelease`가 `playRelease`를 상속; playRelease는 release를 상속하되 **playUpload** 서명 사용. suffix 없음, debuggable=false 기대. Debug/DKSoft 직접 APK 서명으로 대체 불가 |
| JS/Hermes | `createBundleDebugJsAndAssets`, 실제 embedded Hermes | RN `debuggableVariants=['devLocal']`이므로 `createBundleInternalPlayReleaseJsAndAssets` 예상. 실제 task와 번들/소스맵 내용은 새로 확인 |
| Firebase | 외부 config 없이 disabled resource 생성 | `:app:generateVeroryFirebaseClientResources`가 `:app:preBuild` 선행. 승인된 외부 client config와 web OAuth client가 필요. generator의 package/project/app 고정 검증 및 서비스계정/서버비밀 거절 유지 |
| Native/release graph | Debug CMake의 공유 `preDevLocalBuild` 1개가 실제 관찰됐고 정확한 Debug 예외만 허용 | `internalPlayRelease`의 matchingFallbacks는 playRelease/release. CMake configuration·공유 prebuild 이름/edge 미실측. release 혹은 devLocal 혼합 차단 발생 시 중단, 예외 확장 금지 |
| 캐시/도구 | 독립 Gradle home/TEMP/HOME/Android user home, 기존 JDK21 runtime·17 toolchain, SDK36/NDK27.1, Gradle9.3.1 | 같은 방법만 재사용; 설치/캐시 현존 여부는 이번 미조회. 포함 build/Kotlin/SDK/OS 쓰기 전체 격리의 실증은 아님 |

Release 소스의 명시적 task는 `:app:bundleInternalPlayRelease`, `:app:verifyPlayUploadSigning`, `:app:generateVeroryFirebaseClientResources`, `:app:preBuild`다. AGP가 만드는 `processInternalPlayReleaseManifest`, `generateInternalPlayReleaseBuildConfig`, `packageInternalPlayReleaseBundle`, `signInternalPlayReleaseBundle`은 **예상 관찰 대상**이며 이 TASK에서 실제 graph를 열거했다고 주장하지 않는다. `verifyPlayUploadSigning` 별도 실행도 금지다.

`play-upload-signing.gradle`은 요청 task에 internalPlayRelease가 있으면 **taskGraph.whenReady에서 실제 키를 읽는다**. 따라서 Release `--dry-run`조차 비밀 비접근 진단으로 사용할 수 없다. Settings/plugin 작업은 그보다 먼저 쓰기 가능하다. `dksoft-signing.gradle`이 일반 release task를 감지하거나 internal/transfer/local-fast guard가 혼합 변형을 거부하면 그 지점에서 중단해야 한다. 실제 Release graph가 공유 작업 때문에 막힐 가능성은 미해결이며 Debug 예외를 확대하지 않았다.

## 작은 계획 함수와 기존 Preflight의 분업

새 `scripts/androidPlayReleasePlan.cjs`는 기존 `androidPlayPreflight.cjs`의 `parseArgs/runPreflight`를 호출하고 결과에 짧은 경로·public properties·staging 조건을 붙인다. source SHA/clean branch/index/버전/패키지/5flag/ABI/환경 이름/링크/충돌 검사를 복제하지 않았다. CLI는 기존 공개 인자만 허용하고 기본 인자 없음도 거절한다. 비밀 입력 인자·execute·candidateRoot override·unsignedPreview는 받지 않는다. 출력 JSON의 경로는 공개 후보/증거 경로뿐이며 실제 key/Firebase 위치·암호를 요구하거나 출력하지 않는다.

- 기존 `--output-root`: `<canonical>/.local-beta/play-candidates/<32hex>`의 **증거 슬롯 제안**. 기존 Preflight가 저장소 내부 경로의 비존재·조상 링크·ignore 상태를 관찰한다. 생성/예약하지 않는다.
- 실제 빌드 root **제안 문자열**: `C:\b\p<동일 32hex>` (38자). 소스와 node_modules를 이 새 root에 함께 둘 계획이다. 외부 root 존재/충돌/조상 reparse/ACL/하드링크/실제 전체 경로 길이/동시성은 모두 **NOT_VERIFIED**. 내부 슬롯의 absent 결과를 외부 root의 안전성으로 해석하면 안 된다.
- TASK-012의 `gradle-projects/...` 재라우팅 모델은 이 계획의 실행 방법이 아니다. 기존 Preflight는 그대로 두고, 새 계약은 **전체 독립 물리 tree의 기본 Gradle 상대 경로**를 사용한다. 기존 wrapper에 연결하지 않았다.
- 계획 자체에는 copy/reserve/native/crypto/network 호출이 없다. 기존 Preflight의 로컬 읽기 전용 Git 호출과 공개 source 읽기만 수행한다. 신뢰된 설치 Node/Git와 Git metadata를 전제하며 임의 호출자가 주입한 dependency나 악성 OS에 대한 보안 sandbox는 아니다.

비밀값 없는 실행 예시(깨끗한 고정 HEAD, 부모 프로세스에서 환경을 비운 뒤):

```text
node scripts/androidPlayReleasePlan.cjs --source-sha <검토된40hexHEAD> --output-root <canonical>/.local-beta/play-candidates/<새32hex> --variant internalPlayRelease --abi arm64-v8a --version-name 1.1.9 --version-code 88 --package com.justspeak.app --internal-play-canary --transfer-workspace --account-verification-client --account-ai-verification --account-billing
```

`<...>`는 실제 인자가 아닌 자리표시자다. 실제 clean 실행 결과는 [PLAN.json](TASK-019-PLAN.json)에 기록한다. 지금 이 계획만으로 서명 wrapper를 호출할 수 없다.

## 향후 후보의 입력과 쓰기 경계

아래 `<R>`은 위 제안 root다. **아직 생성되지 않았으며** 이름이 예측 가능한 경로도 native 실측 전까지 예상값이다. 배치 전에 전체 경로/링크/실제 identity를 검증해야 한다.

| 종류 | 계약 |
| --- | --- |
| 공개 source | 고정 SHA의 Git blob에서 앱 entry/App/src/assets/Android/빌드 config와 필수 공개 generator/helper만 선택. TASK-018 manifest 방법을 재사용하되 **android/signing-policy.json, android/play-upload-signing-policy.json** 포함. 필요한 추적 개발용 synthetic 음원은 명시적 공개 예외; 개인 녹음 제외. 현재 source 전체 closure를 검증한 것은 아님 |
| 공개 dependencies | canonical 설치 package의 필요한 일반 파일을 실제 복사, package-lock/package manifest 대조, 파일별 출처·SHA/크기 manifest. `expo-sqlite/android/local-maven-repo/expo.modules.sqlite`는 공개 Maven 배포이므로 `.sqlite` 이름만 보고 제외하지 않음. package의 배포용 build 코드와 생성 intermediate를 구분. 불명확한 입력/누락/링크면 STOP, npm install로 메우지 않음 |
| 제외 | `.git`, 개인 `.env`/npm 자격 설정, key/DPAPI/Firebase 원본, 고객 DB/음성, 기존 APK/AAB, generated build/cache, 이전 후보/공유 cache. 명시적 공개 정책 JSON은 서명 비밀이 아님 |
| 복사 보장 | 새 root 원자 생성/소유 marker·중복 claim 거부 구현 필요. O_EXCL 복사, source before/after hash·mtime, dest hash/nlink1/상이한 file identity, 전체 ancestry reparse 거부. partial은 증거로 보존하고 재사용/덮어쓰기/자동 clean 금지 |
| Settings/Gradle | cwd `<R>/android`, root `android/build`, app `android/app/build`, cache `android/.gradle`, dependency `node_modules/<module>/android/build`, included plugins의 `.gradle/build/.kotlin`도 `<R>` 내부. RN settings autolinking `android/build/generated/autolinking`, app/library codegen `build/generated/source/codegen` 유지 |
| Native | app `android/app/.cxx`, dependency `node_modules/<module>/android/.cxx` 및 build intermediates. AGP 해시/configuration별 하위 경로는 graph/쓰기 관측으로 확정; 다른 root로 native staging override 금지 |
| Firebase | `<R>/android/app/build/generated/res/veroryFirebaseClient/values/values.xml` 및 `.pending`. 기존 generator가 요구하는 android/build 경계 충족. 외부 config 원본은 여기 복사하지 않음. generated XML과 raw private logs를 Git에 올리지 않음 |
| JS / AAB | `android/app/build/generated/assets/react/internalPlayRelease/index.android.bundle`, generated/intermediates sourcemaps, `outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab`; binary manifest·Hermes·ARM64·서명은 빌드 후 별도 검증 |
| 증거 | `<R>/evidence/identity.json`, `gradle-redacted.log`, input/output manifest와 graph/task edge·도구 버전/exit/단계 기록. 새 파일만 작성. raw 민감 출력은 공개 JSON에 넣지 않음 |

부모 런처는 **Node/JVM 시작 전** 환경을 비우고 신뢰된 설치 도구 PATH와 OS 필수값만 전달해야 한다. `HOME/USERPROFILE=<R>/home`, `GRADLE_USER_HOME=<R>/gradle-home`, `ANDROID_USER_HOME=<R>/android-user`, `TEMP/TMP/java.io.tmpdir=<R>/temp`, `user.home=<R>/home`, npm cache/config와 필요시 LOCALAPPDATA/APPDATA/XDG cache도 `<R>` 내부에 고정한다. `NODE_OPTIONS/NODE_PATH`, 외부 Gradle init/user properties, EXPO/ORG_GRADLE 프로젝트 주입을 상속하지 않는다. npm user/global config는 새 빈 파일, Expo dotenv/telemetry 비활성. 공유 SDK/JDK는 기존 승인 설치본만 사용하고 SDK/JDK 자동 다운로드 금지.

**Metro 보정:** TASK-018의 `METRO_CACHE_ROOT` 환경변수 지정만으로 소비를 증명한 것은 아니다. 현재 설치된 `metro-config/src/defaults/index.js`와 `expo/node_modules/@expo/metro-config/build/ExpoMetroConfig.js`는 `os.tmpdir()/metro-cache`를 기본 cacheStore로 사용한다. 따라서 계획에는 `<R>/temp/metro-cache`를 기재했다. Expo/Metro의 실제 최종 config와 다른 cache는 다음 실행에서 확인하며 env 이름만으로 쓰기 격리 PASS 처리하지 않는다. 기존 Expo 설정 파일을 새로 만들거나 원본을 수정하지 않았다.

미래 공개 Gradle 입력은 plan의 `publicGradleProperties`와 단일 요청 task만 사용한다. `--no-daemon --no-problems-report --no-configuration-cache --max-workers=2 --console=plain`, ARM64, 명시 JDK17/21 경로 및 자동 설치 OFF를 검토 기준으로 한다. `--debug/--scan`, 혼합 task, unsignedPreview, Debug key override, 이전 root의 clean/dry-run 금지. 오프라인 캐시 가용성을 가정하지 않으며, 무료 공개 Gradle/Maven 취득은 **후속 지시에서 허용한 경우에만** 새 cache에서 한다. source/dependency 입력 1GiB·50,000 dependency files, candidate 10GiB 상한, 준비 전 여유18GiB/실행 중 최소8GiB를 넘으면 시작/계속하지 않는다. 이 TASK의 실측 용량 수치가 아니다.

## 승인 후 순서와 중단 조건 — 현재 실행 불가

1. **별도 지시와 구현 검토**: 다음 작업의 owner 승인에 정확한 source SHA, 새 `<R>`, 공개 복사/무료 의존성 취득 범위, 보존 목록, 최대1회 native 호출, 키/Firebase 읽기 범위가 포함돼야 한다. owner 동의만으로 현재 wrapper barrier를 지우지 않는다. staged-root 전용 launcher/사전 검사/비밀 수명·redaction/출력 관측의 최소 변경을 먼저 검토해야 한다. 이 launcher는 TASK-019에서 구현하지 않았다.
2. **비밀 전 단계**: clean SHA/source/flags 재확인 → 내부 증거 슬롯 확인 → 외부 모든 조상·leaf 충돌/링크/ACL/동시 claim 검사 → 새 root 원자 확보 → 공개 source/deps 검증 복사 → clone 내부 표준 resolver·SDK/JDK read-only 경계·cache/output 경계 검사. 새 shell/Node/Gradle 설정 주입·path escape·입력 drift·디스크 한도 초과면 **비밀 접근 전에 STOP**. 전체 Windows write 감시/통제 도구와 감시 범위가 정해지지 않으면 실행 보류; 선택 파일 해시만으로 전체 격리를 주장하지 않는다.
3. **별도 허가된 비밀 입력**: 앞 단계와 승인 조건 충족 후에만 owner가 지정한 upload PKCS12/DPAPI 및 Firebase client file을 읽는다. 경로를 추정하거나 다른 키 검색 금지. private 원본을 clone/Git에 복사하지 않는다. source의 공개 alias/type/fingerprint 및 Firebase validator 그대로 사용. 로그/JSON/명령행에 password나 실제 private 경로를 출력하지 않는다. 서명은 승인된 자식 프로세스 전용 환경, Firebase 경로는 명령행 대신 자식의 `ORG_GRADLE_PROJECT_veroryFirebaseConfigFile`로 전달하는 구현을 검토한다. loader나 부모 환경은 상속하지 않고 종료 시 비밀 환경/BSTR/secure object를 정리한다. 이 구간은 현재 NOT_IMPLEMENTED/NOT_VERIFIED다.
4. **한 번의 Release 호출**: 검토된 launcher로 새 root의 `:app:bundleInternalPlayRelease`만 실행. Settings가 graph/signing보다 먼저 쓸 수 있으므로 감시는 프로세스 시작 전부터 작동해야 한다. graph에서 혼합 release/devLocal/Debug·외부 path가 관찰되거나 기존 guard/서명/Firebase가 거부하면 **BLOCKED**, 오류/민감값 없는 task·exit·쓰기 근거만 보존. debug 예외 확장, fake 입력, unsignedPreview, 별도 VerifyConfig, 자동 재시도는 금지. 사전 승인된 1회 범위를 넘어선 진단은 새 지시 필요.
5. **산출물 확인**: 실제 AAB SHA/bytes, AAB binary manifest package/name/code/non-debuggable, ARM64 `.so`, Hermes magic와 bundle/source mapping, 업로드 인증서 SHA256/유효 JAR 서명을 대조. 공개 upload policy fingerprint와 일치해야 하며 DKSoft app-signing certificate와 혼동하지 않음. source/deps/보호 입력 전후와 쓰기 관측 범위를 함께 기록. 실패 산출물은 배포 후보로 승격하지 않는다. 성공해도 **업로드/설치/결제/운영 호출 없이 REVIEW에서 종료**.

현재 wrapper의 legacy 코드는 canonical Gradle root, 공유 사용자 Gradle home, 고정 log/identity overwrite를 사용한다. **차단문 제거만으로 이 계약을 만족하지 못한다.** 실제 launcher·원자 claim·release write 관측이 없다는 것이 정확한 남은 기술 blocker다. 이 한계를 새 보안 프레임워크나 합성 테스트 수로 덮지 않는다.

## 결정표와 다음 단 하나의 실행 제안

| Gate | 현재 판정 / 담당 | 다음 허용 단위의 조건 |
| --- | --- | --- |
| 실제 Debug 패키징 근거 재사용 | **PASS(과거 제한 증거)** / ChatGPT 검토·Codex 기록 | source/입력 방법 참고만. Debug 서명·기능 OFF·ARM64/Hermes smoke를 release 결과로 승격 금지 |
| Release native 격리 | **NOT_VERIFIED**, 실행 경로 **BLOCKED** / Codex 구현·ChatGPT 검토 | 새 root 예약/복제/해석/감시 launcher 검토 후 한 번의 실제 Release 관측. mixed graph 발생 시 STOP |
| 업로드 키/DPAPI/Firebase 사용 | **BLOCKED(별도 승인 없음)** / owner 승인·Codex 한정 실행 | 정확한 입력 범위와 읽기 시점 승인, 비밀 전 단계 통과, 기존 암호 검증/child-only 수명 유지 |
| 최신 versionCode88·트랙/상품·정책/법률 P0 | **NOT_VERIFIED** / Play owner·제품/법률 담당 | Console 확인과 승인 범위를 별도 기록. 10/31 최고87 관찰은 현재88 가용성을 보장하지 않음. 개인정보 시행일·기존 Alpha87 고지·미성년 결제·유료 탈퇴/보존 미완료. SideClock 경고는 해당 없음 |
| signed AAB 이후 실기기/구매/RTDN/Render | **BLOCKED(산출물·별도 승인 없음)** / owner·검증 담당 | 서명 AAB 검증 후 각각 별도 지시. 실구매/환불/AI/RTDN, Render 신규 코드/Linux24.22.1/전체 writer fence/독립 백업·동일키/외부 구매·삭제 watermark 검증 필요 |

**다음 단 하나의 실행 제안**은 위 선행 구현·검토·owner gates를 충족한 뒤 **새 고유 root에서 최대1회 `bundleInternalPlayRelease` 로컬 리허설과 산출물 검사까지**다. Play 업로드·기기 설치·서버·거래는 포함하지 않는다. 이것은 구체적인 후속 승인 단위 제안이며 현재 허가는 아니다. 이번 작업은 REVIEW 제출 후 중단하고 다음 TASK를 발행/시작하지 않는다.
