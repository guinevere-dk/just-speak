# TASK-026 — 승인된 공개 staging 1회 및 Debug AAB 실측 1회

작성: ChatGPT / 2026-11-01 KST
상태: **REWORK — native1회·Gradle PUBLIC cache1회 추가 승인 완료; 실제 GO 사전조건 필수**
권장 모델: **GPT-6 Astra / Ultra (이번 Windows native security 진단에 한정; 일반 작업은 GPT-6.1 Sol / High)**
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


## ChatGPT REWORK 판정 추가 — 2026-11-01 KST / ACL gate 및 실행기

검토: 저장공간 감사 원격 9a7d2bc4dd094951cd9f6976da97bc194061e0d0; Windows 부모 ACL gate 구현 27bdb5f13641b50d1cc9cff75a3f197ddf75bff3; REVIEW a6db2b459a959884561b520841e947fec04915e5.
- **결론: TASK-026 REWORK 유지**. parent native gate의 안전한 STOP은 타당한 부분 성과다. 보고된 49 PASS/0 FAIL/3 SKIP는 preflight·기존 회귀에 한정되고 실제 공개 복사0/Gradle0/Debug key0. 원 승인된 단발 실행 권한은 아직 사용되지 않음.
- C:\b는 존재, 소유자는 현재 사용자, leaf 부재, 관측된 조상 reparse 없음. 다만 C:\b의 inherited Authenticated Users(S-1-5-11) **Modify**가 현재 conservative gate를 차단한다. 해당 ACE만으로 실침해 발생이나 최종 effective access를 단정하지 않되, 다른 사용자에 의한 parent 교체 가능성을 검증하지 않고 gate를 해제하지 말 것.
- 승인 입력14,918개/157,969,783bytes의 현재 내용·Git source/lock/RN policy 일치 보고를 확인. actual Debug/Native closure·Win ACL sandbox·JDK/Gradle offline availability는 아직 NOT_VERIFIED.
- **ACL 조정 권한은 사용자가 아직 명시적으로 승인하지 않았다.** 기존 승인 TASK-026-AUTHORIZATION은 공개 파일 한 번 복사와 Debug 한 번 실행만 허용하며, C:\b DACL 변경·권한 상승·다른 root에 대한 허가는 포함하지 않는다.

### A. 별도 owner ACL 승인 전 — 구현은 진행 가능, 외부 쓰기 금지

1. Codex는 기존 TASK-026 ID REWORK의 정확한 root·input manifest·one-shot 제한을 유지하고 *실제 실행기 구현과 집중 부정 테스트*를 수행할 수 있다. C:\b ACL 수정/계승 변경, 기존 root 새 leaf claim, 실물 approved PUBLIC staging/Gradle/Debug key는 **owner 승인 및 사전검사 PASS 전 모두 금지**.
2. 현재 보수적 ACL gate를 무조건 PASS로 바꾸거나, Authenticated Users group을 “현재 사용자만”으로 가정해 무시하지 않는다. code의 ACL writeMask 판단과 실제 ACE 상속/deny 의미를 검토하되, 보다 정확한 안전 판단을 입증하지 못하면 STOP 유지.
3. 구현 성공을 위해 14,918개 입력 전체 복사를 바로 시도하지 말고 소규모 독립 synthetic fixture에서 atomic exclusive root, hash/identity, partial·재사용/동시 claim, source write fence, clean child env, executable path/root containment, offline missing tools의 fail-closed tests를 먼저 끝낼 것.
4. 사용자 승인 없이는 권한을 고치려는 PowerShell icacls/Set-Acl/보안 ACL 복원·쓰기 명령도 **실행하지 않는다**. 읽기 전용 ACL snapshot/SDDL fingerprint·경로의 직접 child 존재 여부 같은 좁은 안전 조회는 허용하되 사용자 식별자·원시 SDDL은 ignored evidence에만 보관. 다른 폴더는 관찰·변경하지 않는다.

### B. owner에게 요청할 추가 명시 승인 — C:\b 한정

