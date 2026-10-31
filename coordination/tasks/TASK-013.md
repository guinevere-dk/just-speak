# TASK-013 — Play ARM64 서명 빌드용 독립 작업공간·원자 예약·Native 출력 격리 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **READY**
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
미검토. **기존 wrapper 서명 차단 유지**, 복제본 안에서 실제 고정 RN/CMake/캐시까지 격리했는지/부분 proof를 실제 proof로 포장하지 않았는지, 동시 root·중단/재개·source hash/원본 보존, 실제 secret 접근0/운영 NO-GO를 독립 검토하여 PASS 또는 REWORK 판정.
