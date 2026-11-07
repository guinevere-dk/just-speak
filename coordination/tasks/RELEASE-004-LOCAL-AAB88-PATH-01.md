# RELEASE-004-LOCAL-AAB88-PATH-01 — QA용 AAB88 로컬 실행 경로 복구

- 작성: ChatGPT / 2026-11-07 KST
- 상태: **READY**
- 권장 모델: **GPT-6.1 Sol / High** (필수 아님. 실제 모델·추론 수준은 확인 가능한 범위만 보고)
- 저장소/작업 브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 시작 기준: HG06 보고 HEAD **`cd8dea821ff7c796c43c07eea335d183fa67d0bc`**에 이번 지시/검토 문서가 추가된 새 READY HEAD. `CURRENT.md` 기준 ff-only 동기화.
- 사용자 목표: **출시 전에 가장 먼저 AAB 빌드 병목을 푼다.** HG 진단 연속 TASK가 아니다.

## 목표와 성공 기준

`TASK-018`은 `:app:bundleDebug`로 v88 Hermes/ARM64 Debug AAB를 **실제로** 만들었다. 그러나 Play QA용 `:app:bundleInternalPlayRelease`는 여전히 `scripts/buildAndroidPlayBundle.ps1` 초입의 무조건 `NO_GO_SIGNING_WRAPPER`, 불확실한 release graph/쓰기 경계 및 Firebase/공개 의존성 결속에 가로막혀 있다. `HG06`의 345 PASS는 이 경로를 열어주지 않는다.

**이번 TASK의 산출물은 실행 가능한 후보 로컬 launch 경계와 실제 filesystem fixture 시험, 그리고 서명 AAB 1회 진입에 남은 정확한 STOP 조건이다.** `TASK-019`처럼 또 하나의 계획 JSON만 만들어 제출하거나 `HG07`/세 번째 CI로 옆길을 돌면 미완료다. 실제 서명 빌드를 임의 시도하는 것도 실패다. 이 작업의 PASS는 **기술적 진입 경로의 안전한 후보 구현**에 한정되며 `AAB_READY`를 true로 바꾸지 않는다.

