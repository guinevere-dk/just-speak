# RELEASE-004-LOCAL-AAB88-UNBLOCK-03 — REVIEW / BLOCKED_RELEASE_SELECTION

**실제 공개 입력 일부 검증·단일 물리 배치와 별도 공개 preflight 후보 구현을 완료했다. 전체 공개 입력 준비는 BLOCKED다.** 실제 `internalPlayReleaseRuntimeClasspath` 선택 graph가 없으므로 `SELECTION_UNVERIFIED`, 전체 toolchain 신뢰 목록도 미확보다. `PASS_PUBLIC_INPUT_READY`나 reviewed 실행 manifest를 발행하지 않았다. `AAB_READY=false / buildAllowed=false / PRODUCTION_NO_GO` 유지다.

- READY 원격 `786c0b3c1eda9e175b34eb4af47ec0ca300544d8`까지 clean fetch/ff-only 동기화했다. AGENTS/PROTOCOL/CURRENT·RELEASE-004 승인·RUNNER-02 결과/검토·A-CLOSURE/AAB88-UNBLOCK·TASK-018/025 근거를 읽었다.
- 후보 구현/시험 전체 SHA: **`1c9ed47d0b8ab0d34562a1c242a12a4bfa677963`**, 협업 브랜치 `codex/isolated-learning-transfer`. 신규 `scripts/aab88_candidate/{validator,runner,prepare,download}.py`, `__init__.py`, README 및 `tests/aab88_candidate/test_candidate.py` 7파일이다. 보고/증거/CURRENT는 별도 커밋한다.
- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 동결 PS runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 원본은 수정하지 않았다. 새 Python 후보의 SHA는 위 구현 SHA이며 inventory의 runnerSha=b48은 **호환 기준**이다. 이 후보를 서명 wrapper로 배포/실행한 것이 아니다.

## 승인 예산과 실제 단일 배치

부모 C:\b의 조상/reparse·충돌을 확인하고 **C:\b\u03-786c0b3** 한 root에 create-new claim을 만들었다. 복사 전 C: 여유 **49,603,903,488bytes**를 확인했다. 기존 공식 공개 영수증·Git lock pin을 재검증한 초기 payload 예상은4,454,212bytes, 추가 Maven 사례의 최대 본문405,504bytes(최대6요청), 신규 root 저장 상한16MiB로 좁혀 시작했다. 무료 공개 endpoint만 사용하고 유료 서비스·계정/과금 설정은 사용하지 않았다. **전체 도구/763 archive 취득량은 UNKNOWN이므로 일괄 취득 전에 STOP**했다. 사용자 2GiB수신/10GiB신규저장/90분 상한을 전체 취득 완료의 근거로 삼지 않았다.

| 실제 복사·검증 입력 | bytes | 검증 |
|---|---:|---|
| Git blob package-lock.json | 433,393 | LF SHA256 `d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce`, 앱0e pin |
| react-native0.86.3 archive | 3,927,753 | frozen lock의 공식 npm URL·SHA512 SRI·tar 안전/identity, SHA256 `04e0ef4284ef9e2fb94075b0f98c6371d12ea1b31c2e42540a900a1e86ea46f5` |
| @react-native/gradle-plugin0.86.3 archive | 88,183 | 위와 동일한 독립 SRI/identity 검사, SHA256 `9f1222bbd89bbb1f87e651289f10de60e59e78e03d45fcdc27435450d32a6817` |
| Firebase BOM34.7.0 POM | 4,883 | 기존 공인 공개 영수증 pin 재검증, SHA256 `030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204` |

합계 **4파일/4,454,212bytes**를 물리 복제했다. 기존 검증 archive를 다시 다운로드하지 않았다. source/copy identity 분리·nlink1·크기/SHA·원본 전후 identity/mtime/bytes를 확인했다. lock은 실제 Git blob에서 읽었으며 원본 lock파일을 바꾸지 않았다. 과거 Windows materialized lock SHA5a35…와 이번 LF Git blob d9a7…는 구분했다. CLOSURE의 Node876개 version/URL/SRI 레코드는 실제 frozen Git lock 데이터와 전부 일치했다.

