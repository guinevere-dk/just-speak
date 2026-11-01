# TASK-026 — 승인된 공개 staging 1회 및 Debug AAB 실측 1회

작성: ChatGPT / 2026-11-01 KST
상태: **REWORK — BLOCKED_PRECHECK; 사용자 C:\b 준비 대기, 기존 공개 복사·Debug 승인 유지**
권장 모델: **GPT-6.1 Sol / High**
브랜치: codex/isolated-learning-transfer
선행: TASK-025 PASS; 구현 a217d7fab1a7ee3c63e6be0ce37d87fb1348a513.
사용자 승인 기록: reports/TASK-026-AUTHORIZATION.md
불변: SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.

## 범위
더 이상의 전수 정적 분석이 아니라 **새 외부 root에 PUBLIC 파일 물리 복사 최대 1회 + 사전 조건 충족 시 disposable Debug key로 :app:bundleDebug 최대 1회**를 실측한다. 사용자 승인은 둘 다 명시됐지만 선행 안전검증 실패 시 자동 실행하지 않는다.

- 승인 원본 파일 집합: **14,918개 / 157,969,783bytes** (source469/dependency14,449).
- 기존 공개 manifest: artifacts/task-025-rn-01/actual/public-manifest.json; SHA256 f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910.
- RN exact 공개 정책: scripts/androidRnPublicFiles.json; SHA256 13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1.
- package-lock SHA256 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997.
- **단일 신규 root: C:\b\t025-a217d7f-f240a08d**. 이미 존재하면 중단. 새 대체 경로 자동 선택 금지.
- 빌드: **:app:bundleDebug 1회만**, com.justspeak.app / 1.1.9(88) / arm64-v8a / Debug auth·AI·billing·transfer flag OFF. 기존 Play upload signing key는 절대 사용 금지.
- 승인 파일 수/bytes는 정확히 위 집합. 절대 ceiling 50,000 files / 1GiB / 단일 파일16MiB, 후보 최대10GiB, 작업 전 여유18GiB·작업 중8GiB 이상.

## 1. 코드·안전 사전검사
1. AGENTS.md, docs/WORKSPACE.md, coordination/PROTOCOL.md, CURRENT.md, TASK-018~025 보고서, TASK-025 manifest와 정책, 승인 문서 읽기. npm run workspace:check, git clean status/fetch/ff-only/remote SHA. dirty·분기/설명 안 된 변경이면 STOP.
2. 기존 scripts/androidPlayIsolatedStage.cjs의 SYNTHETIC_FIXTURE_ONLY 및 signing wrapper Build/VerifyConfig NO-GO는 **절대 해제하지 않는다**. 이번 승인된 파일 집합과 root에만 동작하는 한정 one-shot 실제 복사/Debug runner를 별도 최소 구현하고 focused negative tests를 먼저 통과. 임의 path/manifest copy 범용 API, 미검증 secret 탐색, root override/guard bypass 금지. 앱/서버/Gradle/서명/Firebase/상품/버전/lock 수정 금지.
3. 실행기와 tests **구현 commit 먼저 만든 뒤 clean HEAD**에서 실제 단발 실행. TASK-025 이후 coordination·새 runner commit으로 sourceSha가 달라지더라도 복사할 **14,918개 각각의 path/kind/bytes/SHA256**과 lock/RN policy가 승인된 원본과 완전히 같아야 한다. clean HEAD와 sourceSha 계약이 충돌하면 현재 구현 HEAD를 반영한 새 ignored manifest 생성, 14,918개 전체 비교 및 새 manifest digest 기록; 파일 내용 하나라도 달라지면 STOP. preflight clean/identity 조건을 우회 금지.
4. 원본 workspace/node_modules/Git·개인 테스트/키/DB/녹음/기존 APK/AAB/후보/cache는 수정/정리/복구·복사 원본 재활용 금지. 새 ignored artifacts/task-026-*에만 로컬 검증 증거 생성.

## 2. 공개 물리 복사 — 최대 1회
1. root parent/leaf의 절대 realpath·비존재·소유/ACL·symlink/junction/reparse·hardlink·claim 경쟁·240자 최종 경로를 검사. 부모 C:\b가 없으면 임의 생성하지 않고 STOP. Windows ACL/reparse/원본 write 격리를 검증할 수 없으면 root를 만들기 전에 BLOCKED_PRECHECK.
2. 승인된 14,918개만 Git blob/worktree bytes, source identity, size, SHA256, lock/version/integrity, RN policy, file nlink1, ancestry 등을 재검증. .env·private 키/DPAPI/Firebase client·고객 DB/녹음/보존 APK·cache/기타 설치파일 조회·복제 금지.
3. root 원자 exclusive claim 후 실제 physical copy **단 한 번**. 전 파일 O_EXCL, source pre/open/post identity·SHA·mtime, dest SHA/size와 서로 다른 physical identity 확인. 모든 파일의 dependency 상대 경로와 표준 Node/Expo resolver가 후보 내부만 가리키는지 확인. hardlink/reflink/symlink/복사 재개/자동 수정/overwrite 금지. 실패하면 partial·비민감 증거 보존하고 STOP.
4. 후보 전용 Gradle/Temp/Home/USERPROFILE/ANDROID_USER_HOME/npm/Metro cache 및 모든 generated/native outputs를 한정. 원본 write 차단/검증, outside output escape 차단. 단순 전후 hash만으로 hostile filesystem race까지 증명했다고 주장 금지.

