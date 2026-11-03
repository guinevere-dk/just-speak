# TASK-028 — 단일 수동 Linux CI Debug AAB 실측 (사용자 조건부 승인)

작성/승인: ChatGPT / 2026-11-02 KST.
상태: **BLOCKED/HOLD — R2 Gradle exit1, 실제 실패 원인 미확정; R3 미승인/기본 브랜치 수정·CI 금지**.
권장 모델·추론: **GPT-6 Astra / Ultra** (CI 공급망·GitHub Actions 권한·과금 위험 및 source 전송 경계).
저장소/협업 브랜치: guinevere-dk/just-speak / codex/isolated-learning-transfer.
GitHub Actions 기본 브랜치: p1-ai-quality-spike (workflow 등록에만 승인, 일반 앱 변경/merge 금지).
선행: TASK-027 설계 문서 PASS, 최종 검토 commit 2b373edd41d47c332f6019b373306f01a9b41403.
사용자 승인: coordination/reports/TASK-028-AUTHORIZATION.md.
선행 TASK-026: **BLOCKED/HOLD — 네 번째 Windows native 시험 및 기존 ACL·local staging 중단**.
불변: SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.

## 목표와 정확한 GO 정의

최초에 범위를 확인하고 최소 workflow를 기본 브랜치에 등록한 다음, **실제 추가 청구 $0 등 모든 조건을 실증한 경우에만**, 표준 ubuntu-24.04 단일 GitHub-hosted x64 job을 workflow_dispatch **최대 1회** 실행해 pinned 앱 source의 :app:bundleDebug AAB를 생성·검증한다. 이미 공식적으로 성공한 TASK-018의 Android Debug AAB는 다른 source/OS 결과로만 비교하며 복제·재사용 금지. 이번 task는 앱 기능/상용 Release 변경이 아니다.

**PIN / 입력**
- CI 소스 정확한 Git commit: 859b9c3e84fd6a8897b5c440f212b876206637fb. 현재 협업 HEAD나 기본 브랜치 HEAD로 자동 이동 금지.
- package-lock.json SHA256 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997. npm ci, lock 자동 변경 없음.
- 앱 com.justspeak.app / versionName1.1.9 / versionCode88 / Debug / arm64-v8a / Hermes. 인증·AI·결제·계정·transfer verification OFF.
- 등록 파일 **기본 브랜치만**: .github/workflows/task028-debug-aab.yml 하나, 필요하면 공개 입력명세 coordination/reports/TASK-028-CI-INPUTS.json 하나. 협업 작업 브랜치에는 이 TASK 및 보고서만. action/YAML SHA·정확한 public input/digest가 확정되지 않으면 기본 브랜치 workflow 등록 전 STOP.
- 과거 사전조건 결과 coordination/reports/TASK-028-RESULT.md는 **TASK-028 READY 이전의 BLOCKED/NOT_EXECUTED 기록**이다. 삭제/덮어쓰지 않고 후속 implementation/CI 실제 결과를 별도 구분·추가한다. 그 보고서의 REVIEW를 TASK-028의 최종 결과로 해석하지 않는다.

## Phase 0 — 읽기 전용 확인 및 구현 전 결정

1. AGENTS.md, docs/STORAGE_POLICY.md, coordination/PROTOCOL.md, CURRENT.md, TASK-027 PASS/CI-FEASIBILITY/RESULT, 이번 TASK-028, TASK-028-AUTHORIZATION 및 기존 사전조건 RESULT를 확인한다. git clean, fetch/ff-only, 로컬/원격 SHA와 branch 이름, 기본 브랜치 HEAD/권한/기존 workflow·정책을 읽기 전용 확인한다. dirty·원격 분기·기존 workflow 충돌·branch protection/권한 불명확하면 STOP.
2. GitHub-hosted Actions private repo의 현재 billing/compute credit/공유 artifact storage/초과 과금 **실질 차단**을 조회 가능한 읽기 전용 계정 증거로 검증한다. 목표 추가 청구 **정확히 $0**. 60분×$0.006=$0.36은 정가 계산일 뿐 청구0 보증이 아니다. 잔여 포함 크레딧·스토리지 또는 초과 사용 차단 조건이 미확인이라면 **아예 dispatch하지 않는다**. Billing 설정·계정 요금·카드·예산 설정을 임의 변경하지 않는다. 계정 확인이 안 되더라도 기본 브랜치에 최소 수동 workflow를 안전하게 등록할 수 있는지 분리 판단하되, 등록 자체가 다른 CI를 자동 트리거할 여지가 있으면 등록도 STOP.
3. 앱 공개 build input **명시 allowlist**를 검증해 신규 TASK-028-CI-INPUTS.json에 path/type/sha256·source SHA·수량/bytes·경계/예외를 고정. 전체 tracked 1,672파일을 공개 입력으로 간주하지 않는다. artifacts/coordination 보고서/테스트 증거/키·DB·녹음·ignored 파일/기존 archive/cache는 불러오지 않는다. 현재 source SHA가 부모 commit 계보와 일치하는지 확인하되 의도 없는 source 변경은 제외. Git에서 runner로 전달되는 blob 영역을 partial clone/filter=blob:none 및 정확한 sparse input 등 실제 구현에 맞춰 검토하고, 불필요한 Git blob이 전달되면 일반 full checkout으로 몰래 대체하지 않고 STOP.
4. 재현성: 전체 action 사용을 official upstream 검증된 전체40자리 commit SHA로 고정, permissions: contents:read, checkout persist-credentials:false, no PR/push/schedule/workflow_run, no concurrency matrix/자동 rerun, no persistent cache. 외부 third party action·광역 token/private secrets/OIDC 금지. public NPM/Maven/Gradle/SDK 공급망 입력의 source/verification strategy를 SHA/lock과 함께 검토. source/DLL loader/Win32 TASK-026 helper를 Linux로 그대로 가져오지 않는다.