독립 validator가 별도 expected digest·trusted pin map·실제 filesystem의 모든 payload파일을 검사했다. npm SHA512도 그 validator 안에서 재계산한다. 빈 목록·가짜 review 문자열·추가키·없는 origin/SRI·다른 플랫폼·경로/link·변조 bytes/서로 다른 pin을 거부한다. 원본 `.git/node_modules/cache` 전체를 복제하거나 active runner manifest를 설치하지 않았다. 발행물 `partial-inventory.json`의 kind는 `PARTIAL_ATTESTED_PUBLIC_BYTES_ONLY`, SHA256 **`5482bb07eaa2ea40c32f94a3b5a17fd98fa5b56b7a05dafad8245aa75d0d86cd`**다. frozen PS runner의 실행 schema와 호환된다는 뜻이 아니다.

## 후보의 실제 교정과 한계

| 경우 | frozen b48의 실제 조건 | 후보 검증·실측 |
|---|---|---|
| 실제 Firebase BOM | playIsolatedPreflight.ps1 L309는 모든 descendant dependency를 runtime edge로 모음 | 실제 POM의 관리 대상24를 legacy식으로 재현. 새 경로는 **runtime0 / constraint24**, 자동 다운로드 필수 항목으로 승격하지 않음 |
| POM parent·상속·exclusion | L307은 parent 자체를 거부 | 기존 bounded Maven inspector를 후보의 metadata 경로에 연결. 명시 parent 문서 맵의 상속/버전/exclusion을 합성 검증했고 불명확한 모델은 계속 거부 |
| POM-only publication | L298은 artifacts 비어 있으면 거부 | POM packaging/관리 제약과 binary artifact를 구분. metadata만으로 JAR/AAR를 요구하거나 존재한다고 하지 않음 |
| variant·constraint | L316–320은 모든 variant를 합치고 constraint를 거부 | 후보는 **명시한 published variant만** 검사하고 constraint를 별도 유지. 선택값 없음은 NEEDS_GRADLE_SELECTION, 잘못된 variant는 거부. 지정한 variant도 실제 Gradle 선택 증거가 아님 |
| 실제 공개 Guava POM | 실제 parent 및 profiles가 있는 사례 | 공식 Maven Central에서12843bytes 수신, HG04 관측 SHA `700e6d46e75b5939a22a41c25ec2bb122f3cbef4efed45e3312fddcbe993db33`와 일치. 하지만 공식 .sha256 sidecar는 HTTP404여서 검증 입력으로 승격하지 않음. bounded parser의 UNSUPPORTED_PROFILES 거부도 유지 |

추가 metadata 취득은 **2HTTP요청 후 중단·재시도0**, 읽은 성공 response body **12,843bytes**다. redirect/proxy/credential을 쓰지 않았고 제한된 공식 authority만 허용했다. 원문 Guava POM은 metadata-examples에 **미검증 자료로 보존**했다. .module·parent 후속 취득은 진행하지 않았으므로 실제 published module bytes 사례는 **NOT_TESTED**, module 교정 시험은 합성 metadata다. HTTP404는 그 sidecar 요청 결과이지 Guava artifact 전체 부재나 다른 검증 방법 불가능의 증거가 아니다. 이것을 프로젝트의 새 필수 관문으로 만들지 않는다. HTTP body bytes와 TLS/헤더 포함 wire수신량(미측정)을 구분하며, 전체 수신 hard firewall을 증명하지 않았다.

새 runner.py는 **실제 파일 inventory → lock/npm SRI → metadata**를 연결하는 별도 공개 preflight 후보다. 반환값은 실제로 BLOCKED_RELEASE_SELECTION이고, build()는 인자/비밀 접근 없이 항상 NO_GO다. 실제 서명 wrapper/Job/guard를 바꾸거나 `aab88_public`을 b48에 자동 병합하지 않았다. 후보가 만든 정적 graph를 실제 graph로 제출하지 않는다. 전체 resolver나 서명 Build 실행기 구현을 완료했다는 주장도 아니다.

