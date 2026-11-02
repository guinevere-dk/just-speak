# TASK-027 — GitHub Actions 독립 Debug AAB 빌드 타당성 검토 (설계 전용)

- 작성/승인: ChatGPT / 사용자 방향 승인 2026-11-02 (Asia/Seoul).
- 상태: **PASS — ChatGPT 문서 검토 완료; 실제 CI 실행은 미승인**.
- 권장 모델/추론: **GPT-6 Astra / Ultra**.
- 저장소/브랜치: guinevere-dk/just-speak / codex/isolated-learning-transfer.
- 선행: TASK-026 구현 75630103e6abc084d646bf8997bd753abda284e4, REVIEW a647c190d57e2b380e545b1893412f314ea42271.
- 출시 경계: **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH**.

## 목표와 판단 기준

TASK-026은 단위 테스트 85 PASS/0 FAIL/3 SKIP에도 Windows 제한 child의 추가 native 1/1회가 0xC0000142로 실패했고, Gradle cache 2,321개/958,013,303bytes의 SHA 일치는 공개 출처 증명으로 충분하지 않아 **BLOCKED/HOLD, PASS 아님**으로 판정됐다. 추가 native 예산은 소진됐다. 기존 C:\b ACL·공개 앱/캐시 복사·Gradle·Debug key는 모두 미실행이다. 이 권한들을 CI 실행 허가로 해석하거나 자동 재개하지 말 것.

그러나 TASK-018에서는 **실제 Debug AAB**를 이미 한 차례 성공적으로 생성했다(Gradle :app:bundleDebug exit0, 28,239,394bytes, manifest/JS-Hermes/ARM64/Debug certificate 확인). 그 성공은 다른 source/환경의 증거이며 현재 HEAD CI 가능성의 증명이 아니다. 목적은 실패한 Windows 격리 기법을 계속 고치는 대신 **독립 CI 빌드 방식이 더 단순하고 재현 가능하며 비용·보안상 합리적인지** 결정할 근거를 제출하는 것이다.

## 1. 시작과 읽기 범위

1. AGENTS.md, coordination/PROTOCOL.md, CURRENT.md, TASK-017·018·025·026 및 RESULT/OFFLINE-FEASIBILITY, docs/STORAGE_POLICY.md를 필요한 부분만 읽는다. clean fetch/ff-only, 정확한 브랜치/원격/HEAD, 미커밋·미추적 파일 여부 및 npm run workspace:check를 기존 절차대로 확인. 충돌 또는 원본 변경 위험 시 STOP.
2. Git의 tracked app/android/package.json/package-lock.json/Gradle wrapper 및 signing/local-development 정책, 기존 TASK-018 공개 보고서·BUILD-PROCEDURE·VALIDATION만 중심으로 조사. TASK-018의 실제 과거 로컬 cache/키/AAB가 지금 존재한다고 가정하지 않는다. 사용자 비밀·Git ignored 개인 입력·고객 녹음/DB/키/DPAPI/Firebase private config/다른 workspace의 원시 자료는 열거나 복사하지 않는다.
3. GitHub Actions/공식 Gradle/Android/React Native/Expo 문서는 읽기 전용으로 확인 가능. 기능·과금·runner 소프트웨어 정보의 출처와 확인 날짜를 명시하고, 미확인은 UNKNOWN으로 구분한다.

## 2. 비교해야 할 설계

- **A. GitHub-hosted 독립 runner**: Linux 우선, Android/Gradle의 Windows 전용 조건이 확인되면 Windows runner 비교. 명시적으로 선택한 source SHA에서 npm/Gradle 공개 의존성을 깨끗한 환경으로 취득하고, 별도 ephemeral workspace에서 비밀 없는 :app:bundleDebug만 가능할지 판정.
- **B. 현재 TASK-026 유지 보류**: 제한 토큰 native 실패, 개인 로컬 캐시의 PUBLIC provenance 불확실성, 재검증 비용을 명시.
- **C. TASK-018의 검증된 로컬 방식**: 이미 성공했던 근거와 현재 HEAD 재현/원본 보존의 불확실성을 구분. 단, 새 로컬 빌드 실행은 이번 범위 아님.

각 설계에 대해 **실현 가능성/남은 장애물/실행 복잡도/보안 경계/디스크·네트워크 사용/추가 승인/비용·시간 추정의 근거와 불확실성**을 한 표에 기록. 단순 선호를 검증 결과로 포장하지 않는다.

## 3. GitHub Actions GO/NO-GO 세부 검토

