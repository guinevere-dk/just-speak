# TASK-013 — Play ARM64 서명 빌드용 독립 작업공간·원자 예약·Native 출력 격리 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (R1~R4 및 실제 source-only 복제 한정)**
- **권장 Codex 모델: GPT-6 Astra / Ultra**. Windows·Gradle/RN/Expo·Kotlin/AGP/CMake의 고정 출력과 기존 데이터 보호를 동시에 만족시켜야 하므로 Ultra 권장.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-012 ChatGPT의 **정적 Preflight·signing 차단 범위 PASS** 기록 커밋 `c01cf6046538c3ba278960e0b4e8296ca2829f33` (이후 CURRENT READY 커밋 정상).
- **PRODUCTION_GO=false**, `SIGNED_AAB=false`, `PLAY_UPLOAD=false`. 이번 TASK에서 외부 Firebase/서명키/DPAPI를 사용하거나, 기존 `buildAndroidPlayBundle.ps1`의 `Build`/`VerifyConfig` 차단을 해제하는 행위를 절대 금지한다.

## 문제와 성공 정의
TASK-012에서 `scripts/androidPlayPreflight.cjs`와 기존 PowerShell wrapper의 안전 차단을 검증했다(23파일/402 PASS). 그러나 React Native settings가 `android/build/generated/autolinking`에, safe-area native plugin CMake가 `node_modules/.../android/build/generated/source/codegen/jni`에 고정된 경로를 사용하고, Firebase 생성기는 저장소 `android` 아래의 `build/.../generated/res/veroryFirebaseClient`를 요구한다. 기존 앱 폴더 안에서 buildDirectory만 바꾸면 파일 충돌이 남는다. **현재 Build/VerifyConfig는 의도적으로 무조건 차단**돼 있으며 안전한 Play용 AAB 제작 계약은 없다.

이번 작업은 **원본 작업 폴더와 별개의 disposable 완전한 빌드 작업공간**을 검토·구현하고, 고정 경로조차 복제본 내부를 가리키며 원본 앱·의존성·Gradle cache·AAB·QA 산출물은 변경하지 않도록 보장하는 기술적 경로를 검증한다. '독립'은 마지막 AAB만 복사하는 것과 다르다. 추후 실제 signing이 허용될 수 있도록 충분한 증거를 만들되, **이번 작업에서 서명·Play용 release AAB 빌드까지 실행하거나 승인하지 않는다**.

중요: 현재 결제 계정 긴급 경고/법률 고지 승인/Render 신버전 미배포·writer fence/독립 백업 등의 P0는 그대로다. 이번 격리는 앱 빌드 파일 보호만 다룬다.

## A. 출력·비밀 경계 설계 감사 (먼저, 실행 전)
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `coordination/CURRENT.md`, TASK-007/008/009/011/012 결과/검토, `TASK-012-OUTPUT-INVENTORY.md`·`PREFLIGHT.md`, `scripts/buildAndroidPlayBundle.ps1`, `androidPlayPreflight.cjs`, `androidIsolatedQa.*`, `android/settings.gradle`, `android/app/*gradle`, React Native/Expo/AGP의 로컬 설치본에서 생성 경로를 확인한다. Workspace HEAD/branch/clean/git fetch/ff-only를 확인하며 원본 `.local-beta`, `android/build`, `android/app/build`, `node_modules` 및 모든 사용자의 캐시/키/개인 파일·AVD를 건드리지 않는다.
2. 우선 다음 대안을 비교하여 *가장 작고 검증 가능한 방식을 선택*하라. (A) 완전 물리 복제된 일회용 **offline source+dependencies+build cache 작업공간**(권장), (B) 명시적인 승인된 독립 볼륨/컨테이너/샌드박스가 이미 있는 경우에 한해 별도 파일시스템 격리. 둘 다 불가능하면 `BLOCKED_NATIVE_ISOLATION` 보고. 기존 repo에서 직접 Play Release 빌드하는 편법을 선택하지 말 것.
3. `git worktree`, junction, symbolic-link, hardlink, Windows copy-on-write 공유 파일/디렉터리, npm workspace link 등의 **원본으로 쓰기가 전달될 수 있는 구조는 금지**. 내부 복제본끼리만 해결되는 링크도 대상을 검증하고 기본은 거부한다. 원본 `.git`/환경/credential/고객 DB/녹음/기존 빌드/캐시를 workspace 안으로 우연히 유입시키지 않는다.
4. 전체 쓰기 경로를 구분: (1) source 및 node_modules (읽기 vs generated write), (2) RN settings autolinking/cache, (3) codegen/Kotlin/AGP/Gradle included builds와 .cxx/CMake/Ninja, (4) Gradle user home/daemon/project caches, (5) Metro/Hermes/Expo/temporary/logs, (6) Android SDK/JDK가 실제로 쓰는지, (7) Firebase resource, (8) 최종 manifest/AAB/identity. **경로만 예상한 것은 실측 proof가 아님**. OS 차원의 다른 writable directory와 unknown writers를 조사 못했으면 완전 격리라고 쓰지 않는다.
5. 원본 Android 설치/도구/키에 대한 외부 인증이나 새로운 SDK/npm 다운로드는 금지. 프로젝트의 현재 버전 `1.1.9(88)`, package `com.justspeak.app`, native flags 보호·업로드 서명 fingerprint·Firebase project/client 제한·Play 설정은 변경하지 말 것.

