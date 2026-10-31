# TASK-014 — 격리된 Android 후보의 Node 의존성 폐쇄집합·상위 모듈 탈출 방지 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **READY**
- **Codex 권장 모델: GPT-6 Astra / Ultra** — package-lock/npm·Node/Metro/RN/Expo 모듈 탐색과 mutable Android native codegen 경계에 대한 금전/출시 보안 작업.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-013 R1~R4 **canonical source-only 한정 PASS** 기록 `d5e8e9e3117797b4e94ad1b1056ecf16d4aecf85` (이후 CURRENT READY 커밋 정상).
- **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER**. 기존 서명 Build·VerifyConfig 차단은 건드리지 않는다. 사용자 실제 Firebase/DPAPI/upload key/서명 파일이나 운영 Render/Play·고객·오디오·DB에 접근하지 않는다.

## 왜 다음 작업이 이것인가
TASK-013 재작업에서 실제 기준 Git repo의 정상 `extensions.worktreeConfig=true`, `config.worktree` 파일 없음 조건을 정밀 검사해 원본 공개 source **473파일, 6,570,463바이트**를 독립 물리 파일로 source-only 복제했고 원본 선택 파일/HEAD/index/config의 전후 해시·mtime을 대조했다. 신규 후보 root는 `.local-beta/play-candidates/ee29c1e80f5dbecc3b1e15e2529330a5`이다. **이 root는 이미 사용한 one-shot 증거로 보존**하며 재사용·수정·삭제·승격하지 않는다.

하지만 Node의 `require.resolve`는 복제본에서 의존성이 없으면 **상위 원본 repo의 node_modules**로 올라갈 수 있다. `android/settings.gradle`의 `require.resolve('@react-native/gradle-plugin/package.json', {paths:[require.resolve('react-native/package.json')]})` 및 Expo autolinking이 이 문제와 직결된다. `node_modules`의 메타데이터 제한 감사에서 이미 29,633개 일반 파일 / 490,270,220바이트 **하한**이 관찰됐으나 완전한 dependency closure, 라이브러리 내 생성 cache/비밀 제외 목록, file hash/물리 독립성, 오프라인 Gradle/SDK 쓰기 영역은 증명되지 않았다. RN settings autolinking·safe-area codegen 고정 경로는 `node_modules`가 독립 실파일로 복제되고 모듈 해석이 후보 밖으로 탈출하지 않는 한 안전하다고 판정할 수 없다.

**목표**: 비밀·운영자료를 열지 않고 정확한 Node/React Native 설치 의존성 inventory를 감사하며, 가능할 때에만 별개의 새 source 후보 안에 *불변 검증된 물리 dependency 입력*을 준비하고, `require.resolve`·Node module resolution의 조용한 원본 탈출을 fail-closed로 거부하는 검증을 수행한다. **실제 Gradle/native/debug APK/release/서명 실행은 이번 TASK에서 하지 않는다.**

## A — 명확한 출처/위험 경계
1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-012/013 결과/독립 검토, `TASK-013-ISOLATION-DESIGN.md`, `scripts/androidPlayPreflight.cjs`, `scripts/androidPlayIsolatedWorkspace.cjs`, `android/settings.gradle`, installed React Native/Expo settings plugin의 **공개 코드**, `package.json`, `package-lock.json`, `.gitignore`를 확인한다. `workspace:check`, HEAD/브랜치/clean 및 원격 ff-only 동기화, 실행 전 고유 temp/cache와 환경 allowlist부터 고정한다.
2. 기존 `ee29...` source-only 후보와 그 `lease.json`/marker/원본 증거는 **읽기/수정/복제/삭제/재개 없이 보존**. 새 도구의 실물 단일 후보 실험이 필요하면 구현 커밋 이후 새로운 source SHA로 **새 32hex 후보 root를 한 번만 원자 예약**한다. repo/소스/기존 `.local-beta`·`android/build`·Gradle cache·SDK·QA AVD/개인 출력과 동시 빌드 충돌 금지.
3. 기존 `node_modules`는 **해당 저장소의 설치된 공개 배포 의존성 경계에서만** 접근할 수 있다. 사용자 `HOME/USERPROFILE`나 외부 `~/.gradle`, Gradle 다운로드 캐시, Android SDK/JDK 내부, 자격증명/환경변수 값·외부 source/예전 생성물/개인 녹음·SQLite/기타 고객 자료를 새로 탐색·복사하지 말 것. `node_modules` 내 개인/자격/기록/캐시처럼 보이는 파일을 발견하면 경로/값을 노출하거나 임의 추적하지 말고 `DEPENDENCY_INPUT_UNTRUSTED`로 차단한다.
4. 네트워크/새 npm·yarn·pnpm 설치, `npm ci`/postinstall, 패키지 업그레이드, Expo doctor 온라인 진단, 새 Git source fetch, 외부 service·유료 클라우드 자원, 실제 signed AAB/Gradle variant·APK 실행 금지.

