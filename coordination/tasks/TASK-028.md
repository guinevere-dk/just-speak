# TASK-028 — 단일 수동 Linux CI Debug AAB 실측 (사용자 조건부 승인)

작성/승인: ChatGPT / 2026-11-02 KST.
상태: **READY — OWNER-APPROVED CONDITIONAL SINGLE CI**.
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
