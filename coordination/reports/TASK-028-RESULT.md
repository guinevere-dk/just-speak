# TASK-028 요청 사전조건 확인 결과

- 보고 상태: **REVIEW — 사전조건 확인 결과만 검토 요청**.
- 실행 판정: **BLOCKED / NOT_EXECUTED**. TASK-028 구현·CI 완료 보고가 아니다.
- 확인일: 2026-11-02, Asia/Seoul.
- 사용자 지정 모델·추론: GPT-6 Astra / Ultra.
- 저장소·브랜치: guinevere-dk/just-speak / codex/isolated-learning-transfer.
- 확인한 최신 원격 및 동기화 SHA: **`2b373edd41d47c332f6019b373306f01a9b41403`**.
- 구현 커밋: **없음**. 실행 지시서 확인 단계에서 중단했으며 이 보고서만 추가한다. 보고 커밋 SHA는 push 후 최종 응답에 기록한다.

## 중단 근거

사용자는 최신 원격 TASK-028 READY와 사용자 승인서를 확인하고, 승인된 Linux 단일 Debug 시험을 모든 조건 충족 시에만 수행하도록 지시했다. 이 요청은 조건부 실행 지시로 인정한다. 그러나 실제 원격 상태는 다음과 달랐다.

1. [CURRENT](../CURRENT.md)는 **TASK-027 PASS**이며 다음 TASK를 **TASK-028 미발행 — 추가 CI 승인 대기**로 기록하고 있다.
2. 원격 Git tree에 `coordination/tasks/TASK-028.md`가 없다. tracked coordination 목록과 관련 문구를 대조했으나 TASK-028의 발행된 지시서·별도 사용자 승인 기록을 찾지 못했다.
3. [TASK-027 마지막 검토](../tasks/TASK-027.md)는 TASK-027을 문서 범위 PASS로 종료하고 TASK-026 BLOCKED/HOLD 및 TASK-028 미발행을 명시한다.
4. [CI-FEASIBILITY](TASK-027-CI-FEASIBILITY.md)의 최소 승인서는 여전히 **DRAFT / NOT_APPROVED**다. 이번 채팅의 조건부 지시를 이 초안의 모든 세부항목 승인이나 미확인 조건의 충족 증거로 간주하지 않았다.

Git fetch 후 fast-forward 동기화, GitHub connector의 CURRENT 읽기, 원격 ls-remote SHA 및 독립 읽기 전용 검토가 같은 결과를 확인했다. 누락된 지시서를 Codex가 대신 작성하거나 READY를 만들지 않았다. **CURRENT의 TASK-027 PASS는 그대로 유지한다.** TASK-026도 BLOCKED/HOLD 그대로다.

## 실행 전 조건 확인 상태

| 조건 | 확인 결과 |
|---|---|
| TASK-028 READY 및 승인된 상세 범위 | **미확인/지시서 없음**. 첫 실행 조건 불충족 |
| 승인된 source SHA·입력 allowlist·전달 경계 | TASK-027의 후보 SHA는 있으나 TASK-028 고정 입력 명세와 승인 기록 없음. 실행용 검증 미수행 |
| 공개 의존성·도구·action 고정 | TASK-027 설계 자료만 있음. TASK-028 실행용 pin/manifest/검증 증거 없음 |
| 비밀 차단·token·artifact 범위 | 실행 workflow 미작성. 설계 제한을 실행 검증 PASS로 취급하지 않음 |
| 추가 청구 $0 | 실제 계정 잔여 credit·공유 저장량·초과 과금 차단은 **UNKNOWN**. 계정 설정 조회/변경이나 실행으로 시험하지 않음 |

첫 조건이 충족되지 않아 workflow 구현·기본 브랜치 변경·외부 취득·dispatch를 시작하지 않았다. 설계상의 예상 비용이나 과거 로컬 실행 승인을 이번 CI의 $0 증명으로 사용하지 않았다.

## 실제 수행과 검증

- Git 시작 작업 트리: clean. 로컬은 기존 REVIEW 커밋 `7aa4f67124739a4b337c12f895e2b3bc32202c43`이었고 원격보다1커밋 뒤였다.
- `git fetch` 및 `git merge --ff-only`: 성공. 기존 파일 덮어쓰기·자동 stash·이력 재작성 없음.
- `npm run workspace:check`: **PASS**, 지정 workspace/브랜치,1.1.9(88), release82Ancestor=true.
- 원격 CURRENT·Git tree·TASK-027 검토 기록 대조: **TASK-028 미발행 확인**.
- 보고서 상대 링크·민감정보·`git diff --check`·변경 범위 검증: 보고서 한 파일만 대상으로 확인.
- 앱/Gradle 코드 변경이 없어 TypeScript/Jest/Expo/native/Gradle 테스트는 실행하지 않았다.

| 이번 실행 행위 | 횟수 |
|---|---:|
| workflow 생성·수정·활성화·기본 브랜치 변경 | 0 |
| CI dispatch·재실행·cloud build | 0 |
| 의존성/도구 다운로드·설치 | 0 |
| Gradle·앱 빌드·Windows native 시험 | 0 |
| Debug/Release 키 생성·서명·artifact 업로드 | 0 |
| 과금 활성화·계정 설정 변경 | 0 |
| ACL 변경·앱/캐시 복사·기존 파일 삭제 | 0 |

공식 문서/GitHub 텍스트 열람과 Git 동기화·보고서 커밋·push는 위 실행 횟수와 구분한다. 새 보고서 한 파일 외에 cache·fixture·빌드 공간을 만들지 않았다. 저장공간 점검은 이 C등급 보존 문서의 metadata만 대상으로 하며 전체 재귀 스캔·전수 해시·삭제는 하지 않는다. 삭제 bytes=0, 회수량=0; 기존 원본/격리 공간/cache 사용량과 볼륨 여유 변화는 이번에 측정하지 않았다.