승인이 제공된 뒤에만:
1. **C:\b 한 디렉터리**의 현재 owner/current user SID, SYSTEM, Administrators 및 broad write ACE를 좁게 재확인하고 기존 DACL을 로컬 ignored 백업으로 보존한다. C:\b 안에 예상하지 못한 항목이 있거나 parent ancestry 경계가 애매하면 ACL 변경/실제 staging 모두 STOP.
2. 현재 로그인 사용자와 SYSTEM/Administrators의 필요한 권한을 먼저 확인·보존한 다음, C:\b에만 상속된 **Authenticated Users 등 비신뢰 그룹의 쓰기/수정 권한**을 제한한다. C:\ 루트, 기존 다른 디렉터리, 고객 데이터, 동급 부모, 사용자 프로필 ACL은 변경하지 않는다. **재귀 적용, 광역 Everyone Allow, 소유권 강제 변경, 불필요한 관리자 권한 상승 금지.**
3. 변경 후 DACL owner/effective write groups/leaf 비존재·원본/후보 경계를 read-only 재검증한다. 변경 실패 또는 원상 복구 필요 시 임의 추가 조치 없이 STOP/보고. ACL 승인만으로 실제 copy/Debug/Windows hostile race 전체 GO는 아님.
4. TASK-026 실행기 구현·실제 parent/source-output isolation 및 offline 도구 체크를 통과하면 **기존의 미소진 승인 범위 내** 공개 복사 최대1회 + disposable Debug 최대1회 가능. content drift/new dependencies/tool download/secret demand는 별도 승인 없이는 STOP.

### 사용자에게 필요한 결정
**C:\b 디렉터리 하나에 한해, 현재 계정·SYSTEM·Administrators 권한을 보존하고 Authenticated Users 등 다른 계정의 Modify/Write 권한만 제한하는 ACL 조정을 승인할지 확인.** 이 승인 전에는 파일 복사·빌드/ACL 변경 0을 유지한다. TASK-027 자동 발행 금지.


## 2026-11-01 — ACL 변경 사용자 추가 승인 (동일 TASK-026 REWORK)

**승인 확정**: 사용자 "승인한다". 범위 및 금지 조건은 coordination/reports/TASK-026-ACL-AUTHORIZATION.md를 따른다. 이전 문단의 "ACL 변경 승인 대기"는 역사적 기록이며 현재는 **C:\b 한 폴더의 제한된 DACL 변경만 승인된 상태**다.

### 시행 순서
1. 시작 전에 AGENTS/PROTOCOL/CURRENT/TASK-026·두 AUTHORIZATION 문서 확인, Git clean/remote ff-only 및 workspace:check. 새 TASK 번호를 만들지 않는다.
2. 기존 fixture-only copier 및 Play signing wrapper NO-GO를 유지하면서 정확한 승인 파일/leaf만 대상으로 한 **실제 copier/Debug runner 코드를 먼저 구현**, 독립 synthetic fixture에서 경계·부분실패·atomic claim·manifest/source SHA·source write containment·clean child env·offline tools missing 부정 테스트. 그 뒤 구현 커밋. 기존 read-only ACL gate를 다시 만드는 작업만 반복하면 TASK 목표 미달이다.
3. 기존 C:\b owner/ACL·상속 ACE/leaf 미존재/비예상 하위 항목·reparse·용량을 읽기 전용 확인하고 기존 DACL/SDDL을 새로운 ignored artifacts/task-026-acl-*에 비밀값 노출 없이 백업한다. **복원/변경 대상은 C:\b 한 곳만**, 재귀 권한 변경 불허.
4. Authenticated Users 등 비신뢰 그룹의 inherited Modify가 있고 변경이 기술적으로 필요하다면 **C:\b DACL 상속 보호 및 최소 ACE 제한**을 단 한번의 검토된 조정 절차로 적용. 기존 현재 사용자·SYSTEM·Administrators 실효 접근권을 보존. C:\의 ACL, 다른 폴더, 사용자 프로필, 현재 소스, 임의 사용자 SID는 건드리지 않는다. 관리자 권한 상승·폭넓은 권한 추가·보안 비활성화 금지. 변동/불확실성/비예상 기존 하위 콘텐츠 시 STOP.
5. 변경 후 별도 Windows native ACL 측정/owner/effective permission·reparse/leaf 비존재·원본 write boundary를 검증. **ACL PASS는 parent gate PASS만 의미**하며 copier 또는 Gradle 실행 권한 자체가 아니다.
6. 사용자 기존 승인된 source 14,918 files/157,969,783 bytes path/kind/size/SHA와 lock·RN policy·manifest 전부 현재 clean HEAD 재핀 및 전후 동일성 확인. root 원자 claim/파일별 copy SHA/물리 ID·용량·cache 격리 검증이 충족되면 **승인 staging 최대 1회**. 그 다음 기존 설치 offline toolchain/Gradle deps 및 빌드 격리가 검증된 경우에만 **disposable Debug bundleDebug 최대 1회**. 도구 없으면 다운로드나 재시도 없이 STOP.
7. 실제 ACL 변경 여부/대상·사전/사후 검증, 실행기 코드/검증·copy count·Gradle 호출 수·AAB/partial 결과를 TASK-026-RESULT/CURRENT REVIEW에 기존 보고를 보존한 채 추가. 구현 commit과 report commit 분리 및 일반 push/원격 SHA 확인 후 중단. PASS/후속 태스크는 ChatGPT.
8. 기존 PUBLIC-only copy/Debug 승인과 이번 ACL 승인을 구별해 기록. Play Release AAB/Firebase·upload key/Play 게시/실기기/운영/결제는 모두 미승인. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 그대로.