## Phase 1 — 최소 workflow 작성·정적 검증·기본 브랜치에 등록

1. workflow에는 오직 workflow_dispatch, ubuntu-24.04, max one job, timeout-minutes:60, 최소 permission, pinned fixed SHA, hard stop checks, 불필요한 network/output 없음을 보장. 파라미터로 임의 repo/ref/secret/artifact 경로를 바꿀 수 없게 하고 GitHub repo/branch 보호·기본 브랜치 pin을 검증.
2. runner preflight: Node 22.23.4/npm10.9.9와 JDK21 runtime·JDK17 toolchain, SDK API36/BuildTools36.0.0 실제 설치 상태/버전 확인; 정확히 불일치하거나 필수 도구 없다면 **추가 설치 없이 STOP**(허가된 NDK27.1/CMake3.22.1만 예외). 새 job disk 초기 free≥12GiB, 진행 free≥2GiB, 신규 사용≤10GiB, 표준 2vCPU/8GB 메모리 설정; 검사 실패 시 이미지 삭제/큰 runner 전환 금지. 중요: 이 preflight 자체도 job1회로 집계된다.
3. 승인된 공개 취득만: npm public registry와 lock sha512의 npm ci --ignore-scripts --no-audit --no-fund, 공식 Gradle9.3.1-bin ZIP SHA256 b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06, 선언된 Google Maven/Maven Central/Gradle Plugin Portal/JitPack 공개 종속성, Google NDK27.1.12297006/CMake3.22.1 및 필요한 SDK license acceptance. 기타 repository, redirect, Node/JDK 설치, npm lifecycle 허용 확대는 금지. 의존성 완결성 불명확이면 STOP하며 자동 rerun 없음. Gradle wrapper download를 무검증으로 허용하지 말고 checksum 검사한 distribution launcher를 사용.
4. 빌드 환경 HOME/GRADLE_USER_HOME/TEMP/ANDROID_USER_HOME/npm/Metro는 fresh job 한정. JAVA_HOME JDK21 / Java17 toolchain 경로 명시, 자동 JDK·SDK download OFF(상기 명시 NDK/CMake manual 취득 예외), --no-daemon/--no-configuration-cache/--no-problems-report, ARM64, Gradle workers2, :app:bundleDebug **한 번**. AI/account/billing/transfer feature OFF. 빌드 가드를 풀거나 playUpload/private Firebase/Google client config를 요청하면 STOP.
5. Debug key는 hosted VM에 disposable key 1개만 생성·Debug에 사용, private repo secret/real keystore/DPAPI/production signing 접근·artifact 업로드 금지. 새 Debug AAB가 있으면 binary manifest package com.justspeak.app/version1.1.9(88)/debuggable=true/targetSdk, Hermes/JS bundle, arm64 .so, Debug certificate, SHA/bytes를 검증. 도구 없으면 NOT_VERIFIED, PASS 선언 금지.
6. 성공 시 Debug AAB + 공개 검증 JSON + 정제 로그 총100MiB 이하만 같은 private repo의 GitHub Actions artifact 최대1회 upload, retention-days:1. 실패 시에도 허용된 최소 정제 증거만 별도 집계; 전체 Git pack/cache/키/secret/환경 변수 dump 금지. 기본 GitHub job 로그의 보존은 별개라 실제 소스·토큰 누출 검사.
7. workflow 정적 검사(YAML parser/schema, branch trigger, action pins, token permissions, SHA/lock/Gradle checksum, script/redirect allowlist, no secrets/Release, input isolation, disk/billing STOP)와 git diff check/문서 링크 확인 후 **기본 브랜치 p1-ai-quality-spike에 명시된1~2개 파일만** 일반 commit/fast-forward 방식으로 반영. 전체 branch merge, 기존 앱/Gradle/lock 수정, force push/branch protection override 금지. 기본 브랜치 커밋과 등록된 workflow SHA 대조. 등록이 완료됐더라도 아직 CI 실행 GO 조건 검증 전이면 dispatch하지 않는다.

## Phase 2 — 조건부 CI 단발 실행 및 보고

1. **dispatch 직전** readonly 계정 청구 $0/설정 증거, private repo permission, workflow 등록 SHA, source/input manifest digest와 정확한 SHA, actions runs 경합/기존 사용·잔여 quota 및 최소 source 전달 검토를 다시 확인. 하나라도 UNKNOWN이면 BLOCKED_PRECHECK / NO_DISPATCH. 이 판단 전에 스스로 GitHub 예산/과금을 변경하지 않는다.
2. 사전조건 전부 PASS라면 고정 기본 브랜치 workflow를 수동 workflow_dispatch **최대1회**, 단일 Ubuntu job≤60min, matrix없음. job 또는 preflight 실패도 시도1회 소진. 재실행, 새 dispatch, runner OS/size/source fallback, 다른 workflow 실행 금지. Run id·SHA·시작/종료/step별 exit·Gradle 실제 호출 수·Debug key 0/1·artifact SHA, 비용/증거를 기록. GitHub 웹 UI 및 모바일에서 해당 Actions run/artifact 확인 가능한 링크를 제공.
3. 실제 결과는 FAIL/BLOCKED/DEBUG_AAB_SMOKE_PASS 중 정확하게 구분. job exit0만으로 release PASS 아님. CI는 비밀 없는 Debug이며 Play 업로드나 상용 서버/개인 data 검증이 아니다.

## 보고·Git·중단

