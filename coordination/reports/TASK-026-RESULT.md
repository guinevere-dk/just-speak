# TASK-026 결과보고서

**REVIEW — BLOCKED_PRECHECK / APPROVED_PARENT_MISSING.** 승인 부모 **`C:\b`가 존재하지 않아** 지정 외부 root를 만들기 전에 중단했다. 승인된 공개 파일 staging0회, Gradle0회, Debug 키 생성0회, AAB0개다. 승인 범위를 임의 확대하지 않았다.

- 구현(사전검사·테스트): **`fe9436a8066fd80a8e56ddb08c26e81b52aafdb5`**.
- 원격 동기화 기준: `2b0ab0caa0745ce341298f1c333ca566258a3f45`. clean fetch/ff-only/workspace:check 완료.
- 사용자 승인: [TASK-026-AUTHORIZATION](TASK-026-AUTHORIZATION.md). PUBLIC staging1회와 disposable Debug1회 승인 사실을 확인했고 승인 기록은 변경하지 않았다.
- 모델 GPT-6.1 Sol. High 추론 수준은 독립 확인하지 않았다. 하위 에이전트 미사용.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

## 실제 차단 근거

[TASK-026 §2.1](../tasks/TASK-026.md)의 지시: **“부모 C:\b가 없으면 임의 생성하지 않고 STOP.”**

최초 PowerShell Get-Item의 결과가 PathNotFound/ObjectNotFound였다. 구현 commit의 clean HEAD에서 새 사전검사를 실행했을 때도 native Node lstat가 승인 부모의 ENOENT를 확인했다. leaf `C:\b\t025-a217d7f-f240a08d`의 생성·존재 조회·claim으로 진행하지 않았다. 대체 경로도 선택하지 않았다. 오류는 sandbox escalation 거절이 아니라 실제 부모 경로의 부재로 관측됐다.

새 `scripts/task026PublicStagePrecheck.cjs`는 정확한 승인 parent/root만 관찰하는 **read-only 사전검사**다. root/manifest/policy/lock/실행/download/secret override는 거부한다. secret 환경은 이름만 확인한다. 부모 부재·alias/link·기존 leaf를 거부하고, 일반 Node metadata만으로 ACL·모든 reparse tag·원본 write fence가 확인됐다고 하지 않는다. signing wrapper와 기존 fixture-only stager는 변경하지 않았다.

**완성된 실제 복사/Debug executor를 제출한 것은 아니다.** 필수 parent STOP에서 진행을 멈췄으므로 물리 copier/Debug 호출 경로, native ACL/reparse·source write isolation 검증은 미완료다. 현재 새 모듈은 부모가 생겨도 이 미검증을 자동 PASS로 바꾸거나 실제 작업을 호출하지 않는다. 무조건 실패하는 mock을 실제 안전성/성공 증거로 포장하지 않았다.

## 실행·입력 상태

| 항목 | 사실 |
| --- | --- |
| 현재 구현 HEAD의 실제 사전검사 | BLOCKED_PRECHECK / APPROVED_PARENT_MISSING |
| 승인 leaf 생성/claim |0회 |
| 승인 외부 physical stage |0회 /0파일 /0bytes |
| disposable Debug key / Gradle / AAB |0 /0 /0 |
| 승인 manifest digest·선언 집합 | `f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910`,14918파일/157,969,783bytes — 원시 manifest 파일 digest 일치 |
| RN policy digest | `13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1` 일치 |
| lock digest | `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` 일치 |
| 실제14918개 현재 source/dependency bytes 재검증·새 sourceSha 재핀 | **NOT_RUN** — 부모 STOP 후 수행하지 않음 |
| ACL/전체 reparse/source write isolation | **NOT_VERIFIED** |
| offline JDK/SDK/NDK/Gradle/Maven 가용성 | **NOT_RUN** — stage 전 차단으로 도구/cache 조사 안 함 |
| 실제 destination identity/partial·output containment | **NOT_RUN** — 외부 root/partial 자체 없음 |

manifest/policy/lock digest 확인을 현재14918개 전 파일의 bytes-for-bytes 불변 검증으로 대체하지 않는다. 승인 manifest의 sourceSha는 a217d7f 기준이고 현재 commit으로 재핀한 manifest는 만들지 않았다. sourceSha 계약을 우회한 staging도 없다. 실제 사전검사 raw는 `artifacts/task-026-precheck-01/actual/precheck.json`에 보존했고 수집 프로세스 exit0은 로그 저장 성공이며 운영 상태는 BLOCKED다.

## 검증