## 3. Debug AAB 실측 — 조건 충족 시 최대 1회
1. PUBLIC_STAGE_PASS + root/output/source write isolation PASS + 기존 승인 JDK/SDK/NDK/Gradle 및 offline Maven 의존성 사용 가능성이 확인된 경우에만 실행. 공유 cache가 삭제됐을 수 있으니 미리 확인. 필요한 도구가 없으면 DEBUG_BLOCKED_MISSING_OFFLINE_TOOL/DEPS.
2. **새 SDK/JDK/Gradle/Maven/npm/EAS 다운로드 또는 설치는 승인되지 않았다.** Gradle wrapper가 distribution 다운로드를 시도할 상황이라면 시작 전 STOP. 네트워크/자동 retry 금지. clean child 환경에서 모든 HOME/USERPROFILE/Gradle/Temp/Metro/Android user home·outputs를 후보 내부로 지정하고 개인 Gradle init/secret 환경·Firebase·Play upload key를 상속하지 않는다.
3. 오직 후보 android에서 :app:bundleDebug **한 번** 호출. --offline, --no-daemon, --no-problems-report, --no-configuration-cache, --max-workers=2, --console=plain 등의 안전 옵션. 별도 --dry-run, Release task, 여러 variant, 자동 재시도 금지. 새 disposable Debug key만 후보에 생성. mixed variants/원본·외부 쓰기/비밀 요구 발생 시 STOP.
4. 성공 시 AAB sha/bytes, binary manifest com.justspeak.app / version1.1.9(88) / debuggable=true / targetSdk, ARM64 .so, Hermes bundle magic, Debug 인증서/jarsigner 검증. 검증 도구가 없으면 NOT_VERIFIED. 이전 TASK-018 AAB/root 재사용 금지.
5. 실물 copy count·bytes·source/dest SHA/identity·실제 Gradle invocation count·exit·AAB identity, source/선택 dependencies 전후, candidate 공간·여유, cache/output containment, GO/STOP 원인을 남긴다. root/partial/AAB/Debug key와 원시 log는 보존하고 Git commit 금지.

## focused 검증 및 보고
- 신규 executor 부정 검증: 잘못된 root/manifest/policy/lock/byte, secret traversal, symlink/hardlink/reparse/ACL/반복 claim, partial, file identity, output escape, secret env, stage fail이면 Gradle0, offline 도구 누락, 요청 task 단 하나. 기존 fixture copier·public manifest·wrapper NO-GO 관련 테스트 + workspace:check/tsc --noEmit/node --check/git diff --check. EPERM 링크 테스트는 SKIP/NOT_VERIFIED.
- 보고: coordination/reports/TASK-026-RESULT.md (구현 SHA, 실제 copy/빌드 실행 횟수, 전·후 hashes, 누락/오류/STOP, Debug AAB 증거, 수동 검증 미완료, 부분 보존). 상태는 BLOCKED_PRECHECK / PUBLIC_STAGE_FAILED / PUBLIC_STAGE_PASS_DEBUG_BLOCKED / DEBUG_AAB_SMOKE_PASS 중 사실대로.
- 구현 commit → 사전 검사·단발 실측 → RESULT/CURRENT REVIEW **별도 commit** → 일반 push·remote SHA 확인 후 중단. Codex 자체 PASS/다음 TASK 발행 금지.

## 절대 제외
실제 internalPlayRelease/Play upload signed AAB, 기존 Play keystore/DPAPI/Firebase private config, 실기기/계정·실결제·RTDN·Render/운영/고객 DB/녹음/AI, SDK/npm/Gradle/Maven 의존성 신규 다운로드, 다른 root·기존 APK/AAB/cache/fixture 삭제·수정, elevated ACL 변경, git reset/clean/force push. 성공한 Debug도 **Play에 올릴 수 있는 Release AAB가 아니다**. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false 유지.


## ChatGPT 판정 및 REWORK — 2026-11-01 KST

**최종 판정: REWORK (안전한 STOP은 적절, TASK-026 전체 목표는 미달성).**
- 검토 구현 fe9436a8066fd80a8e56ddb08c26e81b52aafdb5, 보고 b745b959f0fe51d174671b3647c0c392c3f00461.
- C:\b 부재가 Windows 실제 ENOENT로 확인되어 root·staging·Gradle·Debug key 생성 전 멈춘 것은 **PASS 범위의 사전검사**다. 실제 물리 복사0/Gradle0/Debug key0, 사용자의 one-shot 승인은 전혀 소진되지 않았다.
- 신규 모듈 scripts/task026PublicStagePrecheck.cjs는 read-only observer뿐이며 parent가 존재해도 항상 NATIVE_ACL_REPARSE_SOURCE_FENCE_NOT_VERIFIED로 차단한다. 실제 one-shot 물리 copier/Debug 실행기는 아직 **NOT_IMPLEMENTED**. 신규14+기존26 테스트40 PASS/0 FAIL/3 SKIP는 실행기 작동을 증명하지 않는다.
- 불필요한 차단의 근본 원인: ChatGPT가 존재 여부를 검증하지 않은 C:\b를 필수 사전 부모로 지정하면서, 생성 작업은 불허하고 사용자에게 미리 준비를 요청하지 않았다. 이를 사용자에게 설명했다. 다른 자동 대체 root/권한 상승은 금지.