- 협업 브랜치의 기존 coordination/reports/TASK-028-RESULT.md **사전조건 기록을 보존**하고 승인 후 실행/미실행 결과를 후속 섹션으로 구분. CI-INPUTS manifest SHA, workflow basic/default branch SHA, GitHub Actions run id/url, 실제 fetch/blob/download·빌드·키·artifact 횟수, 보호항목, 성공/미검증/정확한 blocker, 저장비/과금 증거, external logs/검증 digest를 포함. 보고는 민감값·개인 절대경로 없이.
- 시행이 여러 커밋이어도 기본 브랜치 변경은 whitelist 최소. 구현/명세 검토와 최종 RESULT/CURRENT REVIEW를 별도 협업 커밋으로 나누고 일반 push/remote SHA 확인 후 중단. TASK-029 자동 발행 금지.
- 추가 결제·시크릿 필요, 빌드 입력 drift/민감 자료 포함, GitHub token 과권한·원치 않는 source blob fetch, runner/패키지/SDK 정책 mismatch, 컴퓨트/스토리지 quota·청구 차단 불명, RAM/disk 부족, signing/firebase/Release 접근 요구, Gradle 실패 등은 **확대·복구·자동 재시도 없이 STOP**.

## 절대 제외

TASK-026 Windows native 4차 시험/C:\b ACL·기존 앱/Gradle cache 복사·삭제, Firebase private/Play upload key·DPAPI·기존 AAB/키, Google Play Console·실계정·AI·결제·RTDN·Render/운영·고객 DB/녹음/기기, Release signed AAB·Play upload/게시, 추가 유료 요금제 또는 계정 설정 변경, 승인 외 공개 네트워크/취득, 기존 증거/빌드 기록 삭제·force push/reset/clean.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.**

## ChatGPT 검토 — 2026-11-02 KST / redirect 보안 모델 결정 대기

**판정: TASK-028 REWORK.** 구현 0e49d3e21f953984de17c5f6f1ed2e8619806c91, REVIEW e8044f26d28b1affcb06c0db65cab3cd621319cf 검토. 344 공개 경로/343 Git blob 및 workflow/JSON 초안과 정적 검사는 부분 성과. 실제 등록·CI·다운로드·Gradle·Debug 키는 모두0이며 실행 승인 1회도 미소진. 소스·기본 브랜치 변경 없음.

### Blocker 해석 — 구현만으로 해결할 수 없는 승인 정책

1. npm ci, sdkmanager, Gradle 내부 다운로드는 표준 도구에 최종 HTTP(S) redirect 호스트의 강제 allowlist 기능이 확인되지 않음. 코드에 있는 TRANSPORT_ENFORCEMENT_IMPLEMENTED=False는 **현재 승인 조건에 맞춘 적절한 fail-closed**. 환경 변수 true 또는 단순 상수 교체로 PASS 선언 금지.
2. Gradle Plugin Portal은 실제로 plugins-artifacts.gradle.org 등으로 303 redirect를 사용하며, Maven Central의 일부 React Native/Hermes AAR는 repo.reactnative.dev를 경유한다. 이는 원래 registry/repository 호스트와 최종 컨텐츠 호스트가 다를 수 있음을 보여준다. 파일 확장자나 TLS만으로 승인 호스트 증명은 안 됨.
3. **더 핵심적인 보안 한계:** build 중 실행되는 npm·Gradle plugin/코드는 통신을 별도로 막지 않은 hosted runner에서 임의 외부 네트워크를 사용할 수 있다. 단순 redirect-only allowlist는 private source 유출을 방지하는 실제 egress firewall이 아니다. 이번 one-shot Debug 목적에 필요한 보안 수준을 구별해야 한다.
4. 기존 GitHub 계정 billing compute $0/$12, storage 0/0.5GB, Actions·Packages 초과 사용 차단 관측은 당시의 읽기 전용 증거로 수용. dispatch 직전 재검증 필수, 이후 과금이 보장됐다는 뜻 아님.

### ChatGPT 권장 결정 — 단발 무비밀 CI에 한정해 표준 HTTPS redirect 위험 수용

권장: 고정 source의 344 public-approved 경로 외에는 runner로 공급하지 않고, 소스 Git token은 취득 단계 종료 시 폐기; build 단계에는 repo/environment secrets, 실제 Firebase/Play 키, PAT·OIDC, GITHUB_TOKEN을 전달하지 않는다. npm 공개 lock URL·SHA512, 공식 Gradle9.3.1 ZIP SHA256, 선언된 공개 Maven/Android SDK 출처와 TLS/명시된 버전은 계속 검사하고 HTTPS를 유지한다.
다만 npm/Gradle/sdkmanager의 공개 의존성 취득 도중 표준 HTTPS redirect **최종 호스트를 프로세스마다 강제 봉쇄하지 못하는 잔여 위험**을 사용자가 새로 명시 승인하면, 이를 '네트워크 통제 PASS'가 아니라 **'ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED'**로 정직하게 기록한다. 코드 실행형 의존성의 외부 통신/공급망 위험, private 앱 소스 일부의 노출 가능성, Maven 전체 bytes의 사전 해시 미핀을 승인 기록에 설명한다. 공개 URL/암호화 전송/인증 범위를 벗어나는 private repository·HTTP 하향·의도적 외부 데이터 업로드/미승인 설치/기본 branch 변경은 계속 금지한다.
강력한 egress enforcement(프록시·network namespace/firewall·미러)를 선택한다면 기술 설계·권한·운영비에 대한 **새 별도 승인** 없이는 도입하지 않으며, 단순한 리디렉션 설정 변경으로 이미 구현했다고 주장하지 않는다.

### 이번 REWORK에서 허용되는 일과 다음 GO

