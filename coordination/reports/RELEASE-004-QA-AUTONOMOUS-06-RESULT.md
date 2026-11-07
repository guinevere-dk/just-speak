# RELEASE-004-QA-AUTONOMOUS-06 — REVIEW

**BLOCKED_NETWORK_OBSERVATION_BUDGET / QA_APK_READY=false.** QA guard의 included-build 적용 오류를 수정하고 실제 Groovy callback 24개 시험을 통과했다. 신규 QA Gradle은 **1/3회** 실행했으며 호스트 전체 수신 관측치가 누적2GiB 목표를 넘어 안전 중단했다. 남은2회는 사용하지 않았다. APK 미생성, 다음 TASK 발행 없음.

- READY/ff-only 기준: `99bc9444910bce78bf823a179678e87e15f0bc1e`.
- 구현 커밋: **`e99e97be3ff73793b8451b5ad5c01982901228ab`**, `codex/isolated-learning-transfer`.
- 실행 모델 GPT-6 Astra, 사용자 지정 XHigh. 별도 추론 수준 실행 식별자는 노출되지 않았으며 하위 모델/하위 에이전트를 사용하지 않았다.
- 구조화 검증: [VALIDATION](RELEASE-004-QA-AUTONOMOUS-06-VALIDATION.json).
- 기존 QA05 **1/1** 기록은 그대로다. SELECTION-04 release graph **0/1**, signed Play AAB **0/1** 미소진. **AAB_READY=false / PRODUCTION_NO_GO**, TASK-026/028·Track B HOLD.

## 기술적 진전과 남은 차단

이전 `qa-guard.init.gradle`은 포함 빌드에서 무조건 `:app`을 조회했다. 신규 QA06 guard는 runner가 명시한 `verory.qa.androidRoot`의 **canonical identity를 먼저 검사**한다. 정확한 주 Android root에는 `:app` 누락을 거부하고, 새 staging의 공개 `node_modules` 아래 Expo/RN 포함 빌드에만 앱 조회 없이 반환한다. 다른 루트는 거부한다. Play 정책/guard를 전역으로 비활성화하지 않았다.

주 앱에는 단일 `:app:assembleQaDebug`, 내장 JS 생성 task, 별도 `.qa` 앱 ID,88/1.1.9, false 기능 플래그, 새 QA key의 정확한 canonical 경로를 요구한다. release/internalPlayRelease·billing/prod·Play/DKSoft 서명 검증 task·실 Firebase 경로·비밀 환경변수를 거부한다. runner는 `QA06_MAIN_GRAPH_ACCEPTED` marker 없이는 성공을 반환하지 않는다.

실제 실행의 보존 daemon 로그는 Expo plugin Kotlin 소스 경고, `ExpoRootProject`의 SDK/NDK/Kotlin 설정, Expo module 등록 및 devLocal 리소스 설정까지 기록했다. **과거 included-build `:app` 조회 오류는 해당 로그에 없다.** 그러나 주 앱 graph marker는 관측되지 않았고 빌드가 강제 중단됐으므로 전체 Gradle graph/lifecycle 성공이나 APK 준비 완료로 승격하지 않는다.

최우선 잔여 차단은 **새 공개 수신량의 보수적 관측 예산 소진**이다. 첫 시도의 실제 Gradle 전용 다운로드 bytes는 미확정이며, 호스트 전체 수치에는 다른 프로그램·다중 인터페이스 집계가 포함될 수 있다. 중단 뒤 이를 임의로 낮춰 계산하거나 계측 기준을 바꾸어 재시도하지 않았다.

가장 작은 후속 조건은 **현재 QA06 공간/캐시를 보존·검토하여 이어 쓰는 제한적 후속 QA 빌드와 추가 수신 예산을 한 번 승인**하는 것이다. 재개 전에 per-process 계측 또는 검증 가능한 인터페이스 집계 방법을 검토해 보수적 수치의 오차를 줄일 수 있다. 이미 넘은 관측치를 취소하거나 남은2회를 현재 승인 안에서 자동 실행하지 않는다. 신규 CI/OS 설치나 앱/Play runner 변경은 필요조건으로 제안하지 않는다.

## 구현·시험

신규 `scripts/androidQaAutonomous06/`의 `prepare.py`, `qa-overlay.gradle`, `qa-guard.init.gradle`, `run-attempt.ps1`, `guard-fixture.groovy`, `test_guard.py`, `verify_apk.py` 총7파일을 구현했다. QA05 코드·실패 공간·키·증거는 수정/재사용하지 않았다. runner는 attempt별 create-new marker/receipt/log를 구분하고, 이전 receipt 없는 순서 건너뛰기·같은 attempt 재실행·4번째 호출·성공 후 재시도·예산/종료 불확실 후 재시도를 차단한다. 누적60분/호출당30분 및 누적 수신2GiB·새 root10GiB 관측 기준이다.