1. 현재 정확한 source/lock을 기준으로 Node 버전·npm ci, Gradle wrapper 배포본, JDK21 runtime/JDK17 toolchain, SDK API36/Build Tools36/NDK27.1/CMake3.22.1, React Native 0.86.3/Hermes, Gradle plugin/local development signing gate가 hosted runner에서 해결될 수 있는지 정적 대조. Linux/Windows 경로·셸·CMake 차이와 누락될 다운로드를 구분한다.
2. 외부 취득해야 할 npm/Maven/Gradle/SDK 입력의 **공개 저장소 출처·version/lock integrity·검증 방법·수량/전송량 추정**을 가능한 범위에서 기록. 없는 값은 억지로 채우지 않는다. 기존 TASK-018 캐시를 CI에 복제하는 설계를 기본안으로 삼지 않는다. 코드·Gradle 정책 변경이 필요하면 파일/이유만 제시하고 수정하지 않는다.
3. 권한 최소화 설계: 수동 workflow_dispatch만 검토, 기본 GitHub token permissions 최소(가능하면 contents:read), private/repo/environment secrets 및 OIDC·release signing/upload key 접근 없음, PR/untrusted code 자동 실행 없음, 외부 action은 검증된 고정 버전/커밋 고려, 네트워크·의존성 공급망 위험과 로그 마스킹. 별도 승인 없이는 앱 코드·빌드 입력·키·테스터 자료를 외부로 전송하거나 artifact를 업로드하지 않는다.
4. 성공의 정의는 **Debug AAB에 한정**: 정확한 source SHA, :app:bundleDebug exit0, AAB 해시·package/version/debuggable, JS bundle/Hermes, arm64-v8a native .so, disposable Debug 인증서, 실행 로그 및 공개 의존성 증거. 이것은 Play 서명 가능 여부나 운영/결제/실기기 QA PASS가 아님.
5. 현재 계정의 GitHub Actions private repo 실행 시간/스토리지/유료 과금 가능성, runner 종류와 사용 제한, artifact 보존 기간, 수동 실행/모바일 결과 확인 동선을 조사. 계정별 실제 잔여 quota를 권한 없이 추정하지 말고 UNKNOWN으로 보고. 유료 자원 활성화 및 실제 workflow 실행 승인은 **별개**.
6. 향후 실행한다면 필요한 **최소한의 사용자 승인서 초안**을 제시: 변경할 파일, network/의존성 다운로드 범위, 최대 수동 CI 실행 횟수, 예산 상한, upload-artifact 여부/보존, secret 차단, 실패 시 중단, no-release/no-Play. 이번에는 승인서 초안만 작성한다.

## 4. 절대 금지와 산출물

**실제 GitHub Actions workflow 파일 생성·수정/활성화/수동 실행/재실행, cloud build/EAS, CI 실행을 유발하는 태그·설정, 유료 결제·과금 활성화, dependencies 다운로드·설치, Gradle/Java/native 빌드, C:\b ACL 변경·새 root/앱·캐시 복사, TASK-026 native 4차 시험, 서명/Play/Firebase/Render/기기·실결제·데이터 접근, 기존 cache/APK/AAB/증거 삭제 금지.** 기존 기능 코드·Gradle wrapper·lock·서명 정책도 수정하지 않는다. GitHub에 올리는 것은 분석/결과 문서와 CURRENT 상태뿐이다.

- coordination/reports/TASK-027-CI-FEASIBILITY.md: A/B/C 비교표, 정확한 의존성/도구·환경 조건, 비용·권한 분석, 결정적인 blocker, 공식 문서 출처, 검증되지 않은 가정, 최소 승인서 초안 및 명확한 **권장안 1개**.
- coordination/reports/TASK-027-RESULT.md: 조사 범위, 당시 HEAD, 실제 실행 0회 counters, 미해결, 대상 파일·커밋·검증 결과. 판정은 **FEASIBLE_CONDITIONAL / NOT_FEASIBLE / NEEDS_DECISION** 가운데 근거가 맞는 것 하나.
- coordination/CURRENT.md: TASK-027 REVIEW와 보고 링크. 이전 TASK-026은 BLOCKED/HOLD 그대로.
- 조사/문서만 구현 커밋 → 결과/CURRENT 별도 커밋 → 일반 push와 원격 SHA 확인 후 종료. 새 TASK-028 자동 발행·실제 CI 실행 금지. ChatGPT만 최종 PASS/REWORK/방향 결정.

## ChatGPT 최종 검토 — 2026-11-02 KST

**판정: PASS — CI 타당성 설계 문서만 승인. FEASIBLE_CONDITIONAL이며 CI 실행이나 Debug 빌드가 성공했다는 의미가 아니다.**

- 검토 설계 커밋: 9d3185ab2fb935a3b6e630766cfa022f0ef0759c; 검토 REVIEW: 7aa4f67124739a4b337c12f895e2b3bc32202c43.
- 비교안 A GitHub-hosted Linux ubuntu-24.04의 **수동 Debug 단일 시험**이 TASK-026 Windows native 방식 추가 실패보다 합리적. TASK-018 성공은 다른 source/OS의 과거 결과로만 사용.
- 조건부 타당성의 남은 GO: 현재 repo의 public input allowlist/digest와 Git blob 최소 전송, npm ci --ignore-scripts의 Expo/native 완결성, Maven/SDK NDK27.1/CMake3.22.1 cold 의존성, image의 실제 Node/JDK/메모리·디스크, 보안 검토된 action 전체 SHA, 현재 계정 잔여 compute/storage 및 과금 방지 설정.
- 현재 private runner의 공식 문서 표준 2 vCPU/8GB RAM/14GB SSD, Linux2-core $0.006/분 기준 단일60분 계산 $0.36은 정가 예시이고 실제 청구액 아님. 추가 지출 $0 목표라면 잔여 포함 compute와 초과 청구 차단의 실증이 필요.
- GitHub workflow_dispatch는 workflow 파일이 저장소 기본 브랜치 p1-ai-quality-spike에 있어야 함. 후속 별도 승인 시 그 브랜치의 workflow 최소 등록 및 정확한 source SHA 859b9c3e84fd6a8897b5c440f212b876206637fb 체크아웃 경계를 설계해야 함.
- private repo 소스의 hosted runner 전송·의존성 네트워크 egress 위험과 아티팩트의 코드 노출은 사용자 승인서에 포함. contents:read 최소권한, 자동 push/PR 트리거 금지, 기존 Play/Firebase/키 제공 금지, disposable Debug 키/검증/짧은 보존을 유지.
- TASK-027은 PASS로 종료. TASK-026 BLOCKED/HOLD 계속. **다음 TASK-028은 미발행**: 기본 브랜치 workflow 파일 생성/실행, 공개 의존성 download, 새 ephemeral Debug key 생성, artifacts upload 및 계정 과금 제한에 대한 새 명시적 사용자 승인 전에는 실제 CI 작업 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
