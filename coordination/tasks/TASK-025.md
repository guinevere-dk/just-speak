# TASK-025 — React Native 공개 내부 경로 누락 해결 및 단발 Debug 실측 승인 경계 확정

- 작성: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (RN 공개 내부 exact 경계·hash 검증 한정)**
- **권장 모델: GPT-6.1 Sol / High.**
- 저장소: `guinevere-dk/just-speak`; 브랜치: `codex/isolated-learning-transfer`.
- 선행: TASK-024 구현 `8408f14fe7d332c0267792f17d27b6ac3cf9cd79`, REVIEW `9d28b5af2240b64ec2a6c729132cc5486ce3ede8`. 최신 READY 커밋으로 ff-only 동기화한 뒤 시작.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH / externalStageAllowed=false** 유지.

## 핵심 문제와 한 가지 목표

TASK-024에서 exact Android CMake/PCH/Feather.ttf/LogBox PNG **11개·62,414bytes**를 공개 입력으로 추가하고 새 구현 HEAD에서 **14,873개/157,762,842bytes**의 full SHA manifest `98a0165b72b54dea7c2f3cf1d427707bd9100649a552647e025797a9c31ff0b8`를 생성했다. 그러나 현재 `publicPath`는 경로의 모든 `private` 구간을 일률 거부해, 공개 React Native npm 배포본의 `src/private` 구현 참조도 사용자 비밀과 혼동할 수 있다. `LogBox.js`·`setUpReactDevTools.js`에서 그런 참조 가능성이 보고됐다.

**이번에는 RN 내부 `private` 네임스페이스의 실제 정적 참조 누락을 해결하거나 근거를 갖고 제외하고, 더 이상 무의미한 전체 공개 후보 5,909개 스캔을 반복하지 말라.** 사용자가 승인할 단발 Debug 실측의 GO/STOP을 명확히 하는 것이 종료 목표다. 실제 외부 staging/Gradle/native/서명 작업은 이 TASK의 권한에 포함되지 않는다.

## A. 시작·보호

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-022~024 RESULT/INPUT-GAPS/VALIDATION 및 `scripts/androidPlayIsolatedStage.cjs`, `scripts/androidPlayPublicManifest.cjs`를 확인. Git status/fetch/ff-only, `npm run workspace:check`. 미커밋/충돌/HEAD 불일치 시 중단.
2. 변경 가능: **공개 경로 deny/allow의 최소 예외와 focused tests**, 필요 시 읽기 전용 공개 manifest 선택 helper, 결과/협업 문서. 앱·서버/Gradle/서명 wrapper/Android manifest·Firebase/Play billing/버전/lock/원래 dependencies 수정 금지.
3. canonical의 `node_modules/react-native`에서 package-lock과 설치 package.json으로 출처·버전을 대조한 **공개 npm 배포 파일**만 지정된 소수의 정적 import/require 경로로 읽는다. Git ignored 사적 경로·사용자 secrets·`.env`·키/DB/녹음·SDK/JDK/과거 외부 root/APK/AAB/cache 조사/내용 조회 금지.

## B. 실행할 검증

1. RN/Metro의 실제 Android Debug entry와 `LogBox.js`, `setUpReactDevTools.js`에서 `src/private`로 향하는 정적 import/require 경로를 **파일 단위로 해결**한다. 상대 module resolution은 `.js/.ts/.tsx/.json` 등 실제 설치 파일에 한정하고, 동적 require/context/Metro plugin 결과는 `RUNTIME_UNVERIFIED`. npm 배포본의 private API 네임스페이스를 사용자 개인 비밀이라고 단정하지 않는다.
2. 실제 Android 입력으로 이어지는 것으로 정적 확인된, 공개 npm 배포본의 `node_modules/react-native/src/private/...` 파일만 별도 **exact 경로 Set**(또는 범위가 입증된 동등하게 협소한 selector)으로 명시하고, 기존 private deny보다 먼저 **그 정확한 예외에만** 적용. package.json/lock 연결과 hash를 확인한다. 임의 `node_modules/**/private/**`, 자격 파일 `private.json/.env/.npmrc`, 다른 RN 버전/경로, `src/private` 전부 무제한 허용은 금지. 확인된 필수 항목이 없다면 코드 변경 없이 그 근거를 제출.
3. 기존 SOURCE/DEP hash 검증·한도·source/manifest SHA pin·case-fold/prefix collision·reparse/link·CLI 차단을 보존한다. targeted 부정 시험으로 RN 내부 exact include vs 다른 package, unknown `private`, secret names, traversal/대소문자 alias, source->dependency 혼동, path limit, manifest drift를 입증한다.
4. 실제 공개 입력 선택이 바뀌면 TASK-024 raw manifest를 덮어쓰지 말고 **새 ignored `artifacts/task-025-*`에서** read-only builder로 최신 깨끗한 구현 HEAD의 선택 파일 전체를 재해시. 기존14,873개의 byte/hash 변경과 신규/제외를 정량 diff하고 manifest SHA/lock/source fingerprint 기록. 바뀌지 않으면 이전 manifest 유효성의 원인·현재 HEAD 변화만 검증하고 무의미하게 재해시하지 말라. artifact는 모두 Git 제외.
5. **빌드 성공을 정적으로 입증하려는 무한 반복 금지.** Hermes ICU/OS loader, Metro dynamic assets, SQLite Gradle publication runtime, native generated/CMake/toolchain, Windows ACL/reparse/적대적 교체는 `RUNTIME_UNVERIFIED`. 확인되지 않았다는 이유로 전체 5,909개를 복제하거나 임의로 allow하지 말 것.