**4개 고유 Jest 파일 /40 PASS/0 FAIL/3 SKIP**: 신규 prerequisite14개, 기존 wrapper AST5개, synthetic copier9개, public manifest12개. 기존 실제 작은 fixture regression은 workspace의 새 고유 test fixture만 사용했고, 승인 외부 root의 복사로 집계하지 않았다.

새 시험은 missing parent에서 source/leaf/쓰기·key/Gradle로 진행하지 않음, root/input/download/secret/execute 인자 거부, 환경 getter 비접근, alias/link/기존 leaf 거부 및 미검증 native 통제를 PASS로 바꾸지 않음을 확인했다. ACL/reparse 분기 mock은 부정 경로 시험이며 실제 Windows ACL 검증이 아니다. 기존 copier/manifest의 junction/hardlink 생성3건은 SKIP/NOT_VERIFIED이고 mock PASS로 대체하지 않았다. 실제 신규 물리 claim/partial/identity·Debug 실행기 시험은 수행하지 않았으며 그 성공을 주장하지 않는다.

`npm run workspace:check`, `npx.cmd --no-install tsc --noEmit`, 새 CJS/helper `node --check`, `git diff --check` 통과. Jest는 fresh task cache/TEMP에서 `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath <file> --no-cache --cacheDirectory=<task> --testTimeout=30000 --json --outputFile=<task JSON>`로 실행했다. 부모 런처가 Node 시작 전에 환경을 비우고 npm은 새 빈 user/global config와 task 전용 cache를 사용했다. 기존 보호8개 source hash가 같고 wrapper AST로 Build/VerifyConfig의 무조건 NO-GO를 확인했다. [VALIDATION](TASK-026-VALIDATION.json)에 명령/raw JSON·log SHA·실제 관측·미완료를 기록했다.

## 보존과 재개 조건

앱/서버/Gradle/Firebase/상품·버전/lock/설치 dependencies·기존 fixture copier·signing wrapper를 수정하지 않았다. 승인 부모/leaf 및 이전 APK/AAB/외부 roots/cache/개인 키/DB/녹음·운영/실기기에는 쓰지 않았다. 다운로드/설치·실서명·Play upload는0회다. 새 ignored artifacts와 synthetic fixture 증거만 보존했고 기존 자료를 정리·복구하지 않았다.

재개에는 **승인된 부모 C:\b의 적법한 준비와 실제 ACL/reparse·source-write 격리/한정 executor 검토**가 필요하다. leaf는 기존 폴더를 재사용하지 않고 원자 claim으로 새로 확보해야 한다. 현재 지시에는 부모 생성 허가가 없으므로 agent가 대신 만들지 않았다. 기존 공개복사/Debug 승인 기록은 보존했고 실제 one-shot 실행 횟수는 아직0이다. 부모 준비만으로 offline 의존성 존재나 native 격리가 입증되는 것은 아니며 미승인 다운로드는 계속 STOP이다. 구체적 사전검사 해소 후의 재개는 새 명시 지시에 따른다. REVIEW 푸시 후 중단하고 다음 TASK를 발행하지 않는다.

## REWORK 후속 — 2026-11-01 / REVIEW

저장공간 통합은 별도 커밋 `9a7d2bc4dd094951cd9f6976da97bc194061e0d0`으로 일반 push/원격 SHA 확인을 마쳤다. 재배치 전 감사 백업은 로컬 `refs/backup/storage-audit-20261101-before-rebase` (`c838a15f6ebd504f1346caf7936133ae8e5b3967`)다. 최초 감사 삭제0건, 다른 세션의 승인 pilot 삭제1건을 구분했다. 이번 세션에서 추가 삭제·복원은0회다.

이번 구현은 `27bdb5f13641b50d1cc9cff75a3f197ddf75bff3`: 읽기 전용 Windows native parent ACL/reparse/owner 관측기와 보수적 gate 및 부정 테스트다. 올바른 owner/private ACL 측정은 PARENT_GATE_PASS_ONLY로 진행하므로 기존 observer처럼 무조건 미검증 실패를 반환하지 않는다. **실제 copier/Debug runner 전체 구현은 여전히 미완료이며 이번 결과를 TASK 전체 완료로 주장하지 않는다.** parent gate PASS도 staging/child sandbox 권한이 아니다.

### 실측 및 중단