## B. 원자적 단일 소유 후보 공간·출처 검증
1. TASK-012의 **정적** Preflight를 통과한 후보의 고유 신규 root만 사용할 수 있게, 필요시 별도 `scripts/androidPlayIsolatedWorkspace.cjs`와 테스트를 만든다. 후보 root는 기존 `.local-beta/play-candidates/<소문자 32hex>` 아래로 제한하되, **새로 원자적 mkdir/독점 lease를 확보한 뒤** 내용을 준비한다. `lstat/realpath` 사전 검사만으로 잠금이 되었다고 주장하지 않는다. 동일 root로 시작하는 두 경쟁 프로세스 중 하나만 claim되고 실패자는 아무 것도 변경하지 않도록 시험한다. 재시작/중단 후 incomplete root를 자동 재사용/삭제하거나 기존 artefact를 덮지 않는다.
2. Preflight에 성공한 source SHA를 immutable 입력으로 고정하고, Git tracked source의 정확한 file modes/hash를 새 root의 `workspace`로 **값 복제**한다. 미추적·Git 제외/비밀/오디오/DB·기존 AAB·개인 자료·옛 Node/Gradle output은 가져오지 않는다. 설정을 재사용하려면 whitelist 및 hash·경로 안전성 시험 필수. `git archive`가 충분하다면 tree hash 검증을 포함하고, 필터를 실행하거나 user config를 읽는 방법 대신 로컬 Git 객체 직접 검증·복제 경로를 우선한다.
3. 빌드에 필요한 node_modules/오프라인 Gradle 의존성은 **해당 후보 내부에 독립 실파일**로 복제/승인 가능한 부분만 준비할 것. original node_modules나 Gradle cache를 junction/link/hardlink로 공유해 사용하지 말 것. 설치된 dependency tree의 symlink/read-only asset/Windows long path와 용량 제약으로 복제가 불가능하거나 범위를 증명할 수 없으면 `BLOCKED_DEPENDENCY_ISOLATION`을 기록하고 **실제 빌드로 진행하지 않는다**. 디스크 고갈/복제 실패는 fail-closed; 기존 자산 정리/삭제 금지.
4. `GRADLE_USER_HOME`, `TEMP/TMP/TMPDIR`, `HOME/USERPROFILE`, Kotlin, `EXPO_NO_DOTENV`/`EXPO_OFFLINE`/`EXPO_NO_TELEMETRY`, Metro/Hermes 캐시, native staging/SDK의 쓰기 가능 경로를 후보 내부로 조정 가능 여부를 확인한다. 값이나 경로가 **credential/keystore 파일**로 연결되는 env는 후보에 전달 금지. Node/Git/Gradle `NODE_OPTIONS`, `JAVA_TOOL_OPTIONS`, `ORG_GRADLE_PROJECT_*` 등 암묵적 주입 차단, 명시적으로 허용한 toolchain만. OS/IDE/SDK가 공유 상태를 수정할 우려가 있으면 OS 격리 없는 완전 안전성 주장을 금지.
5. 매 단계 불변 source/build provenance `source SHA`, file map SHA256, count, 각 쓰기 root 및 예약 상태(`CLAIMED`/ `PREPARED`/`BLOCKED`), complete marker, 종료코드·비식별 로그 SHA를 출력한다. hash-only manifest의 진위는 해당 repo/검증자와 신뢰를 공유해야 하며 외부 서명 증거가 아니라고 표시. path/secret/개인 식별자 Git·로그 유출 금지. 복제 실패/중단이면 'complete' 기록 금지. 작업자가 임의 삭제나 정리할 수 있는 코드를 넣지 않는다.