## B — lockfile·설치 트리의 정확한 의존성 감사
1. `package-lock.json`의 `lockfileVersion`, root direct/dev/optional/peer와 `packages` dependency closure, 설치된 `node_modules`의 `package.json`/entry/exports/imports/native module/Gradle plugin·autolinking 경로를 비교. **npm lock integrity는 출처 tarball hash일 수 있으므로 현재 펼쳐진 각 설치 파일의 SHA256이나 안전성을 이미 보장하는 것으로 오해하지 말 것.**
2. 파일/폴더/링크/파일명·크기·mode/ACL·경로 길이·복제 가능성을 제한된 metadata부터 조사. lock에 없는 extraneous package, Node loader external symlink/junction/hardlink, ancestor resolution, local postinstall-generated 파일, dynamic auto-link dependency, `node_modules/.cache`, Kotlin/CMake generated build와 shipped `build`의 의미를 구분. 모든 'build' 이름을 무작정 삭제해 **배포되는 JS**까지 없애거나 생성물 전체를 안전한 dependency로 간주하는 행동 둘 다 금지.
3. 정확한 파일 whitelist/allowlist와 SHA256 provenance를 만들 수 없는 의존성이 있다면 `BLOCKED_DEPENDENCY_ISOLATION` 유지; **파일을 억지 복사한 뒤 원본 source-only marker에 'PREPARED' 추가 금지**. Windows path/drive·case alias와 240자 초과, 빈 파일, symlink/junction/리파스 포인트, read-only ACL·native .node ABI/Win32-only install, package exports/Node ESM+CJS/Gradle include-build의 모호함은 명시.
4. `TASK-014-DEPENDENCY-INVENTORY.md`에 lock root/installed tree 상호 일치 여부, 실제 필요한 RN/Expo/Gradle plugin의 entry path, 읽은 범위와 절대 읽지 않은 Gradle/SDK/비밀 영역, 용량/파일수/난점과 `PASS/NOT_VERIFIED/BLOCKED`를 기록한다. 비민감 상대 경로와 공개 package/version만 보고; 외부 사용자 profile·환경값·source path/보안 credential 원문은 기록하지 않는다.

## C — 원본 module fallback을 실제로 차단
1. **격리 후보 하위 `workspace`에서 `require.resolve('react-native')`, `expo`, `@react-native/gradle-plugin`, `expo-modules-autolinking` 등과 transitive dependencies를 로드할 때** resolved realpath가 candidate 내부 독립 node_modules 또는 Node builtin 등 엄격한 허용 경로인지 검사하는 fail-closed admission을 설계하라. 현재 root가 원본 Git repo의 자손이라는 점을 전제로, 누락된 package가 원본의 상위 node_modules에서 해결되는 것을 **반드시 실패**시켜야 한다.
2. 실험은 먼저 완전히 독립된 작은 **합성 parent+clone+sentinel package** 두 폴더에서 수행: 불완전 clone→부모 패키지 fallback 발생→guard 거부, clone에 독립 복사 후 내부 entry pass, symlink/junction/hardlink·path alias/exports/ESM dynamic import·native `.node`/Gradle `require.resolve` 경로 부정 사례. loader/resolve 규칙을 시험하기 위해 실제 외부 네트워크·사용자 계정·Firebase/Play·원본 node_modules 스크립트를 실행하지 않는다.
3. Node만 guard한 결과를 `settings.gradle`·Expo Gradle plugin·Kotlin/Java ClassLoader·Gradle included build/CMake가 복제본 밖으로 파일을 읽고 쓰지 않는다는 증거로 확대하지 않는다. Gradle/SDK/OS external writers는 별도 `BLOCKED_NATIVE_ISOLATION`. 런처를 추가할 때는 trusted `node` 실행 전 loader/env/hook 주입을 차단하고, 현재 `scripts/buildAndroidPlayBundle.ps1`의 signing 차단을 우회하는 API/CLI 플래그를 추가하지 않는다.