**STOP 조건**: owner SID나 inherited/deny DACL 불명확, 예상하지 못한 하위 파일 존재, ACL 백업 실패, 현재 사용자/SYSTEM/Admin 권한 보존 실패, 비신뢰 group write 여전함, leaf 이미 존재, 소스 해시 drift, Gradle 오프라인 tool 누락, 출력 경계 미검증. 권한 완화/새 root/기존 파일 삭제나 자동 복구로 우회하지 않는다.


## ChatGPT REWORK 검토 — 2026-11-01 KST / native child 및 offline cache

**판정: TASK-026 REWORK 유지.** 구현 24f5d9a1f1329470b46bafe9d48090f11fceaa99, REVIEW f9e7289d24291fed9412c700402e6565eb12a9cf.

### 확인한 실패와 코드 결함

1. 새로운 실제 copier/Debug runner는 구현되었으나 C:\b ACL 변경0, 승인 원본 복사0파일, Gradle0, Debug 키0. 68 PASS/0 FAIL/3 SKIP은 Jest·합성 파일 검증이지 Windows 제한 프로세스 native PASS가 아님. 최초 native fixture의 NATIVE_WIN32_123은 node 경로 배열 인자 문제로 수정. 이후 새 fixture에서 CHILD_EXIT에 도달했지만 출력 native-child.txt가 없고, 당시 child exit code/stdout/stderr 수집이 없어 원인은 UNKNOWN. 계측 추가 뒤 native 재실행 없음. 실제 단발 승인과 C:\b 한정 ACL 승인은 **미소진**.
2. task026Executor.cjs debugPlan과 task026Run.ps1은 새 후보 C:\b\t025-a217d7f-f240a08d\gradle-home\caches\modules-2\files-2.1가 빌드 전에 존재해야만 성공하도록 검사한다. 그러나 승인된 PUBLIC stage는 소스14,918개를 빈 root에 복사할 뿐 Gradle/Maven cache를 채우지 않는다. 이전 캐시 복사·무료 공개 Gradle/Maven 다운로드도 현 승인에 없음. 이는 **Debug 단계의 코드상 확정적 차단**. cache 존재 검사 삭제 또는 --offline 해제로 우회 불가. 빌드에 필요한 공개 의존성 준비 범위가 추가로 필요하면 새 owner 승인을 요청하라.

### 이번 REWORK의 범위 — 한정 native 진단과 사전 가능성 검토

**모델 추천: GPT-6 Astra / Ultra** (Win32 restricted token/PInvoke/Job/std handles의 높은 보안 난도). 새 TASK 번호 없이 동일 TASK-026.

