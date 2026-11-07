# RELEASE-004-LOCAL-AAB88-PATH-01 — REVIEW / CANDIDATE_FIXTURE_VERIFIED / REAL_BUILD_BLOCKED

계획 JSON만 추가하지 않고 **실제 물리 복사 → 단일 자식 stub → 사후 검증**을 수행하는 candidate-only 로컬 launcher를 구현했다. 원자 mkdir claim·중복 거부·파일 identity/hash·부분 실패 보존·실제 file symlink/junction/hardlink 경계를 시험했다. `buildAllowed=false / AAB_READY=false / PRODUCTION_NO_GO`다. 이 결과는 QA AAB 빌드 준비 GO가 아니다.

- 구현 SHA: `e03dbd386e365756d1872e88a85ef1550f1eec75`, 협업 브랜치 `codex/isolated-learning-transfer`.
- 신규 코드 `scripts/androidPlayLocalAab88/launcher.cjs`, focused 시험 `tests/security/androidPlayLocalAab88.test.ts` 2파일. 보고서/CURRENT는 별도 커밋한다.
- 깨끗한 상태에서 fetch/ff-only로 READY `a022708407c9518a0049eff96309413f46403233`에 동기화했다. AGENTS/PROTOCOL/CURRENT·이번 지시·RELEASE-004 승인/결과·TASK-018 RESULT/VALIDATION·TASK-019 계약/결과·TASK-025 결과·HG06 검토와 관련 코드를 읽었다.
- 고정 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 기존 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`는 불변이다. 전체 source/deps 외부 staging, 실제 cache 조사/수정, 키/Firebase/DPAPI 접근은 하지 않았다.

## 구현과 실제 fixture 근거

기존 `androidPlayReleasePlan.plan`이 **실제 `androidPlayPreflight.runPreflight`**를 호출하도록 그대로 재사용했다. fixture copier도 기존 `androidPlayIsolatedStage.stageFixture`를 그대로 사용한다. 새 selector·출력 계약·RN public-private 예외 정책을 복제하지 않았다. 기존 copier의 exact RN 공개 내부45파일 정책을 유지하고 사용자 private/credential 경로를 개방하지 않았다.

기본 CLI는 `inspect`만 Preflight에 연결한다. `Build`는 다른 인자/getter/환경/파일 검사보다 먼저 **무조건 NO_GO**다. fixture CLI는 임의 디렉터리/command를 받지 않고 API-only로 잠겼다. fixture API 역시 `artifacts/task-020-local-aab88-*`의 새 root 안에서 **고정 합성2파일**만 허용한다: `src/fixture.ts`, `node_modules/demo/package.json`(demo1.0.0). 그 bytes/size/SHA256이 코드에 결속되어 있다. 실제 app/dependency 전체를 이 경로로 실행할 수 없다.

고정 source SHA·package com.justspeak.app·1.1.9(88)·internalPlayRelease·ARM64·5 flags는 기존 Preflight/Plan을 통과해야 한다. 기대 앱 lock SHA256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`도 노출하지만 `fullDependencyClosure=NOT_VERIFIED`다. 기대 pin을 실제 전체 의존성 검증으로 바꾸지 않는다.

fixture에서는 Git branch/head/clean 응답만 **의도적으로 mock**했고, Preflight의 공개 파일 검사·Plan·copier·filesystem·자식 Node·사후 해시는 실제 실행했다. 따라서 mock된 head 응답을 앱88의 실제 clean checkout 검증으로 보고하지 않는다.

copier는 exclusive mkdir claim, 링크/realpath/조상·nlink 검사, COPYFILE 개념의 독립 새 파일 쓰기와 source/copy 사전·사후 hash/identity 검사를 한다. 새 launcher는 별도 exclusive execution-claim을 만든 뒤 고정된 `node -e` stub 하나만 호출한다. 임의 명령/Gradle/secret 실행 hook은 없다. 실제 자식 cwd와 HOME/USERPROFILE/GRADLE_USER_HOME/TEMP/TMP/Android SDK·user/npm/Metro/AppData 경로를 stage 내부로 설정했고 자식이 이를 직접 비교해 고정 boolean 증거를 남겼다. 부모 credential/token/Node 주입 환경은 상속하지 않는다. SystemRoot/WINDIR만 Windows runtime 예외다.

| 최종 focused 사례 | 실제 관측 |
|---|---|
| 정상 물리 복제·자식·검증 | FIXTURE_VERIFIED; 원본/복사 inode 분리, nlink1, source identity/mtime 유지, SHA 일치 |
| 같은 root 재진입 | STAGE_STOP/EEXIST, 기존 claim/산출물 보존, 새 child 없음 |
| source 변조 | STAGE_STOP, claim 및 부분 증거 보존, child 없음 |
| child 의도적 중단 | CHILD_STOP/exit23, execution-claim/복사본 보존, 재진입 거부 |
| 정상 실행 뒤 staged 파일 변조 | verifyFixture가 고정 코드로 거부 |
| 실제 file symlink·junction·hardlink | 최종 권한 있는 합성 시험에서3종 모두 거부를 실측 |
| Build·잘못된 SHA/selector/root/getter·임의 모드 | 고정 NO_GO/STOP, secret getter 미평가 |