### 재작업 선행 조건 — 사용자 손으로 C:\b만 준비

1. **소유자 PC의 일반 권한 Windows PowerShell에서 빈 C:\b 디렉터리 한 개만 생성**하고, leaf C:\b\t025-a217d7f-f240a08d는 생성하지 않는다. 기존 경로가 이미 있으면 덮어쓰거나 정리하지 말고 현재 상태를 보고. 접근 거부 시 관리자 권한/ACL 변경을 무단 시행하지 않는다.
2. Codex는 사용자 준비 확인 또는 안전하게 존재 확인 후에만 REWORK 이어서 진행. **이 REWORK 문서 자체는 Codex의 C:\b 자동 생성/ACL 수정 승인이 아니다.** 사용자가 디렉터리를 만들기 전에는 외부 root 생성/실제 복사/Gradle 모두 중단.
3. 같은 TASK-026 ID에서 재작업하므로 새 TASK-027을 만들지 않는다. 승인 입력14,918파일/157,969,783bytes 및 manifest/policy/lock fingerprint, 고정 새 leaf, 공개 staging 최대1회/Debug 최대1회는 이전 AUTHORIZATION과 동일.

### 반드시 완수할 구현 범위 (부모 존재 후)

1. 기존 사전검사 코드를 단순 반복하지 말고, **정확한 승인 leaf와 manifest에만 허용되는 실제 물리 파일 copier**와 확인 가능한 Windows root/ACL/reparse·원본 write 경계 검사를 구현. 기존 fixture-only stage와 NO_GO_SIGNING_WRAPPER 차단은 유지한다. 실제 사용자 Windows에서 단순 Node metadata로 검증 불가한 보안 사실을 PASS로 과장하지 말되, 정상적인 파일/ACL/링크 조건까지 무조건 실패하는 observer로 끝내서는 안 된다.
2. 소규모 synthetic 경로에서 copier atomic exclusive claim, 실제 소스·목적지 sha/size/identity, 부분 실패·중복 claim, 읽기/쓰기 경계·비밀 입력·상한·오염된 환경·해시 drift를 **실행기 코드 자체로** 검증. 기존 tests 통과 숫자만 재활용하지 말라. 권한 문제가 남으면 정확한 시스템 blocker를 명시해 STOP.
3. 구현 커밋 먼저 만들고 clean HEAD를 준비한 뒤, 사용자 승인 manifest와 실제 선택14,918개 각각의 relative path/kind/bytes/SHA256 완전 동일성을 다시 확인. sourceSha는 정상 새 HEAD로만 재핀; 실물 파일 내용 변경이면 STOP/재승인. 허용 root parent·leaf 안전성/후보 독립성·디스크 여유 검증 후 승인 leaf에 공개 파일 최대1회 물리 복사 및 hash 증거. 새로 다운로드·설치하거나 기존 후보/캐시를 쓰지 말 것.
4. PUBLIC_STAGE_PASS 시에만 기존 offline 도구 존재·clean child environment·Gradle/TEMP/Metro 등 write containment을 확인해 disposable Debug :app:bundleDebug 최대1회. **오프라인 Gradle distribution/의존성 누락 시 stage 완료 뒤 DEBUG_BLOCKED_MISSING_OFFLINE_DEPS로 STOP**, 무단 설치/다운로드·재시도 금지. Debug 가능 시 실제 AAB manifest/Hermes/ABI/Debug 인증서 검증.
5. 실제 각 단계의 실행 횟수·중단 사유·hash·partial 보존과 설치/Gradle 외부 출력 경계 등을 coordination/reports/TASK-026-RESULT.md에 *기존 보고를 보존한 채* 후속 REWORK 검증으로 구분하여 업데이트. 새 implementation commit과 REVIEW report commit을 분리하여 원격 확인하고 중단.
6. 기존 TASK-026의 원천 금지(Play release/Firebase/private key/운영/실계정/기기·Play 업로드, package 변경, force-push, 기존 artifact 정리)는 계속 유효. 출시는 여전히 BLOCKED_RELEASE_PATH.

### 중단 조건
- 사용자 소유자의 C:\b 미준비/권한 거부, root leaf 충돌·링크/원본 write 경계 미검증, 파일 단위 승인 내용 drift, 부족한 디스크/오프라인 Gradle·SDK 의존성, 서명/Firebase 요구/외부 캐시 쓰기 위험은 모두 **작업 확대 없이 정확한 blocker를 보고**한다.
