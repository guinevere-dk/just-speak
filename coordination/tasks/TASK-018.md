# TASK-018 — bundleDebug taskGraph 충돌 원인 확인·최소 보호 조건 수정 후 실제 디버그 AAB 빌드

- 작성: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (Debug AAB smoke 한정)**
- **Codex 권장 모델: GPT-6.1 Sol / High**. 짧은 Windows Gradle 디버그 빌드·정밀 회귀 과제. Play 서명·계정/고위험 운영 권한이 추가되면 자동 진행하지 않는다.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: [TASK-017 제한적 PASS](TASK-017.md) 검토 커밋 `df2ea36f0cf4250a458fc8c6a76825afea6f7bce` (이후 CURRENT 갱신은 정상).
- **실제 Play AAB 서명/업로드 금지**: `SIGNED_PLAY_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`. `scripts/buildAndroidPlayBundle.ps1` Build/VerifyConfig의 무조건 차단, private Play/DKSoft/DPAPI/Firebase input 제한 유지.

## 현재 사실, 이번 성공 조건

TASK-017에서 **실제** `:app:assembleDevLocal`이 Gradle9.3.1·Android36·ARM64로 성공했다. APK는 `C:\opbuild\myopic-297568d6\android\app\build\outputs\apk\devLocal\app-devLocal.apk`, 56,415,059 bytes, SHA256 `c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`. `com.justspeak.app.dev` / `1.1.9.local-dev(88)`, disposable debug signing PASS; JS `index.android.bundle` 없는 **Metro 의존 개발판**이고 auth/AI/billing OFF다. 앱/기기 구동 검증이 아니다.

이어 **`:app:bundleDebug` 1회가 `LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK`로 exit1**, AAB 미생성. `android/app/local-fast-development.gradle:23-35`는 *전체 task graph*의 아무 `devLocal` 작업과 아무 `bundle/release` 작업이 공존하면 막는다. 정확히 왜 `bundleDebug` 하나만으로 해당 graph가 구성되는지는 아직 **증명되지 않았다**. 이 원인을 확인하기 전 기존 보안 조건을 지우거나 줄이면 안 된다.

**목표**: `bundleDebug`를 debug AAB로 패키징할 수 있는지 실제 taskGraph 원인부터 확인. 변경 없이 가능하면 기존 정책을 유지하고 증거만 제출한다. 진짜 **cross-variant false-positive**가 입증된 경우에 한해 **원본 `local-fast-development.gradle`의 최소 변경**과 부정 회귀 테스트를 거친 다음 **새 짧은 빌드 복사본**에서 `:app:bundleDebug` **한 번** 실행해 JS/Hermes가 들어간 실제 AAB를 검증. 실제 mixed variant/민감 flag/Play release 요구라면 그대로 **BLOCKED**하여 원인만 인계한다.

이번에도 **Play용 signed `internalPlayRelease` AAB는 만들지 않는다.** debug AAB 성공은 이 다음 Play 릴리스 후보 준비의 *JS/native packaging smoke*일 뿐이다.

## 1. 사전 검증/변경 보호

- `AGENTS.md` 및 `docs/WORKSPACE.md`의 2026-11-01 디스크·원본/캐시 보존 정책, `PROTOCOL.md`, `CURRENT.md`, TASK-012/017 결과·VALIDATION, `android/app/{local-fast-development,internal-play-canary,play-upload-signing,dksoft-signing,firebase-client-config}.gradle`, `android/app/build.gradle`, RN/Expo 공개 Gradle code 확인. Git fetch/ff-only 및 workspace:check, 원본 HEAD/dirty 상태 보호. `TASK-017`에서 보고한 **실제 APK와 해당 임시 복사본·실행 로그는 보존**한다. 실 키/DPAPI/Firebase/Google 개인 계정/기기·음성/DB·기존 QA/AAB/타 앱 캐시 접근 금지.
- `C:\opbuild\myopic-297568d6`는 **이전 build 결과 증거**다. 파괴적 Gradle clean/빌드 재실행, 산출물 덮어쓰기·삭제 금지. 필요한 경우 산출물 SHA/크기/mtime 전후를 대조한 **비파괴 진단용**으로만 사용하고, 새로운 빌드용 source로 승격하지 않는다. 원본 git/기존 output을 정리하지 않음.
- TASK-017의 public dependency copy(28,968 파일/489,671,210 bytes)와 공개 Maven publication 입력 보완, JDK21 runtime/17 toolchain, Gradle9.3.1 설치/캐시 상황을 재사용 가능하다는 기록으로만 참조. 구 복사본을 새 source HEAD와 섞지 않는다.