## C. 비밀 비접근 실제 native 격리 검증 (필요한 조건에서만)
1. 소스·node_modules/오프라인 Gradle dep 독립성이 입증된 경우에만 **복제본 내부**에서 승인된 `devLocal`의 무인증 `:app:generateDevLocalResources` 또는 `:app:assembleDevLocal`에 한해 네이티브 라우팅/출력 위치를 확인할 수 있다. 그러나 이 경로가 `internalPlayRelease`와 동등하다고 주장하지 않는다. Android 서명 release Gradle task는 이번에 절대 실행하지 말 것.
2. Node/RN settings가 복제본 안의 고정 autolinking path에, CMake safe-area codegen이 복제본 `node_modules`에, Firebase debug/auth OFF가 복제본 내부 생성 경로에 기록되는지 **출력/파일 접근 실측**. built artifact hashes와 원본 마운트/캐시 보존 증거를 대조. 실패할 경우 빌드 재시도 위해 기존 원본 cache를 고치거나 삭제하지 말라.
3. `TASK-012` Preflight/기존 `buildAndroidPlayBundle.ps1`의 기본 Build·VerifyConfig는 **계속 무조건 종료**해야 한다. 이번 파일 준비 script/Gradle check에 API key/DPAPI/keystore/Firebase 실제 config 파일/서명 입력값이 전달되어서는 안 된다. `internalPlayRelease` with sign or missing config를 mock으로 억지 성공시키지 마라. 신규 `-Force`, `--approved`, `--build` 등으로 기존 signing 차단을 우회하는 옵션을 추가하지 않는다.
4. '생성됨' 결과가 있더라도 대상은 `devLocal` 디버그 리소스 또는 개발용 APK뿐이다. 실제 ARM64/서명/설치/Play/로그인/결제·RTDN 성공은 `NOT_VERIFIED`. 이미 존재하는 QA AVD/개인 기기 설치·삭제 금지. 새 복제본의 Build는 기존 repo/다른 프로세스의 output/cache/source를 바꿀 수 없다는 proof가 실패하면 **즉시 NO-GO**.
5. 실제 완전 복제는 리소스 소모가 클 수 있다. 무리한 다중 빌드/대용량 복제를 시도하거나 사용자 PC 디스크를 꽉 채우지 않도록 사전 용량 상한, 1개 후보/1회 build 한도, 실패 중단 사유를 명확히 남겨라. 원본 데이터·캐시 보존이 비용/시간보다 우선이다.

