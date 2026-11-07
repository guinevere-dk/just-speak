# RELEASE-004-QA-STANDALONE-05 — 독립 실행 QA APK 1회 제안

- 상태: **DRAFT / OWNER_APPROVAL_REQUIRED — 실행 금지**
- 작성: ChatGPT / 2026-11-07 KST
- 권장 모델: **GPT-6.1 Sol / High**
- 브랜치: `codex/isolated-learning-transfer`
- 원본 불변: 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, frozen signing runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`.

## 사용자에게 요청할 새 위험/작업 승인

목표는 **마이 오픽 1.1.9(88)의 JS/Hermes bundle이 내장된 독립 실행 Android QA Debug APK**를 하나 확보하는 것이다. 기존 TASK-017 `devLocal` APK는 실제 빌드되었지만 JS bundle이 없고 Metro가 필수이므로 완전 독립 실행 QA가 아니다. 새로운 QA 산출물은 `com.justspeak.app.qa` 같은 **별도 applicationId**로 설치 충돌·데이터 위험을 피해야 한다. 정식 Play AAB/서명키 검증이 아니다.

**이전 승인보다 넓은 부분:** 별도 OS guest를 반드시 증명하지 않고, 기존 공유 Windows 개발 호스트의 표준 Node/JDK/Gradle/Android SDK 도구와 공식 공개 저장소로 QA 전용 Gradle 빌드를 허용한다. 신뢰할 수 있는 개발 의존성이라고 판단하더라도 Gradle plugin의 호스트 파일/네트워크 접근을 OS 차원에서 봉쇄했다고 주장할 수 없다. 따라서 **사용자 PC의 권한으로 실행되는 Gradle·플러그인의 잔여 공급망 위험**을 사용자에게 명시하고 별도 GO를 받는다. 사용자 private 파일을 의도적으로 읽거나 키/Firebase/DPAPI·운영 DB·녹음을 가져오지 않는다. 다만 환경변수 제거만으로 악의적 플러그인의 호스트 파일 접근이 불가능하다고 보장할 수는 없다.

**신규 승인 제안(승인 전 미적용):** QA 빌드 Gradle invocation **최대1회**, wall time **30분**, 새 공개 의존성/metadata 수신 **2GiB 이하 목표**, 신규 staging/storage **10GiB 이하 목표**, 추가 유료 자원 **0원**. 정상 개발 환경의 관측·중단 기준이며, guest 없는 호스트에서 강제 hard quota 증명으로 표현하지 않는다. 예산이 부족하거나 사용자가 이 잔여 위험을 받아들이지 않으면 빌드하지 않는다.

## 사용자 승인 후 한 작업

1. `AGENTS.md`/프로토콜, TASK-017 실제 빌드 보고, SELECTION-04 RESULT/ChatGPT 검토, Android build.gradle의 `debuggableVariants`·Firebase/로컬 개발/Play signing guard를 읽고 clean/ff-only와 source SHA를 확인한다. 새 QA candidate는 기존 소스/기기/cache와 다른 **새 short staging root**에 create-new claim. 기존 폴더/사용자 파일 탐색·복사·삭제 금지.
2. 오직 stage copy에서만 최소 QA용 `qaDebug` 등 buildType/applicationIdSuffix 설정과 필요한 경우 QA 전용 task-guard 최소 교정을 적용한다. Play/정식 release의 서명·실행 차단을 느슨하게 만들지 않고, 기존 devLocal·debug 계약도 보존한다. 별도 `com.justspeak.app.qa`가 산출물에 들어가고, JS export/Hermes가 실제 APK에 포함되게 한다. 원본 앱88과 Play signing policy/frozen runner의 보안 코드를 수정하지 않는다. QA 라벨/BuildConfig는 QA임을 명확히 하고 로그인/AI/결제의 성공을 거짓으로 꾸미지 않는다.
3. 정상 개발 toolchain을 사용할 수 있지만 **Play upload/DKSoft 키·실 사용자 Firebase JSON·DPAPI·운영 비밀을 Gradle args/env에 넣지 않는다**. QA APK는 오직 임시 생성 Android debug key로 서명하고 cert fingerprint만 기록한다. 요청할 단일 QA task/variant의 정적 설정과 기대 graph를 호출 전에 검토한다. 실제 taskGraph는 Gradle 내부에서만 확인할 수 있으므로, 금지된 release/internalPlayRelease·billing·prod/혼합 task가 발견되면 기존 guard가 fail-closed 중단하도록 유지하고 그 호출은 **1/1회로 계산**한다. 요청한 단일 QA task·경로·예상비용/용량 확인 후 **최대1회** 실행한다. Gradle retry/무제한 downloader/CLI 설치 금지.
4. 결과 APK의 실제 `applicationId`, `versionCode=88`, 버전 문자열, debug 서명, JS bundle/Hermes, arm64 native, QA 기능 플래그를 독립적으로 검사한다. 테스트 빌드를 Google Play에 업로드하거나 실 로그인·AI 과금·Billing 성공이라고 선언하지 않는다. QA Debug APK는 실제 결제/Play Integrity 테스트를 대체하지 않는다.
5. **이번 작업은 기기 설치/ADB·기존 앱 업데이트/삭제도 0회**. 기존 Flip5의 Play 서명 설치본·DB/녹음과 충돌 방지. `QA_APK_READY` 또는 정확한 `BLOCKED_<reason>`으로 결과, 출처/명령/시간·수신/저장량·해시/로그 비식별화를 `coordination/reports/RELEASE-004-QA-STANDALONE-05-RESULT.md`에 기록하고 REVIEW로 푸시 후 종료. 산출물은 삭제하지 않고 보존.

## 유지하는 금지

실 signed Play AAB·Play 업로드·Render/운영 서버·실결제/유료 AI·사용자 파일/키/녹음 접근 및 삭제·기존 APK 덮어쓰기 금지. 앱88/동결 signing runner·서버·원본 cache 불변. 기존 **SELECTION-04 graph 0/1**과 **signed AAB build+sign 0/1**은 모두 소진하지 않는다. TASK-026/028 및 Track B HOLD. AAB_READY=false / PRODUCTION_NO_GO.