## 2. 먼저 진단 — 왜 순수 bundleDebug graph에 devLocal이 있는지

1. 기존 `local-fast-development.gradle:23-35` 정책과 실제 `:app:bundleDebug`의 **requested task names**, `graph.allTasks`의 `:app:` DevLocal 관련 작업 목록, 실제 다른 `bundle/release` task 목록, **그들이 포함된 최소 dependency chain**을 확보. 옵션 A: 새로 만든 **좁은 합성 Gradle fixture**로 task graph false-positive를 재현. 옵션 B: 이전 `TASK-017` 임시 복사본에서 **read-only/비파괴 task graph introspection**(진단용 초기화 스크립트/Gradle `--dry-run`, 파일/캐시/output before-after 증거, 기존 APK 변경 없는지 검증). 검사가 기존 산출물/키 접근이나 실제 APK 재생성·정리·대용량 추가 cache 쓰기를 요구하면 거부하고 정적 경로로 한정.
2. Gradle 전체 graph에 DevLocal 작업이 보이는 것과 **실제로 DevLocal APK/bundle을 함께 요청 또는 실행**하는 것은 다르다. 두 가지를 혼동하지 말 것. 어떤 Gradle task 이름/edge가 이 상황을 만드는지 **비민감 이름**으로 보고하되 원본 사용자 환경/프로필/경로·로그와 자격을 Git에 넣지 않는다.
3. **실제 혼합 변형** `:app:assembleDevLocal :app:bundleDebug`, `:app:bundleDevLocal`, `:app:bundleInternalPlayRelease`, 어떤 `release`/Play package와 DevLocal을 함께 선택, default-off auth/AI/billing/transfer flag 활성화, `veroryFirebaseConfigFile` 전달 등은 **계속 거부**해야 한다. `bundleDebug`의 진짜 graph 원인 검증 전 `contains('bundle')` 전체를 삭제하거나 signing/Firebase 조건을 약화하지 말 것.
4. graph 진단으로 `bundleDebug`이 순수 debug 요청인데 공유 구성·코드생성 task만 `devLocal` 이름을 포함시키는 것임이 확인되면, `android/app/local-fast-development.gradle` **한 곳**에서만 `requested task`와 `packaging/lifecycle`의 의미를 분리하여, 정상 `bundleDebug`만 안전하게 통과시키는 소규모 수정 허용. 가능하면 Gradle TestKit/정적 synthetic fixture + 기존 `tests/accounts/localDevelopment.test.ts`와 정책 검사를 보강. **조건부 수정**, 코드가 과도해지면 STOP.
5. mixed variant/unsigned Play preview·debug flags/Google auth/상품 변경을 정상으로 오인하지 않는 부정 테스트를 먼저 추가하고, source diff가 `local-fast-development.gradle`와 집중 테스트에 국한되는지 확인. 기존 `bundleDevLocal` 및 signed Play 보호는 유지. 예상 결함을 확증하지 못하면 무조건 정책 수정하지 말 것.

## 3. 조건을 통과할 때만 새 임시 빌드 복사본에서 실제 AAB

