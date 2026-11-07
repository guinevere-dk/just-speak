# RELEASE-004-QA-STANDALONE-05 — 독립 실행 QA APK 1회

- 상태: **BLOCKED / SUPERSEDED_BY_RELEASE-004-QA-AUTONOMOUS-06 — 이전 QA Gradle 1/1 소진, 이 문서 재실행 금지**
- 작성: ChatGPT / 2026-11-07 KST
- 권장 모델: **GPT-6.1 Sol / High**
- 브랜치: `codex/isolated-learning-transfer`
- 원본 불변: 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, frozen signing runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`.

## 2026-11-07 ChatGPT 이관 — QA-AUTONOMOUS-06 우선

사용자가 상위 모델 자율 복구와 **신규 QA 전용 Gradle 최대 3회**를 승인함에 따라, **실행 전이던 이 문서의 정적 REWORK를 비활성화**한다. 후속 실행은 [RELEASE-004-QA-AUTONOMOUS-06](RELEASE-004-QA-AUTONOMOUS-06.md) **단일 READY**만 따른다. 이 문서의 이전 QA Gradle **1/1 소진 이력과 실패 staging `C:/b/q05-cc494fc`, 키·로그·영수증은 반드시 보존**한다. 이전 QA1/1을 새 QA0/3으로 초기화한 것이 아니다. 기존 graph0/1·signed AAB0/1·AAB_READY=false와 HOLD도 유지한다.

## 2026-11-07 ChatGPT REVIEW → REWORK (보존 이력 / 비활성)

**이 절이 이전 READY 실행·빌드 절차에 우선한다.** Codex가 한 번 승인받았던 QA Gradle 호출은 exit1로 **1/1 사용 완료**. 기존 READY에 기재된 빌드·stage 준비·임시 키 생성 권한은 더 이상 사용하지 않는다. [RESULT](../reports/RELEASE-004-QA-STANDALONE-05-RESULT.md)의 최초 오류 `Project with path ':app' could not be found in project ':expo-gradle-plugin'`는 신규 `qa-guard.init.gradle` 3행에서 `:app`을 root identity 검사 전에 무조건 조회한 범위 오류다.

**수정 범위:** `scripts/androidQaStandalone05/qa-guard.init.gradle`, `run-once.ps1`, `tests/androidQaStandalone05/`만 우선 수정한다. 강하게 필요할 때에만 `prepare.py`의 **미래 생성 복사본에 대한** root identity 전달 로직을 최소 수정하고 이유를 기록한다. 기존 실패 staging (`C:/b/q05-cc494fc`)·키·로그·영수증·manifest·파일을 수정·복제·삭제하지 않는다. canonical 앱88/동결 runner/서버와 Play signing guard 본문 변경 금지.

1. init guard는 **정확한 승인된 staging Android 루트의 canonical identity**(예: 실행 helper가 넘기는 명시적인 absolute root property)와 현재 Gradle root의 canonical identity를 먼저 대조한다. project name만으로 식별하거나 단순 `findProject(':app') == null`이면 무조건 통과시키지 않는다. 올바른 주 Android 루트에서 `:app`이 없거나 입력 경로가 비어 있으면 **fail-closed**로 중단한다. 별도 `expo-gradle-plugin` 및 `@react-native/gradle-plugin` included build에서는 `:app` 조회·주 앱 검사·`QA_STANDALONE_GRAPH_ACCEPTED` 출력 없이 정상 callback만 통과시킨다.
2. **주 앱 루트에서만** 기존 단일 요청 task `[:app:assembleQaDebug]` 검증, JS/Hermes task 필수, release/billing/prod·혼합 task 금지, devLocal 예외 한정, Firebase/개인 키·true 기능 플래그 금지, `com.justspeak.app.qa`/version88/임시 debug signing 확인을 그대로 유지한다. 보안 guard를 전역 비활성화하거나 에러 무시로 바꾸지 않는다. runner는 실제 주 앱에서 출력된 `QA_STANDALONE_GRAPH_ACCEPTED` marker를 **성공 인정에 필수**로 요구하도록 보강한다.
3. 오프라인/비Gradle 회귀 시험에 최소한 **Expo included build, RN included build, 승인 주 루트+앱 존재, 승인 주 루트+앱 부재, 잘못된/빈 root identity, release/billing/prod 혼합, JS bundle task 누락**을 넣는다. 가능한 한 실제 guard 선택 조건 자체를 검증하도록 만들고 단순 `contains` 문자열 시험만으로 실행 시맨틱을 증명했다고 주장하지 않는다. Gradle lifecycle을 실제로 돌려보지 못한 한계는 명시한다. 기존 5개 정적 테스트도 유지한다.
4. 실행 허용은 `python -m unittest discover -s tests/androidQaStandalone05 -v`, PowerShell AST parse와 `npm run workspace:check` 등 **비Gradle·비네트워크** 검사까지다. 모든 형태의 `gradlew`/Gradle 실행(`help`, `--version`, `dry-run`, `tasks`, 빌드 포함), 다운로드, 새로운 stage/키, 새 CI, ADB/설치, APK/AAB/서명, 실제 유료/운영 접근을 **0회**로 유지한다. 테스트 환경이 막히면 정확한 한계 보고 후 STOP한다.
5. 코드 수정만 신규 구현 SHA로 커밋하고 `coordination/reports/RELEASE-004-QA-STANDALONE-05-RESULT.md`에 REWORK 이력·바뀐 경로·재검증 결과·Gradle0/기존1/1 소진·새 승인 필요를 이어서 기록하여 `REVIEW / SOURCE_FIX_ONLY`로 푸시한다. 같은 세션에서 새 빌드를 스스로 승인하거나 새 TASK를 시작하지 않는다.

기존 **SELECTION-04 release graph0/1**과 **signed Play AAB build+sign0/1**은 미소진 유지. `AAB_READY=false / PRODUCTION_NO_GO`, TASK-026/028·Track B HOLD. 실제 APK, 로그인/AI/결제 검증은 아직 없다.

---

## 이전 READY 기록 — **1/1 소진, 현재 재실행 불가**

## 사용자 승인 범위 — 공유 Windows 호스트의 QA 전용 예외

목표는 **마이 오픽 1.1.9(88)의 JS/Hermes bundle이 내장된 독립 실행 Android QA Debug APK**를 하나 확보하는 것이다. 기존 TASK-017 `devLocal` APK는 실제 빌드되었지만 JS bundle이 없고 Metro가 필수이므로 완전 독립 실행 QA가 아니다. 새로운 QA 산출물은 `com.justspeak.app.qa` 같은 **별도 applicationId**로 설치 충돌·데이터 위험을 피해야 한다. 정식 Play AAB/서명키 검증이 아니다.

**이전 승인보다 넓은 부분:** 별도 OS guest를 반드시 증명하지 않고, 기존 공유 Windows 개발 호스트의 표준 Node/JDK/Gradle/Android SDK 도구와 공식 공개 저장소로 QA 전용 Gradle 빌드를 허용한다. 신뢰할 수 있는 개발 의존성이라고 판단하더라도 Gradle plugin의 호스트 파일/네트워크 접근을 OS 차원에서 봉쇄했다고 주장할 수 없다. **사용자 PC의 권한으로 실행되는 Gradle·플러그인의 잔여 공급망 위험**을 고지했고, 사용자는 2026-11-07 아래 한정 실행을 명시 승인했다. 공유 호스트를 별도 guest로 표시하거나 OS 샌드박싱이 존재한다고 주장하지 않는다. 사용자 private 파일을 의도적으로 읽거나 키/Firebase/DPAPI·운영 DB·녹음을 가져오지 않는다. 다만 환경변수 제거만으로 악의적 플러그인의 호스트 파일 접근이 불가능하다고 보장할 수는 없다.

**이번에 승인한 한정 범위:** QA 빌드 Gradle invocation **최대1회**, wall time **30분**, 새 공개 의존성/metadata 수신 **2GiB 이하 목표**, 신규 staging/storage **10GiB 이하 목표**, 추가 유료 자원 **0원**. 정상 개발 환경의 관측·중단 기준이며, guest 없는 호스트에서 강제 hard quota 증명으로 표현하지 않는다. 예산을 지킬 수 없거나 새 다운로드·저장 규모를 추정할 수 없으면 Gradle 전에 중단한다. 경계 측정을 실패하면 즉시 STOP하고 초과 여부/미확정 내용을 보고한다. 한 번 호출한 Gradle 실패는 재시도 승인으로 간주하지 않는다.

## 이번 READY 실행 절차

**실행/중단 원칙:** QA용 별도 Debug package는 기존 signing runner 및 Play release 경로의 예외가 아니다. Gradle은 개발 PC에서 실행되므로 서드파티 플러그인의 호스트 접근이 남는다. 작업자는 신뢰 근거와 사용 경로·공식 다운로드 목적지를 실행 전 기록하고, 부적합한 플러그인·알 수 없는 외부 통신 또는 의도하지 않은 비밀 요구가 확인되면 Gradle 호출 전 STOP한다. 허용된 단일 빌드 시도에서 실패하면 결과를 그대로 기록하고 자동 재시도·다른 task로의 우회 금지. 앱 코드 수정은 복사본에 국한한다.

1. `AGENTS.md`/프로토콜, TASK-017 실제 빌드 보고, SELECTION-04 RESULT/ChatGPT 검토, Android build.gradle의 `debuggableVariants`·Firebase/로컬 개발/Play signing guard를 읽고 clean/ff-only와 source SHA를 확인한다. 새 QA candidate는 기존 소스/기기/cache와 다른 **새 short staging root**에 create-new claim. 기존 폴더/사용자 파일 탐색·복사·삭제 금지.
2. 오직 stage copy에서만 최소 QA용 `qaDebug` 등 buildType/applicationIdSuffix 설정과 필요한 경우 QA 전용 task-guard 최소 교정을 적용한다. Play/정식 release의 서명·실행 차단을 느슨하게 만들지 않고, 기존 devLocal·debug 계약도 보존한다. 별도 `com.justspeak.app.qa`가 산출물에 들어가고, JS export/Hermes가 실제 APK에 포함되게 한다. 원본 앱88과 Play signing policy/frozen runner의 보안 코드를 수정하지 않는다. QA 라벨/BuildConfig는 QA임을 명확히 하고 로그인/AI/결제의 성공을 거짓으로 꾸미지 않는다.
3. 정상 개발 toolchain을 사용할 수 있지만 **Play upload/DKSoft 키·실 사용자 Firebase JSON·DPAPI·운영 비밀을 Gradle args/env에 넣지 않는다**. QA APK는 오직 임시 생성 Android debug key로 서명하고 cert fingerprint만 기록한다. 요청할 단일 QA task/variant의 정적 설정과 기대 graph를 호출 전에 검토한다. 실제 taskGraph는 Gradle 내부에서만 확인할 수 있으므로, 금지된 release/internalPlayRelease·billing·prod/혼합 task가 발견되면 기존 guard가 fail-closed 중단하도록 유지하고 그 호출은 **1/1회로 계산**한다. 요청한 단일 QA task·경로·예상비용/용량 확인 후 **최대1회** 실행한다. Gradle retry/무제한 downloader/CLI 설치 금지.
4. 결과 APK의 실제 `applicationId`, `versionCode=88`, 버전 문자열, debug 서명, JS bundle/Hermes, arm64 native, QA 기능 플래그를 독립적으로 검사한다. 테스트 빌드를 Google Play에 업로드하거나 실 로그인·AI 과금·Billing 성공이라고 선언하지 않는다. QA Debug APK는 실제 결제/Play Integrity 테스트를 대체하지 않는다.
5. **이번 작업은 기기 설치/ADB·기존 앱 업데이트/삭제도 0회**. 기존 Flip5의 Play 서명 설치본·DB/녹음과 충돌 방지. `QA_APK_READY` 또는 정확한 `BLOCKED_<reason>`으로 결과, 출처/명령/시간·수신/저장량·해시/로그 비식별화를 `coordination/reports/RELEASE-004-QA-STANDALONE-05-RESULT.md`에 기록하고 REVIEW로 푸시 후 종료. 산출물은 삭제하지 않고 보존.

## 유지하는 금지

실 signed Play AAB·Play 업로드·Render/운영 서버·실결제/유료 AI·사용자 파일/키/녹음 접근 및 삭제·기존 APK 덮어쓰기 금지. 앱88/동결 signing runner·서버·원본 cache 불변. 기존 **SELECTION-04 graph 0/1**과 **signed AAB build+sign 0/1**은 모두 소진하지 않는다. TASK-026/028 및 Track B HOLD. AAB_READY=false / PRODUCTION_NO_GO.
