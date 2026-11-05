# RELEASE-004-A-UNBLOCK — RESULT

- 상태: **REVIEW / CODE_PATCH_TESTED / AAB_READY=false / REAL_SIGNING_NO_GO**. 최종 PASS 판정은 ChatGPT에 요청한다.
- 기준 협업 SHA: `8b2c603a1e99056647f065a1082050e29e288ce8`; 지시서 및 `RELEASE-004-A-UNBLOCK-AUTHORIZATION.md` 확인 후 실행.
- 구현: `release/isolated-play-signing-20261104`의 `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55` → **`b48b187cc959e177dea71d8363c3daacdee7bfad`**.
- 앱88 원본 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 보존. 제품/버전/package-lock/Gradle 정책/서명 인증서 변경 0.

## 실제 수정

| 변경 파일 | 변경 내용 |
|---|---|
| `scripts/playWindowsJob.cs` | Windows 기본 API helper 1개. 생성 시 JOB_LIST로 Job 편입, suspended 상태 소속 검증 후 resume. 비상속 KILL_ON_JOB_CLOSE Job, HANDLE_LIST로 stdio만 상속, 제한된 명시 환경. 직접 자식 정상 종료·취소·시간 초과·출력 상한 시 전체 Job 종료 후 active=0 및 root handle signaled 확인. 지원/생성/정리 실패는 오류로 반환. |
| `scripts/playIsolatedPreflight.ps1` | helper 정규화 SHA 고정 및 선로딩 타입 거부, 비밀 접근 전 공개 환경에서 컴파일. 비동기 worker 취소를 PowerShell pipeline finally와 연결. 정확한 8개 source-diff 경로만 허용. optional peer/semver·RN metadata·Hermes/Foojay·도구 조건 검사 수정. |
| `tests/helpers/playWindowsJobFixture.ts`, `tests/security/playWindowsJob.test.ts` | 실제 가짜 Gradle→가짜 Java→손자 프로세스, 식별 핸들 관찰, synthetic canary, 유한 watchdog 및 잔존 시 suite 중단. |
| `tests/helpers/playIsolatedFixture.ts`, `tests/security/internalPlayBuildWrapper.test.ts` | 모의 wrapper 회귀 유지, optional peer·required edge·alias·Node engine·Hermes·helper 변조 부정 시험 추가. |

이번 변경 6파일. 앱88 대비 기존 runner 변경을 합하면 승인된 정확한 8파일이며 그 밖의 제품 blob 변경 0. 기존 `buildAndroidPlayBundle.ps1`와 `androidSigning.test.ts`는 이번 커밋에서 변경하지 않았다.

Job은 일반 자손의 **수명 관리 경계**다. 파일/네트워크 접근을 막는 보안 샌드박스나 실제 빌드 중 비밀 파일·로그 안전성을 입증한 것은 아니다. 출력 상한은 스트림별 1,048,576 **문자**이며 raw 출력은 기존 wrapper 로그로 내보내지 않는다. 보호 비밀값을 실행 인자에 추가하지 않았다.

## 검증 결과

| 검사 | 실제 결과 |
|---|---|
| C# helper 엄격 컴파일 | PS5 5.1.26100.9711, PS7 7.6.5: 2/2, native 호출 없이 컴파일만 |
| Job 전체 합성 시험 | PS5 19/19 + PS7 19/19, 실패 0·제외 0 |
| 보강한 핸들 검사 | PS5 1/1 + PS7 1/1. 각 3 warmup 뒤 3구간×6회, 양 경계 GC/finalizer 대기. 구간 증가량 [0,0,0], 매 실행 최대 증가량 0 |
| wrapper + 기존 서명 정책 회귀 | PS5 108/108, PS7 109/109, 각각 2 suite, 실패 0·제외 0 |
| TypeScript | 변경 helper/test 및 기존 signing test 등 5파일 targeted noEmit, exit 0 |
| Git/출처 | diff --check 통과, 실제 staged 6파일, baseline 대비 허용 8경로 외 변경 0, helper 정규화 SHA 일치, canonical workspace:check 통과 |

최종 판정에 사용한 시험 실행 합계 **257 통과 / 0 실패**(반복 shell 검증을 포함한 실행 수). 초기 smoke 6통과와 수정 후 집중 시험 3통과는 이 합계에서 제외했다. 실제 호스트는 **x64 둘뿐**이며 x86 runtime은 시험하지 않았다. Runspace pipeline Stop을 검증했으며 키보드 Ctrl+C 전달 자체를 시험한 것은 아니다.