## D. 부정 시험과 증거 완료 조건
1. 새 합성 작은 fixture에서 **동시 동일 root claim 2프로세스**, 존재하는 파일/dir/symlink/junction/hardlink, traversal·별도 drive/relative path·대소문자 alias, source hash mismatch·dirty HEAD, mid-copy crash/kill, 준비 뒤 source drift, path change, 점유·권한 오류/용량 부족, 생성 output alias, stale lease 및 재개/삭제 우회 거부를 시험. 기존 sample/전체 Git root sentinel의 SHA/mtime 불변을 확인. 외부 비밀 탐색 0.
2. 복제 폴더의 모든 runnable build/Gradle/RN/Metro/JDK 호출이 workspace 내부를 작업 cwd로 삼고 unknown import가 원본 `node_modules`나 `android/build`로 탈출하지 않는지 강제할 방법을 검증한다. OS 수준 파일 쓰기 완전 보장이 없다면 'sandbox-proof'가 아닌 **local routing evidence only**로만 표기하고 signing 계속 NO-GO.
3. `scripts/buildAndroidPlayBundle.ps1 -Mode Build`/`VerifyConfig`·직접 release Gradle 실행을 이번에 시도하지 않는다. 기존 AST-only 안전 테스트로 무조건 차단을 재확인한다. 전체 코드의 Android version/flag/signer policy가 이전과 같은지 정적 테스트로 대조한다.
4. `coordination/reports/TASK-013-ISOLATION-DESIGN.md`: 실질적인 네이티브 고정 경로와 copy/run/relative link/cache/SDK 격리 전략, 채택한 대안과 버린 이유, 원본 보호 보증/미보증 경계.
5. `coordination/reports/TASK-013-ISOLATION-EVIDENCE.json`: source SHA, 합성 fixture 결과(성공/거부/mtime/hash), atomic lease 동시성, 실제 복제/실행했다면 Java/Gradle/native/module 파일의 경로·count·hash 요약만. **계정/외부 파일/서명·토큰·개인 데이터 경로·내용 출력 금지**. 실 빌드를 시도하지 못한 경우 fixture vs 실제 repo 검사 분리.
6. `coordination/reports/TASK-013-RESULT.md`: 구현 SHA, 정확한 STATUS (a) ATOMIC_ROOT_PASS, (b) SOURCE_COPY_PASS, (c) DEPENDENCY_ISOLATION_PASS 또는 BLOCKED, (d) DEBUG_NATIVE_IN_CLONE_PASS 또는 NOT_EXECUTED, (e) RELEASE_ARM64_SIGNING=NOT_EXECUTED, (f) PRODUCTION_GO=false. 변경 파일·검사수·누락/재실행 구분. `signed Build` 경로 여전히 열리지 않은 이유/다음 최소 필요 승인과 독립된 P0(Play 긴급 경고·법률·운영 독립 백업/전역 fence/Node Linux) 유지.
7. `coordination/reports/TASK-013-TESTS.json`: 신규/선택 Jest 및 synthetic subprocess 확인, raw 로그 SHA/고유 파일·테스트·실패/재실행, 기존 TASK-012 402개와 중복 가산 금지. `npm run workspace:check`, `npx tsc --noEmit`, 관련 signing/preflight/Gradle·devLocal/native build 보호 회귀 및 `git diff --check`. 실행 가능하면 오프라인 증거만 사용하고 원래 outputs 덮어쓰기/기존 AVD 변경 금지.
8. 구현 commit→보고서와 `coordination/CURRENT.md` REVIEW 별도 commit, 일반 push·원격 SHA 확인. 안전 proof가 불충분하면 `BLOCKED_NATIVE_ISOLATION`과 미구현 범위를 정직하게 유지해 제출. Codex 자체 PASS/실서비스 GO 선언 금지.

## 위험 금지
실제 signed AAB·release variant 빌드·서명 설정 테스트를 위한 **키/DPAPI/Firebase 파일 읽기**, 기존 `Build`/`VerifyConfig` gate 해제, Play 업로드/게시·상품/테스터/수익 설정 수정, Render/Firebase/Cloudflare/OpenAI 운영 변경, 실제 고객 DB·계정/음성/구매/RTDN/유료 AI/삭제, 기존 Gradle/RN/Android output/cache/아카이브/개인 파일 삭제·수정/이동, SDK/npm 네트워크 설치, 유료 리소스, force push/파괴적 Git 금지.