- **원본 소스의 진단+수정 커밋을 먼저 Git에 반영**한 뒤, 새 고정 HEAD에서 **`C:\opbuild\myopic-<새 source SHA 8자리>`**라는 *한 개의 새 빈* 임시 경로만 사용. 해당 폴더가 이미 있거나 링크/비정상 경로이면 중단; 이전 TASK-017 임시 root·user 원본 파일·Gradle cache/out을 삭제/덮어쓰기 금지. source/Gradle policy·Gemini/GPT 모델 등 앱 상품 코드 변경 금지.
- TASK-017의 검증된 방법으로 **Git 추적 공개 앱 source 및 필요한 공개 node_modules**만 물리 복사(공개 `expo.modules.sqlite` Maven publication, signing-policy JSON 포함; private .env/key/DPAPI/google-services, Git/개인 DB·녹음·보존된 APK/AAB/과거 후보 제외). Node/Expo/Gradle standard resolver, 원본 소스 출처 SHA·선택 파일의 hash/mtime 보존 및 복사 후 package/version/ABI 검증. 공개 dependency mismatch/누락/불확실한 링크 시 BLOCKED; 무검증 전체 node_modules/다른 cache 복사·그대로 공유하는 junction 금지.
- Gradle 분포9.3.1, JDK21/17, 기존 SDK36/NDK27.1, `GRADLE_USER_HOME`, TEMP/TMP, USERPROFILE, ANDROID_USER_HOME, Metro/NPM cache를 새 root 안에 두며 예전 TASK017의 **10GiB candidate/8GiB free** 한도. 공용 Gradle cache/SDK/다른 프로젝트 정리·삭제/재설치 금지. 부족한 **무료 공개 Gradle/Maven dependencies만** 제한적 재취득 가능; SDK/npm install·EAS/유료 서비스·민감 credential 접근 금지.
- `:app:bundleDebug` 1회, `--no-daemon --no-configuration-cache --max-workers=2 --console=plain`, `arm64-v8a` 지정. Play `internalPlayRelease` 및 `bundleDevLocal`, 기존 `buildAndroidPlayBundle.ps1` Build/VerifyConfig **실행 금지**. unsignedPreview나 Play/Billing flag로 debug bundle을 우회하지 말 것. Debug keystore는 신규 root 내부에서만 disposable로 생성 가능.
- AAB가 실제로 생성됐다면 경로/bytes/SHA256, source HEAD/variant, Android merged manifest 및 AAB *binary contents*로 확인 가능한 applicationId `com.justspeak.app`, versionCode88/name1.1.9, debuggable·signing debug 여부, ARM64 native `base/lib/arm64-v8a`, `base/assets/index.android.bundle` 포함 및 Hermes bytecode 실재 여부를 구분. tools 부재로 검증하지 못한 항목은 `NOT_VERIFIED`; 실제 Play upload signature라고 하지 말 것. debug AAB에서 `base/assets/index.android.bundle` 부재는 `JS_BUNDLE_NOT_VERIFIED`로 실패 인계.
- **빌드가 실패하면** 첫 실제 Gradle error code/공개 task 이름·단일 재시도 사유, app code vs environment vs policy conflict, 원본 및 지난 APK 보존 증거를 보고. 추가 무관한 synthetic tests 수백 개/통제되지 않은 재시도 금지. `bundleDebug` 실패 후 signed Play 변형으로 자동 전환 금지.

## 4. 검증·산출물·인계
- `coordination/reports/TASK-018-GRAPH-DIAGNOSIS.md`: 요청 task/전체 graph 중 devLocal 관련 task·edge/원인, 의도한 mixed 보호와 false-positive 구별; source policy를 수정했다면 정확한 diff와 부정 회귀. 진단이 막혔으면 `BLOCKED_NO_SAFE_GRAPH_PROOF`.
- `coordination/reports/TASK-018-RESULT.md`: 구현 commit SHA, Gradle policy 변경 여부와 근거, `DEBUG_AAB_SMOKE_PASS` 또는 `DEBUG_AAB_BLOCKED`, 실행 task·성공/실패, 실제 AAB ZIP/manifest/JS/Hermes/ABI/서명 근거, 파일 크기·sha256와 로컬 경로, 원본/기존 TASK017 APK SHA 불변. 실제 기기·Play 서명/구매/AI/운영 미실행. **매일 오픽의 Play용 signed AAB와 동일하다고 주장 금지.**
- `coordination/reports/TASK-018-VALIDATION.json`: 실제 Gradle diagnostic/build command, exitCode, task graph 비민감 summary, 원본/기존 APK before-after, artifact 검증 도구/해시·비민감 로그 SHA256, disk/storage 등. raw build log와 APK/AAB는 local 새 root에서 보존하고 GitHub repository에 push하지 말 것.
- 최소 `npm run workspace:check`/TypeScript, Gradle 정책 기존 테스트와 신규 **Focused** negative test, `git diff --check`. 그래프 진단이 없는 상태에서 코드를 먼저 변경하지 말 것. Previous TASK017 `LOCAL_NATIVE_SMOKE_PASS`는 유지, 실제 debug AAB 실패도 실패로 기록.
- Codex는 구현·테스트 커밋(필요 시) → REPORT/CURRENT **REVIEW** 별도 커밋/일반 push와 원격 SHA 확인. **최종 PASS/REWORK·TASK019 발행은 ChatGPT만 결정**.

