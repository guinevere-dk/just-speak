# RELEASE-004-QA-AUTONOMOUS-06 — 마이 오픽 독립 실행 QA APK 자율 복구

- 상태: **PASS / QA_APK_READY — QA06 Gradle 2/3 소진, 추가 Gradle·실기기·출시 작업 자동 실행 금지**
- 작성: ChatGPT / 2026-11-07 KST
- 권장 모델 / 추론: **GPT-6 Astra / XHigh** (해당 모델 선택 불가 시 임의 하위 모델로 전환하지 말고 보고)
- 브랜치: `codex/isolated-learning-transfer`
- 최종 목표: frozen 앱88(1.1.9) 기반, `com.justspeak.app.qa`의 **내장 JS/Hermes가 있는 ARM64 독립 실행 QA Debug APK 1개**. 검증된 APK를 보존하고 REVIEW 제출.
- 기준 source: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`
- 불변 signing runner: `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`
- 불변 서버 후보: `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf`

## 2026-11-07 ChatGPT 최종 검토 — PASS / QA_APK_READY (현재 유효)

[QA06 REWORK 결과](../reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)와 [ChatGPT PASS 검토](../reports/RELEASE-004-QA-AUTONOMOUS-06-CHATGPT-PASS-REVIEW.md)에 따라, **동결 앱88의 QA 전용 독립 실행 APK 생성 및 산출물 검증 목표를 PASS**로 마감한다. 시도2 Gradle exit0, `QA06_MAIN_GRAPH_ACCEPTED`, APK 패키지 `com.justspeak.app.qa`/versionCode88/Debug cert/Hermes/ARM64 검사 증거가 제출됐다. QA06은 총2/3회 사용했으며 시도3은 실행하지 않았다.

**아래 REWORK와 최초 READY는 보존 이력이다. PASS 이후 시도3을 추가 실행하면 안 된다.** 동일 출력을 재빌드하거나 기기에 설치할 때는 별도 TASK 범위 및 사용자 권한을 확인한다. 앱 원본·Signing runner·서버/기존 캐시·QA05 증거 보존. QA_APK_READY=true는 **실기기 기능 성공 또는 Play AAB 출시 승인과 다르다.** AAB_READY=false / PRODUCTION_NO_GO, SELECTION-04 graph0/1·signed Play AAB0/1, TASK-026/028·Track B HOLD 그대로다.

## 보존 이력 — 이전 QA06 REWORK 지시

## 2026-11-07 ChatGPT REVIEW → REWORK — 누적 8GiB / 잔여 2회만 (보존 이력 / 비활성)

**이 절은 아래 최초 READY의 2GiB 수신 한도와 QA06 중단 후 재시도 금지 조항에만 우선한다.** 사용자가 [QA06 RESULT](../reports/RELEASE-004-QA-AUTONOMOUS-06-RESULT.md)의 단순 관측 한도 중단을 확인하고, **누적 수신 한도 8GiB로 상향한 상태에서 기존 QA06의 미사용 Gradle 2회만 재개**하는 안을 승인했다. 이번에는 새 3회 승인이 아니며, 기존 QA05 1/1과 QA06 시도1/3 기록을 절대 초기화하지 않는다. 아래 최초 READY의 기타 안전·보존·금지 범위는 그대로 유효하다.

### 고정 사실 / 남은 예산

- 최초 QA06 시도1: `:app:assembleQaDebug` 1회, 239.9406551초, 호스트 전체 IP 수신 **2,269,203,209bytes**, `abort=NETWORK_RECEIVE_GOAL`, `failure=PLAY_ISOLATED_CHILD_CANCELLED`, exitCode=null, 자손0, APK 없음, main marker 미관측. **이 값은 Gradle 전용 다운로드량이 아니며, 삭제·재계산·0으로 초기화할 수 없다.**
- 승인된 수신 관측 상한: **8GiB = 8,589,934,592bytes 누적**(QA06 첫 시도 포함). 최초 관측치 반영 후 단순 잔여 **6,320,731,383bytes**. 호스트 전체 counter가 다중 어댑터·다른 앱의 통신을 포함할 수 있으므로, 보조로 더 정확한 per-process/인터페이스 계측을 검토하되 임의로 낮은 수치만 채택하여 승인 한도를 회피하지 않는다. 주 중단 기준을 변경하려면 별도 승인.
- Gradle 호출: **QA06 시도2와 시도3 최대 2회**. 시도1을 재호출하거나 시도4를 허용하면 안 된다. `help/--version/tasks/dry-run`도 호출 횟수에 산입. 신규 2회도 설정 실패·취소를 포함하여 각각 1회 소진.
- 시간: 기존 QA06 호출당 최대 30분, **3회 합산 최대 60분** 그대로. 시도1의 239.9406551초를 누적 시간에 더한다. 저장: 기존 QA06 root를 포함한 **누적 10GiB** 및 디스크 가용 8GiB 미만 시 중단. 유료 비용0.

### 정확한 REWORK 구현·실행 범위

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, QA06 `RESULT`·`VALIDATION`, `scripts/androidQaAutonomous06/`의 실제 코드와 모든 이전 attempt marker/receipt·QA key certificate fingerprint/파일 hash를 먼저 확인한다. clean/ff-only, 사용자 미커밋 자료가 충돌하면 STOP. **기존 QA06 root `C:/b/q06-99bc944`와 캐시를 검증 후 보존하며 재사용 가능**하나, 손상·경로 drift·미확인 link/reparse·보호 증거 mismatch면 실행 전에 BLOCKED. 기존 QA05 공간·키/로그/영수증·QA06 첫 시도 기록을 수정·덮어쓰기·삭제하지 않는다.
2. 현 `run-attempt.ps1`의 `QA_RETRY_NOT_ALLOWED`는 **모든 `abort/failure`를 일괄 거부**하므로 숫자만 올려서는 시도2가 차단된다. QA06 시도1 원본 receipt에서 **정확히** `abort=NETWORK_RECEIVE_GOAL`·`failure=PLAY_ISOLATED_CHILD_CANCELLED`·`activeDescendantsAfterStop=0`·`exitCode=null`·`mainGraphAccepted=false`임을 확인한 경우에 한해, **이번 ChatGPT REWORK 승인으로만** 시도2 진입을 허용한다. 다른 failure/abort 또는 종료 불확실, receipt 미존재·불일치, 시도2/3 marker 선존재, 시도1 재호출은 fail-closed. 시도1 파일을 수정해 통과시키는 우회 금지. 시도2의 실제 결과에 따른 시도3 조건도 동일한 안전 검사를 유지한다.
3. 누적 예산 게이트와 10초 모니터의 수신 제한 **양쪽 모두 8GiB**로 변경하고, 기존 2,269,203,209bytes를 첫 계측치로 계상한다. 방어적으로 어댑터 변화/카운터 reset을 차단하고 측정 정의·오차를 로그에 명시한다. 가능하면 OS 권한 상승/추가 설치 없이 Gradle 종속 프로세스 또는 다운로더 수신량을 별도 추적하여 **호스트 총량과 병기**한다. 신뢰할 만한 도구가 없으면 ‘Gradle 전용 UNKNOWN’이라고 표기하고 호스트 총량의 보수적 중단은 유지한다.
4. 시도1 취소 경로는 stdout/stderr를 남기지 못했다. **실패해도 검증 증거를 잃지 않도록** 가능한 안전한 스트리밍 로그 또는 daemon log 추가 보존을 QA 전용 runner에서 개선한다. 단, 검증 불가능한 capture 교체로 프로세스 종료 보장을 약화하지 말 것. 원본 로그/키를 Git에 올리지 않고 hash·비식별화된 근거만 보고한다.
5. **다음 Gradle 호출 전에** runner의 재개 승인·receipt 변조 방지·시도 순서·8GiB 경계·누적시간·storage·종료 조건을 비Gradle 테스트로 확인하고, 기존 Groovy callback 24개 회귀를 유지한다. 단순 문자열 시험을 실제 Gradle 성공으로 기록하지 않는다. 필요 시 QA-only helper·새 stage copy만 수정할 수 있으며 앱88/Play policy/frozen signing runner/서버·기존 캐시는 불변.
6. 준비되면 `run-attempt.ps1 -Attempt 2`를 **최대1회** 실행한다. 실제 Gradle이 실패하면 최초 실패 지점·증거를 보고 가능한 QA 전용 수정 후, 남은 예산 안에서 `-Attempt 3`을 **최대1회** 자율 판단한다. 한도/비밀 접근/출력 무결성/프로세스 종료 문제가 생기면 STOP. 이 작업과 별개의 SELECTION-04 graph 실행이나 signed AAB 빌드 0회.
7. APK가 생기면 기존 QA06의 실제 바이너리 검증기 및 독립 검증으로 `com.justspeak.app.qa`·versionCode88·QA label/version·Hermes JS 내장·ARM64 ABI·disposable Debug key 서명을 확인하고 보존한다. APK가 없으면 **NOT_VERIFIED_NO_APK**. 기기·ADB·설치·Play 업로드·Render/운영 DB·실결제/유료 AI 0회.

### 제출

- Codex는 QA 전용 구현을 먼저 커밋한 후 `coordination/reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md`에 **QA06 시도1·2·3별 사용/미사용 수치**, 기존 receipt immutable hash, 계측 범위/이상, 현재 APK 증거, 소스/기존 증거 보존, 구현 SHA, 결함/한도를 기입한다. `CURRENT.md`를 REVIEW로 변경하고 원격 SHA 대조 후 **다음 TASK 없이 중단**.
- 첫 시도한 시도2가 실패해도 다음 시도3이 안전·시간·수신 상한 안에 있으면 승인 범위 내에서 Codex가 선택할 수 있다. 시도2/3을 모두 썼거나 상한 초과/불확실성이 나오면 추가 승인 없이 재시도 금지. **AAB_READY=false / PRODUCTION_NO_GO**와 기존 release graph0/1·signed AAB0/1·TASK-026/028·Track B HOLD 유지.

## 보존 이력 — QA-AUTONOMOUS-06 최초 READY (8GiB 변경 전)

## 승인한 권한과 책임

사용자가 이전의 작은 단계별 지시 대신 **상위 모델의 자율 원인 분석 → 수정 → 테스트 → 필요 시 재시도** 방식에 동의했다. 여기의 **신규 QA Gradle 최대 3회**는 과거 QA-STANDALONE-05에서 소진한 1/1회와 별도이며, 그 기록·영수증·key·로그·실패 staging(`C:/b/q05-cc494fc`)을 초기화하거나 재사용해서는 안 된다. 새 고유 short root를 create-new로 확보한다.

이번 승인 범위는 **기존 공유 Windows 개발 호스트**에서 공개 소스/평소 개발 toolchain/설치된 정상 개발용 공개 의존성/공식 공개 저장소를 사용한 **QA Debug 전용** 작업이다. OS guest·파일 접근 통제·네트워크 강제 allowlist·hard quota가 존재한다고 주장하지 않는다. Gradle/plugin이 사용자 권한으로 실행되며 호스트 파일 접근의 잔여 위험이 있다는 사실은 사용자가 기존 제안에서 인지한 동일한 종류의 위험이다. **개인 파일·운영 비밀·Firebase/Play 키·녹음·DB를 의도적으로 읽거나 인자로 전달하는 행위는 금지한다.**

**누적 제한 (이번 TASK):**
- Gradle invocation **최대 3회**. 설정 단계나 guard에서 실패해도 1회 사용으로 계산한다. `help`, `--version`, `tasks`, `dry-run` 등 Gradle 호출도 3회 안에 포함한다. 이전 TASK의 1/1회를 새 숫자로 덮어쓰지 않는다.
- 모든 Gradle 실행의 **누적 wall time 최대 60분**(호출당 최대 30분). 새 공개 네트워크 수신 **누적 2GiB 이하 목표**, 새 staging/storage **누적 10GiB 이하 목표**, 새 유료 자원 **0원**. 전용 계측이 불가능하면 보수적 호스트 관측치와 오차를 분리해서 기록한다. hard enforcement가 아니라 관측/중단 기준임을 유지한다.
- 한도 초과 예상, 이상 다운로드 대상, 도구/아티팩트 신원 불명, 예상 밖 비밀 접근 요구, 기존 데이터 손상 가능성 또는 안전한 프로세스 종료 불가 시 즉시 STOP. **추가 승인 없이 4번째 Gradle 호출 금지.** 새 hosted CI, WSL/Docker/VM 설치·활성화, 유료 클라우드로의 우회 금지.

## Codex 자율 해결 권한 — 방법은 스스로 선택

1. `AGENTS.md`, `coordination/PROTOCOL.md`, `CURRENT.md`, TASK-017 보고 및 QA-STANDALONE-05 RESULT/ChatGPT REVIEW와 현재 helper 코드를 먼저 읽는다. `npm run workspace:check`/git status/원격 SHA를 확인한다. 미커밋·미추적 사용자 변경이 충돌하면 덮어쓰지 않고 BLOCKED. clean/ff-only만 허용.
2. **그전 작업의 QA 전용 설계는 폐기·대체 가능하다.** `qa-guard.init.gradle`을 최소 수정해도 되고, 포함 빌드/React Native/Expo 특성에 맞춰 새 QA-only guard·runner·overlay 구조를 채택해도 된다. 앱의 원본 실행 소스·상용 Play 서명 정책·frozen runner/서버는 그대로 두고, 신규 QA 전용 helper와 **새 stage copy**만 패치한다. 구현 선택과 반례 분석을 Codex가 수행하고 보고한다.
3. 지난 실패의 최초 오류는 `:expo-gradle-plugin` included build에서 `gradle.rootProject.project(':app')`를 무조건 조회한 것. **정확한 QA staging Android root의 canonical identity를 우선 판정**, included build는 앱 접근 없이 건너뛰되, 주 Android root에서 `:app` 누락·혼합 task·JS assets task 누락·잘못된 앱 ID/버전·true feature flag·실 서명키 요구는 fail-closed. 단순히 모든 `:app` 조회 오류를 무시하거나 guard를 전역 비활성화하면 실패다. 주 앱 graph 검증 성공 marker가 없는 빌드를 성공으로 간주하지 않는다.
4. **첫 Gradle 전에** 앱/Expo/RN included-build와 주 루트, secret/flag 차단, 릴리스 task 혼입, appId 및 JS 번들 요구사항의 가능한 회귀 시험을 수행한다. 정적 문자열 검색만으로 Gradle lifecycle을 입증했다고 기록하지 않는다. 오프라인 검사로 해결되지 않는 실 실행 차이는 남은 3회 안의 **실제 QA build를 통한 관측**으로 확인한다. 테스트 수만 늘리는 데 시간을 소진하지 말고 실제 APK 확보에 집중한다.
5. 새 stage는 원본 공개 소스의 정확한 SHA·사본 hash·경로·링크/권한을 대조하고 기존 cache/보호 입력과 격리한다. 기존 node_modules를 정상 개발 입력으로 사용하는 것은 허용하지만, 이를 signed-release dependency closure 인증으로 승격하지 않는다. 표준 JDK/Node/SDK와 공식 배포본만 사용하고 사용자 키/Firebase/DPAPI/env 값을 빌드에 넘기지 않는다. QA용 **새 임시 Debug 인증서**만 생성·사용하고 기존 업로드/Play/DKSoft 서명 키는 사용하지 않는다.
6. QA task 하나에 집중하여 최대3회 이내 빌드한다. 실패하면 **최초 원인**을 정확히 파악해 QA 전용 코드를 수정하고 필요한 회귀 시험을 추가한 뒤, **같은 예산 내** 다음 시도를 스스로 판단한다. native `0xC0000142`, CMake, JS autolinking, dependency 문제처럼 새로운 원인이 나오면 관측 근거에 따라 안전한 QA-only 대안을 선택한다. 이전 TASK-026/028 HOLD를 해제하거나 release graph 진단을 이 빌드에 끼워 넣지 않는다.
7. APK 생성 시 `applicationId=com.justspeak.app.qa`, `versionCode=88`, QA 표시/버전 문자열, **독립 실행 JS/Hermes 포함**, ARM64 native, 오직 disposable debug 서명과 cert fingerprint를 **실제 산출물에서** 독립 확인한다. 확인 불가 항목은 NOT_VERIFIED. 로그인·AI·Billing·Play Integrity는 실제 사용 성공이라고 주장하지 않는다. 기기 설치, ADB, 기존 앱 업데이트/삭제는 이번 TASK에서 **0회**다.

## 결과 및 종료

- 산출물 성공: **QA_APK_READY / REVIEW**. APK의 위치·SHA-256·bytes·package/version/signature·JS/Hermes/ABI 증거, source/patch SHA, 정확한 Gradle 호출 수·명령/최초 오류·각 호출 경과시간/수신량/저장량, 보호 결과를 기록.
- 세 번 모두 실패하거나 상한/보존 조건 위반 위험: **BLOCKED_<정확한 이유> / REVIEW**. 실제 가장 깊이 도달한 단계와 첫 실패 증거를 보존하고, 재시도하지 않는다. 빌드 0회 또는 1~3회여도 정확히 보고한다.
- 구현을 먼저 커밋하고 `coordination/reports/RELEASE-004-QA-AUTONOMOUS-06-RESULT.md`에 증거·구현 SHA를 기록한 뒤 `CURRENT.md`를 REVIEW로 업데이트, 원격 SHA 확인 후 **다음 TASK 없이 중단**. 로그 비밀/사용자 절대경로 비식별화. 과거 실패 공간·QA key/영수증·기존 artifacts 자동 삭제 금지.

## 절대 불변

원본 앱88·frozen signing runner·서버/상용 Gradle policy·사용자 DB/녹음·기존 캐시·실 Firebase JSON·Play/DKSoft 인증서·실기기 데이터 불변. 실제 signed Play AAB·Play 업로드·Render 운영 배포·실결제·유료 AI·운영 DB 접근0. 기존 **SELECTION-04 공개 release graph 승인 0/1**과 **signed AAB build+sign 승인 0/1**은 별개로 미소진 유지. **AAB_READY=false / PRODUCTION_NO_GO**, TASK-026/028·Track B HOLD. 이 Task의 독립 QA APK 성공도 정식 출시 GO를 의미하지 않는다.