## ChatGPT 검토
2026-10-31 REWORK 판정. 아래 실저장소 Source-only 준비·Git 정상 설정 정밀 검사 보완 후 다시 REVIEW 제출. **기존 wrapper 서명 차단 유지**, 복제본 안에서 실제 고정 RN/CMake/캐시까지 격리했는지/부분 proof를 실제 proof로 포장하지 않았는지, 동시 root·중단/재개·source hash/원본 보존, 실제 secret 접근0/운영 NO-GO를 독립 검토하여 PASS 또는 REWORK 판정.


## ChatGPT 검토 — REWORK (2026-10-31)

- **판정: REWORK**, TASK-013 전체 PASS 아님. 1차 구현 전체 `b21d1fef9e3467fbabfe09c1ad5c6fbe3e8b3c82`, 보고 `88a190c7e48a434470b8bcfbfd6000f01b2cab51`.
- 확인된 **부분 성과**: `scripts/androidPlayIsolatedWorkspace.cjs`의 일회용 root 원자 `mkdir`, 배타 파일 생성/lease, 새 작은 합성 저장소에서 Git object→물리 source 복제, SIGKILL 중단·동시 프로세스 경쟁/링크·해시/경로·재사용 거부의 부정 시험. 25 고유 파일/458 PASS, 0 FAIL/0 SKIP은 `TASK-013-TESTS.json` 마지막 accepted file 집계와 일치. 기존 `buildAndroidPlayBundle.ps1`의 서명 Build/VerifyConfig 무조건 차단 유지, 운영/실키/실결제/Play 변경 없음.
- **REWORK 사유**: 이 지시서 B의 핵심인 **현재 실제 저장소의 source-only 안전 복제**가 0개 수행됐다. Git `extensions.worktreeconfig` *키 이름*만으로 `PLAY_ISOLATION_GIT_REJECTED`돼 preflight/claim/실물 source map에 도달하지 못했다. `extensions.worktreeConfig`는 Git이 지원하는 일반적인 per-worktree config 기능일 수 있으며, 그 존재만으로 현재 저장소가 worktree/위험 저장소라는 증거는 아니다(공식 git-worktree/git-config 문서). 따라서 과도한 false-positive를 정밀하게 검증하는 작업 없이 합성만 PASS로 처리할 수 없다. **설정 변경이나 검사 무조건 제거는 금지**.
- 독립 dependency/offline Gradle/native/OS write confinement 미증명은 당장 실제 signed 빌드를 재개하지 않는 타당한 NO-GO 근거다. 재작업에서 전체 native/의존성 복제를 강행하지 않는다. **우선 지원 가능한 정상 Git 구성에서 source-only 실물 준비가 실제로 완료되는지 증명**한다.

### 필수 보완 R1 — 안전한 `extensions.worktreeConfig` 판별
1. `gitReader.assertMetadata`는 `.git`이 **실제 물리 디렉터리**이고, `--git-dir`/`--git-common-dir` 및 Git object/HEAD/worktree 출처가 허용된 canonical repository로 일치하며 외부 alternate/gitdir pointer/linked worktree/partial clone/lazy fetch가 없음을 검증한 상태에서만 정확히 `extensions.worktreeConfig`의 정상 값 허용을 고려한다.
2. per-worktree 설정 파일이 없는 정상 `extensions.worktreeConfig=true`와 파일이 존재하는 경우를 **별도 분기**한다. 파일이 존재하면 출처·파일종류·링크/경로 정규화·최소 허용 키(값이 안전성에 영향을 미치는 키에 한해 제한 조회)를 검사한다. `include`, `includeIf`, `filter`, `core.worktree` 외부 리디렉션, `core.bare=true`, `core.sparseCheckout`/sparse index, fsmonitor/외부 hook, credential/helper 실행, config.worktree symlink·hardlink·외부 경로·원격 promisor·partial clone은 fail-closed. `extensions.worktreeConfig`만 존재한다고 모든 config.worktree 값을 자동 신뢰하지 않는다.
3. **기존 Git 구성값을 편집·삭제·변경하지 말 것.** Git config 전체 출력, 원문/비밀·사용자 프로필/계정·외부 포함 파일을 보고서/로그/채팅에 기록하지 않는다. 검증에 필요하면 허용 키 이름과 안전 판단에 꼭 필요한 선택 값만 읽고 결과는 익명 상태코드·digest로 남긴다. 지원하지 못하는 실제 구성이라면 정확히 어떤 규칙이 막는지 비식별 상태코드로 보고하되 설정 삭제를 사용자에게 요구하지 않는다.
4. `TASK-012`의 독립 read-only `androidPlayPreflight.cjs` 계약(HEAD/branch/dirty/index/비밀 거부)을 유지하고 두 검사 사이의 config/path drift를 재확인. 단순 예외 문자열 삭제/테스트 mock pass로만 증거를 대체하지 말 것.