정상·시간 초과·stdout/stderr 상한·취소·직접 자식 조기 종료·Job 중첩·지원/생성 실패·강제 종료/crash·상속/breakaway를 포함한다. 식별 nonce/생성시각으로 소유를 확인한 process handle만 보관/관찰했다. 실행된 chain은 각각 3자손, 종료 후 독립 핸들 관찰 잔존 0, heartbeat 변화 0, 긴급 정리 0, 미확인 핸들 0. API 결과를 받을 수 없는 owner death/pipeline Stop, 의도적으로 실패시킨 cleanup API는 active=-1을 보존했고 외부 핸들로 유한 종료를 확인했다. cleanup 실패는 JOB_CLEANUP_FAILED로 보고하며 성공으로 숨기지 않는다. 핸들 측정은 유한 반복에서 증가 없음이며 모든 경로의 수학적 누수 부재 증명은 아니다.

초기 full PS5 핸들 delta=-18은 background finalizer 영향으로 작은 누수를 가릴 수 있어 측정을 보강했다. 최초 wrapper 회귀는 **91통과/17실패**: 정상 [true,true]를 PS5 ConvertFrom-Json이 단일 pipeline 객체로 내보내면서 중첩 array count로 거부한 코드 오류, 그리고 시험 launcher의 PATHEXT 부재가 원인이었다. 코드의 JSON 대입/배열 정규화만 수정하고 테스트 launcher에 표준 확장자 목록을 복구했다. 실제 모의 Node 계측 1회는 exit0/[true,true]/stderr 빈 값과 보호 접근0·가짜 Gradle0을 확인했다. 새 집중 3/3 통과 후 위 전체 회귀를 재실행했다. 원시 실패 자료를 삭제하지 않았다.

증거: `full-ps5-aodGJE`, `full-ps7-0nqB1w`, `leak-ps5-kV5R0s`, `leak-ps7-0CuKQx`, `wrapper-ps5-o3kG41`, `wrapper-ps7-iZbeZ5` (아래 로컬 task artifact root 기준). lifecycle-public-result.json SHA256 `cbb6ed3aa28c4fd6e15885ea08042882878ebab2dbbb5f15c9148cbcb13ad8ad`; wrapper public JSON SHA256 PS5 `5f8b0dcf9b594546dc0ad749df6e88a8a2107119354db49779f459aa0b078bbf`, PS7 `e5d79875800c054387f13eadd68162ebd67ab0eafc9c84fd16e887b2cd57394b`. C# 정규화 source SHA256 `62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22`와 preflight pin 일치.

초기 시험 설정 오류와 fixture 컴파일 오류도 보존했다. 첫 Jest 구성은 격리 폴더에서 Expo tsconfig 참조를 찾지 못해 실행 0; 시험 전용 독립 tsconfig로 수정했다. 다음 PS5 fixture 컴파일에서 `Thread(delegate{})` overload가 모호해 실행 0; fixture를 `delegate()`로 명확히 수정했다. TypeScript 6 첫 명령은 `--ignoreConfig` 요구로 종료했으며 옵션 명시 후 검사했다. 제품 의존성 설치/변경은 없었다.

모든 원시 시험 자료는 `<RUNNER>/artifacts/release004-unblock-20261105/`에 로컬 보존한다. 공개 보고서에는 개인 절대경로, raw environment 및 raw stdout/stderr를 넣지 않았다. synthetic canary는 시험용 값이며 실제 키/계정 값이 아니다.

## 공개 의존성의 정확한 수정 범위

- optional peer **부재**는 lock의 `peerDependenciesMeta.optional`이 실제 boolean true인 경우만 허용한다. 같은 이름의 required dependency는 계속 필수다. 설치된 peer/필수 edge는 source-locked `semver@7.8.5`로 버전 범위를 검사하며 lock identity와 파일 inventory/hash 검사도 유지한다. npm alias는 설치 대상 package name까지 대조한다. 기존 전체 lock inventory 요구는 유지하며 OS/CPU 선택적 패키지 전체를 일반적으로 생략하는 예외는 만들지 않았다.
- 공식 RN0.86.3/Gradle plugin metadata 13파일의 SHA를 고정했다. 고정 앱에서 Hermes가 활성화되고 v1 override가 없으므로 정적 후보는 **`com.facebook.hermes:hermes-android:250829098.0.17`**. React Android는 `com.facebook.react:react-android:0.86.3`. 실제 Gradle resolution 완료 주장 아님.
- Foojay marker는 **`org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0`**으로 좁혔다. 구현 artifact/전체 전이 graph 검증은 여전히 미완료다.
- RN/plugin의 Node engine은 **`^20.19.4 || ^22.13.0 || ^24.3.0 || >= 25.0.0`**. runner는 이 범위를 검사한다. 모든 다른 npm package의 engine을 검증했다는 뜻은 아니다. JVM17/SDK36/build-tools36.0.0/NDK27.1.12297006 조건은 고정 소스와 대조했다. 앱의 최종 CMake 선택은 **UNKNOWN**; RN source-build의 CMake 값을 앱 선택으로 대체하지 않았다.
- 기존 공식 검증된 **4,891파일 / 313,196,121bytes + 별도 BOM POM**은 재다운로드·재복사 0. 원본 캐시 변경/삭제 0. 완성된 실행 입력 tree로 승격하지 않았다.
- 새 공개 취득은 기존 lock에 묶인 **`@react-native/gradle-plugin@0.86.3` 공식 archive 1개, 88,183bytes**뿐이다. 기존 4,891파일과 중복하지 않는다. npm HTTPS 원본, redirect 거부, 고정 SRI 검증 후 기록; lifecycle 실행 0. SHA256 `9f1222bbd89bbb1f87e651289f10de60e59e78e03d45fcdc27435450d32a6817`, SRI `sha512-lxmx0GqLEWRIpZfpYFXlYVIs3ENQwaW6Vmp6oi29l2GoQJ1wZfFZRdMimDWlGEk8LKfHar3QH3iaPMkTcK9lEQ==`. 선택 metadata만 시험 공간에 기록했고 기존 Node/Gradle staging tree에 설치하지 않았다.