1. **현재 사용자로부터 네트워크 잔여 위험 수용에 대한 새 별도 승인 전**에는 기본 브랜치 workflow 등록0, dispatch0, 다운로드0, 빌드/서명0 유지. 기존 TASK-028의 단발 승인도 아직 미소진이다.
2. Codex는 현재 보고서/초안·344 공개 입력 pin을 보존한 채 **읽기 전용 검토와 구현안 수정 설계**만 준비할 수 있다. 필요 없는 새 보안 계층, 전체 repo checkout이나 과도한 추가 정적 감사로 일을 키우지 말 것. 이미 해시된 입력 전수 재처리를 목적 없이 반복하지 않는다.
3. 사용자가 권장 정책을 명시 승인하면 ChatGPT가 별도 승인 문서에 실제 완화 범위·위험을 기록하고 이 TASK-028을 REWORK 실행 가능 상태로 갱신. 그때 Codex는 transport hard-block을 '미검증 통제 PASS'로 바꾸지 않고 **승인된 표준 HTTPS egress risk flag + 기존 source/TLS/integrity/secret 분리 가드**로 재설계·정적 검증. 최소 workflow/input JSON hash 검토 후 기존 승인 범위에서 기본 브랜치 최소 등록과 수동 단일 job 조건부 실행 가능. CI job1회/Gradle1회, 최대60분, 추가 청구$0 사전 검증, private artifact100MiB/1일, 자산·비밀·Play 접근 금지 그대로.
4. 새 정책 수용이 없으면 NO_GO 유지. CI 실행이나 생산 서명/업로드는 진행하지 않는다. TASK-026 BLOCKED/HOLD, TASK-029 자동 발행 금지.

**추가 사용자 승인 요청 문장:** '이번 TASK-028의 비밀 없는 단발 Debug CI에 한해, 고정된 공개 의존성 저장소에서 시작한 정상 HTTPS 다운로드의 최종 redirect 호스트를 강제 제한하지 못하는 위험과 일반 hosted runner의 잔여 외부 통신·private 앱 소스 노출 가능성을 이해하고 수용한다. 그 외의 사용자 승인 경계와 $0 초과 청구 금지는 유지한다.'

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**

## ChatGPT 추가 승인 반영 — 2026-11-02 KST / 단발 표준 HTTPS egress 위험 수용

**추가 사용자 승인 확보. TASK-028 REWORK 실행 재개 가능.** 기록은 coordination/reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md. 사용자가 '승인한다'고 응답한 범위는 이번 비밀 없는 단발 CI의 HTTPS redirect 최종 호스트 강제 차단 불가 및 hosted runner의 잔여 외부 통신·private 앱 소스 일부 노출 가능성 수용에 한정된다. 바로 앞의 '추가 승인 대기'는 과거 검토 이력이다.

### Codex 재개 지시 — 새로운 TASK 번호 금지

1. 최신 CURRENT, TASK-028, [기존 TASK-028-AUTHORIZATION](../reports/TASK-028-AUTHORIZATION.md) 및 [추가 NETWORK-RISK-AUTHORIZATION](../reports/TASK-028-NETWORK-RISK-AUTHORIZATION.md), RESULT, IMPLEMENTATION/VALIDATION을 읽고 git clean/fetch/ff-only·기본 브랜치 remote HEAD·다른 수정 여부를 확인한다. 모델 **GPT-6 Astra / Ultra**. 기존 344 공개 경로/343 blob 및 YAML/INPUTS 초안은 digest를 기반으로 재사용하되, 구현 변경으로 새 digest가 생기면 정확히 기록한다. 전체 전수감사를 목적 없이 다시 하지 말 것.
2. 이전 구현의 TRANSPORT_ENFORCEMENT_IMPLEMENTED=False 자체를 단순 True로 치환해 강제 egress 검사 PASS라고 하지 않는다. **정책을 명시적인 ONE_SHOT_STANDARD_HTTPS_EGRESS_RISK_ACCEPTED + NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED 두 개의 분리된 사실**로 표현하고, 공공 저장소 원천/HTTPS/lock SRI/공식 ZIP hash·고정 패키지·입력/토큰 분리 및 비밀 차단의 실제 검사 결과는 그대로 유지. npm/Gradle/sdkmanager redirects 또는 plugin code가 최종 모든 host로 통신하지 못하도록 만들었다고 주장 금지. 비승인 private registry, 다운그레이드 HTTP 의도적 사용, secrets 도입, 미검토 사이드로드/업로드는 STOP.
3. 수정된 YAML·input 명세/driver는 실제 기본 브랜치 등록 전에 **정적 리뷰**: Python/Bash/YAML 파서, workflow_dispatch 단독/수동1회·≤60분, 고정 source SHA859b9c3e84fd6a8897b5c440f212b876206637fb, package-lock SHA5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997, 344 검토된 공개 경로, Git blob 최소 전송, action full commit pins, contents:read·비밀/Play guard, npm ci --ignore-scripts, Gradle Debug arm64, Debug key/1일 artifact만. 최종 등록·실행 전 $0 조건도 충족되어야 함. 새로운 source/policy drift는 STOP.
4. 기존 TASK-028 사용자 승인 범위에서, 선행 안전검사가 모두 PASS하면 기본 브랜치 p1-ai-quality-spike에 **딱 .github/workflows/task028-debug-aab.yml**와 필요한 공개 coordination/reports/TASK-028-CI-INPUTS.json만 등록. 등록 직전/직후 기본 HEAD, GitHub Actions 설정·다른 자동 workflow/외부 서비스 배포 영향·YAML/전체 SHA 확인. GitHub default branch 전체 merge·앱 기능/lock/Gradle/Release 서명 코드 변경 금지. 등록이 안전하지 않거나 권한·자동 부작용 불확실하면 등록 전 STOP. 등록 후에도 필수 GO가 미해결이면 NO_DISPATCH.
5. 실제 수동 CI **최대 한 번** dispatch 직전에 GitHub 계정 Free/Actions compute 포함 사용량·스토리지(공유 Packages 포함)와 Actions/Packages 초과 청구 차단을 새 시점의 읽기 전용 증거로 확인. 2026-11-02 읽기 전용 snapshot은 참고일 뿐 현재 GO 아님. 추가 청구 $0가 실질적으로 보장되지 않으면 NO_DISPATCH. 사전 GO: action pins·input blob 경계/manifest SHA·네트워크 위험 승인 상태·source SHA/lock·runner 종류·JDK/Node/SDK 제공/허용 다운로드·디스크 계획·비밀 분리. 미해결 항목은 자동 조건 완화하지 말 것.
6. 조건 충족 시 승인된 ubuntu-24.04 표준 runner **workflow_dispatch 최대1회/1 job/60min**, :app:bundleDebug 최대1회, 자동 재실행/OS/runner fallback 금지. 소스·공개 종속성 다운로드/CI 토큰 사용은 최소화; private/실계정·Firebase/Play 키 제공 없음. Debug 인증서 새 생성1회만. Gradle 성공 시 AAB package/versionCode88/versionName1.1.9/debuggable/Hermes/arm64 native·Debug certificate·SHA와 크기 검증. 정보가 없으면 NOT_VERIFIED, Release/Play PASS 주장 금지. artifact Debug AAB/정제 log/json ≤100MiB, 보존1일·업로드 최대1회.
7. 기존 TASK-028 RESULT의 READY 전 사전조건/이번 redirect BLOCKED 이력은 보존하고, **추가 승인 이후** 결과를 새 섹션으로 이어 쓴다. 원격 기본 브랜치 workflow commit, 최종 YAML/INPUTS SHA 및 action SHA, 위험 수용과 미구현 egress 통제, 실제 billing 재측정, dispatch 횟수/job URL/Gradle/Debug key/artifact SHA/미검증, 실행 여부 STOP 이유를 기록. coordination/CURRENT를 TASK-028 REVIEW로 분리 commit, 일반 push/remote SHA 확인 후 중단. TASK-029 자동 발행 금지.