### 필수 보완 R2 — 정상·악성 Git 구성 실테스트
- 새 합성 Git repo에 `extensions.worktreeConfig=true`를 설정한 뒤 (a) config.worktree 없음, (b) 안전한 로컬 config.worktree만 있는 경우의 `prepareWorkspace` source copy 성공을 **실제 Git 프로세스+원자 디렉터리**로 검증.
- (c) config.worktree 내 `include`/`includeIf`/filter·외부 worktree·sparse·fsmonitor·partialclone/remote promisor/linked-worktree pointer·config.worktree symlink/hardlink·깜빡이는 config 교체 등 대표 위협별 fail-closed negative. 불합격 사유는 외부 사용자 값/위치를 내보내지 않고 분류한다.
- 동일 root의 실제 자식 2프로세스 경쟁1승1패, 중간 SIGKILL/부분 파일 보존/재사용 거부, Git blob 해시·file mode/count·원본 git/소스 보존 테스트를 계속 유지. 완료 marker를 `SOURCE_COPY_COMPLETE_ONLY`로만 표시하고 `workspacePrepared=false`/`buildAllowed=false` 고정.

### 필수 보완 R3 — 실제 기준 repo source-only 검증 (정상 Git 구성일 때만)
- 기존 source·`.git`·`node_modules`·Android outputs·QA/기존 candidate·서명 원본/캐시를 건드리지 않는 **최소 환경 신뢰 런처**, **새 고유 candidate token**과 각 단계의 새 temp/cache 경로. read-only `workspace:check`/HEAD/기준 branch를 확인하고 **제한된 대상 tracked 공개 소스·index 상태의 사전/사후 hash/mtime·상태**를 기록하여 실제 신규 candidate의 source copy가 완료됐는지 대조. 무관한 원본 캐시/개인 파일 내용 스캔 금지.
- 기존 `.local-beta/play-candidates` 컨테이너가 없으면 그 신규 생성 여부도 before/after evidence에 정확히 기록한다. 후보 생성 전 Git 경계 불합격이면 candidate claim0/source copy0이라고 명시하고 생성0 아닌 전체 파일시스템 변경0이라고 주장하지 말 것.
- 실제 정상 구성에 대해 성공 시 source file 수/bytes/hash-map과 marker의 출처·원본 불변 근거를 제공. 임계값·filecount/용량·런처/ACL 때문에 차단되면 도구 범위 문제인지 실제 위협인지 구분해서 exact blocker를 기록. 절대로 강제 한도 해제, 암묵 config 변경, 기존 root 재사용, 파일 삭제/원본 복제로 우회하지 말 것.
- 의존성·Gradle closure/외부 SDK 쓰기 격리가 여전히 미증명이라면 실제 source-only 준비 성공 후에도 `DEPENDENCY_ISOLATION=BLOCKED`, `DEBUG_NATIVE_IN_CLONE=NOT_EXECUTED`, `RELEASE_ARM64_SIGNING=NOT_EXECUTED`, `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false` 유지. 미입증 native/devLocal/Play Release task는 실행하지 않는다.