- C:\b 존재, owner=current user, parent ancestry reparse=false, 승인 leaf 부재.
- Windows Get-Acl에서 Authenticated Users(S-1-5-11)의 inherited Modify를 관측했다. 다른 계정의 경로 쓰기/교체 가능성을 배제하지 못하는 parent gate 조건으로 **BLOCKED_PRECHECK / PARENT_UNTRUSTED_WRITE_ACL**. 이는 보수적 실행 정책이며 실제 침해를 관측했다는 뜻은 아니다. deny ACE가 있는 복잡한 ACL도 자동으로 안전하다고 승인하지 않는다.
- 초기 sandbox에서는 Windows PowerShell AuthorizationManager/정책 레지스트리 접근이 거부됐다. 읽기 전용 명령만 sandbox 밖에서 재실행해 실제 측정에 성공했으며 실행 정책/ACL/권한은 변경하지 않았다. 초기 NATIVE_MEASUREMENT_FAILED를 최종 원인으로 남기지 않는다.
- 구현 커밋의 clean HEAD에서 native 측정을 재확인했다. leaf 생성/claim0, 공개 복사0파일/0bytes, Gradle0, Debug key0. 최초 one-shot 승인은 소진되지 않았다. 디스크/offline tool 확인 및 resolver/destination/AAB 검증은 stage 전 중단으로 NOT_RUN이다.
- 승인 manifest의 digest가 동일하고 승인된14,918개/157,969,783bytes의 현재 worktree SHA/size/nlink1/identity와 ancestry를 재검증했다. source469개 Git blob은 승인 a217d7f와 같고 dependency14,449개 내용도 승인 SHA와 같다. lock/RN policy digest도 같다. 최초 Git 비교의 LF/CRLF 정규화 차이302개는 승인 commit blob 대 현재 blob 비교로 구분했으며 승인 worktree bytes 조건은 완화하지 않았다. 새 실행용 sourceSha manifest는 만들지 않았고 기존 manifest를 수정하지 않았다.

### 검증과 보존

5개 Jest 파일 **49 PASS /0 FAIL /3 SKIP** (신규 native gate9 + 기존 prerequisite14 + fixture copier9 + manifest12 + wrapper5). 실제 작은 synthetic fixture copier만 실행했으며 승인 외부 복사로 세지 않는다. 링크/hardlink 관련3건 SKIP는 NOT_VERIFIED다. 새 native gate 테스트는 ACL 판단 계약/부정 분기이며 실제 copier/child containment 증명이 아니다. PowerShell AST 구문, CJS node --check, TypeScript --noEmit, workspace:check 및 git diff --check 통과.

새 ignored `artifacts/task-026-rework-root-gate-01/`에 clean HEAD native 측정·승인 source 재검증·Jest JSON을 보존한다. 고정 승인 parent 외 비밀 파일/고객 DB/녹음/Firebase/Play 키·기존 APK/AAB/cache는 조회·복사하지 않았다. 앱/Gradle/lock/기존 fixture-only stage/Play signing wrapper 변경0, 다운로드·설치·실서명·Play·운영0이다.

부모 ACL·원자 claim 보호 및 원본 write fence를 검토해 안전 경계를 충족하는 실제 한정 copier/Debug runner가 남았다. 이번에는 부모 권한을 자동 수정하거나 path override·다른 root로 우회하지 않았다. REVIEW 보고를 push한 뒤 중단하며 다음 TASK를 시작하지 않는다.

## 추가 ACL 승인 후 REWORK — 2026-11-01 / REVIEW

구현 커밋: `24f5d9a1f1329470b46bafe9d48090f11fceaa99`. 원격 `55dfa6fbc0ea9c55310cbbcc4b5170c9ea7e0189`의 CURRENT/REWORK 및 TASK-026-ACL-AUTHORIZATION을 clean ff-only로 반영했다. 이전 검사기만 반복하지 않고 실제 pinned copier/단발 Debug 호출 경로를 구현했다. **결과는 BLOCKED_PRECHECK / NATIVE_EXECUTOR_NOT_QUALIFIED이며 TASK 전체 완료가 아니다.**

### 실제 변경

