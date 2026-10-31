# TASK-013 결과보고서

**REVIEW — 합성 환경의 원자 예약·물리 source 복제 검증은 통과했다. 실제 기준 저장소 준비는 Git 구성 지원 범위 밖에서 예약 전에 차단됐으며, 실제 source/dependency 복제와 native 실행은 미실행이다. `BLOCKED_NATIVE_ISOLATION`, `NO_GO_SIGNING_WRAPPER`, `PRODUCTION_GO=false`를 유지한다.** 최종 PASS/REWORK는 ChatGPT가 결정한다.

| 항목 | 값 |
| --- | --- |
| 구현 커밋 | `b21d1fef9e3467fbabfe09c1ad5c6fbe3e8b3c82` |
| 작업 시작 원격/로컬 HEAD | `e0a5d55b1f067096718edc0317cf613a7fe3614f` — 깨끗한 지정 브랜치에서 fetch/ff-only 후 시작 |
| 브랜치 | `codex/isolated-learning-transfer` |
| 지정 모델 | GPT-6 Astra / Ultra |
| 확인 가능한 모델 사용 | 구현 담당 에이전트를 GPT-6 Astra / Ultra로 명시 실행. 주 세션과 나머지 에이전트의 정확한 모델/추론 수준은 확인 가능한 식별 정보가 없어 동일 모델이라고 주장하지 않음. |
| 검증 | **25 고유 파일 / 458 PASS / 0 FAIL / 0 SKIP**, TypeScript·workspace·구문·diff 공백 검사 통과 |
| 작성일 | 2026-10-31 (Asia/Seoul) |

## 단계별 정확한 상태

| 단계 | 결과 | 범위 |
| --- | --- | --- |
| ATOMIC_ROOT | **ATOMIC_ROOT_PASS — 합성 한정** | 실제 자식 프로세스 2개 중 예약 성공 1개·실패 1개. 실패자는 NOT_CLAIMED/복사0개, winner 재시도 거부 및 파일 SHA/mtime 보존. |
| SOURCE_COPY | **SOURCE_COPY_PASS — 합성 한정** | 작은 새 Git 저장소에서 commit/tree/blob·file map·물리 실파일 검증. 정상 fixture 22파일/52,805 bytes. 전체 실행 가능한 앱 closure의 통과가 아님. |
| 실제 기준 저장소 SOURCE_COPY | **BLOCKED / NOT_EXECUTED** | 1회 준비 시도, engine Preflight 및 claim 이전 `PLAY_ISOLATION_GIT_REJECTED`. 후보 root/lease/source-complete 미생성, 복사0개. |
| DEPENDENCY_ISOLATION | **BLOCKED_DEPENDENCY_ISOLATION** | 정제된 전체 dependency/offline Gradle 입력·상위 module 탐색·toolchain 쓰기 경계 미입증. |
| DEBUG_NATIVE_IN_CLONE | **NOT_EXECUTED** | devLocal resources/APK·Gradle 실행0회. |
| RELEASE_ARM64_SIGNING | **NOT_EXECUTED** | Build/VerifyConfig 호출0회, release Gradle·서명·AAB0회. |
| 서비스/배포 | **SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false** | 실제 기기·AVD·결제·운영 시스템 접근 없음. |

## 실제 변경

- `scripts/androidPlayIsolatedWorkspace.cjs`: 기존 TASK-012 정적 Preflight를 이용하는 source 준비 전용 도구. 원자 mkdir·불변 lease·배타 fd 값 복제·고정 SHA/객체 검증·동일 프로세스 handle 재검증을 추가했다. 빌드·설치·청소·재개·기존 root 재사용 기능은 없다.
- `tests/helpers/task013WorkspaceFixture.ts`, `tests/helpers/task013WorkspaceWorker.cjs`: 새 합성 저장소·프로세스·보존 snapshot 도우미.
- `tests/security/androidPlayIsolatedWorkspace.test.ts`, `tests/security/androidPlayIsolatedWorkspaceProcess.test.ts`: 최종 단위54개와 실제 자식 프로세스2개 검사.
- [ISOLATION-DESIGN](TASK-013-ISOLATION-DESIGN.md): 고정 native 경로·대안·의존성 사전 감사·보증 경계. 구현 커밋에 포함했다.
- [ISOLATION-EVIDENCE](TASK-013-ISOLATION-EVIDENCE.json), [TESTS](TASK-013-TESTS.json), 이 보고서, `coordination/CURRENT.md`: 구현 이후 별도 보고 커밋으로 제출한다.

App/AppMain·src·Android 버전/flag/서명 정책·package/lock·기존 Play wrapper/Preflight·QA helper의 tracked content는 시작 HEAD와 동일하다. 기존 Build/VerifyConfig의 무조건 차단을 AST 회귀 검사로 확인했으며 실제 호출하지 않았다.

## 실제 저장소에서 발견한 추가 차단

