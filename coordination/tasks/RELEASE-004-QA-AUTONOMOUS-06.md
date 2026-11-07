# RELEASE-004-QA-AUTONOMOUS-06 — 마이 오픽 독립 실행 QA APK 자율 복구

- 상태: **READY / OWNER_APPROVED (2026-11-07 KST) — QA 전용 신규 Gradle 최대 3회**
- 작성: ChatGPT / 2026-11-07 KST
- 권장 모델 / 추론: **GPT-6 Astra / XHigh** (해당 모델 선택 불가 시 임의 하위 모델로 전환하지 말고 보고)
- 브랜치: `codex/isolated-learning-transfer`
- 최종 목표: frozen 앱88(1.1.9) 기반, `com.justspeak.app.qa`의 **내장 JS/Hermes가 있는 ARM64 독립 실행 QA Debug APK 1개**. 검증된 APK를 보존하고 REVIEW 제출.
- 기준 source: `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`
- 불변 signing runner: `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`
- 불변 서버 후보: `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf`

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