**불변:** TASK-026 BLOCKED/HOLD, SIGNED_PLAY_AAB=false, PLAY_UPLOAD=false, PRODUCTION_GO=false, NO_GO_SIGNING_WRAPPER, BLOCKED_RELEASE_PATH. 이 승인으로 실서명·Play Console 업로드·Firebase/Render/실계정·결제·운영·기기·로컬 ACL 및 이전 산출물 삭제 권한 확대 없음.

## ChatGPT 재검토 — 2026-11-02 KST / R1 CMake false-negative · 추가 CI 승인 전 HOLD

**TASK-028 REWORK.** 기존 원격 REVIEW 8ab0df22c396d799de0732c915a55a43fdd56a61, 등록 f09490205aeaff90438b8f08040acb50096432f7, 기록4053e5e87a10a01a469230b61cfdaf0f95f543ca. 실제 Actions run 41445402317(ubuntu-24.04, run_number1, run_attempt1) 실패. CI 실행 승인은 1/1회 소진. Gradle 호출0, Debug key0, AAB0. TASK-026 BLOCKED/HOLD 유지.

### 기존 증거만으로 확인한 직접 원인 (추가 CI 실행 없음)

- R1 CI에서 Android sdkmanager의 cmake;3.22.1 설치가 exit0였고 source.properties Pkg.Revision=3.22.1 및 package.xml이 존재함. SDK/cmake/3.22.1/bin/cmake --version의 실제 exit0이었으나 Python이 **첫 줄 문자열 정확히 'cmake version 3.22.1'**만 허용해 CMAKE_RUNTIME_VERSION_DRIFT로 STOP.
- 독립 공개 Linux Android SDK 3.22.1의 CMake 출력 사례를 기초로 아래 **전체 UTF-8 stdout 100바이트** 후보를 재구성하고 R1 기록 SHA256 **90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99**와 계산한 해시가 정확히 일치함. 재구성 결과이지 runner가 원문을 artifact에 남겼다고 주장하지 않는다. SHA 충돌 가능성은 무시할 수 있을 만큼 낮으나 추가 실행의 정상 동작을 보장하지 않는다.
```text
cmake version 3.22.1-g37088a8

CMake suite maintained and supported by Kitware (kitware.com/cmake).
```
- 전체 stdout bytes는 정확히 첫 줄+LF, 빈줄+LF, 두 번째 문장+LF. 출력 첫 줄의 Google revision suffix '-g37088a8'가 엄격한 equality 비교의 확정적 mismatch. SDK 설치 실패나 CMake 패치 버전3.22.2 등의 drift는 이번 근거로 관측되지 않음.
- R1에서 고정 소스344경로/343Git blob·npm ci exit0·공식 Gradle 9.3.1 ZIP checksum·NDK/CMake 공식 sdkmanager 설치가 이 검사 이전 단계까지 통과. 실제 Java/Gradle plugin deps graph, Hermes, AAB 검증은 시작하지 않았으므로 PASS 아님.
- 이미 등록된 기본 브랜치 workflow의 if 조건은 `github.run_number == 1 && github.run_attempt == 1`이고 `TASK028_REVIEWED_BASE_SHA`가 최초 등록 부모 bbe6075...에 고정되어 있음. 같은 run의 재실행은 승인 밖이며 코드 수정을 하더라도 조건상 실행 불가. R2에는 신규 승인·정확한 run_number2 및 등록 부모 검증이 필요.

### 이번 REWORK에 허용하는 작업: 수술적 수정 초안·정적 검증만

