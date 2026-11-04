# RELEASE-004 — 격리 실행기 후속 검토 결과

**REVIEW / AAB_READY=false / PRODUCTION_NO_GO.** 추가 native 실행기는 구현하지 않았다. 원본 앱88·서버·격리 실행기 코드는 보존하고, 현재 차단 원인과 최소 수정/승인 범위를 확정하는 작업이다. Codex가 최종 PASS를 부여하지 않는다.

## 기준과 변경 범위

| 항목 | 고정 기준 |
|---|---|
| 협업 시작 SHA | `454b249e4878f7801bc58bc2bcc812f0581d3047` |
| 검토 대상 | [마지막 ChatGPT 검토](RELEASE-004-A-RUNNER-CHATGPT-REVIEW.md)와 이번 사용자 후속 지시 |
| 격리 실행기 | `release/isolated-play-signing-20261104` / `7c97e82c1f1623a3f141a647ab0c8f903c2b6c55` — 이번 구현 변경 없음 |
| 원본 앱88 | `release/minimal-88-20261103` / `0e632c59d775e072936044d5dce247ae74fb8cc2` — 불변 |
| 서버 후보 | `release/account-p0-completion-20261104` / `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` — 불변·미배포 |
| 모델 요청 | GPT-6 Astra / Ultra; 위임한 독립 분석도 해당 설정 사용 |

이전 `CODE_PATCH_PASS`는 합성 범위의 ChatGPT 판단으로 보존한다. 이번 후속 지시로 조사·합성 검증·기존 승인 범위의 공개 자료 준비를 수행했으며, 새 코드 TASK나 실행 승인을 생성하지 않았다.

## 단일 권장안

**기존 격리 실행기에서 Job 기반 자손 수명 관리와 실제 공개 입력에 맞는 검사 계약만 최소 보완한 뒤, 비밀 없는 합성 검증으로 다시 검토한다.** 상세 파일·테스트·금지 범위는 [최소 승인서 초안](RELEASE-004-A-FOLLOWUP-MINIMUM-AUTHORIZATION-DRAFT.md)에 고정했다. 이 초안은 승인되지 않았으므로 구현에 착수하지 않았다.

공개 파일을 더 받는 것만으로 해결되지 않는다. 현재 실행기는 optional peer를 필수 취급하고, 실제 소스에서 예상되는 것과 다른 Hermes 좌표를 요구한다. 동시에 자손의 종료·실행 중 비밀 보호, 실제 release graph, Firebase 현행 바인딩이 남아 있다.

## 자손 프로세스 종료

`Invoke-PlayIsolatedProcess`는 timeout/출력 초과 때 `finally`에서 직접 자식의 `Process.Kill()`과 무제한 `WaitForExit()`를 호출한다. wrapper 강제 종료 때는 `finally` 자체를 보장할 수 없다. 직접 자식 프로세스 객체를 닫는 것으로 그 자손의 수명과 비밀 환경변수 잔존을 통제할 수 없다.

실제 Gradle/Java 대신 Node `v24.15.0` / libuv `1.51.0` 모의 프로세스를 사용했다. 실제 helper의 SHA-256 `ddbb057bf3d444d65bc29455532b0075909e1eb2154effd82c403b11f9959472`를 고정하고, `Invoke-PlayIsolatedProcess`만 호출했다. wrapper의 공개 preflight/키/DPAPI/실제 빌드 진입점은 실행하지 않았다. 환경에는 가짜 canary만 넣고 공개 결과에는 값 대신 일치 여부만 기록했다.

| shell / 사례 | 확인한 결과 | wrapper 종료 후 마지막 자손 heartbeat | 자손의 합성 비밀값 |
|---|---|---:|---|
| PS5 / timeout | `PLAY_ISOLATED_CHILD_TIMEOUT` 후 생존 | 4,348 ms | 유지됨 |
| PS7 / timeout | `PLAY_ISOLATED_CHILD_TIMEOUT` 후 생존 | 4,138 ms | 유지됨 |
| PS5 / 출력 제한 | `PLAY_ISOLATED_CHILD_OUTPUT_LIMIT` 후 생존 | 15,329 ms | 유지됨 |
| PS7 / 출력 제한 | `PLAY_ISOLATED_CHILD_OUTPUT_LIMIT` 후 생존 | 15,163 ms | 유지됨 |
| PS5 / wrapper 강제 종료 | 보유한 정확한 wrapper handle 종료 후 생존 | 6,012 ms | 유지됨 |
| PS7 / wrapper 강제 종료 | 보유한 정확한 wrapper handle 종료 후 생존 | 6,046 ms | 유지됨 |