시간초과5초/stdio ignore는 stub용 제한이며 Gradle 실행/자손 트리 종료 증거가 아니다. 자식9회는 이 작업의 합성 fixture 반복 실행 전체(초기 정상 회귀3 + 권한 검증3 + 최종3)이며 실제 Gradle은0회다. 최종 채택 focused 실행의 child는 정상2+의도적 중단1=3회다. OS 전체 쓰기/네트워크/악의적 동시 교체·자손 격리는 **NOT_PROVEN**이다. 실제 native output 위치는 이 stub 시험으로 증명되지 않는다.

최종 증거는 아래 로컬 ignored 자료로 보존했다. Git 보고에는 개인 경로가 없는 요약·hash만 남긴다.

| 증거 | bytes / SHA256 |
|---|---|
| `artifacts/local-aab88-path01-evidence-9bqSN4/fixture-evidence.json` | 8,312 / `6a34c0e36505fa2dd2350419c8e389cc30cc30cd0324a98ca07fb16f27a93d17` |
| `artifacts/local-aab88-path01-focused-final.json` | 3,812 / `44a263d100dd9a238d4ab4efb1b06c0db794a0dbbe07cd3d2360bf7f81c99d32` |
| `artifacts/local-aab88-path01-link-regression.json` | 51,453 / `c92904afc0d42a5506ada4aa41b6cca85f72236e566645e332a5da36d0cb708c` |

## 기존 차단의 분류와 실제 연결 여부

| 분류 | 확인된 장애 | 결론 |
|---|---|---|
| 가드 정책 | canonical buildAndroidPlayBundle.ps1:26은 Mode!=Preflight이면 무조건 NO_GO_SIGNING_WRAPPER | 보호 유지. 후보는 barrier를 제거하거나 호출하지 않음 |
| 실제 코드/계약 불일치 | frozen 앱88에는 기존 Preflight가 요구하는 `scripts/androidIsolatedQa.cjs`, `scripts/androidIsolatedQa.init.gradle`이 없음 | 새로운 pure source/control 분리 계약이 검토되기 전 실제 frozen checkout에서 Preflight 진입 불가. 앱 파일을 몰래 추가하지 않음 |
| 실제 코드/계보 차이 | Preflight 대상17개 중 frozen와 canonical은 text13일치·2상이(local-fast-development.gradle/.gitignore)·2부재. TASK-018 e091과 앱88 0e의 핵심 비교에서도 Debug guard가 다름 | text 비교에만 CRLF 정규화 사용. bytes 동일·공통 성공 소스라는 주장 불가 |
| 실측 부재 | 실제 release graph/전체 write routing/선택 artifact closure·Firebase binding 없음 | 실제 그래프나 공개 provenance를 합성 fixture로 대체하지 않음 |
| 환경 결손/미확인 | 현재 JDK/SDK/NDK/CMake/공개 cache를 이번에 조사하지 않음; 과거0xC0000142 원인 미확정 | ENVIRONMENT_NOT_VERIFIED, 무단 재시험/설치/다운로드0 |

별도 `scripts/aab88_public`은 실제 Gradle 실행기의 resolver가 아니고 새 launcher에서도 **호출하지 않았다**. 기존 signing runner의 정적 Maven/Node 검사와 이 독립 검사기를 몰래 연결하지 않았다. BOM/POM/variant 개선은 실제 선택 graph·현재 bytes와 결합돼야 하며 PUBLIC_CLOSURE_PASS를 만들 근거가 없다. 기존 isolated runner의 Job/optional peer/Hermes 수정 역시 현재 candidate에서 실제 release로 검증되지 않았다.

## TASK-018 성공과 QA Release 추가 요구 — 실행 입력 비교