## 재개 조건

ChatGPT가 지정 브랜치에 TASK-028 상세 지시서·해당 승인 기록을 발행하고 CURRENT를 TASK-028 READY로 설정해야 한다. 그 기록을 다시 읽어 고정 source/공개 입력/비밀 차단/추가 청구$0 조건을 확인한 뒤에만 승인된 단일 실행 여부를 결정할 수 있다. 이번 보고서의 REVIEW는 CI 성공이나 실행 권한 확대를 의미하지 않는다.

일반 push 및 원격 SHA 대조 후 중단한다. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**

---

## 후속 결과 — TASK-028 READY 및 사용자 승인 등록 이후

**REVIEW / BLOCKED_PRECHECK / NO_REGISTRATION / NO_DISPATCH.** 위의 READY 이전 기록은 그대로 보존한다. 이번에는 지시서와 승인이 존재하며, 중단 사유는 승인 부재가 아닌 **공개 의존성 redirect 경계 미해결**이다.

- 확인일: 2026-11-02 Asia/Seoul.
- 최신 지시/승인 커밋: `c7968189285801c3b2edf903dc05d3d32a3bdeec`. clean fetch/ff-only 동기화 및 workspace 검사 통과.
- 지시서: [TASK-028](../tasks/TASK-028.md), 승인: [TASK-028-AUTHORIZATION](TASK-028-AUTHORIZATION.md).
- 구현·명세·검증 기록 커밋: **`0e49d3e21f953984de17c5f6f1ed2e8619806c91`**.
- [구현 검토 보고서 — 전체 workflow/manifest 원문 포함](TASK-028-IMPLEMENTATION.md), [검증 JSON](TASK-028-VALIDATION.json).
- 실제 등록/CI run ID·URL·AAB·서명 인증서·artifact SHA: **없음(미실행)**. 기본 브랜치 SHA는 `bbe6075cb5134ac173442c5f17fcd02e749ccae5` 그대로다.

### 실제 수행 내용

1. 고정 source `859b9c3e84fd6a8897b5c440f212b876206637fb`의 Git 객체만 읽어 공개 입력344경로/343blob을 선별하고 type/mode/bytes/SHA256·부모 계보를 검증했다. 기존 캐시·키·AAB·ignored 개인 입력은 열거나 복사하지 않았다.
2. 승인된 lock SHA는 CRLF checkout 표현임을 확인했다. 원시 Git LF SHA와 승인된 CRLF SHA를 모두 명세에 기록하고, 이 파일만 정확한 역변환 검증을 거쳐 승인 bytes를 재현하도록 구현했다. 승인 checksum을 다른 값으로 바꾸거나 Git lock을 수정하지 않았다.
3. Linux 단일 수동 workflow 초안을 작성했다. source/token 단계를 빌드 단계와 분리하고, immutable source·manifest·action SHA, 등록 부모, 단일 시도/Debug 호출, 명시 도구·공간·기능 OFF, 새 Debug key, AAB 내용/인증서 검사, 제한된 artifact 경로를 구현했다. 실행 경로는 transport hard-block 상태다.
4. 사용자 승인에 필요한 GitHub 실제 계정 화면을 읽기 전용 확인했다. Free 계정의 Actions compute **$0/$12**, storage **0GB/0.5GB**, account Actions·Packages 예산 **$0 / Usage blocked**였다. 계정 설정은 변경하지 않았다. 이 관측은 이번 미실행 결과이며 추후 dispatch 직전 재확인이 필요하다.
5. 기본 브랜치 보호·권한·Actions 정책·기존 workflow/run·Webhooks와 등록 시 자동 배포 여부를 점검했다. Render 서비스 두 개의 연결 브랜치·autoDeploy/previews metadata만 확인했고 둘 다 기본 브랜치와 별도이며 자동 배포/preview OFF다. 서버 실행·설정 변경·환경 비밀·로그·DB·health 조회는 하지 않았다.
6. 별도 보안 검토에서 발견한 토큰의 부모 프로세스 환경 노출, 등록 parent 바인딩, 업로드 전 횟수 표기를 수정했다. 최종 YAML/Python AST·정적 구조와 입력 파일 해시를 독립 대조했다.

### 등록·실행하지 않은 정확한 이유

TASK-028 Phase1.3은 승인되지 않은 repository/redirect를 금지한다. 현재 초안의 직접 downloader는 URL/redirect를 검사하지만 **npm ci, sdkmanager, Gradle의 내부 다운로드까지 같은 호스트 제한을 강제하지 못한다**. lock integrity와 선언 repository 검사는 redirect 호스트 허용목록 검증의 대체가 아니다. 고정 버전의 공식 코드·문서를 대조했으나 세 도구 모두를 제한할 지원 설정을 확인하지 못했다.

새 proxy/firewall·임의 격리 계층을 도입하거나 일반 인터넷 접근의 잔여 위험 승인을 이 구체적인 redirect 제한의 면제로 해석하지 않았다. 따라서 `TRANSPORT_ENFORCEMENT_IMPLEMENTED=False`를 두 단계의 취득/실행 이전에 강제하고, 환경변수나 dispatch 입력으로 해제할 수 없게 했다. GitHub 기본 브랜치에도 등록하지 않았다. 상세 근거와 공식 출처는 구현 보고서에 있다.

### 이번 후속 실행 횟수

| 행위 | 횟수 |
|---|---:|
| 로컬 workflow 초안·입력 manifest 작성 | 각각1 |
| 기본 브랜치 파일 등록·commit | 0 |
| CI dispatch·job·자동 재시도 | 0 |
| runner source 취득·앱/캐시 staging | 0 |
| 공개 의존성/도구 다운로드·npm 설치 | 0 |
| Gradle Debug 빌드·Windows 제한 native 시험 | 0 |
| Debug 키 생성·서명·artifact 업로드 | 0 |
| 과금/계정·서버 설정 변경·배포 | 0 |
| ACL 변경·기존 파일 삭제 | 0 |