## 공개 의존성 분류 및 첫 부족 입력

[기계 판독 증거](RELEASE-004-LOCAL-AAB88-UNBLOCK-03-EVIDENCE.json)에 모든 source pin·copy 관측·분류·예산·receipt hash를 기록했다.

| 범위 | 정확한 분류 |
|---|---|
| Node876위치/765고유 archive | 2위치/2archive SRI 검증 재사용. **874위치/763고유 archive는 미인증 상태 유지**, 설치된 node tree 완결 아님 |
| Winx64 비호환 optional11 | fsevents + lightningcss의 android-arm64/darwin-arm64/darwin-x64/freebsd-x64/linux-arm-gnueabihf/linux-arm64-gnu/linux-arm64-musl/linux-x64-gnu/linux-x64-musl/win32-arm64-msvc. 자동 삭제/생략/실행0 |
| hasInstallScript3 | @firebase/util, fsevents, protobufjs. lifecycle 실행0, 정상 설치 의미 완결은 미증명 |
| Gradle9.3.1 | 기존 공식 ZIP137,037,885bytes 및 b266d5ff… pin 영수증을 참고했으나 이번 전체 배포본/marker를 복사·검증하지 않음. 새 gradle 디렉터리 비어 있음 |
| Node/JDK/Git | 완결된 공식 도구 inventory·archive trust pin이 없음. 기존 CLOSURE nodeVersion/javaVersion은 null; 임의 도구 버전을 선택·기존 cache를 신뢰하지 않음 |
| Android | 요구값 SDK36/build-tools36.0.0/NDK27.1.12297006. CMake 버전은 기존 기록 null. 공인 전체 tree·개별 hash/manifest·실제 native 선택 미확보, SDK/JDK/NDK/CMake 실행0 |
| Maven | React Android0.86.3 / Hermes com.facebook.hermes:hermes-android:250829098.0.17 / Foojay marker1.0.0은 **선언된 요구**. 실제 선택 component/variant/constraint/미해결 edge 증거 없음 |

**첫 미확보 입력은 실제 release 선택의 증거이며 상태는 BLOCKED_RELEASE_SELECTION / SELECTION_UNVERIFIED다.** HG04 runtime graph가 없고 이번 Gradle0 조건에서 새 graph를 만들지 않았다. 이와 독립적으로 **공식 complete toolchain 신뢰 목록**도 없어 bulk 도구/763 archive 취득을 시작할 근거와 전체 수신 예산이 완결되지 않았다. 따라서 node/gradle/tools는 실제 비어 있고 reviewed manifest를 발행할 수 없다. 기존 cache/partial receipt의 존재나 review 문자열로 이 관문을 통과시키지 않는다.

다음에 필요한 입력은 (1) app0e/호환 runnerb48에 결속된 실제 internalPlayReleaseRuntimeClasspath 선택 자료와 독립 출처, (2) 정확한 Node/JDK/Git/CMake 버전·공식 archive/checksum·SDK/NDK 전체 trusted inventory 및 누적 취득 크기다. 이 근거 없이는 현재 수신 한도를 더 크게 승인하는 것만으로 해결되지 않는다. Gradle/graph 관측을 새로 실행하려면 별도 승인과 실행 경계 검토가 필요하며, 이번 작업에서 승인 요청을 발행하거나 실행하지 않는다.

## 실제 빌드 승인과의 분리