- 고정 lock SHA256 `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997`에 별도 순수 semver 검사를 수행했다. 876 location, 2,089 edges(기본 dependencies1,890/dev10/optional23/peer166), 서로 다른 범위476개. lock 해결2,059개 모두 범위 일치; 누락30은 전부 boolean optional peer; 필수 누락/invalid range/불일치0. npm alias3개도 대상 이름과 범위 일치. 이는 실제 설치/전체 공개 입력 검증이 아니다.

## AAB_READY 판정과 다음 단일 차단점

**AAB_READY=false. 다음 차단점은 최종 runner SHA에 결합된 완전한 공개 의존성 manifest와 실행 가능한 격리 입력 tree가 없다는 것이다.** Node lock 876 location 전체, Maven/Gradle included-build graph, Foojay 구현 artifact 및 도구 입력이 하나의 검증된 오프라인 실행 입력으로 완성되지 않았다. 현재 엄격한 Maven 검사는 parent/BOM/일부 Gradle module constraints를 일반적으로 해석하지 않으며, 합성 단순 POM 통과로 실제 release graph 완결을 주장하지 않는다.

최소 다음 조치는 기존 검증 파일을 재사용하는 **공개 의존성 완결·검토**다. 누락된 고정 SRI/SHA artifact만 준비하고 앱 CMake 및 실제 graph 선택 증거를 확보해 최종 SHA에 결합해야 한다. Gradle configuration 또는 현재 범위 밖 네트워크/보호 입력 확인이 필요하면 별도 승인 대상으로 명시해야 한다. 이번에 실행하거나 다음 TASK를 발행하지 않았다.

실제 Firebase 프로젝트/패키지/OAuth binding, 실제 native 산출물·파일/로그 보호는 별도의 **UNKNOWN**이다. 실제 Firebase 본문/해시, 업로드키 및 DPAPI에 접근하지 않았으므로 이 항목들을 통과로 올리지 않는다. 코드 합성 결과만으로 서명 GO가 되지 않는다.

## 보존·실행 횟수·종료

최종 문서 생성 전 2026-11-05T00:30:51.559Z에 **이번 TASK artifact root만 metadata로 측정**: 17,147 files / 38,872,490 logical bytes, 링크 건너뜀 0, hardlink entries 0. 기존 workspace/cache 전체 스캔·재해시 없음. 직전 같은 범위 실측이 없어 증분 및 볼륨 여유 변화 비교 불가. 삭제 0건/확보량 0bytes. 실패 기록·합성 테스트 입력/증거·새 공개 provenance는 C등급 보존이며 이 보고서에서 삭제 대상으로 승인하지 않는다. 원본/기존 격리 공간/캐시 사용량은 재측정하지 않았다.

- 실제 Gradle/Java 앱 빌드 0, AAB 서명 0, 실제 키/DPAPI/Firebase 접근 0, 기기 설치 0, Play/Render/운영 DB·백업·복원 실행 0. C# helper/fixture 컴파일, 합성 자식 실행 및 공개 semver 검사를 수행했다.
- 기존 AAB 승인 **0/1 미소진**. 트랙 B **BLOCKED_PRECHECK/HOLD**, TASK-026/028 **BLOCKED/HOLD**, **PRODUCTION_NO_GO** 유지.
- 일반 push로 구현 branch를 반영한 뒤 협업 branch에는 본 RESULT와 CURRENT REVIEW만 제출한다. 원격 SHA 확인 후 중단하며 다음 TASK/CI 자동 시작 없음.