구현 커밋으로 Git이 깨끗해진 뒤, 신뢰된 Node를 .NET `ProcessStartInfo`의 초기화된 최소 환경에서 한 번 실행했다. loader/cache 환경을 상속하지 않았고 새 작업 임시 디렉터리를 사용했다. 시도한 후보 식별자는 `015caf06848b17dc34cc71bc1acdae7d`다.

현재 `gitReader.assertMetadata`는 `extensions.worktreeconfig` 선언을 지원하지 않는다. 기준 저장소에서 그 **키 이름 존재**를 확인했고, 엔진은 TASK-012 Preflight/source map/claim 전에 `PLAY_ISOLATION_GIT_REJECTED`를 반환했다. 해당 extension 값이나 worktree config 내용은 조사하지 않았다. 이 결과로 기준 저장소가 실제 worktree이거나 위험한 저장소라고 단정하지 않는다. **현재 도구의 보수적인 지원 범위 제한**이다. 원본 Git 설정 수정·차단 완화·다른 후보 재시도는 하지 않았다.

후보 경로 부재와 Git clean을 실패 후 확인했다. 준비 helper는 공유 `.local-beta/play-candidates` 컨테이너를 확인/필요시 생성하는 단계까지 수행했으므로 전체 파일시스템 변경0이라고 주장하지 않는다. 컨테이너 생성 목록 및 메모리상의 실제 원본 before snapshot은 실패로 영속화되지 않았다. 따라서 실제 repo의 전체 SHA/mtime 전후 보존 증거도 주장하지 않는다. 합성 fixture의 전후 snapshot 증거와 구별한다. 원본 코드/캐시 정리나 기존 candidate 접근은 없었다.

원본 실패 JSON·로그·helper의 SHA256, 최소 환경 이름, 실제 후보 부재 관찰을 ISOLATION-EVIDENCE에 담았다. 로그 원문은 로컬 artifact에 보존하고 Git 보고서에는 비식별 경로/해시/오류만 실었다. 준비 오류의 프로세스 exit는1이다. 합성 source 준비 성공도 전체 build 준비가 아니므로 도구의 정상 보고 exit는2이며 buildAllowed는 항상 false다.

## 합성 검증이 입증하는 것

원자 root 예약, 기존 파일/dir/symlink/junction/hardlink와 대소문자·traversal·다른 drive/상대 경로 거부, source SHA/branch/dirty 상태·Git 객체 변조·metadata redirect 거부를 확인했다. 옵션/경로 교체, lease 변조, output alias, 생성 후 source drift, source marker 직후 실패, 임의 handle·재개/삭제/빌드 우회도 거부한다.

공간 부족/권한 오류는 파일시스템 고장 주입이다. 프로세스 종료는 실제 자식이 첫 실파일 복제를 끝낸 후 `SIGKILL`했으며 lease+부분 파일을 보존하고 source complete marker 없이 재사용을 거부했다. 두 프로세스 경쟁의 최종 통제 실행에서 loser는 `PLAY_ISOLATION_OUTPUT_EXISTS`, NOT_CLAIMED/복사0개였고 성공 소유자는 한 개였다. 이전 실행의 loser 오류는 `PLAY_ISOLATION_FAILED`였으므로 모든 경쟁 거절이 같은 세부 오류 코드라는 주장은 하지 않는다.

46개 단위 증거 기록과2개 프로세스 기록에 snapshot entry 수·전후 digest·SHA/mtime/link-count 일치 및 로그 해시를 기록했다. 이48개 증거 기록은 추가 Jest 검사수가 아니다. 고장 시험이 새 fixture를 일부러 바꾸는 경우에는 **그 주입 이후 엔진 실행의 보존**을 측정했다. 정상 복제·경쟁·kill의 original source/Git/sentinel 전후 보존과 구분했다.

소스는 Git 객체 bytes로 복제하며 checkout/filter/CRLF 변환을 실행하지 않는다. 원시 commit/선택된 ancestor tree/blob 해시를 확인한다. Git mode는 정확히 기록하지만 Windows의 POSIX 실행 비트 재현은 보증하지 않는다. 오디오를 의도적으로 제외하므로 public synthetic audio까지 필요한 앱의 runnable asset closure도 완성되지 않았다. `SOURCE_COPY_COMPLETE_ONLY`는 whitelist 복제 완료일 뿐이며 전체 workspace PREPARED 표식이 아니다. marker 이후 검증 실패는 `COMPLETE_AT_MARKER_ONLY`로 구분한다.

## 의존성·native 실행 미완료 사유

기존 node_modules에서 내용 없이 metadata만 제한 검사했다. 29,633파일·490,270,220 bytes는 제외 영역16곳을 뺀 **하한**이다. 관찰한 symlink/hardlinked file/읽기 전용 mode는0개, 상대 경로180자 초과47개였다. 여유 공간은 관찰 시31,461,691,392 bytes로 **디스크 부족이 차단 사유가 아니다**. 전체 ACL·copy-on-write·정제된 dependency 파일 목록·오프라인 Gradle closure는 확인되지 않았다.