후보 전체 구현 SHA는 **1c9ed47d0b8ab0d34562a1c242a12a4bfa677963**다. 이 커밋은 공개 preflight 후보이며 실제 signing runner로 배포된 SHA가 아니다. 현재는 실제 빌드 GO를 요청할 수 없다. 향후 (실제 선택·전체 공개 bytes/출처·물리 tree·toolchain·쓰기 경계·비밀 결속을 모두 확인하고) 서명 wrapper에 통합한 후보는 **그때의 전체 runner SHA·앱0e·검토 manifest digest**로 새로 검토해야 한다. 기존 b48의 source allowlist/Job hash/서명 정책을 몰래 해제하지 않는다.

그 후 별도 owner GO 요청의 정확한 실행 단위는 **`:app:bundleInternalPlayRelease` 최대1회**, com.justspeak.app/1.1.9(88)/arm64-v8a 및 InternalPlayCanary/TransferWorkspace/AccountVerificationClient/AccountAiVerification/AccountBilling이다. 키/Firebase 접근 전 공개 proof/source/출력 충돌/용량·권한·격리 검사를 통과해야 하고 child-only 비밀 수명/로그 비식별화를 검토해야 한다. 비용은 새 승인 한도 안에서 다시 확인하고, 실패·혼합 task·출처/해시 불일치·쓰기 경계/비밀 노출 위험이면 STOP/partial보존/재시도 금지다. 지금 이 명령을 호출하거나 기존0/1 승인으로 자동 실행하지 않았다. P/E=null인88은 QA-only이며 Play/출시 GO가 아니다.

## 검증·사용량·보존

`python -B -m unittest discover -s tests/aab88_candidate -p test_*.py` 최종 **27PASS/실패0/SKIP0**, 기존 `tests/public_closure` **64PASS/실패0/SKIP0**, 합계 **91PASS**다. 실제 payload4파일/SRI·실제 BOM·중복 원자 claim 무덮어쓰기·parent/variant/constraint·허위 review/빈 배열·origin/SRI·architecture/path/hash 및 실제 symlink/hardlink 거부를 포함한다. 링크 시험은 저장소 내부 새 합성 fixture에 대한 권한 있는 실행으로 수행했다. 초기 fixture의 상대 root/parent packaging 오류를 바로잡았고 초기 실패/중간 PASS를 합산하지 않았다. 다운로드 시험은 mock이며 실제 HTTP요청2건과 구분한다. Python AST6파일·민감 literal 검사·workspace:check(1.1.9/88) PASS다. 변경이 Python뿐이므로 177개 기존 Jest fixture와 TypeScript 전체를 이유 없이 재실행하지 않았다.

보수적 실행 예산은 첫 측정09:56:45UTC 전 사전확인15분을 선공제하고 마감11:11:45UTC로 좁혔다. 증거 시점10:18:32UTC의 보수적 합계 **2,208.671초(약36.8분)**로90분 미만이다. 종료 직전도 마감 전에 확인한다. 단일 root는 **13파일/4,494,839 논리bytes**이고, 새 합성 fixture112파일/33,244bytes(link4 건너뜀), 코드18,618bytes·시험11,517bytes다. 보고/증거 파일은 별도 C등급으로 보존한다. 모두 합쳐도 사전16MiB 추정보다 작고 사용자10GiB 미만이다. C: 종료 측정 여유50,519,224,320bytes 증가는 다른 호스트 활동 가능성이 있어 확보량으로 귀속하지 않는다. **삭제0·실제 확보0**, 기존 캐시·자료 전수 스캔0, OS 전체 쓰기/네트워크 격리 NOT_PROVEN이다.

CI/Gradle/실 APK·AAB/서명/키·DPAPI·Firebase 본문/실기기/Play/Render/운영DB·거래·유료AI·lifecycle는0회다. 원본 앱·runner·서버·보존 artifact/로그는 읽기 근거로만 사용하고 덮어쓰거나 삭제하지 않았다. AAB 조건부 승인0/1 미소진, HG02/HG04 CI 각1/1 소진, TASK-026/028·Track B HOLD 유지. 코드와 별도인 보고·증거·CURRENT REVIEW 커밋을 일반 push하고 원격 SHA 확인 후 다음 TASK 없이 중단한다.
