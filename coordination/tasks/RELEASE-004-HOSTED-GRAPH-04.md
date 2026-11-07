# RELEASE-004-HOSTED-GRAPH-04 — 공개 전용 Windows CI 진단 1회 (30분 승인)

- **작업 ID / 상태:** RELEASE-004-HOSTED-GRAPH-04 / ChatGPT READY
- **권장 모델 / 추론:** GPT-6 Astra / Ultra, 권장 모델이며 필수 실행 조건은 아님
- **작업 브랜치:** `codex/isolated-learning-transfer`
- **기준 협업 SHA:** `d4e76a3feab65a64e86fe2cc0025c7114f8bbfe5` (HG03 ChatGPT PASS)
- **동결 앱88:** `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`
- **동결 runner:** `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`
- **동결 서버:** `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf`
- **명시 승인:** 2026-11-07 KST, 사용자. 새로운 공개 입력 전용 Windows CI **최대 1회**, 기존 15분 시간상한을 이번 작업에 한하여 합계 최대 30분으로 변경. HG02의 1/1 승인 소진 상태는 재설정하지 않는다.
- **선행 자료:** [HG03 결과](../reports/RELEASE-004-HOSTED-GRAPH-03-RESULT.md) · [HG03 ChatGPT PASS](../reports/RELEASE-004-HOSTED-GRAPH-03-CHATGPT-REVIEW.md) · [HG02 실제 결과](../reports/RELEASE-004-HOSTED-GRAPH-02-RESULT.md) · [HG02 run 42328070405](https://github.com/guinevere-dk/just-speak/actions/runs/42328070405)

## 목표와 판정 경계

HG02는 수동 CI1회/Gradle1회에서 공통720초 만료로 진단 task 진입0, 실제 release graph 미확보였다. HG03은 오프라인 진단 관측을 보강했으나, **기존 HG02 workflow 및 embedded toolkit은 HG03 최신 코드가 아님**. 새 manifest·toolkit·workflow를 만들고 무결성/보안/비용 gate를 통과한 경우에만 public-only 진단을 CI 최대1회 수행하여 (A) 실제 선택 release runtime graph 또는 (B) 단계별 시간·관측 가능한 정확한 중단 이유를 확보한다.

**이 작업은 앱 빌드 가능성/runner 통과/신뢰된 dependency closure/AAB 준비 GO 작업이 아니다.** 그래프를 얻어도 `AAB_READY=false`, `PRODUCTION_NO_GO`를 유지하고 후속 검증을 별도 승인 단계로 남긴다.

## 진행 순서 (실행 전 조건, fail closed)

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md` 확인. `npm run workspace:check`, 브랜치/원격/dirty 여부를 먼저 점검한다. 예상 외 변경·분기·기준 SHA 불일치면 덮어쓰기/자동 stash·checkout/merge 없이 BLOCKED. 깨끗하고 지정 브랜치가 뒤처진 경우에만 프로토콜의 `ff-only` 동기화.
2. HG03 구현 `dcd273cc42bf644da7ffd82d929f956d614e094b`, HG02 구현 `660006891fca09600594eebf339deb22b3c1a040` 및 과거 generated 입력/워크플로를 read-only 대조한다. HG03의 `timings.py`, `error_observations.py`, `cache_observations.py`, 변경된 `execute.py`가 **새 공개 toolkit 및 실행 VM import 경로에 실제 포함**되도록 versioned HG04 generator/manifest/bootstrap/workflow를 작성한다. 과거 HG02 generated 내용과 보고/증거는 덮어쓰지 않는다. `TASK`/workflow path/authorization/run binding 등 HG02 hard-code를 HG04로 분리하고 모두 교차 검사한다.
3. 입력은 앱88 Git blob에서 해시 재산출한 공개 소스 allowlist, 고정 Gradle 배포·npm lock/SRI, 고정된 공개 진단 control/probe만 사용한다. 실제 비밀/개인 정보가 섞이지 않았는지 구조·패턴·각 Git blob SHA·byte·path/모드·link·압축 archive/member를 별도로 검증한다. 원본 전체 checkout은 **준비 VM에만** 허용되고 제품 코드를 실행하지 않는다. 실제 `.env`, `.npmrc`, `google-services.json`, `local.properties`, `.git`, cache, node_modules, P12/패스워드, 사용자 녹음/DB/키, 운영 설정은 입력/업로드/실행 VM에서 전부 제외한다.
4. CI 사전 비용/보안 gate: GitHub Actions 현재 사용/포함 잔여량, **billable $0·초과 과금 차단** 여부를 읽기 전용으로 확인한다. 유료 기능/추가 runner/과금 설정 변경 금지. 월간 사용량과 대기/실행 예상 비용은 관측 근거와 시점 명시; $0을 장래 청구 보장으로 표현하지 않는다. Windows x64 runner 가용성·수동 only·actions SHA pin·branch/commit/고정 input SHA binding·1회성 gate·자동 트리거 부재를 테스트한다. 어느 필수 조건도 입증되지 않거나 비용 초과 위험이 있으면 **workflow dispatch 전에 STOP**한다.
5. 공개 입력 전용 **두 개의 분리된 GitHub-hosted Windows-2022 x64 VM**만 사용한다. 준비 VM은 read-only checkout(credential 미보존, submodule/LFS off)만, 실행 VM은 권한 `{}`, repository checkout 없음, 정확한 준비 artifact ID 및 digest 검증 후 bootstrap한다. CI secrets, GITHUB_TOKEN 전달, host 사용자 폴더·기존 캐시 재사용, Actions runtime 변수를 명시적으로 실행 자식에 주입하는 행위 금지. 환경은 이번 실행 전용 신규 HOME/APPDATA/TEMP/Gradle/npm 디렉터리로 구성한다. plugin/Gradle은 **공개된 일회용 복사본** 외 보호 데이터를 받지 않아야 한다.
6. **hosted 위험 고지 보존:** HG02에서 VM 내부 네트워크 전체 차단·총 수신량512MiB hard cap·전체 저장1GiB hard quota·detached 자손 격리가 강제됐다고 증명하지 못했고 work root 약1.995GiB를 관측했다. 이번 시간 연장 승인을 그런 통제가 새로 증명된 것처럼 해석하지 않는다. 이전 사용자에게 보고·수용된 **HG02 동일 public-only hosted 잔여 위험 범위**만 적용하며, 보호 파일/토큰 노출, 추가 비공개 접근, 새로운 과금 또는 그 밖의 위험 확대 필요 시 Gradle/dispatch 전 STOP 및 사용자 재승인 요청. 실제 관측된 수신량·work root·cache·artifact·권한과 강제 여부를 사실대로 분리 보고한다. 미측정치를 0으로 바꾸지 않는다.
7. 정확한 guard 예외는 **공개 소스 복사본의 canary 및 transfer-workspace 두 군데**만 허용. 실제 POM/variant/BOM·graph selector를 변경하지 않는다. 진단 요청 task는 `:app:veroryPublicClosureProbe` 단일 1회이며 `internalPlayReleaseRuntimeClasspath` 선택 graph 관측만. 앱 compile/resources/native/assemble/bundle/sign 실행 task는 전부 차단. 별도 public included build의 plugin compile/configuration과 first-observation dependency fetch가 있을 수 있음을 별도 표시한다. `--write-verification-metadata`로 얻은 최초 checksum/PGP는 `FIRST_OBSERVATION_UNVERIFIED`이고 독립 신뢰 증빙으로 승격 금지. 기존 독립 checksum 확인1건을 전체 plugin trust 증명으로 오인 금지.
8. **시간 상한**: 두 GitHub 실행 job `prepare <=5분`, `diagnose <=25분`; 유료 runner job timeout 합계 **최대30분**(GitHub queue/스케줄 지연 등 외부 wall-clock 전체 보장은 아님). 진단 driver는 전체 job deadline보다 앞서 예: **22분 이하**로 끝내 evidence 정리/업로드 버퍼를 남긴다. Windows native/Gradle 또는 network 장기 대기 시 모두 fail closed. 기존 12분 driver, 15분 job 설정이 그대로 새 workflow에 남아 있으면 등록/실행 금지. 30분 초과하도록 job timeouts 합산하거나 timeout/구독 제한을 우회하지 않는다.
9. **실행 횟수**: 새로운 `.github/workflows/release004-hosted-graph-04.yml` 한 파일만 기본 브랜치에 수동 등록할 수 있다(다른 기존 workflow/제품 파일 변경 금지). 실제 GitHub 기본 브랜치가 기존 HG02 기준 `p1-ai-quality-spike`에서 바뀌었는지 읽기 전용 확인한다. 예상 밖 변경 시 STOP. 등록 push가 다른 자동 CI를 트리거할 위험도 사전 확인해 별도 무허가 실행을 만들지 않는다. 정확한 workflow registration SHA·run_number=1·run_attempt=1·1회 authorization 값과 reviewed manifest 묶음을 바인딩한 `workflow_dispatch` **최대1회만** 실행. 재시도/재실행/동일 역할 다른 workflow 호출 금지. 등록 후 실행 전 조건이 깨지면 **0/1 미소진**으로 BLOCKED; 최초 dispatch 후 성공/실패/시간초과에 관계없이 **1/1 소진**.
10. 새 CI가 돌면 output은 `stageTimings`, `processTiming`, `errorObservations`, `cacheObservation`, `collectionObservations` 및 task-entry/graph/verification metadata의 허용된 **고정 필드 공개 JSON만** 보존. 원시 stdout/stderr, Gradle 원문 XML, 사용자 경로, 임의 예외 문자열·환경변수/토큰·cache 원본 업로드 금지. collector 실패는 PARTIAL/REJECTED/UNKNOWN으로, 정확한 task entry/probe graph가 없으면 graph NOT_CAPTURED로 남긴다. `descendantContainmentProven=false`처럼 실제 미증명 상태를 유지하고, 입증되지 않은 통제 성공 단언 금지.
11. graph 획득 시 기존 공개 검사기로 selected component/edge/variant/constraint/BOM/unresolved를 독립 검사한다. `BOM dependencyManagement`를 설치 의존성으로 승격시키거나 Gradle variant를 임의 합치지 않는다. 실제 선택 그래프가 통과하더라도 artifact bytes·plugin provenance·오프라인 전체 closure·native/runner/AAB 준비는 별도의 후속 관문으로 분류한다.

## 허용 변경

- 새 버전 식별이 되는 `scripts/hosted_graph04/`, `tests/hosted_graph04/`, 필요 시 기존 HG03 진단 control의 **최소 호환 수정** 및 증거 생성기.
- 새로운 `.github/workflows/release004-hosted-graph-04.yml` 수동 1회용 파일 **한 개만**, 기존 action 파일은 불변.
- `coordination/reports/RELEASE-004-HOSTED-GRAPH-04-RESULT.md`, 해당 작업의 최소 공개 machine-readable evidence, `coordination/CURRENT.md`.
- 앱88/runner/server 원본 수정 없이 **동결 Git blob 재검증과 새 임시 public copy**만.

## 절대 금지 및 HOLD

- 실제 Android Debug/Release APK/AAB 생성, compile/assemble/bundle task, 앱 서명·재서명, P12 개인키/암호/DPAPI 접근, Play 업로드·릴리스·테스터 변경, Render 배포·운영 DB/Firebase/실결제/유료 AI 호출, 기기/ADB/AVD 설치/실행.
- 기존 앱88/runner/server 원본·기존 HG02/HG03 보고/증거/cache 변경·삭제, 임의 저장 정리, 위험 파일 복사, protected workflow 수정, 병합·force push·우회 permission, TASK-026·TASK-028·Track B 재개.
- CI dispatch **2회 이상**, runner budget 합계30분 초과, 추가 유료 리소스 활성화.
- AAB 빌드·서명 기존 승인 **0/1 미소진**을 이번 CI 승인과 혼합하지 않는다. HG02 1/1은 이미 소진.

## 오프라인 테스트와 결과 제출

- CI 전 `tests/hosted_graph02`, `tests/hosted_graph`, `tests/public_closure` 기존 **199 실행/198PASS/1SKIP(환경)** 기준을 보존하고, 신규 HG04 workflow/output/변경 binding/시간·비용·증거 제한/one-shot/금지 task 고정 필드 회귀를 추가한다. Windows hardlink SKIP을 PASS로 표시하지 않는다.
- `npm run workspace:check`, Python AST, PowerShell parser, workflow 수동성, `run_number/attempt` gate, action SHA pin·입력/압축 digest·두 guard 원본/패치 hash·source 전후 불변 검증을 수행한다. 실제 검증 불가능하면 BLOCKED/NOT_RUN을 구분한다.
- 새 workflow 등록 전/후 Git HEAD 및 변경 대상, 기본 브랜치 원본 파일, 비밀 제외 및 유료 제한을 대조한다. 예상 밖 변경/승인 범위 초과 시 실행 전 STOP.
- 결과에는 각 단계 ms, CI URL/run/attempt, task 진입 유무, graph complete/unresolved 수, 관측 checksum 신뢰 등급, cache partial count/errorCode, 수신/저장/과금 실제 측정과 미측정, 사용자 원본 불변 및 명시적 실행 카운트를 구분한다. `AAB_READY=false`, `PRODUCTION_NO_GO`, HOLD 유지.
- 코드는 먼저 커밋, 보고와 CURRENT REVIEW는 별도 커밋. 원격 `codex/isolated-learning-transfer` 최신 SHA를 확인하고 일반 push(무force)한 뒤 결과보고서 링크·실제 원격 SHA 제출. **다음 TASK 자동 시작/같은 CI 재시도 금지**. ChatGPT만 PASS/REWORK 판정.
