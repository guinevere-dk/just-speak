# TASK-028 사용자 승인 — GitHub-hosted Linux 수동 Debug AAB 시험

- 승인 일자: 2026-11-02 (Asia/Seoul).
- 상태: **OWNER_APPROVED_CONDITIONAL_CI_SINGLE_RUN**.
- 사용자는 앞선 ChatGPT의 “Linux CI Debug AAB 단발 시험: 기본 브랜치의 최소 workflow 등록, immutable source, 공개 npm/Gradle/Maven/Android 다운로드, 표준 Linux runner 최대1회·60분, Debug 최대1회, disposable Debug 키, 정제된 1일 artifact, 실제 추가 청구 $0의 사전확인, Play/운영 금지”라는 명시적 승인 질문에 **“승인한다”**고 답했다.
- 이 승인은 [TASK-027 CI-FEASIBILITY](TASK-027-CI-FEASIBILITY.md)의 **타당성 설계 PASS에 대한 새 별도 승인**이다. TASK-026의 로컬/Windows 승인과 혼동하지 않는다.

## 대상과 허용되는 변경

1. 저장소 guinevere-dk/just-speak (private)의 기본 브랜치 p1-ai-quality-spike에 **오직 한 개의 workflow**: .github/workflows/task028-debug-aab.yml을 등록할 수 있다. 정확한 source SHA, audit된 action full commit SHA, 수동 workflow_dispatch만, 기본 브랜치의 앱/lock/Gradle/signing 변경·전체 병합·태그 변경 금지.
2. public input 사양 coordination/reports/TASK-028-CI-INPUTS.json을 별도로 작성·검토·해시 고정한 뒤 필요한 경우 기본 브랜치에 위 workflow와 함께 최소 등록 가능. private input 또는 전체 tracked archive 복제를 허용하지 않는다. 협업 지시·보고는 작업 브랜치 codex/isolated-learning-transfer에만 작성한다.
3. 빌드 source는 Git commit **859b9c3e84fd6a8897b5c440f212b876206637fb**로 고정한다. package-lock SHA256 **5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997**. 추적된 앱·Android·설정·공개 helper 중 실제 빌드 입력만 명시된 allowlist/digest로 취득. 기본 브랜치 HEAD나 전 repository blob을 자동 체크아웃하지 않는다. Git pack이 불필요한 blob까지 전송하는지 검증할 수 없으면 fallback 전체 clone 대신 STOP.
4. GitHub-hosted **표준 x64 Linux ubuntu-24.04, 단일 job, 수동 dispatch 최대1회**(preflight 단계에서 실패해도 소진), job timeout 최대60분, matrix/다른 OS/자동 재실행 없음. Gradle **:app:bundleDebug 최대1회**만, --no-daemon/--no-configuration-cache/--max-workers=2, 버전 1.1.9(88), com.justspeak.app, ARM64, 실제 사용/결제/AI/전송 feature verification OFF.
5. Runner 내 이미 존재하는 Node22.23.4/npm10.9.9, JDK21 runtime/JDK17 toolchain, Android platform36/BuildTools36.0.0을 **실행 시 정확히 확인**. 부재·drift 시 추가 Node/JDK/Android platform 설치 없이 STOP. 승인된 공개 신규 취득은 npm lock의 registry.npmjs.org tarball(sha512, npm ci --ignore-scripts --no-audit --no-fund), 공식 Gradle9.3.1-bin 배포(SHA256 b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06), Gradle 선언 공개 Maven/google/plugin/JitPack dependency, Android NDK27.1.12297006 및 CMake3.22.1과 해당 SDK license 범위만. 라이프사이클 scripts 강제 실행·임의 출처/network fallback 금지. 다운로드 후 검증 불능이면 실패 보고.
6. Build는 Play upload/store/DPAPI/Firebase private 키나 실계정 없이 **새 disposable Android Debug key 1개**만, 새 Runner 안에서만 생성·사용. package/1.1.9(88)/debuggable, JS/Hermes, arm64 .so, AAB SHA·bytes, Debug 인증서 검증을 성공 조건으로 한다. 단순 Gradle exit0은 완전 PASS 아님.

## 비용·보안·보존 — 조건부 GO

- **실제 추가 청구 $0**가 절대적인 사용자 한계다. dispatch 전에 해당 private repo의 현 billing cycle 포함 GitHub Actions compute credit/스토리지·다른 작업 소비와 초과 사용 **차단**이 충분한지 **읽기 전용의 실제 계정 증거**로 확인해야 한다. 단일60분의 요율 $0.36은 청구 한도 증명이 아니다. 차단을 확인할 수 없으면 dispatch STOP. 요금제/결제수단/Actions 예산 설정 변경·유료 리소스 활성화 승인 없음.
- CI 제안 디스크 한도: 초기 available 12GiB 이상, 신규 사용10GiB 이내, 잔여2GiB 이상. 맞지 않으면 기존 tool/image 또는 사용자 파일 삭제 없이 STOP. 8GB RAM/2vCPU 표준 runner, 동시성 job1. Cache action 또는 persistent cache 작성/업로드·larger runner 자동 전환 금지.
- GITHUB_TOKEN 최소 contents:read, checkout persist-credentials:false, repo/environment secrets/PAT/SSH/OIDC/기존 signing key/Firebase private config 사용 금지. PR/push/schedule/workflow_run 자동 trigger 금지; 제3자 actions는 검토된 공식 upstream 전체 commit SHA pin. 표준 runner의 인터넷 연결과 공급망·private source 노출 위험은 존재하며 무위험이라고 주장하지 않는다.
- 성공 시 Debug AAB와 공개 검증 JSON/정제 로그 합계 **100MiB 이하**, private repo GitHub Actions artifact **업로드 최대1회, 보존 1일**. 실패 시에도 승인 범위의 최소 정제된 증거만. workspace/cache/keystore/token/비밀/전체 Git 트리 업로드 금지. GitHub job logs는 artifact 1일과 별도이며 기존 보존 설정을 임의 변경하지 않는다.
- branch protection/Actions 권한, source 선택·allowlist·action SHA, npm lifecycle, Gradle dependency, NDK 설치, disk/billing preflight 등 의문이 남으면 workflow 등록 또는 실행 중 적절한 사전 지점에서 STOP. 등록 이후라도 GO 불충족이면 dispatch하지 않는다.
- CI 실행이 0회여도 draft implementation + verification/blocked reason을 REPORT로 남긴다. 성공 시 외부 job URL/id, 실제 source SHA, 수행 횟수, exit, artifact hash, 비용 근거·검증 미완료를 기록한다.

## 명시적으로 제외

TASK-026 Windows native 4차 시험/ACL·C:\b 복사, 앱/패키지 기능 구현·서명 wrapper 해제, Release/internalPlayRelease, 기존 Play keystore·DPAPI, Google Play Console 업로드/게시, Render·Firebase 운영, 고객 DB/녹음·실제 로그인/결제/RTDN, SDK/Gradle의 승인 외 다운로드, 유료 계정 변경, force push/reset/clean 및 이전 증거 삭제 모두 **미승인**.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.**
