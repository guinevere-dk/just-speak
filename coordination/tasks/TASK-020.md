# TASK-020 — Play Release 격리 staging 실행기 구현·합성 실파일 검증 (실키/빌드 전)

- 작성: ChatGPT / 2026-11-01 (Asia/Seoul)
- **상태: PASS (synthetic staging 한정)**
- **권장 모델: GPT-6 Astra / High.** 소스·dependency 파일 복제와 링크/충돌/비밀 입력 경계의 실제 구현. 모델이 필수는 아니지만 차이가 있다면 보고.
- 저장소/브랜치: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`.
- 선행: TASK-019 제한적 PASS. 구현 `723d40eac782c110f72777b8f9d7c8f9e520403a` / 보고 `7834f2b735f39d727bb5560b67f6fab46edf4eae`. 이 TASK를 발행한 새 원격 HEAD로 ff-only 후 실행.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER 유지.** 이번에 실제 사용자 PC의 외부 release root를 만들거나 signer를 호출하는 권한은 없다.

## 목표 — 종이 계약에서 실제 staging 코드로 한 걸음

TASK-017의 실제 DevLocal APK와 TASK-018의 실제 Debug AAB로 독립 짧은 root의 Android 빌드가 가능함을 확인했다. TASK-019에서 `internalPlayRelease`의 비실행 plan과 예상 경로를 고정했지만 **외부 root 원자 예약, 안전한 공개 source/dependency 복사, 실패 시 보존**을 수행하는 실행 코드는 없다. signing wrapper `Build`/`VerifyConfig`는 의도적으로 차단 중이고 Release taskGraph/서명·Firebase도 미검증이다.

**이번 작업에서 코드를 실제 구현하고, 저장소 내부 합성 fixture의 실물 파일로 동작을 검증하라.** 같은 계획을 새 보고서로 다시 요약하는 작업이 아니다. 성공해도 `STAGE_FIXTURE_PASS`만 주장할 수 있으며 실제 Release 후보/source/dependency staging 또는 signing AAB가 완료됐다는 주장은 금지한다.

## 1. 시작 및 범위

1. `AGENTS.md`, `docs/WORKSPACE.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-017~019 RESULT/VALIDATION, `TASK-019-RELEASE-EXECUTION-CONTRACT.md`, `scripts/androidPlayPreflight.cjs` 및 `scripts/androidPlayReleasePlan.cjs`와 기존 signing wrapper를 읽는다. 작업 전 `npm run workspace:check`, Git status/fetch/ff-only; 충돌·미커밋 상태면 BLOCKED.
2. 수정 가능한 범위: **새 `scripts/androidPlayIsolatedStage.cjs` 하나**(또는 그에 준하는 작고 동일 책임의 파일), 명시적인 집중 단위 테스트, 필요한 최소한의 `androidPlayReleasePlan.cjs` contract 필드 수정, 보고서. 필요 없으면 기존 plan을 바꾸지 않는다. 앱/서버 코드, Gradle, Firebase, signing wrapper, 상품/정책/버전/의존성·package-lock은 변경 금지.
3. 기존 `C:\opbuild\myopic-297568d6` / `C:\opbuild\myopic-e091cb37`의 APK/AAB/로그/캐시는 **읽기·수정·정리 대상 아님**. TASK-019의 `C:\b\p<token>`은 **제안 문자열일 뿐 승인된 실제 경로가 아니다**. 새 외부 short root 생성/존재 탐색, 실제 canonical `node_modules` 전체 복제·Gradle/native 실행 금지.

## 2. 실제 staging 실행기 — 비밀 전 단계만