| 검증 | 결과와 한계 |
|---|---|
| 실제 Groovy callback 시험 | **24 PASS**(기본23+합성 비밀 env1). 실제 init-script closure를 GroovyShell에서 실행하고 Gradle model doubles로 callback을 호출. 문자열 검색만의 시험이 아님 |
| 반례 | Expo/RN 포함 빌드의 앱 조회 금지, canonical alias, 잘못된 root, 주 앱 누락, release/internalPlayRelease/서명/billing/prod/devLocal 혼입, JS task 누락, 잘못된 ID/버전/키, true 기능 플래그, Firebase 경로, 합성 secret env, root 바인딩 누락 |
| 시험 한계 | Gradle 전체 실행을 재현한 시험은 아님. 실제 plugin lifecycle 차이는 승인된 QA build1회로 관측, 주 graph 완결 미입증 |
| 시험 도구 | 기존 검증 Gradle ZIP에서 Groovy core JAR만 새 fixture에 추출, Java로 실행. Gradle 호출0·다운로드0. JAR SHA256 `16b1259f5404bc43bf066556e043769b1f7570b2ca23fdaf169f12499677e936` |
| 정적 검사 | PowerShell AST 오류0, Python AST PASS, `git diff --check` PASS |
| workspace | `npm run workspace:check` PASS, canonical/1.1.9/88/v82 계보 일치 |
| 정상 설치 도구 | Node24.15.0/JDK21.0.11/CMake3.22.1 version probe 각각 exit0·자손0. JDK17.0.19 명시. 실제 native 컴파일/CMake build 성공을 뜻하지 않음 |
| APK 독립 검증기 | aapt/package/version/label/debuggable, apksigner와 **신규 QA key의 공개 cert** 대조, HBC magic/ARM64/키 미포함·생성 BuildConfig 검사 구현. **APK 없음으로 실행 안 함** |

## 공개 입력·보호·잔여 위험

새 short root `C:/b/q06-99bc944`를 create-new로 생성했다(이하 `<QA_ROOT>`). source는 frozen Git blob만 사용했다. 공개 소스 **464파일**, 정상 설치 공개 Node **28,968파일/489,671,210bytes**, SQLite Maven **25파일**, 설치 lock **865항목 버전 일치**. 이는 archive별 signed-release closure 인증이 아니다.

공개 Gradle9.3.1 ZIP137,037,885bytes는 이전 검증 원본 archive를 읽어 새 root에 물리 복사했다. SHA256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`. QA05 실패 cache를 가져오지 않았다. JDK/Node/SDK는 승인된 표준 설치 도구다. SDK36/build-tools36.0.0/NDK27.1.12297006, JDK/SDK 자동 다운로드false. 사전 추정은 새 저장7GiB/수신1.8GiB였으나 **호스트 수신 관측치는 이를 초과했다**.

staging에서만 app build에 QA overlay 적용, shared `preDevLocalBuild`의 좁은 QA 예외, template JitPack 제거, Gradle ZIP checksum 추가를 수행했다. 별도 `com.justspeak.app.qa`, `1.1.9.qa`,88, QA 라벨/flag, JS bundle 대상 설정을 의도했다. 패치 전후 SHA는 VALIDATION에 있다. 공개464파일을 종료 후에도 frozen blob 또는 명시4개 patch hash와 대조했다. Play/DKSoft signing guard·policy 본문은 그대로다.

- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, frozen runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 불변.
- 별도 HOME/USERPROFILE/APPDATA/LOCALAPPDATA/GRADLE_USER_HOME/ANDROID_USER_HOME/TEMP/npm/Metro cache, 빈 child 환경 allowlist. 실 Firebase JSON·P12·기존 Debug/Play/DKSoft 키·DPAPI·비밀번호·사용자 DB/녹음·Git metadata를 staging 입력이나 args/env에 넣지 않았다.
- 새 임시 QA key1개만 생성. 기존 QA05 key는 **파일 metadata만** 확인하고 본문을 읽지 않았다. 이전 claim/prepared/preflight/attempt/receipt/stdout/stderr7파일 hash 및 키 metadata 전후 일치.
- 공식 Gradle/Plugin Portal·Google Maven/Maven Central 설정을 사용한다. 모든 외부 요청을 packet 단위로 기록하거나 OS 차단으로 강제했다고 주장하지 않는다. 공유 Windows에서 플러그인의 사용자 권한 파일·네트워크 접근 잔여 위험은 승인 범위 그대로다.
- 기존 APK·기기/ADB·Flip5·AVD 접근0, 실제 APK/AAB 서명 산출물0, Play/Render/운영 DB·실결제·유료 AI·CI0, 유료 자원 활성화0, 삭제0.

## 실제 호출·관측·증거

실행은 `run-attempt.ps1 -Attempt 1` 한 번이다. `help/--version/tasks/dry-run` 등 별도 Gradle 호출0. 아래 명령에 기존10개 auth/canary/billing/AI/verification/transfer/metadata/unsigned feature property를 각각 `false`로 명시했다(정확한 전체 args는 구현 및 로컬 attempt receipt 참조).

```text
gradlew.bat :app:assembleQaDebug --no-daemon --no-problems-report
  --no-configuration-cache --max-workers=2 --console=plain
  -Duser.home=<QA_ROOT>\home -Djava.io.tmpdir=<QA_ROOT>\temp
  -Porg.gradle.java.installations.auto-download=false
  -Porg.gradle.java.installations.auto-detect=false
  -Porg.gradle.java.installations.paths="<JDK17>,<JDK21>"
  -PreactNativeArchitectures=arm64-v8a -Pandroid.builder.sdkDownload=false
  -PveroryDebugKeystoreFile=<QA_ROOT>\qa-debug.keystore
  -Dverory.qa.androidRoot=<QA_ROOT>\android
  -I <QA_ROOT>\qa-control\qa-guard.init.gradle