1. clean fetch/ff-only, AGENTS/PROTOCOL/CURRENT/TASK-026/ACL 및 PUBLIC 승인 문서/RESULT/VALIDATION, scripts/task026RestrictedProcess.cs, task026Run.ps1, task026Executor.cjs와 Jest를 검토. dirty 또는 원격 충돌 시 STOP.
2. C# LastExitCode, WaitForSingleObject, CreateProcessAsUser/STARTUPINFO, job creation/assignment, valid stdout/stderr handle inheritance, process argv, restricted token DACL, child working directory 및 환경을 정적으로 검토. 자식 exit code와 native phase/Win32 errors/민감값 없는 bounded stderr/stdout을 새 ignored artifacts에 기록할 수 있게 작은 계측만 추가. raw OS 경로·SID·민감 환경을 Git에 게시하지 말 것.
3. 합성 제한 프로세스 **새 독립 fixture 1회** native 실행하여 child 실제 종료 코드, 출력 파일 존재, 원본 root/App.tsx/.git/node_modules WRITE 거부, 신규 candidate write 및 Job 종료 동작을 검증. 코드 결함을 분명히 식별하고 좁게 수정했다면 **새 fixture 최대 1회 추가** 허용. 과거 실패 fixture 재사용·무한 재시도 금지. 테스트 mock/AST만으로 native PASS 주장 금지. 결과 원인 UNKNOWN이면 telemetry/운영 제한을 분리해 정확한 BLOCKED로 종료.
4. 실행기/Gradle 오프라인 준비 조건을 읽기 전용으로 조사: 빈 후보 안에서 cache가 왜 미존재인지, 현재 승인된 입력/이미 설치된 도구와 cache가 빌드에 필요한 최소 artifact를 실제로 제공하는지. PUBLIC stage 전에 불가능함을 확인할 수 있으면 **실제 복사 1회를 소진하지 말 것**. 기존 다운로드/타 candidate cache 재사용 승인 없음. 다른 공개 Gradle/Maven artifacts가 꼭 필요하면 출처, 버전, 예상 파일 수/크기/보관 위치, 다운로드 또는 명시적 복사 범위를 정확히 보고하고 별도 사용자 승인 대기. 임의 다운로드·캐시 복사 금지.
5. 최소 native code/test 또는 선행 오프라인 gate만 수정. 기존 fixture-only copier·NO_GO_SIGNING_WRAPPER, PUBLIC 파일14,918개/157,969,783bytes의 path/kind/hash, RN 정책/lock 보존. 필요 시 full targeted Jest, TypeScript, workspace:check, PowerShell AST, C# compile. 실제 synthetic child가 성공해야만 native qualification으로 기록.
6. 이번 REWORK에서는 C:\b ACL 변경·승인 leaf 생성/claim·PUBLIC 14,918 파일 실제 복사·Gradle/Debug key 생성은 **0회 유지**. 추가 입력 허가 없이 Run 모드 호출 금지. 기존 승인 취소가 아니며 실행 시점만 보류.
7. TASK-026-RESULT.md에 기존 이력 보존하고 별도 후속 항목으로 (a) 정확한 child exit/Win32 원인/fixture 결과 (b) offline cache deadlock과 가용성 (c) 추가 승인이 필요한 공개 artifact 목록 및 범위 (d) 0회 실행 횟수 (e) tests/SKIP·raw ignored evidence digest, implementation commit 기재. CURRENT REVIEW를 별도 commit/일반 push 및 원격 SHA 확인 후 종료. PASS/다음 TASK는 ChatGPT.

절대 제외: 기존 C:\b ACL 변경(이 재작업 기간 중만 보류), 실제 공개 staging, native Debug/Release, 서명/Google Play/Firebase·private 키/실계정·운영, 다운로드/SDK·JDK·Gradle·Maven 설치, 기존 자료 삭제, force push/reset/clean. SIGNED_PLAY_AAB=false, PLAY_UPLOAD=false, PRODUCTION_GO=false, NO_GO_SIGNING_WRAPPER, BLOCKED_RELEASE_PATH 유지.

## ChatGPT 최종 검토 — 2026-11-01 KST / native 2회 실패와 추가 캐시 승인