1. 모델 권장 **GPT-6.1 Sol / High**(좁은 CMake 가드·단위 테스트), 실제 기본 브랜치·CI 보안 검토에는 **GPT-6 Astra / Ultra**. 최신 git clean/fetch/ff-only, AGENTS/PROTOCOL/CURRENT/TASK-028/3개 승인서 및 R1 RESULT/EVIDENCE/workflow를 읽어 실측 해시를 확인.
2. R1에서 **관측 증거로 핀한 전체 CMake stdout SHA256 90cd757...**와 정확한 'cmake version 3.22.1-g37088a8'를 허용하고, 변조/다른 minor·patch/유효하지 않은 경로·명령 exit!=0/metadata revision mismatch는 차단하는 좁은 Python version check의 **별도 ignored draft**만 구현. 예: expected SHA256 전체 검증 및 metadata Pkg.Revision 확인. 단순 startswith('cmake version 3.22.1')처럼 3.22.10까지 PASS하는 완화 금지. CMake 실물 설치 바이너리/SDK 변경·재설치 금지.
3. 검증용 **정적 Python 테스트만**: 재구성 정상 바이트 PASS, version3.22.2·3.22.10·다른 suffix/추가 출력·stderr/exit1/metadata 차이 FAIL, R1의 stdout SHA와 test fixture SHA 일치. 기존 workflow의 token/HTTPS/비밀·디스크/비용·Gradle guard/입력 allowlist/lock·network risk consent 보존. 분석 결과와 필요한 최소 YAML diff·새 registration parent sha/run_number2 계획을 보고한다.
4. **아직 사용자가 두 번째 CI 실행이나 등록 workflow 수정의 구체적 R2 범위를 승인하지 않았다.** 기본 브랜치 p1-ai-quality-spike의 기존 workflow/input 파일 수정0, 새로운 dispatch0, 설치/download/Gradle/Debug key0, 기존 artifact 삭제0. R1 artifact/log·보존 증거 유지. CURRENT를 REWORK / R2_OWNER_APPROVAL_REQUIRED로 기록하되 Codex는 추가 실행 없이 보고.
5. 다음 명시 승인 이후에만 (a) **기본 브랜치의 기존 workflow 한 파일에 한정** 버전 guard+run_number == 2·run_attempt == 1 + **새로운 독립 billing evidence SHA/현재 직전 확인**+검토된 parent pin 수정, 변경 diff 해시/전체 보안 검증 (b) 표준 ubuntu-24.04 **추가 수동 job 최대1회/60min**, Gradle :app:bundleDebug 최대1회, disposable Debug key1개, 기존 source/INPUTS pin, 네트워크 위험 수용 재확인, 공개 의존성 취득 및 정제 artifact100MiB/1일. 실패·조건 미달 시 STOP, 세 번째 CI·rerun 금지.
6. 보고서 R1 이전 이력은 보존하며 CMake SHA 역검증 원인·정적 테스트·미해결·새 승인 필요 사항을 TASK-028 RESULT/CURRENT REVIEW로 기록하고 원격 확인 후 중단. TASK-029 미시작.

**추가 owner 승인 요청:** 기존 등록 workflow 파일의 좁은 버전 가드·R2 run_number/새 billing pin만 수정하고, 추가 청구$0·기존 network residual risk·비밀/소스 경계 전부 유지한 Ubuntu24.04 단일 CI 추가1회(60분 이내)를 승인하는가? 승인 전에는 기존 기본 브랜치/CI를 변경하지 않는다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**

## ChatGPT 검토 — 2026-11-02 KST / CMake 초안 합격, R2 별도 승인 대기

**판정: CMAKE_DRAFT_PASS / TASK-028 REWORK 계속.** 검토한 구현·보고 원격 HEAD: 2b89fa459177c4661747740d8c2c1b12fa1cc825. 실제 작성된 CMake 초안 기록 fb3bb80788e3c331c98b79ef1e919f2d197953dd, 원본 테스트 파일 coordination/reports/TASK-028-CMAKE-REGRESSION.py, 초안/해시·최소 diff coordination/reports/TASK-028-CMAKE-DRAFT.md.

### 검토 성과와 증거

- CI R1의 cmake --version stdout에서 저장된 SHA256 90cd757f403ff8f205a0b6a5c35cb226381cfdf7aedd87b2ca34df02bb51ef99는 UTF-8/LF 총100byte의 'cmake version 3.22.1-g37088a8' + Kitware footer 전체 출력과 일치. Python 별도 해시로 재확인. 이전의 3.22.1 단순 문자열 equality는 정상 Google SDK suffix를 거부한 false-negative.
- 수정 초안은 전체 stdout SHA, 정확한 첫 줄, stderr empty, exit0, source.properties Pkg.Revision=3.22.1, package.xml, 지정 CMake 파일 경로의 비링크/실경로를 검사한다. 단순 prefix 허용이나 SDK 설치 조건 완화 아님.
- 코드 AST의 실제 run helper/CMake 관련 부분을 in-memory mock으로 실행한 정상1/부정20 총21개 PASS/FAIL0 및 YAML+driver AST/해시·workflow 제한·기존 immutable 344경로/343blob 유지 보고를 검토함. 전체 CI/Android Gradle/NPM/실물 CMake 실행 성공으로 확대하지 않는다.
- 등록된 기본 브랜치 p1-ai-quality-spike HEAD f09490205aeaff90438b8f08040acb50096432f7 변화 없음. 추가 workflow 수정0, dispatch0, dependency download0, Gradle0, Debug key0, AAB0; 기존 CI 1/1회 사용됨.
- regression script는 Git에서 제외된 로컬 초안 artifacts/task-028-cmake-draft/task028-debug-aab.yml에 의존한다. **독립 저장소 checkout에서 동일 테스트가 바로 재현된다는 뜻은 아님.** 후속 단계에서는 기존 등록 YAML 및 보고서의 문자 그대로의 diff로 동일 후보를 재구성하고 그 파일의 SHA256 46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23를 확인 후 회귀검증과 합성/드라이버 해시 검사를 독립 재실행해야 한다.
- stdout 전체 100바이트 pin은 R1과 같은 SDK 빌드 재현에는 적절하지만 향후 공급된 다른 정상 CMake 빌드 표현에는 실패할 수 있다. 그 경우 **원인을 알 수 없다고 STOP**해야지 stdout pin을 자동 완화하거나 추가 CI를 즉시 재실행해서는 안 됨.