## 강제 제외
원본 개발 코드의 Android policy 임의 삭제/서명 bypass, 실제 Play/DKSoft upload keystore·DPAPI·Firebase 외부 config·기기/고객 데이터·개인 녹음/DB/유료 AI/RTDN/실구매·환불/운영 Render/Play 설정 접근·변경, `internalPlayRelease` signed AAB 생성·업로드/게시, 기존 TASK017 APK/임시 폴더/공용 Gradle cache/SDK 삭제/덮어쓰기, 프로젝트 간 cache/outputs 공유, SDK/npm install·EAS/유료 빌드, Git reset --hard/clean/force push 금지.

매일 오픽 법률/고지·기존 Alpha87/미성년·유료 계정 삭제·보존/환불, 실제 Firebase/Play signing·ARM64 internalPlayRelease/버전88 현재 현황, 실거래·RTDN·AI, Render 새 코드 배포/전역 writer fence·백업/동일 키/외부 구매·삭제 watermark 등의 P0는 지속. SideClock 수익 지급 알림은 사용자가 별도 처리하며 이번 TASK와 무관.

## ChatGPT 최종 검토 — 2026-11-01 (Asia/Seoul)

- **판정: PASS — TASK-018의 DEBUG_AAB_SMOKE_PASS 범위에 한정.** 구현 `e091cb37019d3e8c5d5eed670aff44e1c74cbd28`, 결과/검증/CURRENT 제출 `4bb52e6aae759b3c31aad8360a335a1460013ae5`, 원격 HEAD 확인 후 코드 diff·TASK-018 지시·RESULT·VALIDATION·GRAPH-DIAGNOSIS 대조.
- 순수 `:app:bundleDebug` graph의 DevLocal은 공유 `:app:preDevLocalBuild` 한 개였으며 실제 DevLocal compile/package/assemble는 없었음. `android/app/local-fast-development.gradle` 단일 파일의 좁은 예외는 정확한 단일 bundleDebug+공유 prebuild 조건에서만 작동하며 mixed/Play/release/민감 flags/Firebase 차단 유지. Groovy production closure 36개 합성 조건과 최종 Jest 4파일 22 PASS, TypeScript/workspace PASS 기록. **36개는 Jest 1개에 포함된 조건이므로 합산하지 않음.**
- **실제 Debug AAB**: `C:\opbuild\myopic-e091cb37`의 고정 source에서 `:app:bundleDebug` exit0, 28,239,394 bytes, SHA256 `39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`; `com.justspeak.app` 1.1.9(88), debuggable=true, ARM64 native 17개, Hermes JS bytecode, disposable debug 인증서. ChatGPT는 Windows 로컬 AAB의 원본 byte를 직접 가져와 재검사하지 않았으며 Codex의 실제 도구/로그/해시 증거 및 Git diff를 감사함.
- 첫 빌드 명령의 `--offline` 환경 인자 실패와 단 한 번의 환경 정정 재시도는 공개됨. 이전 TASK-017 APK·raw log hash는 보존됐으나 초기 `--dry-run`이 이전 후보 `problems-report.html`을 갱신했고 전체 cache/HTML 사전 hash는 없음. **이전 후보 전체 불변 주장 금지**; 추가 빌드는 새 root에서 수행함.
- **이 PASS는 Play용 signed `internalPlayRelease` AAB, 최신 Console versionCode 가용성, Firebase/업로드키, 실기기·계정·AI·결제/RTDN/서버/운영/법률 검증이 아니다.** `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`, `NO_GO_SIGNING_WRAPPER` 및 `buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 유지. SideClock 지급 관련 경고는 사용자가 별도 처리한다고 확인한 사항으로 매일 오픽 기술 P0에 재삽입하지 않음.
- 후속은 **TASK-019 — Play internalPlayRelease 격리 실행 준비와 서명 전 NO-GO 검증**을 별도 READY로 발행. 실키/Firebase 접근·실서명·Play 업로드는 명시적 별도 승인 전 금지.