- task026Executor.cjs: 승인 manifest/원본 commit/lock/RN policy 핀, 경로/상한 검증, 원본 open 전·후 identity/size/mtime/SHA, O_EXCL 독립 byte 복사와 목적지 SHA/물리 ID, partial 보존, 표준 Node resolver의 후보 내부 entrypoint 확인. 작은 합성 자료에서도 같은 복사 함수를 사용했다.
- task026RestrictedProcess.cs: 권한 활성화/로그온/관리자 상승 없이 WRITE_RESTRICTED 토큰을 만들고 Win32 OPEN_EXISTING 쓰기 접근 거부를 측정한다. 원자 CreateDirectory, source/ancestor handle leases, 제한 primary token의 프로세스 시작과 job containment 코드다. 토큰은 쓰기 제한이며 비밀 파일의 읽기를 막는 완전한 sandbox로 주장하지 않는다.
- task026Run.ps1: 정확한 root만 허용한다. native qualification과 코드 해시가 맞아야 Run 모드에 진입한다. 승인된 기존 C:\b 하나의 DACL ignored 백업/상속 보호/비신뢰 writer 제한/현재 사용자·SYSTEM·Admin 보존 검증 및 독립 native postcheck를 구현했으나 **이번에 이 분기는 실행하지 않았다**. qualification 부재/코드 변경은 ACL 쓰기 전에 차단한다.
- Debug 호출 경로: 후보 내부 HOME/Gradle/TEMP/npm/Metro/Android 설정, 오프라인 도구/후보 Maven cache 확인, 새 disposable key, 단일 bundleDebug --offline 호출, hash/크기/jarsigner 결과 기록. wrapper 다운로드·기존 AAB/cache 자동 재활용/재시도 경로는 없다. AAB binary manifest/ABI/Hermes는 아직 NOT_VERIFIED로 기록하며 성공으로 과장하지 않는다. 기존 fixture-only 및 Play 서명 wrapper는 변경하지 않았다.

### native 합성 검사 — 실패와 실제 범위

1. `task-026-executor-6061e3458ae64a5c9c3e71d8624e3f27`: 원본 App.tsx 및 repo/node_modules/.git 디렉터리 쓰기 접근이 제한 토큰에서 ERROR_ACCESS_DENIED임을 확인했다. 새 ignored synthetic-child를 만든 뒤 NATIVE_WIN32_123으로 실패했다. Get-Command가 설치된 node.exe 두 경로를 반환해 실행 파일 인자에 배열이 들어간 구현 오류를 확인하고 단일 경로 선택으로 수정했다. 실패 fixture는 재사용하지 않았다.
2. 수정 코드의 **새 합성 fixture** `task-026-executor-ca309aa33d1c4a709cd5fe5604460cf0`: 같은 원본 쓰기 거부 측정은 성공했다. nativePhase=CHILD_EXIT까지 진행했으나 기대한 native-child.txt를 만들지 못해 RESTRICTED_PROCESS_FIXTURE_FAILED로 중단했다. 당시 child exit code/stdout/stderr를 저장하지 못했으므로 하위 프로세스 실패의 OS 원인은 **미확정**이다. 이후 코드는 exit/phase 기록을 보강했지만 native 프로세스를 다시 실행하지 않았다. 제한 토큰/job/실행 환경 전체가 검증됐다는 뜻이 아니다.
3. 두 실행은 새 소규모 합성 검증이며 승인된14,918개 복사·Gradle의 재시도가 아니다. 새 합성 디렉터리의 제한 SID ACE만 사용했고 기존 C:\b나 소스/프로필/SDK ACL을 변경하지 않았다. 마지막 native 검증 실패 뒤 ACL/실물 실행은 전혀 진행하지 않았다.

### 실제 실행 수와 미완료

- 기존 C:\b DACL 백업/변경: **0/0회**. native 구현 검증을 통과하지 못해 승인된 변경 절차에 진입하지 않았다. ACL 승인이 철회/소진된 것은 아니다.
- 승인 leaf 생성/claim/공개 복사: **0회/0파일/0bytes**. 최종 leaf 부재와 C:\b 직접 child0개를 읽기 전용 확인했다.
- Gradle/Debug key/AAB/다운로드/설치/실서명/Play/운영/삭제: **모두0**. 기존 단발 승인은 미소진이다.
- native qualification 파일은 생성되지 않았다. 최종 코드의 실제 native 재실행·C:\b ACL 변경 전후 검증·14,918개 전체 재검증/clean HEAD 재핀 manifest·실제 candidate resolver/용량/offline tool·Debug/manifest/Hermes/ABI/cert 검증은 **NOT_RUN 또는 NOT_VERIFIED**다. 지난 REVIEW의 전체 source 일치 증거를 이번 HEAD의 새 검증으로 재사용하지 않는다.
- Windows hostile 교체·파일 hardlink/native lease/child write fence 전체 end-to-end는 미완료다. .env/키/DPAPI/Firebase private/고객 DB/녹음/기존 AAB/cache는 탐색·복제하지 않았다. C:\b 권한 변경이나 보안 정책 우회로 native 실패를 숨기지 않았다.

### 검증·보존