### 후속 조건 및 사용자에게 필요한 별도 승인

**TASK-028 전체 PASS는 불가**: R1 CI run 41445402317은 실패했고, Gradle 호출·Debug key·AAB0. 권한 있는 CI job R1은 이미 사용됐음. R2를 승인받기 전 기본 브랜치 workflow 수정, 새 dispatch, runner/Gradle/Debug/다운로드 및 legacy artifact 삭제 전부 금지.

R2가 명시 승인되면 이 TASK-028의 같은 ID에서만 다음 수술적 변경 허용: 기본 브랜치 p1-ai-quality-spike의 기존 workflow .github/workflows/task028-debug-aab.yml 단 한 파일만 CMake 검사·그에 따른 Python driver/chunk/checksum 해시, run_number ==2/attempt==1, 새로운 billing evidence/확인 시각, 갱신된 workflow parent SHA로 최소 수정. 승인된 INPUTS.json, immutable source 859b9c3e84fd6a8897b5c440f212b876206637fb, npm lock, source·token 분리·HTTPS residual risk 수용, 비밀정보/Play 키·Release 보호, 디스크/비용/정제 artifact 기준은 그대로.
R2는 사용자 승인 시 **새 수동 CI dispatch 최대1회/표준 ubuntu-24.04 단일 job 최대60분/Gradle bundleDebug 최대1회**. R1의 rerun 금지. 새로운 사용자 승인 이전에는 아예 기본 workflow를 변경하지 않는다. 실행 직전 GitHub Actions account billing/compute/storage/초과 청구 차단과 추가 금액 $0를 새로 읽기 전용 확인; 불확실하면 STOP/NO_DISPATCH. 이미 허용된 network risk는 계속 NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED로 보고. 실패/비밀·추가 유료 요구 시 fallback/자동 재시도 불허.

**추가 승인 요청:** 위 범위에 한해 기존 등록 workflow 한 파일을 수정하고 추가 CI R2 1회를 실행할 것인가? 아직 사용자 명시 승인 없음. 그전의 다음 Codex 작업은 지시서를 읽는 것뿐이며 동일 초안 검사를 반복할 실익 없음. TASK-026 BLOCKED/HOLD, TASK-029 자동 시작 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**


## ChatGPT R2 사용자 추가 승인 확정 — 2026-11-02 KST

**상태: TASK-028 REWORK / R2_OWNER_APPROVED_CONDITIONAL_EXECUTION.** 사용자가 “TASK-028 R2를 승인한다. 기존 workflow 한 파일의 CMake 검사·run_number 2·새 비용 증거와 커밋 바인딩만 최소 수정하고, 추가 청구 $0와 기존 보안 조건을 확인한 뒤 Linux 수동 CI 추가 최대 1회를 실행해. 실패 시 재시도 없이 중단해.”라고 명시했다.

**신규 승인서: coordination/reports/TASK-028-R2-AUTHORIZATION.md.** 직전의 “R2 승인 대기” 내용은 과거 검토 이력이다. 현재 R2 추가 승인은 확보됐으나 모든 실행 선행 조건을 별도 검증해야 한다. TASK-029 신규 발행 금지.

### 정확한 다음 수행 — 권장 GPT-6 Astra / Ultra

1. 로컬 AGENTS/PROTOCOL 및 최신 원격 CURRENT/TASK-028/승인서3개, TASK-028-CMAKE-DRAFT.md와 TASK-028-CMAKE-REGRESSION.py/R1 RESULT를 읽는다. clean fetch/ff-only 및 원격 HEAD/기본 브랜치 HEAD를 확인. 기본 브랜치가 마지막 승인 기준 f09490205aeaff90438b8f08040acb50096432f7와 달라지거나 추가 run이 있으면 STOP/보고.
2. R1 GitHub Actions run41445402317은 1회 실행 소진·실제 Gradle0/Debug key0/AAB0이며 rerun 불허. 공식 Github Actions run 메타데이터로 R2 run_number2/attempt1 조건을 검증한다.
3. 기존 등록 workflow 파일 **.github/workflows/task028-debug-aab.yml 한 개만** 변경. 고정 R1 58,445byte YAML SHA d950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714부터 검토된 CMake stdout100byte SHA 및 first-line/exit/metadata/stderr/path 가드와 파생 driver/chunk hash만 갱신; run_number2/attempt1, 새 read-only billing evidence SHA/timestamp 및 새 정확한 base SHA binding만 추가 수정. 기타 코드 변경 불허. 동일 초안을 새 ignored 파일로 재구성할 경우 그 bytes/SHA를 기록하고 오프라인 regression21개/AST/전체 security diff를 다시 확인.
4. 앱 CI 공개 입력344 paths/343blobs(INPUTS SHA 4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb), immutable app source 859b9c3e84fd6a8897b5c440f212b876206637fb, 승인 lock SHA 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997 불변. 기본 브랜치 INPUTS.json·앱/Android/Gradle/서명 wrapper/기타 파일 수정 금지.
5. GitHub 계정 현재 billing 포함 compute/storage/Packages 및 Actions·Packages 초과 청구 Usage blocked, 추가 청구 $0 조건을 **새 시점에 읽기 전용 실제 확인**해 승인 증거의 SHA/시각을 workflow에 고정. R1의 과거 snapshot 사용 금지. 계정/예산 설정 변경 금지. 확인 불가하면 NO_DISPATCH; 최소 workflow 변경도 위험하면 등록 전 STOP.
6. 기존 공식 action SHA, manual workflow_dispatch 전용, contents:read, Git input 최소전송, 소스 토큰과 build 단계 분리·비밀 제외, 공개 HTTPS 원천/npm lock SRI/Gradle9.3.1 ZIP SHA, 승인 NDK/CMake 버전, NETWORK_EGRESS_ENFORCEMENT_NOT_IMPLEMENTED 및 OWNER_ACCEPTED one-shot residual risk, 디스크/timeout/60분·Gradle1회 한도 등 모든 기존 안전검사를 보존. 실제 등록 직전 예상 diff와 parent SHA, 등록 뒤 정확한 remote workflow contents 및 새 파일 SHA를 재검증.
7. 모든 GO가 통과하면 **새 R2 workflow_dispatch 최대 1회만**. ubuntu-24.04 표준 runner 1 job/60분, Gradle bundleDebug 최대1회, disposable Debug key1개, AAB의 package1.1.9(88)·Hermes·ARM64·Debug signer/SHA/size 실증. 실패·비밀/추가 지출/권한·의존성 문제면 STOP, 다른 workflow/run/OS/runner/경로 재시도 불가. 정제 private artifact100MiB 이하/retention1일·upload 최대1회.
8. TASK-028-RESULT.md에 R1 이력을 보존하고 R2 결과/실제 counts, 기본 브랜치 workflow 등록 commit 및 새 YAML SHA, billing 확인·CI run URL/Gradle/Debug key/AAB/artifact·비밀/잔여 위험 및 멈춤 사유 기록. coordination/CURRENT를 REVIEW로 보고 commit 별도 일반 push·원격 SHA 확인 후 중단. TASK-026 BLOCKED/HOLD 유지.