| 항목 | TASK-018 실제 성공 근거 | 현재 고정88/Release 필요 조건 |
|---|---|---|
| source/버전 | e091cb37019d3e8c5d5eed670aff44e1c74cbd28 /1.1.9(88) | **0e632c59d775e072936044d5dce247ae74fb8cc2**, 같은 버전이지만 source/guard 동일 아님 |
| task/기능 | :app:bundleDebug, 실제8m30s exit0,189tasks; 기능 flag OFF | :app:bundleInternalPlayRelease /InternalPlayCanary·TransferWorkspace·AccountVerificationClient·AccountAiVerification·AccountBilling 모두 ON, arm64-v8a |
| 도구 | Gradle9.3.1, 기존 JDK21 runtime/17 toolchain, SDK36/NDK27.1, ARM64 | 기존 도구를 고정 hash·명시 경로로 검증해야 함. 현재 존재/호환 실측 없음 |
| 공개 입력 | public source472 + installed dependency28,943 + SQLite Maven25파일; 별도 새 cache의 공개 취득 | fixed0e source/lock와 **새 reviewed release 입력 manifest** 결속 필요. TASK-025의14,918파일/f240a08d는 a217d7f 기준이며0e에 자동 재사용 불가 |
| native 쓰기 | 독립 복사본·후보 내부 env; OS 전체 sandbox 증명 아님 | app/.cxx·autolink/라이브러리 codegen·included build·Gradle/Metro/SDK 출력 전체 경계는 NOT_VERIFIED |
| 서명·설정 | 새 disposable Debug 키, 실제28,239,394bytes AAB·Hermes·ARM64 | upload 인증서·실제 Firebase package/project/OAuth 결속·비밀 수명/child-only 환경을 유지하는 별도 검토 runner 필요 |

TASK-018 명령의 성공 invocation은 `:app:bundleDebug --no-daemon --no-problems-report --no-configuration-cache --max-workers=2 --console=plain`, 명시 user.home/java.io.tmpdir·JDK17/21·ARM64·SDK/JDK auto-download OFF였다. 최초 --offline 잔류 실패 뒤 환경 재시도1회가 있었던 과거 기록도 유지한다. 이번에는 그런 재시도를 빌드 승인으로 가져오지 않는다. TASK-018 실제 AAB SHA `39e43b5c4d7bab84bc200482a026902d0ea52362c5bbdc457619b2363ba0e15a`는 보고/VALIDATION을 재사용했고 AAB 원본·cache를 열지 않았다.

## 최종 GO/STOP 표

| 관문 | 현재 판정 | 증거 또는 정확한 재개 조건1개 |
|---|---|---|
| app88 고정 | PASS (Git pin만) | 위0e SHA 및 fixed package/version/selector. 실제 source+control의 fresh Preflight는 별도 |
| 공개 입력 결속 | NOT_VERIFIED | 위 source/control 분리와 lock-bound 전체 reviewed manifest 필요 |
| 물리 격리 | PASS (합성2파일 한정) | fixture-evidence.json의 inode/SHA·copy/claim 관측 |
| native output 쓰기 | NOT_VERIFIED | 실제 release 전체 쓰기 경계/감시가 프로세스 시작 전 준비되어야 함 |
| Release 태스크 진입 | BLOCKED | 현재 wrapper barrier 유지 + 새 실제 runner 검토 없이는 Build NO_GO |
| Firebase binding | NOT_VERIFIED | 보호 입력의 package/project/OAuth 결속을 승인된 runner가 비밀 접근 직전 검증해야 함 |
| upload signer | NOT_VERIFIED (새 AAB 기준) | 과거 P12/Play 지문 PASS만 재사용. 새 AAB의 실제 signer 검증은 미실행 |
| 실제 AAB | BLOCKED | 위 조건 모두 충족 후 기존 조건부 승인0/1 범위의 단일 실행만 가능 |

남은 STOP은 **3개 그룹**이다: **①fixed source/control/전체 공개 입력 결속 ②Release graph·native/전체 write 경계 및 검토 runner ③Firebase·upload 비밀 결속과 실제 진입 권한**. 도구 존재/캐시·개인정보 QA-only 제한도 각 그룹의 선행조건이며, 하나라도 미입증이면 비밀 접근 전 STOP이다. **이 launcher가 한 번의 실제 AAB를 만들 준비가 되었는가: 아니오.** 고정2파일만 받는 fixture 코드이며 Build 실행 분기가 없고 source 계약 불일치와 runtime/비밀 검증이 남아 있다는 것이 직접적인 반증이다.

과거 서명 경로 PASS는 그대로 재사용한다. upload 인증서는 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`, Play app signing 인증서는 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`로 별개다. 이전 P12 nonce 서명/검증을 반복하지 않았고 새 AAB의 signer 검증도 하지 않았다.

## 다음 사용자 결정 — 한 가지

**기존 조건부 AAB 승인0/1은 유지한 채, source/control 분리와 실제 staged-root runner를 새 검토 계약으로 확정하는 로컬 진입 경로 변경을 허용할지**가 다음 한 가지 결정이다. 기존 wrapper barrier나 frozen 앱을 수정하는 승인이 아니다.