6개 고유 Jest 파일 **68 PASS /0 FAIL /3 SKIP**. 신규 executor19 + 기존49이며 새 파일19는 최종 계수 기록 변경 후 다시 통과했다. 마지막19 재실행을68에 중복 가산하지 않는다. 기존 링크3 SKIP는 NOT_VERIFIED다. 단위/합성 filesystem 통과와 native process 합성 실패는 별도 결과다. TypeScript --noEmit, CJS node --check, PowerShell AST, C# Add-Type 컴파일, workspace:check 및 diff 검사 통과. 마지막 telemetry/qualification 보강 후에는 컴파일/구문만 확인했고 native launch 통과를 주장하지 않는다.

원시 증거는 위 두 ignored fixture와 `artifacts/task-026-executor-jest-final/result.json`, `artifacts/task-026-executor-jest-staged/result.json`에 보존했다. 별도 REVIEW 보고 커밋을 일반 push/remote SHA 확인 후 중단한다. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지. 실패한 native launch의 원인과 실행 환경을 후속 검토해야 하며 자동 재시도/다음 TASK를 시작하지 않는다.

## Native 종료 원인 계측·오프라인 준비 검토 — 2026-11-01 / REVIEW

구현 `cfc4e3e7c69d2b3ae9c95dbf3eb3af4242d3b79f`. 최신 지시 `c600b01b664e73aa8d25214915401b90697be988`의 한정 진단 범위를 수행했다. **새 native fixture는 허용된2회를 모두 사용했으며 추가 실행하지 않는다.** 이번 결과는 정확한 종료 코드 관측과 환경 결함 수정이며 native 성공/실물 staging/Debug 성공 판정이 아니다.

### 계측·수정

STARTUPINFOEX + STARTF_USESTDHANDLES로 stdin NUL/stdout/stderr **3개 handle만** 상속한다. token/source lease 등 다른 handle을 넘기지 않는다. stdout/stderr pipe는 동시에 끝까지 drain하되 각 prefix16KiB만 보존하고 총 bytes/잘림/EOF 완료를 구분한다. signed exit와 unsigned hex, Wait 결과, Win32 오류, create/job assignment/resume/exit phase, job close 및 관측된 descendant 종료를 기록한다. timeout과 WAIT_FAILED를 구분했고 WAIT_FAILED의 오류는 즉시 수집한다. 마지막 WAIT_FAILED 구분은 컴파일·정적 검토 범위이며2회 native 실행에서 발생한 분기가 아니다.

PowerShell의 `@('SystemRoot='+...,'windir='+...)`가 우선순위 때문에 단일 문자열이 되는 결함을 실제 표현식 평가로 확인했다. 기본 환경4개와 후보 TEMP/TMP/HOME/USERPROFILE4개를 각각 분리하도록 수정했다. C#의 순수 환경 검증은 누락·중복·NUL·빈 PATH·잘못 결합된 SystemRoot를 프로세스 시작 전에 거부한다. 별도2개 회귀 테스트는 AST에서 해당 표현식만 평가하고 C# validator만 호출하며 제한 토큰/native fixture를 만들지 않는다.

이번 REWORK 동안 Run 모드는 명시적으로 차단했다. ignored reservation2개로 native 진단 예산도 제한한다. fixture 통과 증거가 없으므로 qualification 파일은 생성되지 않았다. 기본 desktop/제한 토큰을 완전한 read sandbox 또는 hostile filesystem sandbox로 주장하지 않는다.

### 실제 두 번의 관측

| 항목 | 1회: 환경 수정 전 | 2회: 환경 수정 후 |
|---|---|---|
| ignored fixture | `task-026-executor-9cbdfaec2cf742eab61fe194e47b7377` | `task-026-executor-88d803744db241b28d8822871a051956` |
| 환경 entry | 1개: SystemRoot | 4개: SystemRoot/windir/PATH/GIT_OPTIONAL_LOCKS |
| 종료 코드 | -1073741502 / **0xC0000142** | -1073741502 / **0xC0000142** |
| native phase / Wait | CHILD_EXIT / WAIT_OBJECT_0(0) | CHILD_EXIT / WAIT_OBJECT_0(0) |
| Win32 API 실패 | 없음(null); child 종료 status와 구분 | 동일 |
| stdout/stderr | 0/0bytes, EOF 수집 완료, 잘림false | 동일 |
| native-child.txt / JS 시작 marker | 없음 / 없음 | 없음 / 없음 |
| 원본 쓰기 거부 | repo/.git/node_modules 디렉터리·App.tsx OPEN_EXISTING access2에서 ERROR_ACCESS_DENIED | 동일 |
| Job | assign/close 성공, 관측 descendant0 | 동일 |