**중요한 경계:** 이번 승인으로 R1 rerun이나 CI 세 번째 시험·기본 브랜치 다른 파일 변경·권한 상승·실 Play 서명/업로드·Firebase/운영/실계정/실결제/기기·SDK 외 임의 다운로드·기존 자료 삭제는 허용되지 않는다. SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.

## ChatGPT R2 결과 최종 검토 — 2026-11-03 KST

**TASK-028: BLOCKED — R2_GRADLE_EXIT1_ROOT_CAUSE_UNKNOWN.** 이전 R2 실행 승인은 이미 소진됐다. 과거 지시서의 R2 '실행 가능' 문구는 시행 이전의 역사 기록이며, 지금 추가 workflow 수정·CI dispatch·Gradle/Key 작업을 허용하지 않는다.

- R2 실행 링크: https://github.com/guinevere-dk/just-speak/actions/runs/41537598436. GitHub workflow_dispatch/run2/attempt1/status=completed/conclusion=failure, job 125593315054. 기본 브랜치 등록 SHA 70d25af9c569f5d7f52d8dd9f64a16d196e339d2, 협업 R2 리뷰 SHA 73a933fd3986c59b84d7892954b3852ec68e4add.
- CMake 실물 검증과 공개 입력344경로/343blob·npm ci/NDK/CMake·Gradle9.3.1 ZIP SHA 전제는 통과. Gradle :app:bundleDebug 단 한 번 실행(exit1, 약27초), Debug 키1개 생성. 검증된 AAB0개/업로드 AAB0개. 원시 stdout/stderr·부분 AAB 존재 여부는 UNKNOWN.
- workflow 현재 run helper는 runner 내부 logs/gradle-bundle-debug.stdout 및 stderr에만 내용을 보존하고 GitHub CI evidence에 두 SHA256만 기록. 정제 Git log는 events code만. GitHub Actions 실제 전체 job log(916줄)를 확인했으나 Gradle 에러 텍스트 없음. SHA만으로 Gradle root cause 복구 불가능. 특정 Maven/JDK/plugin/Gradle guard 원인이라고 추측해서 수정 금지.
- 후속 보고 상세: [TASK-028 R2 ChatGPT REVIEW](../reports/TASK-028-R2-CHATGPT-REVIEW.md). TASK-026 BLOCKED/HOLD 유지. TASK-029 자동 발행 금지.

### 다음에 Codex가 실행 가능한 범위: **문서·정적 진단 설계만**

권장 **GPT-6 Astra / Ultra**. 최신 ff-only/clean 및 R2 workflow/CI 증거·현재 TASK/CURRENT 확인 후 아래만 수행할 것.
1. 이전 R2 raw stdout/stderr가 runner 종료와 함께 접근 불가한 현실을 인정하고, **다음 실행에서만** 실패 원인을 남기도록 현재 stdout/stderr 파일을 읽는 범위 제한된 정제 Gradle diagnostics 설계를 제안한다. 무조건 raw log artifact 업로드·secret 포함 raw stacktrace 출력 금지.
2. `run` helper와 기존 event-only sanitized.log, artifact expected allowlist를 비교하고, 8~16KiB 이하로 실패 task/exception 유형/원인만 정제한 요약의 최소 코드 diff 설계·정적 합성 테스트 작성. 토큰/credentials/환경 변수·사용자 경로·URL userinfo/query·고위험 상세 메시지 누출을 차단하고 redaction failure는 FAIL CLOSED; 실제 Gradle/source/새 툴 실행0.
3. 기능/소스/lock/기존 workflow/기본 브랜치/로그·CI/의존성 다운로드·디버그 키/계정 설정변경·기존 보존 자료 삭제 **모두 0** 유지. 완료 시 별도 분석 보고·현재 상태 REVIEW만 작업 브랜치에 문서 커밋하고 중단. 새 TASK 번호 자동 생성 금지.
4. 추후 세 번째 CI 또는 워크플로 수정은 **별도 사용자 명시 승인**이 필요. 승인 전 R3 workflow 패치 등록/dispatch 금지. 비용$0, 기존 pin/HTTPS 잔여 egress 위험 수용, 최대1회/60분/Gradle1회는 후속 새 승인 시에도 명시해야 하며 자동 이월하지 않는다.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