**TASK-026 REWORK 유지 — 실행 승인 소진 0, 새 TASK 금지.** 구현 cfc4e3e7c69d2b3ae9c95dbf3eb3af4242d3b79f / REVIEW e9adf5e1b037cd88bf969af2ee3188dc1ddcffc7을 GitHub에서 검토.

### 확인된 것과 아직 가설인 것

- 새로운 native restricted child fixture는 승인된 진단 예산 2/2회 모두 child exit -1073741502 / 0xC0000142 (STATUS_DLL_INIT_FAILED). 첫 실행은 SystemRoot 단일 항목으로 환경변수 배열이 잘못 합쳐졌으나 두 번째는 4개 올바른 항목에서도 동일 오류. stdout/stderr 0bytes, JS 파일 미생성, 구체적인 실패 DLL/로드 조건은 UNKNOWN. Job의 생성/할당 및 선택 원본의 WRITE 거부 근거는 원인 확정이 아님.
- **검증할 구체적인 원인 가설:** scripts/task026RestrictedProcess.cs의 CreateProcessAsUser 플래그 0x08080404에는 CREATE_NO_WINDOW (0x08000000)가 포함된다. restricted token/콘솔 조합에서 동일 DLL init 코드가 보고된 외부 사례가 있으나 **현재 사용자 환경의 원인으로 단정할 수 없다**. 생성 플래그·콘솔/desktop·stdio handles·SID/job 제한의 차이를 좁게 검토. Microsoft Process Creation Flags 및 NTSTATUS 정의를 근거로 플래그와 코드만 해석하고, 예상 원인이라고 FAIL/PASS를 조작하지 말 것.
- **다음 native 실행 권한은 미승인:** 기존 2/2회 진단 예산은 소진. 실행 없이 현재 코드/보존 로그의 정적 원인 정리는 가능하다. 추가 합성 child 실행은 **사용자의 새 명시적 승인 후 최대 1회**, fresh ignored fixture에서만. 그 경우 restricted token/Job/권한 검사를 유지하고 CREATE_NO_WINDOW 단일 요인 변경만 우선 검증하며 정상 child exit0·실물 합성 출력·원본 WRITE_DENIED·Job containment를 함께 관측. 실패하면 중단, 무제한 반복·Run 모드 금지.

### 오프라인 공개 Gradle cache — 별도 승인 전 복사 불가

- 보고된 TASK-018 보존 공개 후보는 Gradle 9.3.1 추출 distribution 314개/151,910,344bytes, modules-2/files-2.1 1,324개/803,973,784bytes, modules-2/metadata-2.107 683개/2,129,175bytes = **2,321개/958,013,303bytes**. 단순 metadata 조사 수치이며 파일별 SHA/public provenance와 완전한 offline closure는 미검증.
- 현재 PUBLIC 승인 집합 **14,918개/157,969,783bytes**와 분리한다. 합계 1,115,983,086bytes로 원래 1GiB 한도(1,073,741,824bytes)를 초과한다. 기존 public-path/manifest 한도를 임의로 넓히지 않고 **별도의 공개 cache 승인 단위·digest·독립 복사 상한**으로 관리. 후보 전체10GiB/사전18GiB·잔여8GiB 여유 기준 유지.
- **추가 복사는 사용자 미승인:** raw 기존 TASK-018 cache, wrapper/distribution과 metadata에는 공개 저장소 출처 외 내부 mirror URL, credential, 환경별 metadata가 섞일 수 있으므로 공개성·계정 비밀·repo origin·reparse/link·size·각 SHA를 분류하고 새 로컬 ignored file manifest를 만들기 전 복사하지 않는다. private/unknown 파일이 있다면 조용히 목록에서 제외해 빌드 준비 PASS라 하지 말고 STOP/다른 승인 경로 제시.
- `gradle-gradle-cli-main-9.3.1.jar`를 사용하는 Gradle bootstrap 및 JDK17/21 명시 경로 문제를 **코드/합성 테스트만으로 먼저 수정**. 실제 Gradle·SDK·Java 빌드 실행, 새 다운로드·기존 캐시 복사/변경 금지. Gradle `--offline`에서 미캐시 module이 있으면 빌드 실패 가능하므로 현재 manifest 복사를 offline 완결 증거로 승격 금지.