## D — 오프라인 물리 복제 가능할 때만 제한 실행
1. 증거가 충분하고 리소스 상한을 만족하면 별도 구현 `scripts/androidPlayDependencyIsolation.cjs` 등으로 **새로운 source-only candidate**의 provenance/one-shot 소유자/marker를 확인한 뒤 *신규 별도 dependency stage*만 구현. 기존 TASK-013의 `SOURCE_COPY_COMPLETE_ONLY` 의미를 바꾸지 말고 `DEPENDENCY_INPUTS_COMPLETE` 같은 별도 상태를 사용하되, 미실행 단계는 표시하지 말 것. source clone의 whitelist/모드/owner/해시/lease가 동일한 채인지 검증. 임의 `--resume`/force/overwrite/cleanup 우회 금지.
2. 물리 복사: **원본과 공유 링크/리플링크 없이** O_EXCL fd 쓰기 및 각 파일 해시·nlink1·distinct file identity, 재검증/크기/mode, src 원본 메타데이터 보존. node_modules 전체를 무검증 copyDir로 복사하지 않는다. 승인 가능한 metadata/hash manifest 범위 밖은 단 한 파일도 복제하지 않는다. native generated path를 runtime cache로 잘못 복제하지 않도록 실제 package 내 유효한 build distribution과 mutable build를 구분하지 못하면 차단한다.
3. 대량 실행 시 먼저 파일 수/바이트/유효 공간/Win32 path 상한·최대 실행 횟수를 기록하고 **1개 실물 후보/1회 dependency stage**로 제한한다. 29,633파일/490MB는 기존 하한이지 확정 복사량 아님. 안전 상한 예: 파일 50,000개/총 1GiB/필요 여유 3GiB 이상(복제·실패/기존 자료 보존 여유), 허용된 후보 내부 유일 root. 용량/속도/하위 dependency closure가 불확실하면 실물 복제를 하지 않고 근거와 정확한 재개 조건만 보고. 공간 확보 명목의 캐시/원본 삭제 금지.
4. 부분 복제 오류/프로세스 강제 종료·동일 root 경쟁/이전 source marker 변조·dependencies digest drift·Git source 최신 HEAD 변경은 **새 build runnable COMPLETE로 표시하지 않고** 실패한 후보와 증거를 보존. 별도 source-only 이전 후보로 자동 fallback하거나 재사용하지 않는다.
5. 클론에서 안전한 Node metadata resolution만 성공해도 **Gradle/Expo build, devLocal resources, JS/Hermes AAB, 서명, 키, 실기기/Play 성공은 미검증**. 가능한 범위의 증거를 `NODE_DEPENDENCY_INPUTS_PASS` / `MODULE_RESOLUTION_CONTAINED_LOCAL`로 한정. 독립 Gradle cache·JDK/SDK/RN native build·OS writer 미증명이 남으면 `BLOCKED_NATIVE_ISOLATION`/ `NO_GO_SIGNING_WRAPPER` 유지.