구체 범위는 고정0e 앱 blob와 별도로 고정한 제어 코드·공개 manifest를 사용하고, 신규 단일 root 제안 `C:\b\qa88-e03dbd3`(이번 존재 조회/생성0)에서 공개 입력·native/로그 쓰기·Firebase/secret 수명 계약을 검토하는 것이다. **모든3 STOP이 코드/실측으로 해소되고 검토된 뒤에만** 이 계약이 가리키는 실제 명령은 `:app:bundleInternalPlayRelease` 최대1회다. 원본 없는 helper를 앱에 넣어 source SHA를 속이거나 현재 fixture의 mocked Git 응답을 실제 실행에 사용하면 안 된다.

이 결정만으로 오늘 Build가 열리지는 않는다. 남은 구현/검토·입증이 선행돼야 한다. 기존 키/설정의 지정 보호 위치·권한·무변경/child-only 사용을 확인하지 못하면 읽기 전에 STOP한다. 서명 횟수는 기존0/1을 한 번만 사용하며 새1회를 더하는 것이 아니다. 실패/중단도 사용1회로 보고하고 우회·재시도·variant 변경 금지다. 비용은 로컬 compute/기존 도구 한정, 신규 유료 자원/추가 다운로드는 포함하지 않는다. 공개 의존성이 없어 취득이 필요하면 STOP 후 별도 범위를 검토해야 한다. 준비 여유18GiB/후보10GiB/실행 중 최소8GiB는 TASK-019 계약 기준이며 이번 실측이 아니다. 실패 시 partial/log/claim을 보존하고 원본·cache·키를 덮어쓰거나 자동 복구/삭제하지 않는다.

Play 업로드·기기 설치·Render·실거래는 포함하지 않는다. P/E=null인88은 QA-only이며 공개 배포 최종 AAB가 아니다. 위 결정은 보고서의 후속 검토 안건이고 이번에 실행하거나 다음 TASK를 발행하지 않는다.

## 검증·보존·종료

- focused 최종 **10PASS/0FAIL/0SKIP**, 실제 file/junction/hardlink 모두 포함.
- 기존 채택: Preflight138PASS + ReleasePlan5PASS(권한 있는 fixture 검증), wrapper AST5PASS + signing10PASS + isolated stage9PASS/2SKIP(최초 제한 환경). **6개 고유 Jest 파일 총177PASS/0FAIL/2SKIP(179개)**. 전체 앱 테스트 수가 아니다. SKIP을 이후 focused 실제 link 검증으로 소급 PASS 처리하지 않았다.
- 초기 restricted 회귀는161PASS/6FAIL/2SKIP였고6실패 모두 synthetic junction/hardlink 생성 EPERM이었다. 제품 보안 로직을 바꾸지 않고 두 기존 파일만 권한 있는 실행으로 재검증해143PASS를 채택했다. 초기 candidate 경로 계산 버그/fixture link 시험도 수정 후 최종10개를 채택했고 초기 실패·중간 통과를 합산하지 않았다.
- `npm run workspace:check` PASS(canonical/1.1.9/88/release82Ancestor=true), `npx.cmd --no-install tsc --noEmit` exit0, `node --check scripts/androidPlayLocalAab88/launcher.cjs` exit0, diff/민감 literal 검사 PASS. 이후 보고서 변경에 대해서도 최종 diff 검사를 수행한다.
- Jest는 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <focused/관련5파일> --no-cache --cacheDirectory=artifacts/local-aab88-path01-... --testTimeout=30000 --json --outputFile=<task JSON>`로 실행했다. focused 최종 JSON은 위 hash, 이전 권한 제한 결과 `artifacts/local-aab88-path01-regression.json`도 보존했다.

새 전용 prefix `local-aab88-path01-*`/`task-020-local-aab88-*` 59개 top-level 영역만 링크를 순회하지 않고 metadata 측정했다: **229파일 /1,509,189 논리 bytes /link12건 건너뜀**. launcher9,281bytes·시험7,365bytes도 C등급이다. 전용 cache·fixture·실패 partial/증거는 전부 보존하며 삭제0bytes/확보0/볼륨 여유 변화 미측정이다. 이전 같은 범위 측정이 없어 증가량 비교 불가다. 기존 회귀가 만든 별도 task-012/019/020 prefix의 새 fixture는 보존하되 과거 동일 prefix와 섞이므로 이번에 전수 재귀 측정하지 않았다. 위 수치를 전체 작업 저장량으로 주장하지 않는다. 기존 node_modules·Gradle cache·외부 root·기기·원 APK/AAB 등은 조사·정리하지 않았다.

**실제 CI/Gradle/외부 전체 source·deps staging/Firebase·P12·암호·DPAPI/QA APK·AAB/서명·설치/다운로드·설치·Play·Render·운영 DB·유료 AI는0회**다. AAB 조건부 승인0/1 미소진, HG02/HG04 CI 각1/1 소진, TASK-026/028·Track B HOLD, buildAllowed=false/AAB_READY=false/PRODUCTION_NO_GO 유지. REVIEW로 일반 push·원격 SHA 확인 후 중단한다.