[Microsoft NTSTATUS 정의](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55)에 따르면0xC0000142는 **STATUS_DLL_INIT_FAILED**다. 이전 UNKNOWN 종료를 이 상태로 특정했다. 그러나 어떤 DLL/desktop/token 접근 조건이 초기화에 실패했는지는 여전히 **미확정**이다. 환경 결함 수정 뒤에도 종료가 같으므로 이를 유일 원인으로 단정하지 않는다. stdout/stderr0은 수집 실패가 아니라 유효한 pipe에서 EOF까지 관측한 결과다. JS probe가 시작되지 않아 candidate 쓰기 성공과 살아 있는 descendant의 Job 종료 검증은 **NOT_VERIFIED**다. 다른 desktop/권한·시스템 설정 변경이나3번째 fixture로 우회하지 않았다.

### 오프라인 Debug 가능성

[오프라인 검토](TASK-026-OFFLINE-FEASIBILITY.md)에 도구 버전·캐시별 실측·추가 승인 후보를 기록했다. PUBLIC14,918개에는 Gradle cache가0개라 새 root의 cache 존재 조건을 만족시킬 수 없다. 현재 소유자 cache에는 distribution 및 필요한 RN/Hermes/Foojay가 부족하다. 보존 TASK-018에는 준비 후보가 있지만 기존 승인은 그 복사를 허용하지 않는다.

구체적 추가 승인 후보는 TASK-018의 추출 Gradle9.3.1 **314개/151,910,344bytes**, modules file store **1,324개/803,973,784bytes**, 호환 resolution metadata **683개/2,129,175bytes**, 합 **2,321개/958,013,303bytes**다. 새 후보의 tools/gradle-9.3.1 및 gradle-home/caches/modules-2로 독립 복사하는 방안이며 정확한 SHA/provenance/private metadata 점검이 먼저 필요하다. lock/gc/init/daemon/transforms/기존 outputs·AAB·키는 제외한다. 전체 offline closure나 최소 필요 목록으로 확정한 것은 아니다.

또한 현재 선택한 launcher JAR에는 GradleMain이 없고 배포본의 실제 bootstrap은 `java -jar lib/gradle-gradle-cli-main-9.3.1.jar`다. 자동 탐색/다운로드를 끈 JDK17·21 설치 경로도 명시해야 한다. 두 코드 결함은 이번 가능성 보고에 명시했으며 실제 Gradle 실행 또는 gate 완화로 검증하지 않았다. 추가 준비 승인과 native 실패 해소 전에는 원래 PUBLIC copy1회를 소진할 이유가 없다.

### 검증·실행 수·보존

**7개 고유 Jest 파일 /70 PASS /0 FAIL /3 SKIP**, TypeScript --noEmit, workspace:check, C# 컴파일, PowerShell AST, diff/민감정보 검사 통과. 새 순수 테스트2개를 포함한 합계이며 agent의 사전 개별 실행은 중복 합산하지 않는다. 기존 링크3 SKIP는 NOT_VERIFIED다. unit PASS는 위 native2회 실패를 대체하지 않는다.

기존 C:\b ACL 변경/승인 leaf claim/PUBLIC 복사/Gradle/Debug key/다운로드/설치/서명/운영/기존 자료 삭제는 **모두0회**다. 새 합성 candidate의 실험용 ACE 외 기존 경로 ACL은 변경하지 않았다. raw OS 경로·SID·환경 값은 Git에 게시하지 않는다. 두 outcome/child-output JSON, 예약2개, 최종 Jest JSON 및 offline 관측 요약의 SHA는 VALIDATION에 기록했다. 원시 자료는 ignored 로컬 보존이며 새로운 보존 증거이므로 정리하지 않는다. 전체 workspace 용량 재스캔은 하지 않았고 이번 작업의 정확한 기존 대비 증가량은 미산정이다.

최종 상태 **REVIEW / BLOCKED_PRECHECK — STATUS_DLL_INIT_FAILED + OFFLINE_PREPARATION_NOT_AUTHORIZED**. 추가 native 실행과 기존 실물 승인 실행을 보류하고 일반 push/remote SHA 확인 후 중단한다. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.

## 추가 승인 후 단발 진단 — 2026-11-01 / REVIEW

승인 기준 `706ac7c155c6c8fc94bc4f858499ef942eb6b959`, 구현 `75630103e6abc084d646bf8997bd753abda284e4`. [추가 승인서](TASK-026-ADDITIONAL-AUTHORIZATION.md)를 확인하고 clean fast-forward·workspace 검사를 마쳤다. 구현을 먼저 커밋한 깨끗한 HEAD에서 새 native 합성 시험 **1/1회**를 실행했다. 기존 계측 진단2회와 예약·fixture를 보존했으며 이번 세 번째 진단 뒤 추가 실행은 하지 않았다.

### 최소 수정과 실제 결과