## C. 검증과 최종 인계

- focused Jest: 새 RN 내부 경로 사례와 부정 시험; 기존 실제 synthetic copier·manifest 검증·signing wrapper AST NO-GO에서 영향받는 부분만; `npm run workspace:check`, `npx --no-install tsc --noEmit`, `node --check`, `git diff --check`. Windows junction/hardlink EPERM은 실제 SKIP/NOT_VERIFIED. 숫자 재사용/과장 금지.
- `coordination/reports/TASK-025-RN-PUBLIC-BOUNDARY.md`: 실제 RN 참조 파일, public vs credential 구분 근거, 추가/제외 개수·bytes/SHA, 남은 runtime 항목, 변경 시 fresh manifest hash. 전체 `node_modules` dump와 개인 절대경로 금지.
- `coordination/reports/TASK-025-RESULT.md`: `STATIC_KNOWN_GAPS_CLOSED_RUNTIME_UNVERIFIED` 또는 `BLOCKED_INPUT_CLOSURE` 중 정직한 상태. 전자는 `externalStageAllowed=true`나 production/release build GO가 **아니다**.
- 실측 승인 요청 초안을 **단일 회차**로 확정: 사용자 승인 전 실제 외부 root 생성·복사 0, Debug AAB build 0, 서명키/Firebase 0. 승인 시에도 별도 검토된 새 고유 short root·선택 public manifest 및 SHA/bytes 한도·절대 경로/ACL/reparse/claim·원본 write isolation·clean child env/own caches/기존 도구만, 누락 시 STOP, partial 보존. 공개 파일 복사와 단일 disposable `bundleDebug`는 owner가 명시적으로 각각 또는 함께 허가할 사항이며 upload keystore/Play release·Firebase는 별개의 승인이다.
- **이번 TASK 이후에는 새 정적 연구만 자동 반복하는 후속 작업을 제안하지 말라.** 다음 의사결정은 검토된 PUBLIC-only external staging/Debug 1회 사용자 승인 또는 기존 blocker의 구체적 중단 사유여야 한다.
- 구현 commit → RESULT/CURRENT REVIEW 별도 commit → non-force remote push/HEAD 확인 후 Codex 중단. Codex가 스스로 PASS·TASK-026·승인을 선언하지 않는다.

## 금지 사항

실제 외부 short root 생성·존재 탐색·파일 복사, `node_modules` 대량 전체 복사/무차별 hash, Gradle/`--dry-run`/Hermes/Metro/native/Debug AAB/Release AAB 실행, 빌드용 또는 Play upload signing/DPAPI/Firebase/private 입력, SDK/npm 설치·다운로드, 실제 Play/Render·기기·구매·AI·RTDN·DB·녹음, 보존 후보/fixture/cache 삭제, signing wrapper guard 해제, force push/`git clean`/`git reset --hard` 금지.


## ChatGPT 최종 검토 — 2026-11-01 (Asia/Seoul)

- **PASS (범위 한정)**: 구현 `a217d7fab1a7ee3c63e6be0ce37d87fb1348a513` / REVIEW `bd4637a6320a712c8396f4503508278a582e94af`. 공개 RN0.86.3 `src/private` 정적 import의 exact 45개/206,941bytes, 패키지 lock/integrity+metadata+파일별 hash pin, 변경된 stager/builder 및 focused 4파일 검토.
- 선택된 전체 **14,918개 / 157,969,783bytes** actual SHA digest `f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910`. 기존14,873개 변경/제외0 기록. GitHub 증거 검토만 했으며 원시 local bytes 독립 재검증은 아님.
- **45 PASS/0 FAIL/3 SKIP**. 초기44 PASS에 신규 altered-byte pin 1개를 추가하여 boundary19만 재실행, 다른26개는 종전 성공 기록 채택. junction/hardlink Windows EPERM과 hostile race/ACL/reparse는 NOT_VERIFIED. wrapper Build/VerifyConfig는 NO_GO.
- **STATIC_KNOWN_GAPS_CLOSED_RUNTIME_UNVERIFIED**는 완전한 Release/Debug 입력 closure나 빌드 GO가 아님. 기존 fixture-only stager는 실제 외부 copy 권한이 없고 Debug/Release/서명/Play 호출0회.
- **후속 결정은 사용자 명시 승인**: 선택 public manifest의 isolated staging 1회, 선택적으로 disposable Debug bundleDebug 최대1회. 사전 root/source write 격리·cache/ACL/reparse/atomic claim 검토와 새 실물 실행 경로가 필요. 이번 PASS에서는 새 TASK-026 READY를 만들지 않음. 자세한 제안과 경계는 `coordination/CURRENT.md`.