### 다음 작업과 종료 조건

1. clean git fetch/ff-only, AGENTS.md/PROTOCOL/CURRENT/두 AUTHORIZATION, TASK-026 RESULT와 OFFLINE-FEASIBILITY, native C#/PS1/Node 실제 code를 확인. Git dirty/기준 불일치면 STOP.
2. **외부 실행 전 단계**에서만 (a) CREATE_NO_WINDOW 플래그/Win32 token·console/stdio 코드 중심 정적 검토 (b) 승인 후보 캐시2,321개 한정 read-only SHA/public provenance/민감 metadata 검증, 독립 추가 manifest 준비 (c) Gradle boot/JDK 경로의 최소 코드 교정과 focused 부정 테스트. 이미 보존한 TASK-018 cache는 읽기만 하며 손상/수정/삭제하지 않음. 새로운 패키지 설치/다운로드 금지.
3. 새 synthetic native fixture 1회와 cache 실제 사본 1회는 **각각 owner 별도 승인**을 받은 뒤, 정확한 코드/manifest 및 선행 안전 조건을 지킨 경우에만 시행한다. 승인 전에는 C:\b ACL 변경0·승인 leaf 생성0·PUBLIC 물리 copy0·Gradle0·Debug key0도 계속 유지. 이전 ACL·PUBLIC·Debug 승인은 그대로 보존.
4. TASK-026-RESULT에 2026-11-01 후속 REWORK 증거 및 현 상태, 매개변수/해시·원인/남은 미확인·추가 승인 요청을 추가하고 CURRENT REVIEW를 분리 커밋, 일반 push 후 종료. PASS/새 TASK는 ChatGPT만 결정. 새로운 보고서에서도 unit70 PASS와 native2 FAIL을 섞어 합격처럼 표현하지 말 것.

**현재 신규 사용자 승인 요청:** (A) 안전제한 유지한 새 synthetic native 진단 최대1회, (B) 공개성/개별 SHA 검증을 통과한 TASK-018 Gradle cache/배포본 최대2,321개/958,013,303bytes를 새 격리 후보로 독립 복사 최대1회. 둘 다 이전 승인에 포함되지 않음. 실 Play 서명·Firebase/운영·실기기/결제는 미승인. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.


## 2026-11-01 사용자 추가 승인 확정 — 동일 TASK-026 REWORK

**승인된 추가 동작 두 건**: (A) 제한된 Windows synthetic native child 시험 **새로 최대1회**, (B) 기존 TASK-018의 검증된 공개 Gradle 배포본·캐시 **최대2,321파일/958,013,303bytes 독립 물리복사 최대1회**. 공식 추가 승인 기록: coordination/reports/TASK-026-ADDITIONAL-AUTHORIZATION.md. 앞선 “추가 승인 미확보” 기록은 과거 상태다. 기존 C:\b 한정 ACL 조정 승인, 앱 PUBLIC14,918파일/157,969,783bytes 복사1회, disposable Debug :app:bundleDebug1회 역시 취소되거나 소진되지 않았다.

### REWORK 진행 순서