## E — 부정 시험·산출물·협업
1. 합성 fixture(소규모)에서 정상/lock mismatch, 없어진 transitive package, extraneous import, `node_modules` ancestor fallback, alias/case, symlink/junction/hardlink, native .node, ESM import, Gradle `require.resolve`, path traversal/정규화, source/dep hash 바뀜, 취소·공간 부족·실패 중간 marker/2프로세스 경쟁/kill, 비밀번호·`google-services.json`/음성/DB sentinel 거부와 원본 before/after SHA·mtime을 시험. 원래 repo의 사용자 자료를 fixture에 쓰지 않는다.
2. 현재 TASK-013 실제 473개 공개 source 후보는 **완료해 보존한 provenance**이고 재개 가능한 build workspace가 아님을 명시. 새 후보가 없다면 이번 검사 결과는 `LOCK_AND_MODULE_GUARD_ONLY`/stage NOT_EXECUTED로 보고. 실제 기준 설치 의존성이 안전할 때만 한 개 신규 후보를 생성·검증하고 원본 출력/QA 자료를 보존. 이전 후보 root 사용·덮어쓰기·삭제 0.
3. `coordination/reports/TASK-014-DEPENDENCY-INVENTORY.md`: lock vs installed package/Gradle plugin 경계 및 위험·실물 복제 가능/불가능 이유, 무단 외부 Gradle cache 접근 0.
4. `coordination/reports/TASK-014-CONTAINMENT-TESTS.md`: parent fallback 반례/guard 거부/내부 패키지 성공, 실제 node_modules copy를 수행했다면 한정 범위의 독립 file hash/identity/byte count/marker, 현재 쓰기 경계에서 없는 OS 격리/SDK 증명과 다음 최소 단계.
5. `coordination/reports/TASK-014-TESTS.json`와 `TASK-014-RESULT.md`: 구현 SHA·작업별 `LOCK_CLOSURE_AUDITED`, `DEPENDENCY_COPY_PASS` 또는 `BLOCKED`, `MODULE_ESCAPE_GUARD_PASS_LOCAL` 또는 미입증, `GRADLE_CACHE/SDK_ISOLATION=NOT_VERIFIED`, `DEBUG_NATIVE_IN_CLONE=NOT_EXECUTED`, `SIGNED_AAB=false`, `PLAY_UPLOAD=false`, `PRODUCTION_GO=false`, 고유 테스트/실패 재실행·원시 증거 hash, 민감 자료 비접근 증거.
6. `npm run workspace:check`, `npx --no-install tsc --noEmit`, Node syntax/Jest 집중·Gradle signing gate/Preflight/workspace/버전/Firebase/Android 기존 정책 회귀, `git diff --check`. TASK-013 494를 새 테스트와 합산하지 않음. 실제 node_modules를 복제/검증했다면 반드시 file별 SHA/크기/독립성 증거와 `SOURCE_COPY_COMPLETE_ONLY`→별도 dependency stage 상태를 확인; 실행하지 않았으면 정직하게 기록.
7. `coordination/PROTOCOL.md`: 구현·테스트 commit 후 보고/CURRENT **REVIEW** 별도 commit, 원격 일반 push/HEAD SHA 재확인. Codex 자체 PASS·다음 TASK 자동 시작 금지. 설계 변경이 실제 서명/Google 인증/Gradle native 실행을 요구하면 해당 부분은 **BLOCKED**로 제출하고 실행하지 말 것.

## 절대 금지·출시 P0 유지
외부 Firebase/키/DPAPI·Play 업로드/게시/테스터/결제 계정 설정, `buildAndroidPlayBundle.ps1` `Build/VerifyConfig` 차단 해제 또는 실행, 실제 Gradle signed/internalPlayRelease/devLocal build·AAB/APK 설치, Android SDK/JDK·외부 Gradle cache·원본 node_modules mutable cache 삭제/수정, 실계정/고객/운영 DB·음성·원본 사용자료·유료 AI/실결제/RTDN 테스트, Render/Cloudflare/OpenAI 운영 변경, 대용량 무검증 복제/유료 다운로드/파괴적 Git/force push 금지.

Play Console **결제 계정 긴급 경고** 원인/판매 영향은 실제 소유자의 별도 확인이 필요. 개인정보 개정 시행일·기존87 사용자 고지·미성년/유료 탈퇴·법정 보존, 실제 ARM64/서명·Firebase 입력과 사용자 기기, 서버 Linux Node24.22.1/전체 외부 writer fence·독립 백업/동일 키/외부 결제·삭제 watermark/격리 실복원 등 운영 P0는 TASK-014의 Node 의존성 검증으로 해소되지 않는다.

## ChatGPT 검토
미검토. 실제 설치 dependency 파일의 출처와 내부/외부 경계, 원본 상위 module fallback 자동 차단 여부, 임의 link/외부 cache·비밀 입력 유입 금지, 대량 복제/단일 source 후보·별도 dependency marker/보존 증거, 빌드·서명 차단을 확인해 PASS 또는 REWORK 결정.
