# RELEASE-004-QA-STANDALONE-05 — REVIEW

- 판정: **BLOCKED_QA_GUARD_INCLUDED_BUILD_SCOPE / APK 미생성**.
- QA Gradle invocation **1/1 사용**, 자동 재시도·다른 task·CI 실행 **0**. 실패 후 재실행하지 않았다.
- 구현: `1e1da7f2e68f07b7462030c11e7095816e620006`, 협업 브랜치 `codex/isolated-learning-transfer`.
- 기준 READY: `cc494fc23b6499862c78b52f336e2a9afef6fc44`; clean 상태에서 fetch/ff-only 동기화 후 수행.
- 작업 모델: 사용자 지정 GPT-6.1 Sol / High.
- **AAB_READY=false / PRODUCTION_NO_GO**, 기존 SELECTION-04 graph **0/1**, signed Play AAB **0/1** 미소진. TASK-026/028·Track B HOLD.

## 실제 실패 및 가장 작은 후속 수정

2026-11-07 11:29:29.002Z 시작, 11:30:48.812Z 종료. launcher 관측 79.065초, Gradle 자체 메시지 `BUILD FAILED in 1m 12s`, exit1. **추가한 QA init script가 Expo 포함 빌드에도 적용되는 범위 오류**다. 환경이나 앱 기능 문제로 돌리지 않는다.

비식별화한 실제 stderr:

```text
Initialization script '<QA_ROOT>\qa-control\qa-guard.init.gradle' line: 3
Project with path ':app' could not be found in project ':expo-gradle-plugin'.
```

`qa-guard.init.gradle`의 `gradle.taskGraph.whenReady`가 included build에서도 호출되는데, `gradle.rootProject.project(':app')`를 무조건 조회했다. QA 앱 graph의 `QA_STANDALONE_GRAPH_ACCEPTED`까지 도달하지 못했다. 실제 JS/Hermes 생성·Android native 빌드·APK 패키징/서명은 검증되지 않았다. 실패 후 후보를 몰래 변경하거나 재실행하지 않았으며 제출 코드에도 이 결함이 남아 있다.

최소 후속 작업은 **init guard를 정확한 새 staging의 canonical `android` 루트에 바인딩**하는 것이다. 일치하지 않는 included build의 callback에는 앱 조회를 하지 않고, 일치하는 주 앱 루트에 `:app`이 없으면 계속 fail-closed 해야 한다. Expo/RN included-build context와 잘못된 주 루트·혼합 release/signing 요청의 회귀 시험이 필요하다. `findProject(':app') == null`을 모든 context에서 무조건 성공 처리하는 방식은 피한다. 이 수정과 새 QA 빌드 1회는 **추가 승인 필요**이며 이번 작업에서 시행하지 않았다. 기존 소스·Play runner 변경은 필요하지 않다.

## 구현과 공개 입력

신규 helper 5개:

- `scripts/androidQaStandalone05/prepare.py`: frozen Git 공개 blob 추출, 설치된 공개 Node 의존성의 유한 metadata 계획/물리 복사, create-new claim, source/copy hash·identity 확인, QA 복사본만 패치.
- `scripts/androidQaStandalone05/qa-overlay.gradle`: `qaDebug`, `.qa` applicationIdSuffix, `.qa` versionNameSuffix, `My OPIc QA 88` 라벨, QA 표시, localFastDev=false. `debuggableVariants=['devLocal']`는 그대로여서 의도상 QA JS/Hermes bundle을 생성한다.
- `scripts/androidQaStandalone05/qa-guard.init.gradle`: 단일 QA 요청·JS task·신원·false 기능 플래그·비밀 환경변수 차단. **위 included-build 결함으로 실제 빌드 실패**.
- `scripts/androidQaStandalone05/run-once.ps1`: 새 임시 Debug key, 빈 child 환경, 일회용 Gradle marker, trusted Windows Job 기반 자손 수명, 시간/수신/저장 관측·중단과 로컬 영수증.
- `tests/androidQaStandalone05/test_prepare.py`: 공개 입력 제외·SQLite namespace·원본 guard 본문 보존·QA task 조건·단일 시도 계약의 정적 경계 시험. Gradle 포함 빌드 lifecycle은 검증하지 못했다.

새 short staging을 create-new로 만들었으며 로컬 위치는 실행 helper의 고정 `$qaRoot`/`ROOT`에서 확인한다. 이하 `<QA_ROOT>`로 표시한다. 기존 공간·기기 탐색/재사용 없음. frozen 공개 소스 **464파일**, 설치된 공개 의존성 **28,968파일 / 489,671,210bytes**, SQLite local Maven **25파일**을 물리 복사했다. 설치 lock의 **865항목 버전**이 frozen lock과 일치했다. Node package의 모든 archive SRI를 새로 독립 검증했다는 뜻은 아니다. 이번 승인의 정상 개발 의존성 신뢰를 적용했으며 release closure 인증으로 승격하지 않는다.