1. `androidPlayReleasePlan.cjs`가 기존 Preflight를 통과한 뒤의 **검토된 public source/dependency manifest**를 stage 입력으로 받는 작고 독립된 copier/claim 함수를 구현. TASK-018의 공개 source/dependency 물리 복제 원칙을 재사용하되 개인 .env, npm 자격, DPAPI/PKCS12 key, Firebase private config, 고객 DB/음성, 기존 outputs/cache/과거 후보는 입력으로 받아서는 안 된다. 알 수 없는 파일/누락은 fail-closed.
2. 이번 실행의 **유일한 write-root는 저장소 내부 `artifacts/task-020-*`에 생성하는 새 합성 fixture**다. 프로덕션 외부 경로를 CLI 인자로 받아 쓰는 진입점은 만들지 말라. 순수 함수/라이브러리는 향후 검토된 실제 launcher가 재사용할 수 있도록 만들되, 기본 CLI는 `STAGING_NOT_AUTHORIZED`로 거부하거나 비실행 plan만 출력한다. 테스트에서만 허용된 fixture root를 명시적으로 주입한다.
3. 선행 조건을 강제: 고정 source SHA/manifest, empty/unused destination, 정규 절대경로·실제 ancestry 안전성, symlink/junction/reparse/hardlink 및 destination/source 중복·parent escape 거부, 파일 수/bytes/디스크 한도, 타 빌드와 동일 token/실행 root 중복 claim 거부. 플랫폼에서 검증 불가능한 링크/ACL/OS 동시성은 `NOT_VERIFIED`로 구별하고 **안전성을 가정해 허용하지 않는다**. 필요하면 `BLOCKED_STAGING_ISOLATION`을 명확히 반환하라.
4. 새 root claim은 실패/경쟁 시 기존 파일을 건드리지 않는 atomic create/exclusive 방식을 우선. 복사 중에는 기존 파일 overwrite, 원본 write, symlink traversal, secret inheritance 금지. 파일별 source SHA256/크기와 destination SHA/size를 비교하고 공개 상대경로·source provenance·생성 파일 수/총 byte·실패 단계가 기록되는 redacted manifest/JSON만 만든다. 실제 파일 내용·private 위치·계정값은 로그/보고서에 싣지 않는다.
5. 복사 실패 또는 검사 실패 시 **부분 생성 fixture를 자동 삭제/재사용/덮어쓰지 않는다**. 상태 `BLOCKED_STAGING_ISOLATION` 및 정확한 비민감 단계/오류 근거를 남긴다. 이미 존재하는 sentinel의 해시/mtime 유지, 원본 source 변경 없음, stage 재실행 거부를 입증. 새로운 cleanup 엔진·전체 OS sandbox·권한 상승을 만들지 않는다.
6. 환경변수/옵션에 signing, Firebase, execute, `bundleInternalPlayRelease`, 개인 파일 경로를 넣으면 **값/getter를 읽기 전에** 거부한다. Gradle, Node child process/PowerShell, 네트워크, 개인 키/외부 source의 존재 확인 모두 금지. 이 함수는 Release signing launcher가 아니라 staging 전반부의 작은 부품임을 코드와 결과에 명시한다.

## 3. 집중된 실파일 검증

- 새 **저장소 내부 synthetic fixture**만 만들어 실제 공개 가짜 source+dependency+작은 Maven-like 파일을 stage해본다. source manifest와 출력 hash/bytes, 빈 root 원자 claim 및 동일 token 재시도 차단, 중단 후 sentinel·source 불변, partial 보존, path traversal·절대경로/대소문자 혼동·symlink/junction/hardlink, private/invalid input, 병렬 claim 중복을 **가능한 환경 범위에서** 검사한다. Windows 권한으로 symlink creation이 실패하면 해당 조건을 별도 SKIP/NOT_VERIFIED로 기록하고 다른 방식의 PASS로 치환하지 않는다.
- 최대 한 번의 실제 fixture stage 성공과 필요한 집중 부정 검증만. canonical 공개 node_modules 2만~3만 파일 대량 복사, Gradle `--dry-run` 포함 Android plugin 실행은 이번에 하지 않는다. 앱 전체 Jest 수를 부풀리는 대규모 무관 회귀 금지.
- `scripts/buildAndroidPlayBundle.ps1`의 `Build`/`VerifyConfig` 무조건 NO-GO, `android/app/local-fast-development.gradle`의 좁은 Debug 예외와 Play/release/mixed 거부는 source/AST 또는 기존 focused test로 확인. **차단 해제나 릴리스용 임시 예외 금지**.
- `npm run workspace:check`, `npx --no-install tsc --noEmit`, 신규 CJS `node --check`, 관련 Jest, `git diff --check`. 실행 환경·권한 때문에 검증하지 못한 항목은 실제 수치를 포함해 NOT_VERIFIED/SKIP로 기록.

## 완료 조건과 보고

