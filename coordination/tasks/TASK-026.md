# TASK-026 — 승인된 공개 staging 1회 및 Debug AAB 실측 1회

작성: ChatGPT / 2026-11-01 KST
상태: **READY — OWNER-APPROVED ONE SHOT (PRECHECK 필수)**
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