Git 동기화, 공식 문서·계정 화면·필요한 서비스 metadata의 읽기 전용 조사, 보고서 커밋·push는 위 실제 실행과 구분한다. 비용 차단 상태는 확인했으나 실제 CI 청구서 검증은 해당 없음이다.

### 검증·보존·남은 작업

- **통과한 범위:** workspace, immutable Git 입력/해시/lock 표현, YAML 중복 key·구조, Python AST, 인용 heredoc 외곽 구조, 단일 trigger/job/권한/action pin, 토큰 단계 분리, 실행 차단, 문서에 보존한 원문의 바이트 일치, JSON/문서 링크·민감정보·diff 검사.
- **미실행/미완료:** 전체 Bash 문법 검사(기존 parser 없음), GitHub schema/runtime, Linux 도구 preflight, npm/Gradle/Groovy/SDK 실행, 전체 dependency redirect 강제, AAB 실물 검사. 정적 검사 통과를 빌드 또는 보안 전체 PASS로 표시하지 않는다. 앱 기능 코드 변경이 없어 TypeScript/Jest/Expo 검사는 실행하지 않았다.
- **변경한 협업 파일:** TASK-028-IMPLEMENTATION.md와 TASK-028-VALIDATION.json 신규, 이 RESULT의 후속 섹션 추가, CURRENT의 TASK-028 REVIEW 갱신. 실제 YAML/JSON 초안은 `<WORKSPACE>/artifacts/task-028-ci-implementation/`에 보존하고 GitHub에는 보고서 코드 블록으로 정확한 원문을 남겼다. 작업 브랜치에 활성 workflow 파일을 추가하지 않았다.
- **저장공간:** 새 로컬 초안2개 합162,746bytes. 새 앱 복사/캐시/빌드/fixture 생성0, 삭제/확보0. 생성 문서와 초안의 metadata만 확인했으며 전체 workspace 스캔·기존 증거 재해시·볼륨 여유 측정은 하지 않았다. 초안과 공식 보고서는 C등급 검토 증거로 보존하며 과거 TASK-017/018/026 자료는 변경하지 않았다.
- **재개 조건:** ChatGPT가 미충족 redirect 경계의 해결 방법과 범위를 검토하고 TASK-028 REWORK를 명시해야 한다. 단순 차단 상수 해제나 동일 시험 재호출은 해결이 아니다. 향후 등록 전 최소 diff/입력/보안 검증, dispatch 직전 실제$0 및 동시 사용 조건을 다시 확인한다.

TASK-026은 BLOCKED/HOLD, TASK-029는 시작하지 않는다. 일반 push·원격 SHA 대조 후 **REVIEW에서 중단**한다. Codex 자체 PASS 판정 없음.

## R1 — 추가 네트워크 위험 승인 이후 실제 CI 결과 (2026-11-02 KST)

**REVIEW / BLOCKED_PRECHECK — CMAKE_RUNTIME_VERSION_DRIFT.** 승인된 수동 CI **1회가 소진**됐다. Gradle 호출과 Debug 키 생성은 **0회**, AAB는 생성되지 않았다. 실패 후 수정·우회·재실행·추가 의존성 다운로드를 하지 않았다. 앞의 READY 이전 및 redirect 승인 대기 결과는 과거 이력으로 그대로 보존한다.

### 구현·등록과 실행 링크

- 최신 REWORK/추가 승인 HEAD: `e1816f40f2e1bab5be786d63e46d2fdcd7543f8b`. clean fetch/ff-only 동기화 후 범위를 확인했다.
- 협업 구현·사전검증 기록 커밋: **`4053e5e87a10a01a469230b61cfdaf0f95f543ca`**.
- 기본 브랜치 등록 커밋: **`f09490205aeaff90438b8f08040acb50096432f7`**, 부모 `bbe6075cb5134ac173442c5f17fcd02e749ccae5`. 승인된 `.github/workflows/task028-debug-aab.yml`과 `coordination/reports/TASK-028-CI-INPUTS.json` **2개만 추가**했다. 전체 branch merge/앱 소스 변경은 없다.
- [CI run 41445402317](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317), [job 125277145815](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317/job/125277145815). workflow_dispatch/run number1/attempt1, 표준 ubuntu-24.04 job1개.
- 실행 요청 **12:31:29Z**, job **12:31:36Z~12:34:35Z(179초)**, run 종료 갱신 **12:34:36Z**. 전체 run187초. 로컬 시각은21:31~21:34 KST다.
- [R1 구현 상세](TASK-028-R1-IMPLEMENTATION.md), [등록 전 증거](TASK-028-R1-PREFLIGHT.json), [실행 직전 증거](TASK-028-R1-PREDISPATCH.json), [실행 집계](TASK-028-R1-CI-EVIDENCE.json), [runner 검증 JSON 원문](TASK-028-R1-CI-VERIFICATION.json), [정제 log 원문](TASK-028-R1-CI-SANITIZED.log).

### 변경 및 통과한 검증

위험 정책을 **ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED**와 **NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED**로 분리했다. 승인 commit/blob/digest와 source·입력 수·실행/비용 한도를 검증하며, 기존 상수를 true로 바꿔 네트워크 봉쇄가 생긴 것처럼 처리하지 않았다. 최종 redirect host 및 의존성 코드의 잔여 외부 통신/private 승인 소스 유출 가능성은 사용자가 수용한 위험으로 남는다.