1. 재사용 가능한 **실제 파일 staging 코드**가 synthetic fixture에서 동작하고, 안전하지 않은 path/input/collision에 fail-closed. 구현이 단순 계획 문자열 출력에만 머무르면 미완료.
2. `coordination/reports/TASK-020-STAGING-EVIDENCE.md`: 실제 synthetic 입출력 count/bytes/SHA·claim/검사/오류/보존 결과, 구현된 보장과 미검증 OS/실제 외부 경계, 다음 실제 승인 범위. 사용자 파일이나 개인 경로를 쓰지 않는다.
3. `coordination/reports/TASK-020-RESULT.md`: 변경 파일·구현 SHA·고유 테스트 결과·SKIP/부수 변경, 정확한 다음 blocker. **STAGE_FIXTURE_PASS** 또는 **BLOCKED_STAGING_ISOLATION**. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false`.
4. 새 로직으로 실제 candidate를 만들기 위해 필요한 **다음 단 하나의 owner 승인**(구체적 새 root와 공개 source/dependency file 범위·복제 상한/재취득, 비밀/서명은 별개)을 제안. 실제 signing·Firebase·Play versionCode·법률/Render/실기기·실거래는 계속 NOT_VERIFIED.
5. `coordination/PROTOCOL.md`대로 구현/검증 커밋→RESULT/CURRENT **REVIEW** 별도 커밋→일반 push/원격 SHA 확인. Codex가 PASS/다음 TASK를 선언하지 말 것.

## 금지와 보호

서명키/DPAPI/Firebase 개인 원본 접근, 실제 외부 root 생성/복사, 실제 Android 빌드/네이티브 실행/서명/업로드, Play/테스터·상품·환불/Render/계정/AI/RTDN/고객 DB·녹음 접근, private/시스템 파일 탐색, 앱/서버/Gradle 보안 정책 변경, SDK/npm/EAS 유료·자동 설치, 과거 APK/AAB/후보/복구자료·공유 cache 삭제/덮어쓰기, `git reset --hard`/`git clean`/force push 모두 금지. 실제 파일을 복사할 권한은 **저장소 내부 새 합성 fixture**로만 한정한다.

## ChatGPT 최종 검토 — 2026-11-01 (Asia/Seoul)

- **판정: PASS — TASK-020의 저장소 내부 synthetic staging fixture 구현·시험에 한정.** 구현 `a22e1fda2ab4f4fb448756a2cd9bf28165a20d9d`, 보고 `b5a6b43b603164d8739ae145061212308b23a715`, 원격 HEAD 확인 후 코드 diff와 RESULT/STAGING-EVIDENCE/VALIDATION을 지시서 조건에 대조.
- 실제 source/dependency/Maven-like 합성 3파일·107bytes를 한 번 stage한 근거, exclusive mkdir/open·source/destination SHA/size·identity, 재호출 EEXIST, 부분 실패와 sentinel/source 보존, 동시 worker2개 claim 경쟁을 확인. 기존 release wrapper·앱/서버/Gradle/서명/Firebase 정책 미수정, CLI는 STAGING_NOT_AUTHORIZED 유지.
- 최종 선택 **14 PASS / 0 FAIL / 2 SKIP**, TypeScript/workspace/CJS/PowerShell AST/diff check 통과 보고. 2 SKIP은 Windows junction/hardlink 생성 EPERM. 첫 대소문자 부정 시험 입력 수정 후 해당 시험만 재실행했으므로 **최종 전체 suite 일괄 PASS 증거는 아님**. ChatGPT가 사용자의 Windows에서 원시 fixture를 직접 실행한 것도 아님.
- **새 규모 위험**: manifest 파일 충돌 검사에서 이미 등록된 모든 경로를 매번 훑는 O(N²) 구현이 있어 실제 수만 개 dependency에서 성능 미검증. 또한 경로/확장자/16MiB cap와 실제 공개 입력 closure가 맞는지 미확인. 3파일 PASS는 대규모 실제 staging 안전이나 속도를 입증하지 않는다.
- `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH` 유지. 실제 외부 root/ACL/비정상 reparse/적대적 동시 교체, private signer·Firebase, Release taskGraph 및 Play Console versionCode·법률/운영/실거래 P0는 별개. 제안 `C:\b\p020-7b61c84e`는 소유자 승인/확인된 경로가 아님.
- 다음 TASK-021은 **실제 설치 공개 파일 목록·stager 규칙의 차이 및 O(N²) 성능 개선**을 대상으로 소스/의존성 read-only·focused test만 READY. 실제 외부 복사·Gradle/서명/업로드는 별도 owner 승인 전에 실행하지 않는다.