### 필수 보완 R4 — 증거, 회귀 및 인계
- 기존 458개 검사 및 R1~R3 focused 테스트를 실제 변경 코드 기준 재실행하고, `npm run workspace:check`, `npx --no-install tsc --noEmit`, `node --check`, `git diff --check`를 정확히 보고. Windows 프로세스 오류/실패를 중간 성공으로 가산하지 않고 고유 파일별 최신 통과로 교체.
- `coordination/reports/TASK-013-RESULT.md`, `TASK-013-ISOLATION-DESIGN.md`, `TASK-013-ISOLATION-EVIDENCE.json`, `TASK-013-TESTS.json`에 1차 결과를 보존하고 **REWORK 보완 섹션**을 추가하여 정상 config의 조건/새 부정 케이스, 실제 source 작업 결과, 새로운 output 경로/원본 보호, 미완료 dependency/native 증거를 명확히 분리. 실제 사용자 계정/비밀·구체적인 config 값·프로필 환경/원본 개인정보는 기록 금지.
- 구현/테스트 커밋 → 결과보고 + CURRENT **REVIEW** 별도 커밋, 원격 일반 push/SHA 검증. Codex는 최종 PASS를 선언하지 않는다. ChatGPT가 실 repo source-only 증거를 재검토한 뒤 TASK-013 PASS 또는 추가 REWORK를 결정한다. 다음 TASK-014는 **지금 시작하지 않는다**.
- **운영/보안 금지** 유지: 서명키·DPAPI·Firebase 실파일/자격 조회, Gradle/Play Release/signed AAB 실행·Play 업로드, Render/Cloudflare/Firebase/OpenAI 운영 변경, 고객/개인 파일·DB/녹음, 외부 의존성 설치·구매, 재설치/삭제/강제 git 명령, 원본 node_modules/Gradle/SDK/AVD 변경을 금지한다.


## ChatGPT 최종 검토 — 2026-10-31 (재작업)