기존 공개 입력344경로/343blob은 manifest 바이트를 변경하지 않고 재사용했다. 고정 source `859b9c3e84fd6a8897b5c440f212b876206637fb`와 승인 lock SHA, 공개 원천·HTTPS·npm lock SHA512·Gradle ZIP checksum·비밀 분리·contents:read·Debug 한도를 유지했다. workflow를 Python custom shell5단계로 구성해 이전 Bash 블록의 GitHub21,000자 제한 문제를 해소했다. YAML/모든 Python AST·조립 해시, 독립 구조·보안 검토와 정책 함수 **11개 시험(실패0)**, workspace 및 문서/민감정보/diff 검사 통과. 작성된 Bash0개로 Bash parser는 해당 없음이다.

| 확정 입력 | SHA256 |
|---|---|
| 최종 등록 YAML58,445bytes | `d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714` |
| 기존 INPUTS108,958bytes | `4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb` |
| 조립 driver45,890bytes | `590349f3bcceeeb24cc444cdff609fd31aab91049f5c00953d5de9de3aa226b3` |
| 승인 lock CRLF 표현 | `5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997` |
| 다운로드한 Gradle9.3.1 ZIP137,037,885bytes | `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06` |

등록 전후 기본 HEAD·정확한2파일 diff·원격 파일 bytes를 대조했다. Actions 설정·자동 실행/배포 영향 검토에 변동이 없었고 등록 자체의 자동 run은0이었다. 공식 action은 `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9`로 고정됐으며 실제 job에서도 같은 SHA를 확인했다.

### 실제 CI 결과와 정확한 중단 경계

1. setup/driver 조립3단계 성공. runner 기본 도구·JDK/Node/npm/SDK와 디스크 preflight 통과. 공개 입력 취득 단계는12:33:26Z에 성공했다. Git metadata1회/정확한343blob으로344경로를 재현했고 추가 blob 검사 통과. raw 입력3,949,993bytes, materialized3,961,541bytes다. 이는 payload이며 wire 전송량이나 모든 도구 내부 재시도 bytes는 측정하지 않았다.
2. source token을 명시 전달하지 않는 build 단계에서 `npm ci --ignore-scripts --no-audit --no-fund` **1회 exit0**, lock 무변경 및 frozen 입력 검증 성공. Gradle ZIP 다운로드1회는 승인 SHA 일치. 공식 sdkmanager 설치1회 exit0 후 NDK27.1.12297006과 CMake3.22.1의 package metadata를 확인했다. npm/sdkmanager 내부 개별 다운로드 건수·최종 redirect 전체 목록은 수집하지 않아 UNKNOWN이다.
3. `cmake --version`은 **exit0**였으나 첫 줄이 정확히 `cmake version 3.22.1`인지 비교하는 가드에서 **CMAKE_RUNTIME_VERSION_DRIFT**가 발생했다. stdout 원문은 정제 artifact에 없고 SHA256 `90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99`만 남았다. **실제 버전/접미사/출력 형식 또는 설치 오류 중 무엇 때문인지는 확정하지 못했다.** 설치 실패나 잘못된 버전이라고 단정하지 않는다.
4. build 단계 exit1, workflow failure. CMake 가드 이후의 Gradle guard 실행·Debug 키 생성·Gradle 호출·AAB 검증에는 도달하지 않았다. **Gradle 빌드 실패가 아니라 Gradle 이전 도구 검증 중단**이다. 다음 시험/추가 probe/조건 완화는 하지 않았다.
5. 실패 증거 upload 단계는 성공했다. artifact는 검증 JSON과 정제 로그만 포함하며 키·AAB·Git pack·캐시·원시 npm/SDK 로그는 없다. 전체 GitHub job log에는 공개된 workflow driver echo가 포함된다. token은 masked이며 검사한 credential/private-key 패턴 일치0건이다. 이것이 모든 누출 가능성의 부재 증명은 아니다.

추가로 플랫폼 setup log의 image version은 `20261025.353.1`/Ubuntu24.04.5, runner 검증 JSON의 환경 imageVersion은 `20261026.354.1`로 달랐다. 관측값 둘을 모두 보존했고 원인을 임의 보정하거나 확인용 job을 추가하지 않았다.

| 실제 행위 | 횟수 |
|---|---:|
| 기본 브랜치 등록 commit / 추가 파일 | 1 / 2 |
| workflow_dispatch / job / 재실행 | **1 / 1 / 0** |
| manifest fetch / Git metadata fetch / blob 요청 | 1 / 1 / 343 |
| npm ci / sdkmanager 설치 / Gradle ZIP 다운로드 | 1 / 1 / 1 |
| `:app:bundleDebug` / Debug 키 / AAB | **0 / 0 / 0** |
| 정제 artifact upload | **1** |
| 로컬 빌드·설치 / Windows native 시험 / ACL | 0 / 0 / 0 |
| 기존 파일 삭제 / 과금·계정 설정 변경 / 운영 변경 | 0 / 0 / 0 |

runner JSON의 `artifactUploadInvocationsAtReportWrite=0`은 **후속 upload 이전** 시점이다. 실제 upload1회는 GitHub 단계 성공/단일 artifact metadata로 별도 확정했다. 공식 metadata·기존 보고서 취득 및 증거 ZIP 읽기는 추가 빌드/의존성 다운로드와 구분한다.

### 증거·비용·저장공간

