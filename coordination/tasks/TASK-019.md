# TASK-019 — Play internalPlayRelease 격리 실행 준비와 서명 전 NO-GO 검증

- 작성자: ChatGPT / 2026-11-01 (Asia/Seoul)
- 상태: **READY**
- 권장 모델: **GPT-6 Astra / High** (보안 민감한 릴리스 경로·PowerShell/Gradle 실행 계약 검토). 모델 필수는 아니지만 다른 모델로 수행했다면 보고.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 기준 구현: TASK-018 `e091cb37019d3e8c5d5eed670aff44e1c74cbd28`; 보고 HEAD `4bb52e6aae759b3c31aad8360a335a1460013ae5`. 이후 ChatGPT가 기록하는 TASK-018 PASS/TASK-019 READY 커밋으로 ff-only 동기화.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**. 이번 TASK는 릴리스 **실행 경로 준비**이며 실제 서명·앱 배포 승인이 아니다.

## 배경 — 이번에는 실제 출시 간격을 줄일 것

TASK-017은 일회용 짧은 root의 `:app:assembleDevLocal` APK를, TASK-018은 **별개의 짧은 root**에서 `:app:bundleDebug` AAB (28,239,394 bytes, SHA256 `39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`)를 실제 생성했다. Debug AAB에는 `com.justspeak.app` / 1.1.9(88), ARM64, Hermes JS, **디버그 서명**이 포함되며, 실제 기기·계정·AI·구매나 Play 배포를 검증한 적은 없다. TASK-018의 원본 Gradle 보호 수정은 좁은 Debug 예외만이며 Play release 보호는 그대로다.

현재 `scripts/buildAndroidPlayBundle.ps1`는 `Build`와 `VerifyConfig`를 무조건 `NO_GO_SIGNING_WRAPPER`로 중단한다. TASK-012 당시 이유는 canonical output 및 RN autolinking/codegen/CMake/cache의 교차 쓰기 위험이었다. Debug 성공이 Release의 동일 경계·서명·Firebase 의존성까지 자동 입증하는 것은 아니다. 같은 위험을 장문의 추상 설계로 되풀이하거나 테스트 수만 늘리는 것도 이번 목표가 아니다.

**이번 목표:** 검증된 짧은 독립 빌드 전략을 `internalPlayRelease`용으로 옮기기 위해 필요한 **최소 소스 변경 및 실행 전 계약**을 완성한다. 실제 사용자 PC의 release 빌드 실행을 허가받는 다음 작업에서, 무엇을 어떤 경로에 쓰고 어떤 조건에서만 키/Firebase를 읽으며 어디서 중단해야 하는지 모호하지 않게 한다. 기술적으로 불확실하면 좁은 `BLOCKED_RELEASE_PATH`와 정확한 잔여 항목을 제출한다.

## A. 시작 조건 및 범위