- **판정: PASS — R1~R4 및 실제 canonical repo의 공개 Git source-only 물리 복제/원본 선택 범위 보존에 한정**. 최초 REWORK 원인 정상 `extensions.worktreeConfig` 오판은 해소. **`BLOCKED_DEPENDENCY_ISOLATION` / `BLOCKED_NATIVE_ISOLATION` / `NO_GO_SIGNING_WRAPPER` / `SIGNED_AAB=false` / `PLAY_UPLOAD=false` / `PRODUCTION_GO=false` 유지. 473개 파일을 복사했어도 전체 runnable/Play-ready workspace는 아직 존재하지 않는다.
- 기존 최초 구현 `b21d1fef9e3467fbabfe09c1ad5c6fbe3e8b3c82`, 재작업 구현 `6165c9343a7f1e83f201077c944b08eb9f0ad3a1`, 최종 보고 `018abb3737a07fdda7c91725aab64b5c5774b7fa`. 한정 변경은 `scripts/androidPlayIsolatedWorkspace.cjs` 정상 Git config 판별·독립 경로/드리프트 검사, 신규 `tests/security/androidPlayIsolatedWorkspaceGitConfig.test.ts`, 기존 테스트의 임시 증거 prefix 및 R1~R4 문서·JSON. App/Server 실행 소스, Android signing/Firebase/Gradle, package/lock/version/가격/모델 미변경.
- **R1 감사**: 실제 Git config parser를 repository 자동 탐색 이전 null-device GIT_DIR/빈 외부 config/`--no-includes` 경로로 구동하고 선택된 안전 키/값만 허용. `.git` 물리 canonical main repo·Git dir/common dir/top-level/objects/HEAD/index/config.worktree가 정확히 같은 root임을 `rev-parse`로 대조; linked pointer, alternates, promisor/partial clone, sparse, 외부 includes/filter/credential/hooks/fsmonitor, 불명 config 및 symlink/hardlink 금지. 정상 `extensions.worktreeConfig=true` + config.worktree **없음**을 `WORKTREE_EXTENSION_ENABLED_NO_FILE`로 수용하되 실제 nested worktree라고 가정하지 않음. 원본 Git config 수정/삭제 없음. 설정 파일/HEAD/index/refs/일부 디렉터리의 물리 신원·ns mtime/ctime·크기 경계를 관찰/재검사해 선택 drift를 거절. 이것은 전체 OS 악의적 쓰기를 차단하는 격리 보안 proof가 아님.
- **R2 합성 검증**: 정상 per-worktree config 없음/안전 file 두 분기의 실제 Git→물리 22파일 source 복제, unsafe include/includeIf/filter/redirect/bare/sparse/fsmonitor/credential/promisor, config.worktree link·linked gitdir, 허용 file 출현·소실·동일 bytes 교체·위험한 중도 변경·marker 후 drift의 부정 시험을 직접 코드 확인. 기존 2프로세스 원자 claim 경쟁/SIGKILL/부분 파일 보존·재사용/경로 alias/원본 hash 부정 시험 유지.
- **R3 실제 로컬 실행 보고의 독립 집계**: 2026-10-31 합성/실제 구분 증거 `coordination/reports/TASK-013-ISOLATION-EVIDENCE.json`의 최신 `rework.actualRepository`에서 구현 commit `6165c934...` / 고유 후보 `ee29c1e80f5dbecc3b1e15e2529330a5` / `reservation=CLAIMED`, `sourceCopy=COMPLETE`, **473 physical files / 6,570,463 bytes**. `copiedFiles` 473개 sum bytes=6,570,463, 전부 hash/blob/단일 링크/원본과 다른 identity 증거 유효. `SOURCE_COPY_COMPLETE_ONLY` marker와 source map/tree/lease SHA 연결, 복제 전후 선택 source manifest SHA `4a9e5ce8e9e431d5671efbeb5fb3a78cc8e1e585e06cdc6812831aef1be1f4dd` 동일, Git metadata manifest SHA `86c7562e1fc5af2100e5d2e1b0f1748fe7388f1ad690fdebafa8cc293c716569` 동일. 원본 상태 clean 보고 및 기존 공유 컨테이너 2개 신규 생성 없음. 부모 디렉터리 mtime 전체 불변·전체 원본/비밀/캐시 불변을 주장하지 않으며 증거는 Codex 현지 실행/비식별 메타데이터; ChatGPT가 Windows 물리 파일을 재실행/직접 읽은 것은 아님. 도구 exit2는 **build 불허**, 독립 helper exit0은 **source-only 확인**임을 분리.
- **R4 집계**: `TASK-013-TESTS.json` 최신 `rework.finalFileResults` 26고유 파일 결과를 직접 재계산하여 **494 PASS/0 FAIL/0 SKIP** (기존23/402 + workspace3/92; 신규 focused36은 이92에 포함). 최초 458 및 재작업 실패 시도 35/1·84/8을 가산하지 않음. 마지막 합성 링크 권한 환경에서 92 PASS 인정. TypeScript/workspace/node syntax/diff-check PASS는 Codex 기록이며 ChatGPT가 현지 PC에서 재실행하지 않음.
- **지속되는 출시 P0**: 해당 후보는 `workspacePrepared=false`, `buildAllowed=false`, 실제 `node_modules`/offline Gradle dependency closure 복제0, 원본 상위 module resolution 탈출/SDK·JDK unknown writes 미차단, devLocal/native·ARM64 signed AAB·Play 미실행. 실제 Play 결제 계정 긴급 경고·개정 개인정보 고지/미성년·유료 탈퇴/법정 보존·Firebase/서명 입력·운영 Linux Node24.22.1·전체 writer fence/독립 백업/동일 키/외부 결제·삭제 watermark/RTDN·AI E2E도 미검증. TASK-013 소스복제 PASS로 운영 GO/실결제 가능 판단 금지.
- **다음 TASK-014**: 오프라인 package-lock/실제 설치된 공개 dependency를 정확히 대조하고, 원본 ancestor module resolution 탈출이 없는 **fail-closed dependency closure/분리 가능한 네이티브 빌드 입력**을 제한적으로 검증. 처음부터 독립된 Gradle/SDK cache를 무검증 대량 복제하거나 실키/서명/Play/운영을 건드리지 않는다. 앞서 만든 source-only 후보 `ee29...`는 한 번 생성한 증거이므로 재사용·삭제하지 않고, 현재 HEAD와 일치하는 새 고유 root에서만 준비 검토.