- [private artifact13142501794](https://github.com/guinevere-dk/just-speak/actions/runs/41445402317/artifacts/13142501794): **8,627bytes**, SHA256 `be81aa6c2f6fd675d7b89f9e6db196f6252ed7044a1339f70c2e97ddb8671e25`. API digest와 로컬 ZIP 실제 SHA가 일치했다. 만료 **2026-11-03T12:34:28Z(21:34 KST)**. 정제 두 파일은 위 공식 협업 보고서로 별도 보존해 artifact 만료 뒤에도 검토할 수 있다.
- verification.json8,257bytes SHA256 `69bf8f35d8011d71ccad84cf063e0940f03c049a96a5cc394e5f1077a2243e5b`; sanitized.log104bytes SHA256 `3f4ce4ee3d733ee01aeac143fa7e176b23cc75c78fe82f877a2e7ea31e63939b`. 원문 bytes를 보존했다.
- dispatch 직전12:30:15Z: Free/Actions compute$0/$12, Actions storage0/0.5GB, Packages storage0/0.5GB·transfer0/1GB, account Actions/Packages **$0 / Usage blocked**. 비용 설정 변경0. 실행 후12:38:45~12:40:03Z 관측도 Actions billable$0·compute$0/$12·storage0/0.5GB였다. 사용량 화면 집계 지연이 가능하므로 최종 청구서 확정치라고 주장하지 않는다.
- runner 초기 여유13,890,318,336bytes, 관측 최소 여유10,051,076,096bytes, 관측 peak 증가3,839,242,240bytes. 각 ≥12GiB/≥2GiB/≤10GiB 가드를 통과했다. 표준2CPU, memory8,316,899,328bytes. 임시 hosted VM 수치와 로컬 디스크 확보량은 다르다.
- 새 로컬 R1 초안58,445bytes + 증거 ZIP8,627bytes = **67,072bytes**, 그리고 공식 보고서/원문 증거만 추가했다. 과거 초안162,746bytes와 TASK-017/018/026 보존 자산은 유지한다. 새 영역 metadata만 확인했으며 전수 재해시/대규모 스캔/삭제/확보는0이다. 공식 기록·실패 증거는 C등급으로 보존한다.

### 남은 항목과 중단

실물 Debug AAB·manifest/package/version/Hermes/ARM64/인증서 검증, Gradle/Maven 전체 종속성 해석은 **미실행/미검증**이다. CMake 실제 문자열과 image metadata 차이도 미확정이다. 앱 소스 변경이 없으므로 TypeScript/Jest/Expo 설치 진단은 실행하지 않았다.

허용된 CI1회는 사전검사 중단을 포함해 소진됐다. 현재 workflow의 run number/attempt1 및 시간 제한 가드를 변경하지 않으며 **새로운 명시 지시·승인 없이는 재실행하지 않는다**. TASK-026은 BLOCKED/HOLD, TASK-029 미시작. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지. 결과를 REVIEW로 일반 push·원격 SHA 확인 후 중단하며, Codex 자체 PASS 판정은 하지 않는다.


## CMake 수정 초안 — 2026-11-02 / 추가 CI 승인 전 REVIEW

**REVIEW / R2_OWNER_APPROVAL_REQUIRED / NO_DISPATCH.** 최신 원격 `cfdb1a9459622f2e56c6255ddfa37c5eadc4c1dc` REWORK 범위의 초안·정적 검증만 완료했다. 요청 모델 GPT-6.1 Sol / High, 현재 확인 가능한 모델 GPT-6.1 Sol. ChatGPT의 최종 PASS 판정은 대기한다.

- 구현·검증 기록 커밋: **`7234d696c94edcb3eb600d20937374d096c50e59`**.
- 최종 초안 기록: **`fb3bb80788e3c331c98b79ef1e919f2d197953dd`** — 보고서 코드 블록의 역슬래시를 원본 diff와 바이트 동일하게 보정했다. 검사 코드 자체는 동일하다.
- [최소 diff·해시·후속 계획](TASK-028-CMAKE-DRAFT.md), [오프라인 회귀검증 소스](TASK-028-CMAKE-REGRESSION.py).
- 기존 R1 stdout SHA256 `90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99`에 정확히 일치하는 **100bytes**를 재구성·대조했다. 첫 줄은 `cmake version 3.22.1-g37088a8`다. R1 첫 줄 equality가 suffix를 거부한 false-negative로 특정했다. 기존 원시 stdout를 새로 취득한 것은 아니며 앞의 당시 UNKNOWN 기록을 보존한다.
- 별도 ignored draft에서 전체 stdout SHA와 정확한 첫 줄을 함께 검사하고 stderr empty·지정 경로 존재/비링크/정규 경로 동일성을 확인하도록 했다. metadata Pkg.Revision3.22.1, 명령 exit0 및 재시도 차단은 유지했다. CMake 블록 외 수정은 파생 driver 해시4곳뿐임을 역치환으로 확인했다.
- `python coordination/reports/TASK-028-CMAKE-REGRESSION.py`: **21통과/실패0(정상1, 부정20)**. 다른 patch/minor/prefix/suffix, plain version, 추가·손상·빈·CRLF·invalid UTF-8 stdout, stderr, exit1, metadata drift/부재, 경로 외부·symlink·binary 부재·기존 log를 거부했다. 실제 초안의 run helper와 metadata/CMake AST만 메모리 파일·mock subprocess로 실행했다. 전체 driver/native/build 실행은0이다.
- YAML/Python AST·driver 해시·run 길이(<21,000)·workspace·Git diff/민감정보 검사 통과. 기존344경로/343blob manifest·source/lock·token/secret·HTTPS 및 위험 수용/통제 미구현·비용·disk·Gradle 가드는 그대로다. 실제 runtime·Gradle/AAB는 미검증이며 앱 코드 검사(TypeScript/Jest/Expo)는 수행하지 않았다.
- 기본 브랜치는 `f09490205aeaff90438b8f08040acb50096432f7` 유지. workflow/INPUTS 변경0, 추가 CI dispatch0, source 전송0, 설치/의존성 다운로드0, Gradle0, Debug key0, ACL0, 기존 파일 삭제0. GitHub 지시·등록 코드의 읽기 전용 조회와 Git fetch/push는 이 실행 횟수와 구분한다.
- 추가 승인 후에만 기존 workflow 한 파일의 CMake diff·run_number2/attempt1·새 billing evidence 및 현재$0 재확인·검토 parent binding을 재검토할 계획이다. 현재 부모 후보 f094902는 등록 직전 재확인이 필요하다. 초안은 과거 run_number1/parent/billing pin을 보존하므로 R2 실행 준비 완료 상태가 아니다. 별도 R2 승인 없이 변경·실행하지 않는다.
- 저장공간: 새 ignored generator/초안/patch3개 **64,262bytes**와 공식 보고서/테스트만 추가. 변경 영역 metadata만 확인, 기존 R1·TASK-017/018/026·보호 증거 보존, 삭제/확보0, 대규모 스캔/기존 입력 전수 해시0. C등급 검토 자료로 보존한다.

기존 CI1회 소진 및 R1 Gradle0/키0/AAB0 이력은 유지한다. TASK-026 BLOCKED/HOLD, TASK-029 미시작. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH. 일반 push·원격 SHA 확인 뒤 REVIEW에서 중단한다.

## R2 승인 실행 결과 — 2026-11-03 KST / REVIEW

**REVIEW / BUILD_FAILED / R2_SINGLE_DISPATCH_CONSUMED.** [R2 승인서](TASK-028-R2-AUTHORIZATION.md)에 따라 최소 workflow 변경·검증·실행을 완료했다. 실물 CMake 검사는 통과했지만 **Gradle Debug 1회가 exit1로 종료**되어 Debug AAB 성공 조건은 충족하지 못했다. 재시도·우회·세 번째 CI는 수행하지 않는다. 앞의 R1·초안·승인 대기 기록은 당시 이력으로 보존한다. Codex 자체 PASS 판정은 하지 않는다.

### 커밋과 검증

- 최신 지시 기준: `b7e30ae56af609654fdf7f9bb3b9d3771d7716f5`, 요청 GPT-6 Astra / Ultra, 확인 가능한 실제 모델 GPT-6 Astra.
- 기본 브랜치 workflow 등록: **`70d25af9c569f5d7f52d8dd9f64a16d196e339d2`**, 단일 부모 `f09490205aeaff90438b8f08040acb50096432f7`. 변경 파일은 `.github/workflows/task028-debug-aab.yml` 하나, INPUTS·앱 소스·lock 변경0. 원격 등록 bytes와 최종 후보가 정확히 일치했다.
- 작업 브랜치 구현·검증 기록: **`843a46773aa61802b518b492b234104ede920285`**. [구현 및 전체 보안 검토](TASK-028-R2-IMPLEMENTATION.md), [검증기](TASK-028-R2-VALIDATE.py), [검증 결과](TASK-028-R2-VALIDATION.json), [등록 전 비용 증거](TASK-028-R2-PREFLIGHT.json), [실행 직전 재확인](TASK-028-R2-PREDISPATCH.json).
- 최종 YAML58,867bytes SHA256 `14bc9a1b18d14eb0db68c275d41a84af87aea18ae15c0b7f37719f78b624cbf1`, driver46,262bytes SHA256 `4b88fc33c07ec379a1465a16635787e6279a1af470230881809eea10d7eefa98`. 원본 R1+문자 그대로의 검토 diff에서 CMake 초안 SHA46bda29d…를 재구성했다. CMake guard·YAML/driver run_number2/attempt1·새 비용 SHA/시각·부모 SHA·파생 해시 외 차이 없음.
- 오프라인 **CMake 회귀21개(정상1/부정20) 통과·실패0**, driver 실행 번호 비교식5개 통과. YAML/Python5개/조립 driver AST·실행 전 해시·run 길이·민감정보 패턴·workspace/diff 검사 통과. 독립 agent가 전체 driver·최종 diff·실제 prefix/full SHA guard를 읽기 전용으로 대조했다. 로컬 driver/native/빌드 실행0.

### 실제 R2 실행과 중단

[CI run41537598436](https://github.com/guinevere-dk/just-speak/actions/runs/41537598436), [job125593315054](https://github.com/guinevere-dk/just-speak/actions/runs/41537598436/job/125593315054). **run_number2 / attempt1 / workflow_dispatch**, 표준 ubuntu-24.04 단일 job. 생성22:28:44Z, job22:28:48~22:32:07Z **199초**, 최종 run failure22:32:08Z. 기존 R1 재실행0, R2 재시도0.

| 항목 | R1 보존 | 이번 R2 실제 결과 |
|---|---|---|
| 수동 CI / job | 1 / 1 | **1 / 1** |
| Gradle bundleDebug | 0 | **1회, exit1, 27.01초** |
| disposable Debug 키 | 0 | **1회, exit0** |
| 검증된 / 업로드된 AAB | 0 / 0 | **0 / 0** |
| 정제 artifact 업로드 | 1 | **1회, 성공** |
| 실제 Play 서명·업로드·운영 변경 | 0 | **0** |

- 공개 소스344경로/343Git blob, raw3,949,993bytes·materialized3,961,541bytes 및 lock SHA 확인 통과. source `859b9c3e84fd6a8897b5c440f212b876206637fb`, INPUTS SHA `4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb` 유지. 실제 네트워크 wire bytes는 측정하지 않았다.
- npm ci1회 exit0, 승인 sdkmanager 설치1회 exit0, Gradle9.3.1 ZIP137,037,885bytes 공식 고정 SHA 일치. CMake 실제 stdout SHA **90cd757f…51ef99**, exit0·stderr empty 및 metadata/path guard 통과, `PUBLIC_TOOLS_VERIFIED` 기록 확인. R1의 CMake 문자열 차이는 이번 실물 실행에서 해소됐다.
- 중단 코드 **`COMMAND_FAILED_GRADLE_BUNDLE_DEBUG`**. Gradle stdout SHA `0a6e3ee20b0956af15b8e6a19ee1f323f87c164281c7fdb527400cd625721a47`, stderr SHA `0da583ece991a37703c50377be14bd9ced02ea790345d91b9d35bfcd14d309a5`.
- **구체적인 Gradle 실패 원인은 미확정**이다. 기존 보안 설계는 raw stdout/stderr를 artifact에 넣지 않고 해시만 기록했다. GitHub job log에도 Gradle 상세 오류문이 없다. 의존성/플러그인/JDK/네트워크 중 어느 원인인지 추정으로 단정하지 않는다. 실패한 runner에서 AAB 또는 부분 파일이 생성됐는지도 UNKNOWN이며, 검증·업로드 AAB0과 구분한다. package/version/debuggable/Hermes/ARM64/Debug 인증서 실증은 미도달이다.
- 앱/lock/driver를 추가 변경하거나 raw 로그를 얻기 위해 추가 CI·Gradle을 실행하지 않았다. 새로운 작업 지시·필요한 별도 승인 없이는 계속 실행하지 않는다.

### 증거·비용·보안

[플랫폼·실행 횟수 증거](TASK-028-R2-CI-EVIDENCE.json), [runner 원문 verification JSON](TASK-028-R2-CI-VERIFICATION.json), [원문 정제 로그](TASK-028-R2-CI-SANITIZED.log)를 보존했다. 독립 읽기 전용 artifact 검토에서도 counts·event/log·중단 코드·ZIP CRC가 일치했다.

- [private artifact13183828900](https://github.com/guinevere-dk/just-speak/actions/runs/41537598436/artifacts/13183828900): **9,303bytes**, SHA256 `70a32a57fa5225ad171ba9e8ed8d7a717212199160d3a81fb5f703e9cd50ea8a`, API digest·실제 로컬 ZIP 일치. 보존1일, 만료 **2026-11-03T22:32:01Z / 11월4일07:32:01 KST**. verification.json8,904bytes와 sanitized.log133bytes 두 파일만 있으며 키/캐시/raw build log/AAB 없음. 정제 원문은 공식 Git 기록에도 보존해 artifact 만료에 의존하지 않는다.
- verification SHA `fe38b328527b902af45a0a0e376a198f7457a5ab3982d7a5a5ef05cf41e06f10`; log SHA `e1abc238a02cbb75627509f1ad930800e5b7fab172a89656c3c5686a76ba29b2`. runner의 upload count0은 **후속 upload step 이전 snapshot**이다. 실제 upload1은 성공한 공식 step·API artifact1개·업로드 로그로 별도 검증했다.
- 등록 전22:25:21Z와 dispatch 직전22:28:09Z 재확인: Actions compute$0.02/$12, storage0/0.5GB, Packages storage0/0.5GB·transfer0/1GB, Actions/Packages billable$0·계정 예산$0/**Usage blocked**. 설정/요금제 변경0. 실행 후22:34:47Z Actions billable$0 관측. 당시 consumed$0.02와 discounts$0.04 표시가 비동기 갱신 중이라 **최종 청구서 확정치로 확대하지 않는다**. 추가 청구 차단 상태와 포함 잔량을 근거로 실행했고 단가 추산만으로 GO 선언하지 않았다.
- 실제 job token은 Contents:read/Metadata:read. 조회된 job log의 알려진 credential 패턴 일치0이며 완전한 비노출 증명은 아니다. source/build 토큰 분리·공개 의존성 pin·비밀정보/Play 금지 유지. **NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED**, 승인된 잔여 통신 위험은 그대로 남는다.
- runner setup image `20261025.353.1`과 환경 imageVersion `20261026.354.1` 차이는 R1과 같이 관측됐다. 원인은 UNKNOWN, 추가 probe0. 도구 검사는 기존 가드를 유지했다.
- runner 초기 여유13,890,293,760bytes·관측 최소 여유10,015,318,016bytes·관측 peak 증가3,874,975,744bytes. 기존 초기12GiB/진행2GiB/증가10GiB 가드를 통과했다. 이 수치는 로컬 PC 확보량이 아니다.

### 저장공간 및 REVIEW 중단

이번 새 ignored R2 영역만 metadata 측정: reviewed-cmake.yml58,867bytes, 최종 workflow58,867bytes, r2.patch6,387bytes, 증거ZIP9,303bytes = **4파일133,424bytes 증가**(기존 없음). 공식 보고서와 검증 소스는 별도 Git 기록이다. 기존 R1/초안/TASK-017·018·026/benchmark/p1b-stage2·보호 자료를 유지한다. C등급 검토·실패 증거이므로 삭제0·확보0이며 전체 재귀 스캔·기존 전수 해시는 반복하지 않았다. 로컬 설치/의존성 다운로드/빌드/ACL/공개 앱·캐시 staging0; 승인된 정제 CI 증거 ZIP 수신1회는 별도다.

TASK-026 **BLOCKED/HOLD**, TASK-029 미시작. R2 한도 소진 후 실행 중단. CURRENT REVIEW 및 결과를 별도 커밋·일반 push하고 작업/기본 브랜치 원격 SHA를 확인한다. **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH** 유지.

## R2 후속 진단 설계 — 2026-11-03 KST / REVIEW

**REVIEW / DESIGN_AND_SYNTHETIC_TESTS_ONLY / R3_NOT_AUTHORIZED.** 최신 원격 `6383326e3b2204dff6ede3e4e432d039ed516b44`의 마지막 ChatGPT 검토와 사용자 지시에 따라 문서·정적 분석·합성 보안 시험만 수행했다. 요청 모델 GPT-6 Astra / Ultra. R2 Gradle exit1의 실제 근본 원인은 여전히 **UNKNOWN**이며 JDK/Gradle/Maven/앱/보안 가드를 추측으로 수정하지 않았다.

- 설계·검증 기록 커밋: **`a6f680037a124d76ca188c27cae3e40958e9b8c2`**.
- [진단 설계와 최소 통합 변경안](TASK-028-R2-DIAGNOSTIC-DESIGN.md), [검토 전용 순수 prototype](TASK-028-R2-DIAGNOSTIC-PROTOTYPE.py), [합성 보안 시험](TASK-028-R2-DIAGNOSTIC-TEST.py), [결과 JSON](TASK-028-R2-DIAGNOSTIC-VALIDATION.json).
- 기존 기본 HEAD **70d25af9c569f5d7f52d8dd9f64a16d196e339d2**, 등록 YAML SHA **14bc9a1b18d14eb0db68c275d41a84af87aea18ae15c0b7f37719f78b624cbf1**에서 stdout/stderr 파일→exit/시간/SHA 기록→Stop→event-only sanitized.log→명시 artifact allowlist 흐름을 줄번호로 분석했다. 이번 새 workflow/YAML patch·기본 브랜치 변경은0이다.

권장안은 **기존 verification.json의 gradleDiagnostic 객체(최대8KiB)**이다. 원문 줄·stacktrace·임의 메시지·task명·Maven 좌표·URL·경로·환경 값을 복사하지 않고 검토된 고정 task/exception/cause/guard/dependency ID만 출력한다. 모든 결과의 rootCause는 UNCONFIRMED. 패턴으로 모든 비밀을 탐지한다고 주장하지 않으며, 임의 입력 문자열을 출력하지 않는 구조를 우선한다.

입력은 stream당256KiB·4,096줄·줄당4,096문자, strict UTF-8·제어문자 검사, 출력은 닫힌 schema+canonical bytes 대조+8,192bytes 상한이다. 읽기·분류·직렬화·검증 실패는 고정 DIAGNOSTIC_UNAVAILABLE로 대체한다. Gradle 호출 전 NOT_CAPTURED 기본값, 정상적으로 확보한 nonzero snapshot에서만 갱신, 원래 exit/Stop/실행 횟수 유지가 설계 계약이다. 새 artifact 파일·raw log 업로드·event 로그의 자유 텍스트·업로드 경로 확장은 제안하지 않았다.

`python -B coordination/reports/TASK-028-R2-DIAGNOSTIC-TEST.py`: **87개 통과·실패0**, 비밀값 치환256쌍 포함, 출력 최대 관측375bytes. 의존성/DSL/task/exception/guard 등 분류, 토큰·credential·URL userinfo/query·환경/개인 경로·PEM/임의 메시지 비노출, UTF-8/ANSI/control·길이 제한, reader/classifier/serializer 예외·중복 JSON 키 주입·허용 외 DTO 거부를 확인했다. AST·JSON·문서 링크·민감정보 패턴·workspace:check·diff 검증도 통과했다. 패턴 검사를 완전한 비노출 증명으로 확대하지 않는다.

prototype SHA256(LF) **c8a9b7045c05bf7f29f2aabf8bd01b2ba5c479af3fb613ec2bbefa343dbdecd5**, test SHA256(LF) **79616c81aebdf9408c28e944283d2a4f7794dd52a9ee197a111173ed1f7ab05b**, validation JSON SHA256(LF) **1091cdf0614dc4a1bcac7099d4cc3531d66ba97586e2738813d1ca6bfa41b4b1**. 테스트는 표준 라이브러리와 새 합성 canary만 사용하며 실제 자격증명·raw Gradle 출력·앱 소스를 실행하지 않았다.

**미완료·검증 한계:** Linux FD reader와 실제 링크/FIFO/hardlink/TOCTOU/동시 writer·종단 artifact 통합은 **미구현/미검증**이다. reader 실패 및 catch/rethrow 시험은 메모리 계약 예제이며 실제 OS/workflow 통합 통과가 아니다. 현 run의 xb를 필요한 Gradle 경로에서만 x+b로 바꾸고 원 FD를 유지하는 설계, limit+1 읽기·identity/크기/mtime/ctime/해시 일치·writer 안정성 확인을 후속 승인 구현의 조건으로 제시했다. p.poll 종료만으로 모든 writer 종료를 증명하지 못한다. 강제 종료 시 요약 자체가 없을 수 있고, 임의 플러그인이 고정 오류 문구를 위조할 수 있다. 분류가 적거나 없으면 UNKNOWN/UNAVAILABLE로 남긴다.

독립 agent가 현재 데이터 흐름과 정제 정책을 읽기 전용 검토했다. 확정 원문 누출 경로를 발견하지 못했으며, reader 상한과 실제 I/O 제한의 차이·조기 guard 기본값·모의 시험과 실제 통합의 구분을 문서에 반영했다. 이 결과는 R2 원인 확정·실제 AAB 성공·R3 실행 승인이 아니다.

이번 실제 CI/Gradle/Debug key/의존성 다운로드/원시 로그 재취득/계정 변경/기존 자료 삭제는 **모두0**. 앱/소스/lock/기본 workflow·INPUTS 변경0, 새 실행 번호/비용 pin/등록 부모 수정0. 계정 billing을 새로 확인하지 않았으며 이전 $0 증거를 미래 실행 승인으로 재사용하지 않는다. 새로운 R3에는 workflow 정확한 diff·진단 공개 범위·현재 비용$0·잔여 HTTPS 위험·Linux1회/60분·Gradle1회 등 별도 명시 승인이 필요하다.

저장공간: 새 공식 설계/순수 prototype/test/validation **4파일46,711bytes**와 기존 RESULT/CURRENT 후속 문서만 추가했다. 새 ignored artifact·임시 fixture 파일0, 기존 R1/R2·TASK-017/018/026·보호 입력 보존. 변경 파일 metadata만 확인했으며 대규모 스캔/기존 전수 해시/삭제·확보0. C등급 검토 증거로 보존한다.

결과를 REVIEW로 일반 push·원격 SHA 확인 후 중단한다. **TASK-026 BLOCKED/HOLD, TASK-028 실제 실행 HOLD/R3 미승인, TASK-029 미시작**. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED 유지. Codex 자체 PASS 판정 없음.