stage-only 변경은 다음 4개다. product 소스 및 signing policy/guard를 변경하지 않았다.

| 복사본 파일 | 최소 변경 |
|---|---|
| `android/app/build.gradle` | 마지막에 QA overlay 적용 |
| `android/app/local-fast-development.gradle` | 정확한 단일 QA 요청·공유 `preDevLocalBuild`·false 기능 플래그에만 좁은 예외; 기존 거부 본문 보존 |
| `android/build.gradle` | template JitPack 항목 제거, Google/Maven Central 유지 |
| `android/gradle/wrapper/gradle-wrapper.properties` | 기존 Gradle9.3.1 URL 유지, 검증된 distribution SHA256 추가 |

기존 검증 공개 Gradle ZIP **137,037,885bytes**를 읽기 전용 원본에서 물리 복사했다. SHA256 `b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06`. 기존 Gradle 캐시는 복사하거나 연결하지 않았다. 새 HOME/USERPROFILE/APPDATA/LOCALAPPDATA/GRADLE_USER_HOME/ANDROID_USER_HOME/TEMP/npm/Metro cache 사용. Node/JDK/CMake 외에 기존 사용자 설정·Git metadata·실 Firebase JSON·기존 Debug/Play 키·DPAPI·비밀번호·DB·녹음은 staging 입력에 넣지 않았다. Git public source 중 명시적 합성 tone fixture는 보존했다.

## 정상 개발 toolchain과 잔여 위험

공유 Windows 호스트이며 OS guest·파일 접근 차단·강제 egress allowlist·hard quota를 입증했다고 주장하지 않는다. Gradle/공개 플러그인은 사용자 권한으로 실행되며 악의적 코드의 호스트 파일/네트워크 접근 가능성이 남는다. 빈 child 환경과 별도 경로·Job Object는 OS 파일 샌드박스가 아니다.

- Node24.15.0, JDK21.0.11 runtime/JDK17.0.19 toolchain, Android SDK36/build-tools36.0.0/NDK27.1.12297006/CMake3.22.1의 설치된 표준 도구 사용. JDK/SDK 자동 설치는 false.
- 실행 전 Node/Java/CMake version probe 각각 exit0, 남은 자손0. CMake version probe 통과는 CMake configure/NDK 빌드 또는 과거 `0xC0000142` 전체 해결의 증거가 아니다.
- 설치 도구의 SHA256은 **로컬 관측 hash**다. 신규 독립 배포본 인증으로 표시하지 않는다: Node `3331e1ffe19874215472217c5e94f5a0c6d8e18c4ac7111d3937aa0ad5e9b4a5`, Java `5e0fab9f07952ceb6e71eb9fd33e1ed69959904ca00cf70869b7baf516a98016`, CMake `41d609bae2a65a9a8e2060bb222d6e031d33c0546054d354137eb490933cb8ac`.
- 허용 의도는 Gradle 공식 배포/Plugin Portal, Google Maven, Maven Central 및 공식 redirect의 공개 자료다. 설치 Node packages는 frozen lock 버전을 대조한 정상 개발 입력이다. 실제 per-request 네트워크 목적지나 각 수신 artifact의 독립 무결성을 완전 추적하지 못했으며 이를 검증 완료로 주장하지 않는다.
- Play/DKSoft/ORG_GRADLE_PROJECT 환경변수·NODE_OPTIONS/JAVA_TOOL_OPTIONS 등은 child 환경에 전달하지 않았다. 실제 계정 인증정보·Firebase 설정·기존 signing key는 의도적으로 읽지 않았다. 공유 호스트 접근 자체를 봉쇄했다는 보증은 없다.

## 실행 명령과 횟수

실행 helper는 `run-once.ps1`이고 Gradle 호출은 아래 한 번뿐이다. `<JDK17>,<JDK21>`은 설치된 표준 JDK 위치다. 모든 경로는 새 QA 공간 및 승인된 설치 도구로 정했다.

```text
gradlew.bat :app:assembleQaDebug --no-daemon --no-problems-report
  --no-configuration-cache --max-workers=2 --console=plain
  -Duser.home=<QA_ROOT>\home -Djava.io.tmpdir=<QA_ROOT>\temp
  -Porg.gradle.java.installations.auto-download=false
  -Porg.gradle.java.installations.auto-detect=false
  -Porg.gradle.java.installations.paths="<JDK17>,<JDK21>"
  -PreactNativeArchitectures=arm64-v8a -Pandroid.builder.sdkDownload=false
  -PveroryDebugKeystoreFile=<QA_ROOT>\qa-debug.keystore
  -I <QA_ROOT>\qa-control\qa-guard.init.gradle
```