## 고정 입력 및 사전 점검

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, RELEASE-004 승인서/RESULT, TASK-018 RESULT/VALIDATION, TASK-019 계약/RESULT, TASK-025 RESULT, HG06 검토를 읽는다. `npm run workspace:check`, clean/status/fetch/ff-only. 사용자 미커밋·미추적 항목과 기존 APK/AAB·캐시·증거는 모두 보존한다.
2. 고정 앱 source: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`, `com.justspeak.app`, **1.1.9(88)**. 기존 runner: `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`. 서버 후보: `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` (이 작업에서 무관·불변).
3. 대상 변형은 **`internalPlayRelease` + `arm64-v8a` + InternalPlayCanary/TransferWorkspace/AccountVerificationClient/AccountAiVerification/AccountBilling** 하나다. Debug 증거를 Release 결과로 승격하지 않는다. `internalPlayRelease --dry-run`도 서명키를 읽을 수 있으므로 키 없는 시험으로 사용 금지.
4. 서명 경로는 Play upload cert **`E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`** / Play app signing cert **`CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`**의 구분을 유지한다. 이전 P12 nonce 서명·Play Console 지문 PASS는 재사용하고 **키를 다시 읽거나 서명하지 않는다**.

## 구현 — 계획 문서가 아닌 로컬 후보 실행 경계

1. 먼저 기존 `buildAndroidPlayBundle.ps1`의 `Build/VerifyConfig` 무조건 차단과 TASK-012 위험 사유, TASK-018의 실제 성공 명령/환경, TASK-019의 독립 root·output inventory, TASK-025의 공개 manifest, 별도 `aab88_public` 검사기의 **실제 연결 여부**를 비교한다. 남은 장애를 `가드 정책 / 실측 부재 / 실제 코드 결함 / 환경 결손`으로 분류한다. 없는 그래프나 공개 provenance를 통과로 간주하지 않는다.
2. 기존 보호 wrapper와 고정 release 브랜치를 수정·완화하지 않고, **새 candidate-only 파일**(예: `scripts/androidPlayLocalAab88/` 내 helper/PowerShell)에서 하나의 `validate → stage-fixture → child-observe → verify` 로컬 실행 경계를 구현한다. TASK-019의 `androidPlayPreflight`/`androidPlayReleasePlan`을 재사용하고 계약을 중복 구현하지 않는다. 기존 공개 필수 파일·의존성은 lock/version/hash에 결속하며 RN의 공개 `src/private` 내부 경로와 사용자 자격/비밀 경로를 구분한다.
3. 실제 디스크 실측이 가능한 **작은 공개 합성 fixture만** 신규 안전한 임시 디렉터리에 물리 복제하여 원자 claim·중복 claim 거부·실경로/조상 link·junction/reparse·hardlink·파일 동일성·사전/사후 SHA·부분 실패 보존을 검증한다. 분리된 자식 stub 프로세스의 작업 디렉터리·HOME/GRADLE_USER_HOME/TEMP/TMP/Android/npm/Metro 경로가 후보 내에만 놓이는지 확인한다. OS 전체 쓰기/네트워크 차단을 입증하지 못하면 `NOT_PROVEN`으로 남긴다. 키/설정과 무관한 공개 fixture 이외의 일반 사용자 위치를 탐색하지 않는다.
4. 실제 공개 dependency 전체 staging/Gradle 실행을 **코드만으로 성공 선언하지 않는다.** 기존 TASK-018의 성공 증거가 있는 입력과 app88/source/Release의 추가 요구를 **구체 파일·도구·선행조건**으로 한 화면에 비교한다. 불가피한 미검증 1~3개를 최종 GO/STOP 표에 남기되, 전체 `node_modules` 반복 재스캔이나 BOM 정적 edge 증식을 금지한다.
5. 기본 실행은 비밀 없는 `inspect`/`fixture`만 가능하도록 잠근다. 향후 실제 `Build`는 **별도 검토된 runner 및 모든 선행조건 충족** 없이는 명시적으로 `NO_GO`를 반환해야 한다. 단순 `NO_GO_SIGNING_WRAPPER` 주석 제거·환경변수 우회·임의 공개 의존성 다운로드로 release 보호를 해제하지 않는다. 새 launcher가 한 번의 실제 빌드를 해낼 준비가 되었는지 반드시 **구체적 판단과 반증**을 적는다.

## 절대 금지 / 승인 소진

- **이번 TASK에서는 CI·Gradle 호출 0, 실제 전체 공개 source/deps 외부 복사 0, Firebase/DPAPI/P12/key/암호/실기기 접근 0, QA APK/AAB 빌드·서명 0, 다운로드/설치 0.** 기존 외부 후보/캐시·서명 artifact·AVD·DB·녹음 삭제·덮어쓰기 0. Play 업로드/트랙 변경, Render 배포·DB·실구매·유료 AI 0.
- 기존 RELEASE-004의 서명 AAB **1회 조건부 승인 0/1은 미소진**, 이번 코드는 그 승인을 자동 사용하지 않는다. 이미 소비된 HG02·HG04 CI 각각1/1은 재사용 불가. **추가 hosted CI 금지, TASK-026/028 및 트랙 B HOLD** 유지.
- `P/E=null`인 v88은 **QA 전용**, 출시용 최종 AAB나 Play 내부/프로덕션 업로드 가능 상태가 아니다. 개인 정보 고지 일정 확정 없이 `PRODUCTION_GO` 금지.

## 완료 조건 / 결과보고

1. 새 candidate launcher가 일반/충돌/변조/중단 **filesystem fixture**에서 예상대로 동작하는 실제 실행 증거와 보호 경계가 있다. Windows 링크 생성 권한 등으로 실측 불가한 사례는 SKIP/NOT_PROVEN으로 분리한다.
2. 표 하나로 `app88 고정 / 공개 입력 결속 / 물리 격리 / native output 쓰기 / Release 태스크 진입 / Firebase binding / upload signer / 실제 AAB`의 **PASS·BLOCKED·NOT_VERIFIED**를 나열하고 각각 단 하나의 증거 링크 또는 정확한 재개 조건을 붙인다. `buildAllowed=false`, `AAB_READY=false`가 기본이다.
3. 단 한 가지 **다음 사용자 결정**을 제시한다. 예: 후보 runner의 어떤 guard/실측을 허가하면 이미 승인된 서명 AAB 1회를 안전하게 사용할 수 있는지 **정확한 범위·예상 실행 1회·비용/위험·복구/STOP**을 제시한다. 막연히 `새 CI 필요` 또는 `추가 연구`로 끝내지 않는다. 필수 조건 미확보라면 `BLOCKED`가 올바른 결과다.
4. 새 코드 focused 테스트와 기존 영향받는 보안/서명/Gradle 가드 테스트, `npm run workspace:check`, `npx --no-install tsc --noEmit`(현지 도구 가능 시), diff/비밀 누출/원본 SHA 검사를 한다. **테스트 개수 늘리기 자체는 목표가 아니다.** 실제 실행 없는 항목 PASS 금지.
5. `coordination/reports/RELEASE-004-LOCAL-AAB88-PATH-01-RESULT.md`에 구현 SHA·실제 실행/미실행·증거·1개 next decision·서명 승인 잔량을 기록. `CURRENT.md`를 REVIEW까지만 갱신, 명시 파일만 일반 push 및 원격 SHA 확인 후 **다음 TASK 없이 중단**. 상세 지시서를 채팅에 재출력할 필요 없다.

## ChatGPT 검토

대기. 실제 fixture와 코드가 안전한 후보를 입증했는지, 승인 0/1과 기존 HOLD를 지켰는지 검토한다.