```

| 항목 | 실제 결과 |
|---|---|
| 시각/시간 | 2026-11-07 12:12:00.195Z → 12:16:00.750Z, **239.941초 stopwatch**(marker 시각 차이240.555초, KST21:12→21:16), 기록된 누적 동일 |
| 최초 중단 원인 | **NETWORK_RECEIVE_GOAL**, Job cancellation `PLAY_ISOLATED_CHILD_CANCELLED` |
| exit | Gradle 정상 반환 exitCode **null/미확보**, launcher exit1. Gradle 자체 오류 exit1로 혼동하지 않음 |
| 수신 관측 | **2,269,203,209bytes** 호스트 전체 IP interface delta, Gradle 전용 수신 bytes UNKNOWN |
| 관측 overshoot | 목표2,147,483,648bytes보다 **121,719,561bytes** 초과. 약10초 대기+metadata 측정 사이 도달했으며 즉시 cancellation. hard quota 아님 |
| 저장 관측/최종 | 최고1,650,051,016bytes. 최종 root **40,171파일/1,650,062,034bytes**, reparse0 |
| 별도 로컬 증거 | 종료 감사 JSON 생성 직전 canonical 증거7파일/22,398,667bytes(새 Groovy fixture 포함). root와 합계 약1.56GiB, 10GiB 목표 이내 |
| 볼륨 여유 | 준비 전48,981,803,008 → 종료47,161,159,680bytes. 볼륨 전체 변화1,820,643,328bytes는 다운로드나 root 논리 bytes와 동일하지 않음 |
| 계측/종료 | 20샘플, Job 종료 후 **ActiveProcessesAfterStop=0**, 새 실행0 |
| APK/marker | APK 없음, main acceptance marker NOT_OBSERVED. `QA_APK_READY=false` |

취소 경로에서 기존 Job helper가 캡처 stdout/stderr 버퍼를 결과로 반환하지 않아 해당 두 stream 파일/hash는 **미확보(null)**다. 이를 완전한 raw console 증거라고 주장하지 않는다. 새 Gradle daemon raw log31,517bytes는 보존했으며 SHA256 **`7b5a58fa5d5f497ea39378017e0d505684c15edb17234e2abe59b4e5e758dff5`**다. 민감한 사용자 경로/원시 로그/QA key 본문은 Git에 올리지 않았다. daemon log에서도 주 graph marker는 없었다.

`<QA_ROOT>`의 새 key/cache/로그/영수증/부분 결과와 canonical `artifacts/qa-autonomous-06/`의 공개 복사 계획·manifest·fixture·종료 감사는 보존한다. 실패 공간 및 key/로그/해시/공식 보고는 C등급 보존 조건이며 자동 삭제 대상이 아니다. 과거 공간 전체 스캔·해시·삭제는 하지 않았다.

실제 package/version/cert/JS-Hermes/ARM64 및 로그인/AI/Billing/Play Integrity·실기기 동작은 **NOT_VERIFIED_NO_APK**다. REVIEW로 제출 후 중단하며 Codex 최종 PASS나 다음 TASK를 발행하지 않는다.