CreateProcessAsUser 플래그를 `0x08080404`에서 `0x00080404`로 바꿨다. 제거한 비트는 CREATE_NO_WINDOW 하나이며 suspended 생성·Unicode 환경·STARTUPINFOEX, WRITE_RESTRICTED token, stdio3개 제한 상속, Job kill-on-close와 원본 쓰기 거부 검사는 유지했다. [Microsoft 플래그 문서](https://learn.microsoft.com/en-us/windows/win32/procthread/process-creation-flags)는 이 비트의 콘솔 핸들 동작을 설명하지만 현재 실패 DLL의 원인을 증명하지 않는다.

추가 예산은 승인 커밋에 연결된 새 ignored `attempt-3.json`을 CreateNew로 원자 예약한다. 재호출은 기존 receipt를 덮어쓰지 못한다. qualification 조건에는 출력 원시 바이트 비교·크기·SHA 기록과 Job/descendant 종료 실측을 포함했다. 실제 이번 실행은 출력 생성 전 실패해 출력 SHA/byte-exact 및 descendant 종료는 **NOT_VERIFIED**다.

| 관측 | 이번 추가1회 |
|---|---|
| fixture | `artifacts/task-026-executor-620fb66de0864584afc922efc5473a32` |
| 생성 플래그 / 환경 | `0x00080404` / 정상4개 항목 |
| child exit | **-1073741502 / 0xC0000142 (STATUS_DLL_INIT_FAILED)** |
| phase / Wait / Win32 API 오류 | CHILD_EXIT / WAIT_OBJECT_0(0) / null |
| stdout / stderr | 0 / 0bytes, EOF 수집 완료, 잘림false |
| 원본 쓰기 거부 | repo/.git/node_modules 디렉터리와 App.tsx의 OPEN_EXISTING access2에서 ERROR_ACCESS_DENIED |
| Job | assign/close 성공, 관측 descendant0, 종료 실증 불가 |
| 합성 출력 / qualification | 파일 없음 / 생성 안 함 |

CREATE_NO_WINDOW를 제거해도 종료 상태가 같았다. 따라서 **이 비트 제거만으로는 문제가 해결되지 않으며 구체적인 DLL/로드·접근 조건은 여전히 미확정**이다. Job 할당 성공이나 단위 테스트 통과를 native 성공으로 바꾸지 않았다. 원본 선택 경로의 쓰기 거부를 전체 읽기·네트워크 격리 증거로 확대하지 않는다. 실패 직후 외부 실행 단계를 중단했고 더 이상의 native 시험·권한 조정·다운로드는 없다.

### Gradle/JDK 교정과 입력 검증

- 후보 내부 `tools/gradle-9.3.1/lib/gradle-gradle-cli-main-9.3.1.jar`를 `java -jar`로 실행하도록 계획과 PS 도구 경로를 수정했다. 이전 launcher JAR/GradleMain 직접 호출 및 사용자 wrapper cache 검색을 제거했다.
- 설치된 JDK21 runtime과 JDK17 toolchain을 명시하고 Java release metadata의 major 버전, 실행 파일 경로·존재를 검사한다. 자동 감지·자동 다운로드 OFF와 `--offline`을 유지한다. Java/Gradle로 동작 확인을 했다는 뜻은 아니다.
- 별도 캐시 복사 receipt가 없거나 manifest SHA·전체 파일/bytes·원본/사본 검증 수·독립 identity·drift 결과가 다르면 Debug 계획을 거부한다. 캐시 디렉터리 존재만으로 GO 처리하지 않는다. 전체 offline dependency closure는 **NOT_VERIFIED**다.
- 기존 Run의 전역 차단은 유지했다. native 실패와 공개 캐시 검증 미완료로 실제 stager 통합·ACL 전 사전 검사 재배치·전 단계 GO 검증까지 진행하지 않았다. 따라서 이번 수정은 launcher/JDK 결함 및 실패 시 차단 조건 교정이며 **전체 실행기 완료 또는 실제 빌드 가능 판정이 아니다**.
- clean 구현 HEAD의 앱 **14,918파일 /157,969,783bytes**(source469/dependency14,449)는 읽기 전용 Node 검사에서 path/kind/size/SHA·identity/nlink·stat drift·symlink/realpath 경계가 일치했다. 원래 manifest·RN policy·lock SHA 일치, 승인 source Git 변경0. 원래16MiB/1GiB 한도와 manifest는 변경하지 않았고 sourceSha 재핀·실제 복사0회다.
- 앱 검증용 일반 PowerShell 파일속성 helper는 AuthorizationManager/UnauthorizedAccess에서 차단됐다. 정책 변경·helper 재실행은 없으며 최초 실패 증거를 보존했다. 이미 시작된 별도 Node 읽기 검사 결과만 수집했으므로 **Windows 모든 reparse tag 검사는 NOT_VERIFIED**다. 이 부분 결과를 GO로 승격하지 않았다.

### 테스트와 실제 횟수

7개 Jest 파일 **85 PASS /0 FAIL /3 SKIP**. 이전70개에 단발 예약/환경 검사1개와 Gradle/JDK·캐시 부정 사례14개를 더한 고유 합계이며 재실행을 중복 합산하지 않았다. TypeScript --noEmit, Node 구문, PowerShell AST, C# 컴파일, workspace 및 diff/민감정보 패턴 검사 통과. 기존 링크3 SKIP와 이번 native **1 FAIL**은 별도 기록한다.

| 실제 동작 | 이번 횟수 |
|---|---:|
| 추가 restricted native 합성 시험 | **1 /1** |
| C:\b DACL 백업 / 변경 | **0 /0** |
| 승인 leaf claim | **0** |
| 앱 PUBLIC 물리 복사 / 캐시 PUBLIC 물리 복사 | **0 /0** |
| Gradle / disposable Debug key | **0 /0** |
| 다운로드 / 설치 / 기존 자료 삭제 | **0 /0 /0** |

승인 leaf와 native qualification은 부재다. 기존 ACL·앱/캐시 복사·Debug 승인은 소진되지 않았지만 선행 보안 조건이 실패했으므로 실행하지 않는다. Play 서명·업로드·Firebase 비밀·실기기·고객 자료·운영에는 접근하지 않았다. 원시 fixture·예약·캐시 감사·앱 검증·Jest 증거는 ignored 로컬에 보존하고 공개 보고에는 요약과 digest만 기록한다. 최종 상태는 **REVIEW / BLOCKED_PRECHECK**이며 새 TASK나 네 번째 계측 native 시험을 자동 시작하지 않는다.

### 캐시 감사와 보존 증거

지정된 세 subtree **2,321파일 /958,013,303bytes**의 전체 SHA256과 두 번째 전수 대조가 일치했다. hardlink/reparse/drift0이며 실제 복사0회다. 그러나 metadata683개는 완전한 해석·출처 증명이 없고 binary/archive418개는 prefix만 검사했다. 압축 내부·개별 공개 byte-origin은 UNKNOWN, attestation0개이므로 **STOP_PUBLIC_PROVENANCE_NOT_PROVEN**이다. 공개 호스트 URL1,419개 관측과 내부 Maven SHA1 일치를 공개성 PASS로 바꾸지 않았다. Maven POM의 Unix 경로 패턴 후보1개는 미판정이며 원문은 게시하지 않는다.

최초 무제한 ZIP 검사는 해당 감사 프로세스만 중지하고 기록을 보존했다. 최종 감사는 raw43,694,848bytes(전체 raw1,903개 /prefix418개) 검사 한계를 명시했다. 새로운 실제 실행이 아니라 진행 중이던 읽기 전용 분석의 결과 수집이며 소스/cache를 수정하지 않았다. [상세 오프라인 감사](TASK-026-OFFLINE-FEASIBILITY.md)를 따른다.

최종 manifest SHA256 **dfa1b0fc2af299d3c7d8a21c5c6575daee84f2fb358ce3e955d756e8b69ca225**, 요약 SHA256 **10e7a00ed6cbc51dc9314038c70213363ac16648f4ba213ec69c468e78e3fba2**. 추가 native outcome SHA256 **12a5f360604050ef5334f671d33a1e262bcdb3c7b0e8a450fad63f0eba05baaa**. 전체 상대 증거 경로와 digest는 VALIDATION의 ownerApprovedAdditionalRework20261101에 기록했다. 감사 manifest는 공개성 불명확 분류를 포함한 로컬 증거이며 실제 staging용 GO manifest가 아니다.

종료 용량 점검은 새 native/cache-audit/app-audit/Jest/reservation **5개 증거 디렉터리**의 metadata에 한정했다: **19파일 /5,755,298bytes**. 다른 단위 fixture와 전체 workspace 증가량은 포함하지 않으므로 전체 TASK 증가량은 비교 불가다. 원본 캐시958,013,303bytes는 읽기만 했고 승인 외부 후보는 생성하지 않았다. 새 증거는 후속 검토용 C등급으로 보존하며 기존 자료 및 실패 fixture 삭제0건, 확보량0bytes다. 최종 보고 커밋을 일반 push하고 원격 SHA 확인 후 중단한다.