**6개 shell/시나리오 모두 안전성 결함을 재현했다. 안전성 PASS 6개라는 뜻이 아니다.** 최종 관찰 시 각 시험이 만든 wrapper/fake Gradle/fake Java의 종료·부재를 확인했다. 자손은 timeout/강제종료 사례 8초 이내, 보정된 출력 사례 25초 이내의 자체 만료 receipt를 남겼다. stdout/stderr 캡처에 canary 노출은 없었지만 이는 자손 메모리·자체 파일·네트워크 보호 증거가 아니다.

총 시도와 미확정 결과도 보존했다. 최초 sandbox batch는 PS5 파일 실행 권한 검사에서 **1개 시작 시도 후 중단**, helper·모의 자식은 시작하지 않았다. 그 환경에서는 정책 조회도 registry access 거부였다. 승인 검토를 거친 sandbox 밖 **읽기 전용** 확인은 두 환경 모두 `RemoteSigned`였고, 정책·ACL·Zone 변경 없이 같은 harness를 실행했다. 최초 실패를 USERPROFILE 누락이나 실제 호스트 정책 금지로 단정하지 않았다.

첫 실제 batch **6개 중 2개 강제종료 사례는 재현**, 나머지 **4개는 INCONCLUSIVE**였다. 비분리 Node 자손의 libuv 자체 Job이 timeout 관찰에 개입하며, Windows pipe의 1.2 MB 동기 출력이 모의 producer의 timer를 막을 수 있음을 확인했다. 실제 관찰은 timeout 사례의 자손 조기 소멸과 출력 사례의 producer heartbeat 정지·출력 상한 대신 timeout이었다. 이는 공식 소스와 receipt에 부합하는 원인 해석이며 OS trace로 직접 계측한 결론은 아니다. 현재 runner의 자손 안전성 통과나 ReadAsync 자체 결함의 증거로 삼지 않는다. [해당 Node/libuv 소스](https://github.com/nodejs/node/blob/v24.15.0/deps/uv/src/win/process.c), [Windows pipe 출력 특성](https://nodejs.org/api/process.html#a-note-on-process-io).

그 **미확정 4개만** versioned fixture로 보정하여 재검증했다. fake Java는 숨김·stdio 미상속·자체 만료를 유지한 `detached:true`로 Node 자체 parent-job 영향을 분리했다. 새 native API나 OS breakaway 설정은 사용하지 않았다. 출력은 4,096bytes 이하 chunk와 event-loop 양보, 총 **1,052,672bytes / 257회**로 제한했다. helper 출력 시험 timeout 23초·공유 deadline 24초를 사용하여 PS5/PS7 모두 실제 출력 상한까지 도달했고 자손 생존을 관찰했다. 이는 **합성 fixture 보정**이며 제품 실행기 수정이 아니다. 작은 동기 출력도 무조건 timer를 보장한다고 가정하지 않고 실제 만료·부재 receipt를 확인했다.

실제 시나리오 실행은 baseline 6 + 보정 4 = **10회**, 사전 시작 실패까지 포함한 시도 기록은 **11개**다. 이전 4개 INCONCLUSIVE를 덮어쓰거나 성공 집계에서 숨기지 않았다. 모든 배치·source hash·실제 사유는 [프로세스 증거 JSON](RELEASE-004-A-FOLLOWUP-PROCESS.json)에 기록한다. Job 기반 해결책의 검증은 아직 수행하지 않았다.

권장 설계는 비상속 Job, `KILL_ON_JOB_CLOSE`, 생성 시 Job 배정, suspended 생성/소속 확인 후 재개, 제한된 handle 상속, 종료 후 bounded 확인이다. 별도의 생성→배정 사이 race와 supervisor crash, nested Job 실패를 시험해야 한다. unsupported/배정 실패에서 비격리 실행으로 우회하지 않는다. `.Kill(true)`나 process 이름으로 후손을 찾아 종료하는 것을 완전 보장으로 대체하지 않는다. [Microsoft Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects), [생성 시 JOB_LIST/handle 목록](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute).

이는 **후속 구현 제안**이다. 현재 native helper·Job 도입·OS 정책 변경은 0회다. Job이 실행 중 비밀·파일·네트워크 격리까지 제공한다고 주장하지 않는다.

## 공개 의존성: 완료한 부분과 정확한 부족분

원본 manifest SHA-256 `df8e02799ba35d273238996a59c5042b06874c8617244418d7c4dcfcf4bb1c2d`의 **3,911파일 / 308,572,701bytes를 모두 재검증**했다. 불일치 0, 재다운로드 0, 원본 stage/cache 쓰기 0이다.

기존 RN 공식 archive SHA-256 `04e0ef4284ef9e2fb94075b0f98c6371d12ea1b31c2e42540a900a1e86ea46f5`에는 4,575개 정규 파일이 있다. 기존 3,595개와 대조하여 빠진 **980개 / 4,623,420bytes**만 새 `artifacts/release-004-a-followup-20261104/public-additions` 영역에 한 번 추출했다. 경로·중복·링크·크기·개별 SHA 및 exclusive 생성 검사를 통과했고 기존 파일은 덮어쓰지 않았다. `gradle/libs.versions.toml`과 Hermes 메타데이터도 포함된다.

합계 **4,891파일 / 313,196,121bytes**는 서로 다른 보존 영역의 공개 payload 합계다. 아직 실행기가 요구하는 단일 Node root가 조립된 것은 아니다. 아래 메타데이터·보고서 크기는 이 합계에서 제외한다.

정확한 위치·버전·URL·SRI·누락 edge·RN 복구 파일별 SHA는 [공개 의존성 감사 JSON](RELEASE-004-A-FOLLOWUP-DEPENDENCIES.json)에 있다.

| 항목 | 확인 결과 / 남은 조건 |
|---|---|
| Node lock | root 제외 **876개 위치**. RN archive 외 **875개 위치**는 이번 공개 준비에서 공식 archive 대조·완전 staging 미완료. 이 숫자를 그대로 추가 다운로드 개수로 보지 않는다 |
| 기존 선택 목록 | 470개 위치 / 14,449파일. 해당 목록의 전이 closure는 482개 위치이며 lodash 2개와 타 플랫폼 lightningcss 10개가 추가됨. 기존 선택 목록은 실제 전체 release install 증거가 아님 |
| 누락 Node edge | 전체 lock의 unresolved 30개는 모두 `peerDependenciesMeta.optional=true`; required unresolved 0. 기존 선택 범위에서는 18개. 현재 검사기가 optional peer 부재까지 거부하므로 계약 보완 필요 |
| lodash | `lodash.debounce@4.0.8`, `lodash.throttle@4.1.1`; 정확한 npm URL/SRI는 JSON에 고정 |
| React Android | `com.facebook.react:react-android:0.86.3`; 공식 POM/module·variant·binary·전이 closure 미완료 |
| Hermes | RN 0.86.3 + plugin 정적 기본값은 `com.facebook.hermes:hermes-android:250829098.0.17`. 현재 검사기의 `com.facebook.react:hermes-android:0.86.3`와 불일치. compiler lock도 `250829098.0.17`; 실제 Gradle 해석은 미실행 |
| Foojay | plugin/marker **1.0.0**, Java 17 이상. 공식 marker `.pom.sha256` 요청은 HTTP 404여서 POM 취득 중단. implementation artifact·전이는 UNKNOWN이며 artifact 자체가 없다는 뜻이 아님 |
| Firebase 공개 라이브러리 | 공식 BOM **34.7.0** POM을 공급처 SHA-256으로 검증하여 `firebase-auth:24.0.1` 확인. auth 자체 POM/binary·전이는 미완료. 보호 Firebase 설정과 무관한 공개 dependency metadata만 읽음 |

npm optional peer는 자동 설치 대상이 아니라는 공식 의미에 맞춰 검사해야 한다. 단, 설치된 package의 무결성·버전과 필수 edge 검증을 생략해서는 안 된다. [npm peerDependenciesMeta](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#peerdependenciesmeta).

Hermes 판단의 RN 파일은 공식 archive와 대조했으나 Gradle plugin의 해당 로컬 메타데이터는 아직 새 공식 archive attestation이 완료되지 않았다. 따라서 **정적 불일치 근거**이며 resolved artifact의 무결성/완결성 증거가 아니다. 역사적 manifest에 없는 메타데이터 5개는 `NO_HISTORICAL_RECORD`이며 실제 대조한 파일의 해시 불일치는 0이다.

현재 확인된 앱 직접 선언은 billing 9.1.0, integrity 1.6.0, app-update 2.1.0, credentials 1.3.0, googleid 1.1.1, Fresco 3.6.0 등이다. AGP 8.12.0·Kotlin 2.1.20 및 Expo/included-build의 별도 plugin 의존성도 JSON에 구분했다. 이 선언 목록을 실제 release transitive/ABI variant graph로 간주하지 않는다.

도구 정적 기준은 Gradle 9.3.1, JDK 17, SDK compile/target 36, build-tools 36.0.0, NDK 27.1.12297006이다. RN/Gradle plugin의 Node engine은 `^20.19.4 || ^22.13.0 || ^24.3.0 || >=25.0.0`이다. 이전 합성 Node 22.11.0은 이에 맞지 않는다. RN source-build CMake 기본값은 3.30.5지만 앱 release의 실제 선택은 미확정이다. 합성 CMake 3.22.1 통과는 실제 호환성 증거가 아니다.

추가 저장한 공개 의존성 메타데이터 본문은 **Firebase BOM POM 1개 / 4,883bytes**뿐이며 바이너리 다운로드·lifecycle 실행은 0이다. 이 문서 수는 checksum·공식 문서 조회까지 포함한 HTTP 요청 횟수가 아니다. POM SHA-256은 `030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204`. 공식 HTTPS checksum을 먼저 확인하고 같은 해시의 본문만 저장했다. Foojay는 검증 불가 상태를 유지했고 대체 출처나 무검증 다운로드를 사용하지 않았다.

실제 autolinking, release variant, parent/BOM/module, classifier 및 offline cache metadata closure는 **UNKNOWN**이다. 현재 승인으로 정적 공개 준비는 가능하지만, 이것을 닫으려고 Gradle configuration/resolution을 실행하지 않았다. 해당 실행이 꼭 필요하면 명령·입력·쓰기·네트워크 경계를 먼저 별도로 승인받아야 한다.

## Firebase 및 실행 환경

현재 보호 Firebase 파일 본문·해시, 서명키, DPAPI 입력은 **읽기·복사 모두 0**이다. 기존 pure validator만 메모리의 가짜 입력으로 검사했다. **8개 기대 동작 중 8개 일치, 실패 0**이며 실제 설정 적합성 PASS가 아니다.

- 잘못된 프로젝트·package·app ID, 중복 web OAuth, server secret 필드를 거부했다.
- pure validator는 web OAuth 누락과 검증되지 않은 Android certificate 항목을 허용한다. 실제 resource writer에는 web OAuth 요구가 별도로 있으므로 pure 함수의 PASS만 실제 빌드 입력 증거로 삼을 수 없다. writer/CLI는 실행하지 않았다.
- 올바른 모양의 API key/OAuth 문자열도 현재 소유·제한·활성화·인증서 바인딩을 증명하지 못한다. 파일 검증과 콘솔의 현행 등록 확인을 구분해야 한다. [Firebase config](https://firebase.google.com/docs/projects/learn-more#config-files-objects), [API key 제한](https://firebase.google.com/docs/projects/api-keys), [Android Google sign-in](https://firebase.google.com/docs/auth/android/google-signin).

안전한 다음 확인 방법은 운영자가 지정한 보호 파일 1개의 동일 bytes를 고정 validator에 입력하고 공개 boolean receipt만 남기는 것이다. 실제 경로·값·해시는 비공개로 보존하고 이후 소비 시 입력·소스 SHA를 다시 대조한다. 콘솔 확인과 인증서 비교는 별도 정확한 대상 승인 없이 진행하지 않는다.

Gradle/Node/native 자손은 별도로 제거하지 않으면 signing 환경을 상속할 수 있다. 캡처 로그에 canary가 없다는 결과는 도구의 자체 로그·덤프·파일·네트워크 부재를 증명하지 않는다. 보호 config의 Gradle `@InputFile`/절대 경로 민감성과 실행 history도 고려해야 한다. 실제 실행 뒤 cache를 공개 artifact로 일괄 재게시하지 않는다. BSTR 해제나 StringBuilder Clear가 모든 managed string 복사본의 소거를 보장한다는 주장도 하지 않는다.

## 검증·실행 횟수와 보존

| 검증 | 실제 결과 |
|---|---|
| 기존 공개 payload | 3,911 / 3,911 SHA·크기 검증, 실패 0 |
| RN 누락 파일 복구 | read-only 사전 검사 후 추출 1회, 980파일 / 4,623,420bytes 검증 |
| Node 목록 독립 대조 | 876 / 876 위치·버전·공식 npm URL·SHA512 SRI가 frozen lock과 일치; package 실제 취득 완료를 뜻하지 않음 |
| RN 공개 명세 독립 대조 | 980 / 980 안전 상대경로·크기·SHA256 형식과 복구 계획 일치 |
| 프로세스 fixture 구문 | v1 Node 2 + PS5/PS7 parser 2, v2 동일 4: **8개 성공**. 실제 시나리오 결과와 별도 집계 |
| 자손 안전성 진단 | 시작 전 중단 1, baseline 6 중 결함 재현 2/미확정 4, 보정 4 중 결함 재현 4. 최종 distinct 사례 6/6 결함 재현 |
| Firebase pure validator | 가짜 입력 8 / 8 기대 동작 일치, 실패 0. 실제 파일 적합성 미검증 |
| 공개 BOM | 공식 SHA-256 확인 1 / 1, auth의 BOM 관리 버전 24.0.1. 실제 resolution 미실행 |
| workspace | `npm run workspace:check` 통과, 협업 HEAD·1.1.9(88)·v82 계보 확인 |
| 제품 코드 | 실행기·원본 앱 작업 트리 깨끗함, 지정 HEAD 불변. 서버 후보 원격 SHA도 불변 |
| 제출 파일 | JSON parse·집계·상대 링크·diff 및 민감값/사용자 절대경로 검사 후 명시 파일만 commit/push |

증거 묶음은 [검증 JSON](RELEASE-004-A-FOLLOWUP-VALIDATION.json)과 위 프로세스/의존성 JSON에 있다. 재현용 local harness·원시 결과는 `artifacts/release-004-a-followup-20261104`에 보존하고 public receipt에는 상대 alias·hash·집계만 싣는다. 실행 명령은 해당 폴더의 Node 진단 스크립트, Node `--check`, PS5/PS7 `Parser.ParseFile`, Python `-B`의 RN read-only 검증/명시 추출이었다. 실제 Gradle/Jest 앱 suite/TypeScript 전체 검증을 이번에 실행했다고 주장하지 않는다. 제품 소스가 바뀌지 않아 기존 89/90 합성 회귀를 다시 집계하지 않았다.

원본 앱·서버·실행기, 기존 공개 입력과 과거 테스트 증거를 보존했다. 새 진단/공개 준비 자료도 삭제하지 않았다. C 등급 증거와 실패 자료를 정리 대상으로 삼지 않는다. 이번 작업은 일일 저장공간 삭제 작업을 재실행하지 않았다.

## 남은 차단과 승인 구분

| 차단 | 지금 확보한 근거 | 다음 최소 조치 |
|---|---|---|
| 자손 종료·실행 중 비밀 | 직접 Kill 경계와 합성 관찰 | Job native helper 및 직접 source/test 변경 승인; 실행 중 비밀/출력 경계도 별도 입증 |
| 공개 입력 계약 불일치 | optional peer·Hermes·Node engine | 동일 격리 브랜치의 검사 코드 최소 보완 승인; lock/제품 의존성 변경 금지 |
| 실제 공개 closure | 3,911 재검증 + RN 980 복구 + BOM 확인 | 기존 공개 준비 승인 범위에서 정확한 해시 자료만 완성. 실제 Gradle resolution 필요 시 별도 범위 승인 |
| Firebase 현행 binding | pure validator 8개 기대 동작만 확인 | 운영자 한 파일 attestation/필요한 콘솔 읽기 전용 승인; 키/DPAPI 포함 금지 |
| 실제 native 로그·파일 보호 | 아직 UNKNOWN | 가짜 비밀로 출력·환경·생성 파일 경계 검증 후 독립 검토 |

**AAB_READY=false 유지. 기존 AAB 승인 0/1 미소진.** 실제 Gradle·Java 앱 빌드·AAB 서명·기기 설치·Play/Render 접근·배포·실구매·유료 AI·운영 DB/키 접근은 모두 0회다. 트랙 B와 TASK-026/028은 HOLD다. 이번 결과를 REVIEW로 전달하고 원격 SHA 확인 후 중단하며 다음 TASK를 자동 발행하지 않는다.