동일 명령에 `veroryDevelopmentAccountAuth`, `veroryDevelopmentAccountCanary`, `veroryInternalPlayAccountCanary`, `veroryInternalPlayAccountBilling`, `veroryInternalPlayAccountAiVerification`, `veroryInternalPlayAccountVerificationClient`, `veroryLocalLearningTransferPreview`, `veroryInternalPlayTransferWorkspace`, `veroryLocalLearningMetadataPreview`, `veroryInternalPlayUnsignedPreview`를 **각각 `-P...=false`**로 명시했다.

Gradle `--version`/help/dry-run/graph 별도 실행0. 새 테스트 전용 Android Debug key 생성1, 운영 키 사용0. 기존 APK 덮어쓰기·기기/ADB/설치/실행0, 실제 APK 서명 산출물0, AAB 빌드/서명0, CI0, Play/Render/운영 DB/실결제/유료 AI0. 추가 유료 자원 활성화0.

## 관측·용량과 보존

| 항목 | 실제 관측 |
|---|---|
| 사전 추정 | 신규 저장7GiB, 수신 상한 추정1.8GiB; TASK-018 실제 root5,600,970,079bytes와 기존 Gradle ZIP 재사용을 근거로 한 추정, 보장 아님 |
| 빌드 직전 root | 633,248,725bytes |
| wall time | 79.065초, 제한30분 내 |
| 수신 | **호스트 전체 IP interface delta 507,288,649bytes**; Gradle 전용 실제 다운로드 양은 미확정. 다른 프로세스·다중 interface 중복을 포함할 수 있는 보수적 관측치, 강제 한도 아님 |
| 관측 최고 저장 | 990,824,179bytes, 목표10GiB 미만; 7회 metadata/수신 샘플 |
| 종료 후 root | **32,781파일 / 990,827,346bytes**, reparse/link0 |
| C: 여유 | 준비 전50,478,268,416 → 종료 감사49,253,965,824bytes. 차이1,224,302,592bytes는 볼륨 전체 변화이며 staging 논리 bytes나 다운로드 양과 동일시하지 않음 |
| 정리/비용 | 삭제0·복구0·추가 유료 자원0. 실패 공간 전체 보존 |
| 프로세스 | Job helper 정상 반환 exit1, **ActiveProcessesAfterStop=0**. timeout/출력상한/관측 실패로 중단한 것은 아님 |

실행 로그·영수증·새 QA key는 `<QA_ROOT>`에 로컬 보존한다. canonical `artifacts/qa-standalone-05/`에는 유한 복사 계획·manifest·patch hash·종료 감사가 보존된다. raw log/절대 사용자 경로/키 본문은 Git에 싣지 않는다. 테스트 bytecode2개도 삭제하지 않고 `.git/info/exclude`에 정확한 신규 경로만 추가했다.

- stdout SHA256 `4e0b323d03d24b1b1030ddcf0e83d3397af0c5e12549b012bc3aeea70c0b84b0`
- stderr SHA256 `692e1035e997aad20b22b6aff5a80986ccae8fc72b69294a203b7fedf83e3eda`

QA key·raw log·receipt·manifest·실패 증거는 C등급으로 보호한다. 새 staging/cache도 실패 공간 보존 조건으로 이번 자동 정리 대상에서 제외한다. 향후 별도 검토·승인 없이 전체 삭제하지 않는다. 이전 공간/캐시 전수 재측정·재해시·삭제는 하지 않았다.

## 검증과 미완료

- `python -m unittest discover -s tests/androidQaStandalone05 -v`: **5 PASS**. 정적 source/filter/patch/one-shot 경계 시험이며 Gradle lifecycle 시험이 아니다. **included-build 범위 오류를 놓쳤다.**
- PowerShell AST parse: 오류0.
- `npm run workspace:check`: PASS, canonical/1.1.9/88/v82 계보 일치.
- stage의 공개464파일 hash를 전후 대조: 원본 blob 또는 명시된4개 QA patch hash와 모두 일치. Play/DKSoft signing guard byte-identical. source allowlist의 비밀 key/token 패턴0, 실제 Firebase config/기존 key/Git metadata 제외.
- frozen 앱88 **`0e632c59d775e072936044d5dce247ae74fb8cc2`**, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` ref 불변 확인. 보호 파일 본문을 확인하려고 읽지 않았다.
- APK output directory 없음. 실제 package/version/certificate/apksigner/JS-Hermes/ARM64/생성 BuildConfig 검사 **NOT_RUN_NO_APK**. 기대값(`com.justspeak.app.qa`, `1.1.9.qa`,88)을 실제 산출물 검증값으로 기록하지 않는다.
- 로그인/AI/결제·실기기 QA·Play AAB·실 release graph는 미완료 그대로다. 기존 앱/runner/서버 원본 및 기존 캐시를 수정 대상으로 삼지 않았다. 공유 host의 모든 비의도 접근이 불가능했다고 주장하지 않는다.

REVIEW 제출 후 중단한다. Codex 최종 PASS 판정 및 다음 TASK 발행 없음.