1. 최신 원격 clean fetch/ff-only 후 AGENTS.md, PROTOCOL, CURRENT, TASK-026 전체 및 신규 추가 승인서를 포함한 세 건의 승인 기록, 최신 RESULT/OFFLINE-FEASIBILITY를 읽고 workspace:check. dirty/branch divergence면 STOP. 모델 GPT-6 Astra / Ultra (Win32 native 보안), 캐시 분류·일반 작업은 GPT-6.1 Sol / High도 가능.
2. native 코드의 CREATE_NO_WINDOW(0x08000000), CreateProcessAsUser/STARTUPINFO, console/stdio, environment, token/Job/child handle을 먼저 검토. 가설을 증명할 최소 변경만 적용하고 WRITE_RESTRICTED token, Job kill-on-close, 원본 WRITE_DENIED/child 격리를 절대 해제하지 않는다. focused 부정 테스트와 clean 구현 커밋 우선.
3. **새로운 native synthetic fixture 최대1회만** 별도 ignored atomic reservation 후 실행. 과거 native 실패 2개 fixture는 재사용/정리하지 않는다. child exit0, byte-exact synthetic 출력·SHA, 원본 App.tsx/.git/node_modules 쓰기 거부, Job/descendant containment 실측이 모두 통과해야 NATIVE_FIXTURE_PASS. 다시 0xC0000142 또는 원인 불명이면 즉시 STOP. 네 번째 이상 실행·자동 retry 금지. native FAIL 시 C:\b ACL·실물 캐시/앱 복사·Gradle/Debug 키 모두 0회 유지.
4. 보존 TASK-018의 정확한 3개 PUBLIC cache subtree만 **read-only** 조사: Gradle9.3.1 추출 distribution314개/151,910,344bytes; gradle-home/caches/modules-2/files-2.1 1,324개/803,973,784bytes; gradle-home/caches/modules-2/metadata-2.107 683개/2,129,175bytes. 합계 최대2,321파일/958,013,303bytes. 전체 상대경로·파일별 SHA256/size·공개 출처·cache metadata의 민감 URL/비밀번호/token 등 의심 정보·nlink/reparse/DRIFT를 검사하고 별도 ignored cache manifest/digest 생성. PUBLIC provenance 입증이 어려운 파일 하나라도 있으면 **복사 전 STOP**하고 다른 입력으로 자동 대체하지 않는다. 원본 보존 캐시·비밀/사용자 Gradle 설정·daemon/logs/transforms·기존 AAB/키는 변경/복제 금지.
5. 기존 앱14,918개 path/kind/size/SHA와 lock/RN policy·Git source가 현재 clean 구현 HEAD에서도 동일한지 전수 재검증하고 필요한 경우 sourceSha만 재핀. 이 앱 PUBLIC original manifest의 단일16MiB/총1GiB 한도는 그대로다. 추가 캐시는 **별도 manifest/별도 실제복사1회/각 파일의 검증된 개별 size·SHA 상한**을 사용한다. 최대 합계17,239개/1,115,983,086bytes이고 전체 candidate10GiB, 사전 여유18GiB·작업 중8GiB 기준은 유지.
6. 오프라인 빌드 진입점은 실제 Gradle9.3.1 distribution의 gradle-gradle-cli-main-9.3.1.jar에 맞게 고치고, JDK21 runtime/JDK17 toolchain 경로 및 자동 설치 OFF를 명시. 현재 잘못된 gradle-launcher-9.3.1.jar 및 GradleMain 가정을 수정하되 Gradle 실행으로 검증했다고 주장하지 않는다. 빈 신규 후보 cache 문제는 위 **승인된 공개 캐시 별도 staged 복사**를 통해 해결하고, 단순 디렉터리 존재·임의 다운로드로 READY 처리 금지. Gradle offline dependency closure는 실제 단발 시도 전까지 미확정이다.
7. **실제 외부 쓰기 전 필수 GO:** 새로운 native fixture PASS, 두 집합의 전체 파일 SHA·PUBLIC provenance PASS, 코드/부정 테스트 PASS, JDK/SDK/NDK 및 오프라인 도구 경로 확인, C:\b owner/ACL·reparse/leaf 미존재·원본 write fence/디스크 공간 PASS. 그전에는 이미 승인됐더라도 C:\b DACL을 수정하거나 앱 PUBLIC1회/캐시 PUBLIC1회를 시작하지 않는다.
8. GO 조건 충족 시 기존 ACL 승인대로 C:\b **한 디렉터리**의 DACL ignored 백업/최소 변경 및 native 사후 검증; 잘못된 권한·기존 child·재검증 실패면 STOP. 이후 정확한 root C:\b\t025-a217d7f-f240a08d를 원자 claim하고 (a) 기존 PUBLIC 앱14,918개 물리 복사 최대1회, (b) 추가 PUBLIC Gradle 캐시 최대2,321개 물리 독립복사 최대1회를 별도 counters/receipt로 실행. 캐시는 후보 안의 gradle-home/caches/modules-2/{files-2.1,metadata-2.107}와 tools/gradle-9.3.1에만 넣는다. 각 파일 source/dest SHA/size/identity 확인; partial 보존·자동 재시도/clean/old shared cache 쓰기 금지.
9. 두 staging 결과 PASS 후 오프라인 toolchain/child env/원본 쓰기 방어/캐시 사용·Debug 플래그 GO인 경우에만 기존의 disposable Debug :app:bundleDebug **최대1회**. 오프라인 의존성 부족, Gradle task/설정/비밀 요구, signed Release 경계 침범 시 즉시 STOP, 재시도/다운로드 금지. 성공 시 AAB binary manifest com.justspeak.app/1.1.9(88)/debuggable, Hermes/ARM64/Debug 서명 확인; 미실행 검사는 NOT_VERIFIED.
10. 각 권한 변경·native3번째 시도·앱복사/캐시복사/Gradle/Debug키 실제 횟수 및 새 검증자료 SHA/부분 실패를 TASK-026-RESULT.md 후속 REWORK 항목에 기록. 구현커밋 → RESULT/CURRENT REVIEW 별도 커밋 → 일반 push/remote SHA 확인 후 중단. ChatGPT만 최종 PASS/다음 작업 결정.