외부 Gradle cache·SDK/JDK·키/Firebase/DPAPI 파일은 탐색하거나 복제하지 않았다. 후보가 원본 repo 아래에 있으면 빈/불완전한 clone node_modules에서 상위 원본 설치본으로 module resolution이 탈출할 수 있음을 합성 `require.resolve` 반례로 확인했다(모듈 실행 없음). cwd만 바꿔서는 해결되지 않으며 이를 봉쇄하는 native launcher도 이번 구현에 없다. SDK/JDK/OS unknown writer의 실제 쓰기 추적도 없다. 따라서 실제 dependency 복제와 native 실행을 중단했다.

준비 상한은 source4,096파일·각8MiB·총64MiB, 관찰상 여유 공간512MiB이며 실제 준비 시도는1회, 후보 claim0개, build0회다. 이는 전체 dependency 복제 승인이나 공간 예약이 아니다. 로컬 파일 신원/해시 검사는 신뢰된 코드·Git/runtime에 의존하며 같은 OS 사용자 권한의 악성 경쟁을 막는 sandbox-proof나 외부 서명 증거가 아니다.

## 테스트와 재실행

최종 신규2파일56개 + 이번 TASK-013에서 새로 실행한 기존23파일402개 = **25 고유 파일458개**다. 과거 TASK-012의402개, 개발 중30개/53개 실행, focused 실행은 추가 합산하지 않았다. 모든 원본 JSON/로그 해시와 파일별 실행은 TESTS에 기록했다.

개발 중 fixture의 새 parent 계약 누락으로13개 실패했고, process suite는 typed child env의 NODE_ENV 누락으로 실행0개였다. fixture/타입을 수정했다. 추가 integrity 집중 실행은2통과/1실패/51미선택이었다. root tree 변조를 Git 자체가 먼저 거부하므로 테스트의 예상 거절 단계를 바로잡았다. 최종56개는 최신 엔진·테스트 파일 해시가 실행 전후 같은 상태에서 모두 통과했다.

`npx.cmd --no-install tsc --noEmit`, `npm.cmd run workspace:check`, `node --check`, `git diff --cached --check`를 통과했다. 첫 npm 실행은 user/global config를 모두 NUL로 지정해 compiler/workspace 실행 전에 중복 config 로딩 오류가 났다. 서로 다른 새 빈 config와 새 task cache로 고친 최종 실행은 exit0이다. 기존23파일 회귀는 명시적인 새 cache/TEMP를 사용했다. 신규2파일의 앞선 실행은 `--no-cache`와 합성 child의 새 TEMP만 확인되며, **Jest 부모의 TEMP/cache 환경과 기존 cache 전후 상태는 미기록**이다. 그 실행의 원본 cache 불변을 주장하지 않는다. 기존 회귀 fixture의 TASK-012 이름 prefix는 새 생성 폴더이며 과거 산출물 재사용이 아니다. 전체 npm test·네트워크 Expo 진단·native/서명 검사는 실행하지 않았다.

이 누락 때문에 동결 소스를 바꾸지 않고 **통제된 추가 실행1회**를 수행했다. Node 시작 전에 부모 환경을 비우고 필요한7개 이름만 전달했으며, 새 `artifacts/task-013-controlled-20261031-01` 아래 TEMP/TMP와 명시적인 `--no-cache --cacheDirectory`를 사용했다. 신규2파일56개가 다시 모두 통과했고 소스6개 해시도 동일했다. 이 `controlled-final`만 최종 집계에 채택하고 이전56개 실행은 대체했다. 실행기·환경 기록·종료코드·로그/JSON 해시는 TESTS에 있으며, 이 재실행이 과거 cache 보존을 소급 증명하지는 않는다.

## 남은 작업과 검토 요청

다음 최소 기술 작업은 원본 설정을 바꾸지 않는 canonical Git 구성 검증 경로, 정제된 dependency/오프라인 Gradle 파일 closure와 물리 독립성, 상위 module 탈출·SDK/JDK 쓰기를 막는 실행 경계다. 그 증거가 먼저 갖춰져야 승인 범위의 무인증 devLocal 한 번을 검토할 수 있다. 외부 toolchain/cache 탐색·복제나 OS 환경 구성은 정확한 범위를 지시서로 정해야 하며 실제 signing/키/Firebase 접근은 별도의 명시적 지시가 필요하다.

Play 결제 계정 긴급 경고·법률 고지/유료 삭제·ARM64 실기기/RTDN/AI·운영 독립 백업/동일 키·최신 결제/삭제 watermark·전역 writer fence·목표 Linux Node24.22.1은 별도 출시 P0로 남는다. 이 작업의 합성 source 준비 검증으로 해소되지 않는다.

ChatGPT에는 합성 증거와 실제 준비 거부, dependency/native 미구현을 포함한 이 제한 범위의 검토를 요청한다. Codex가 TASK-013의 최종 PASS나 실제 서비스 GO를 선언하지 않는다.