1. `AGENTS.md`, `docs/WORKSPACE.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-012·015~018과 관련 RESULT/VALIDATION을 읽고, `npm run workspace:check`, Git status/remote fetch/ff-only를 수행. 미커밋/충돌/브랜치 불일치 시 중단. TASK-018의 AAB 및 TASK-017 APK·raw 로그·임시 root·원본 소스/캐시를 보존한다.
2. 소스에서 `scripts/buildAndroidPlayBundle.ps1`, `scripts/androidPlayPreflight.cjs`, `android/app/{build,play-upload-signing,internal-play-canary,firebase-client-config,local-fast-development}.gradle`, `android/settings.gradle`, app.json/appVersion, 공개 서명 정책, signing/Preflight 테스트를 필요한 범위만 살핀다. **실제 private 경로의 존재·내용·파일해시·계정 자격·DPAPI/Firebase/Google/Play 상태는 조회 금지**.
3. 대상 **하나**: `com.justspeak.app`, 1.1.9(88), `internalPlayRelease`, ARM64, `InternalPlayCanary + TransferWorkspace + AccountVerificationClient + AccountAiVerification + AccountBilling`. versionCode88의 최신 Play Console 가용성과 결제 계정 상태는 이번 로컬 작업에서 확인했다고 주장하지 않는다. SideClock 지급 관련 경고를 매일 오픽 기술 P0로 재격상하지 말 것.

## B. 실제 릴리스 빌드를 위한 최소 준비

1. TASK-018에서 실제 성공한 `bundleDebug`의 source·dependency staging, Gradle user home, TEMP/TMP, Android user home, Metro/NPM cache, settings/autolinking/native CMake 및 산출물 경로를 재사용 가능한 **방법**으로 분류한다. 기존 `C:\opbuild\myopic-e091cb37` 자체를 release source로 재사용·수정하지 않는다. `internalPlayRelease`에 추가되는 auth/AI/billing/Firebase/signing 설정·output을 **파일/Gradle task 이름 수준에서** 비교하고 Debug 증거의 적용 범위를 분명히 한다.
2. 기존 `androidPlayPreflight.cjs` 및 wrapper의 선행 차단 기능을 **중복하지 말고** 활용하라. 필요하면 `scripts/`에 작고 **기본 비실행·비밀 비접근**인 release-candidate plan/preflight 함수를 추가하거나 기존 Preflight를 최소 확장한다. 고정 source SHA, 대상 variant·flags·ABI·버전 일치, 신규 고유 짧은 빌드 root, 복사 대상이 되는 공개 자산/의존성, 독립 캐시/Gradle outputs, 최종 release AAB·identity/log 예상 경로를 하나의 redacted JSON 계약으로 연결한다. 유료 서비스, 새 패키지 설치, 외부 실행기 설치 불가.
3. 생성되는 계획은 **실제 실행 명령을 자동 호출하지 않으며**, 릴리스용 키/Firebase의 경로나 비밀번호를 요구·출력하지 않아야 한다. 외부 short root의 존재, 전체 경로·hardlink 안전, Android release native task의 실제 write 격리는 계획만으로 증명할 수 없다. 미실측은 `NOT_VERIFIED`로 표기하고 `READY_FOR_SIGNED_BUILD` 같은 과장된 성공 상태를 금지한다. `PLAN_READY_PENDING_OWNER_APPROVAL` 또는 `BLOCKED_RELEASE_PATH`만 허용.
4. 기존 signed wrapper의 **`Build`/`VerifyConfig` 무조건 차단 유지**, 실제 Gradle `bundleInternalPlayRelease` 금지. `unsignedPreview`, fake keystore/Firebase/OAuth, Debug signing으로 Release 성과를 위장하거나 release guard를 느슨하게 하면 실패. 리팩터링이 많아지면 새 코드 작업을 중단하고 blocker 보고.
5. 기존 TASK-012의 Preflight가 이미 만족시키는 조건을 다시 구현하지 않는다. 결과가 문서 중심이더라도 최종 내용은 다음 승인 단계의 **실제 입력·순서·격리 경계·중단 조건**을 재사용할 수 있어야 한다. 무관한 보안 프레임워크나 수백 개 합성 테스트 추가 금지.

## C. 집중 검증 및 GO/STOP 경계

- 합성 파일·경로는 저장소 안의 명시적 새 임시 fixture에서만 사용하고, 기존 사용자 AAB/APK/Gradle 캐시·외부 빌드 root는 건드리지 않는다. 고정 source/flags/package/version drift, 혼합 Debug/devLocal/unsignedPreview, 기존 root 충돌, 금지된 비밀 입력 인자, 상대경로/링크 등 **계획 생성 단계에서 검증 가능한** 부정 조건을 focused test로 검사. 실제 OS/외부 경로 검증이 필요한 항목은 테스트했다고 주장하지 않는다.
- **`Build`/`VerifyConfig` 차단 상태를 source 또는 안전한 mock/AST로 검증**하고 서명키/DPAPI/Firebase 파일 접근·native Gradle task·Play/Render/AI/구매 호출이 0임을 입증. 기존 TASK-018 Debug graph guard 및 계정/과금 기본 OFF 보호 회귀를 필요한 만큼 실행.
- `npm run workspace:check`, `npx --no-install tsc --noEmit`, 변경한 Node/PowerShell syntax 및 관련 Jest, `git diff --check` 실행. 도구·환경 부재로 실행하지 못한 것은 SKIP/NOT_VERIFIED로 분리.
- 결정표: (1) 재사용 가능한 실제 Debug 근거, (2) 아직 실증이 필요한 Release native 격리, (3) 실제 업로드 서명/Firebase 입력 사용 승인, (4) 최신 Play versionCode·트랙/상품 상태와 정책·법률 P0 owner 확인, (5) signed AAB 빌드 후 실기기/구매/RTDN/Render 검증. 각 항목마다 `PASS`/`NOT_VERIFIED`/`BLOCKED`, 담당자 및 **다음 한 번의 허가된 실행** 조건을 명시하라.

## 결과물 및 인계

1. `coordination/reports/TASK-019-RELEASE-EXECUTION-CONTRACT.md`: 소스상 실제 Release task, 후보의 source/stage/cache/output 경계, 향후 순서와 fail-closed 조건, Debug에서 상속되지 않는 사실, 최소 실제 실행 승인 범위를 구체적으로 기록. **절차만으로 signed AAB가 준비됐다고 하지 말 것**.
2. `coordination/reports/TASK-019-RESULT.md`: 실제 코드 변경/없음, 테스트 명령·개수·결과, release 기술 결론, 정확히 무엇이 OWNER_APPROVAL 또는 BLOCKED인지, 다음 단 하나의 실행 제안. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`.
3. 필요 시 redacted plan JSON 및 집중 테스트. 기존 `coordination/reports/TASK-012-*`와 중복되는 문서·거대한 신규 도구 생성은 피한다.
4. `coordination/PROTOCOL.md`대로 구현/계약 커밋 후 RESULT/CURRENT **REVIEW** 별도 커밋, 일반 push 및 원격 전체 SHA 확인. Codex 자체 PASS·TASK-020 생성 금지.

## 강제 제외

실제 외부 short root 생성·새 공개 파일 대량 복사·AAB 빌드·서명·키/Firebase/DPAPI 접근·`Build`/`VerifyConfig` 차단 해제·Play 업로드/게시/테스터·상품 설정 수정·Render 배포·Google 계정/결제/RTDN/AI E2E·운영 DB/녹음·서명 파일/백업/기존 candidate 삭제·Gradle clean·신규 SDK/npm/EAS 설치, force push/reset/clean 금지. 사용자가 별도로 승인하지 않은 민감 동작을 `TASK-019 READY`에 포함시키지 않는다.

## ChatGPT 검토

미검토. **실제 release unsigned/signed 성과를 주장하거나 디버그 smoke를 Play GO로 승격하는 경우 REWORK**. 수행 증거와 다음 승인 단위를 ChatGPT가 판정한다.