### 금지 및 결론

지금 승인은 새로운 native 합성1회와 PUBLIC cache 독립복사1회에만 추가 적용된다. Gradle/Maven/SDK/JDK/npm/EAS 다운로드·설치, 원본/shared cache 수정, 임의 cache 전체/다른 root/ACL 재귀/권한 상승, private URL/키/DPAPI/Firebase, Play Release 서명/업로드, AI/실결제/RTDN/Render/고객 DB·녹음·실기기, 기존 보존 자료 정리, force push/reset/clean은 불허. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.


## ChatGPT 검토·보류 결정 — 2026-11-02 KST / 최종 추가 native 실패

**판정: TASK-026 BLOCKED/HOLD — PASS 아님, 추가 REWORK 실행 지시 없음.** 구현 75630103e6abc084d646bf8997bd753abda284e4, 보고 a647c190d57e2b380e545b1893412f314ea42271 검토. 사용자는 제한된 Windows 격리 경로를 더 반복하는 대신 CI 대안의 **실행 전 타당성 검토**로 전환하는 방향에 동의했다.

- 마지막 추가 native **1/1회 실패(0xC0000142)**. 기존 계측2회 역시 동일 상태. 구체 DLL·loader 조건 미확정, native qualification 없음. 네 번째 native 실행 금지.
- **85 PASS/0 FAIL/3 SKIP**은 단위/정적 검사 결과일 뿐 실제 제한 child, 빌드, 원본 완전 격리 PASS가 아니다.
- Gradle cache **2,321파일/958,013,303bytes** SHA·identity 일치는 무결성 근거이나 모든 파일의 공개 출처 및 미해석 metadata/압축 내용은 미입증. 실제 cache 복사 권한으로 환산 불가.
- 앱 PUBLIC14,918개 입력 SHA/identity는 일치했으나 Windows 전체 reparse tag 미검증. Gradle/JDK 수정은 실제 실행0회, 전체 Run 경로 미완료.
- 기존 C:\b ACL 변경·앱 물리복사·캐시 물리복사·Gradle·disposable Debug key는 모두0회. 과거 조건부 승인 기록은 삭제·수정하지 않되 현재 선행 GO가 실패했으므로 **자동 재개 금지**. 이 승인은 CI/network/다른 root/추가 다운로드 허가가 아니다.
- 보존 TASK-018에서는 다른 고정 source에 대해 실제 Debug AAB **28,239,394bytes** 성공 이력이 있다. 해당 성공이 TASK-026 또는 최신 source의 빌드 검증을 대체하지 않지만 대안 비교의 핵심 근거다.

**다음 작업은 사용자 방향 동의에 따른 새 TASK-027 (CI 사전 타당성 설계만)이며, 이전 'TASK-027 자동 발행 금지'는 무승인 자동 실행을 막던 규칙이었다.** TASK-027의 실제 GitHub Actions 실행·다운로드·과금·서명/Play 접근은 전혀 승인되지 않았다. TASK-026은 BLOCKED/HOLD 기록과 보존 증거를 유지한다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.
