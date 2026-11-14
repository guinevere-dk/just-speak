# RELEASE-004-LAUNCH-RECOVERY-03 — 성공 빌드 대조 및 재실행 REVIEW

**REVIEW / BLOCKED_FREE_SPACE — 실제 v88 AAB 미확보. `AAB_READY=false / PRODUCTION_NO_GO` 유지.**

사용자 지시 “비공개 테스트때 정상 빌드해서 올렸던 때부터 하나씩 변경점을 검증하면서 원인을 찾아라. 빌드를 성공시켜라.”에 따라 성공했던 Alpha87과 동결 앱88·현재 실행기를 대조했다. [새 직접 승인 기록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-AUTHORIZATION.json)에 결속한다. 이전 결과·실패 증거·승인 사용 이력은 보존한다.

## 1. 실제 성공 기준

Alpha87 소스는 `5a22872d21263f33bdcb90e1b5164101fa03e68b`다. [출시 기록](../../docs/releases/1.1.8-87.json)의 AAB는 **26,418,191bytes**, SHA256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`, package `com.justspeak.app`, 버전 **1.1.8(87)**이다.

이번 대조에서도 보존된 실제 Alpha87 AAB의 SHA256을 다시 계산해 위 해시와 일치함을 확인했다. 근거는 로컬 `artifacts/launch-recovery03-build-session04-20261114/baseline-comparison.json`의 `actualAab` 및 검사 결과다. 서명키·암호·Firebase 파일을 재검증한 것이 아니다.

기존 로컬 `artifacts/notes-header-release-20261026/build-verification.json`과 `verify-build.py`는 동결469파일·실제 번들 소스246개·ARM64·동일 서명/권한·아이콘25개를 대조한 기록이다. `.local-beta/verification-client-20261017/signed/identity.json`에도 소스 SHA와 버전87 및 아래 다섯 기능 flag가 남아 있다. 공개 빌드 메타데이터만 확인했으며 실제 키·암호·Firebase 본문을 읽지 않았다.

같은 위치의 보존된 `gradle-redacted.log`는 **BUILD SUCCESSFUL in 1m 51s**, **282 tasks: 33 executed / 249 up-to-date**를 기록한다. RN·Expo Gradle 플러그인 컴파일도 대부분 기존 결과를 재사용했다. 실제 `CMakeRelWithDebInfo[arm64-v8a]` 작업이 포함된다. 성공 당시 기록의 Play 제공 상태와 현재 Play 상태를 혼동하지 않으며 이번에 Play를 조회·변경하지 않았다.

| 도구 | Alpha87 실제 증거 |
|---|---|
| Gradle | 9.3.1 — 동결 wrapper와 실제 로그의 Gradle 문서 버전 |
| Build Tools / SDK | 36.0.0 / compile·target36, min24 — 실제 로그 |
| NDK | 27.1.12297006 — 실제 로그 |
| Kotlin / KSP | 2.1.20 / 2.1.20-2.0.1 — 실제 로그 |
| Java/JDK / Node / CMake 정확한 버전 | **UNKNOWN** — 확인한 Alpha87 보존 기록에 버전 증거 없음. 다른 TASK의 버전을 소급 적용하지 않음 |

## 2. 소스 변경을 하나씩 대조한 결과

`5a22872… → 0e632c59d775e072936044d5dce247ae74fb8cc2`의 실제 Git diff는 다음 제품 **6파일(+26/-18줄)**과 테스트2파일이다.

| 파일 | 차이 | 빌드 도구·의존성 변경 |
|---|---|---|
| `android/app/build.gradle` | versionCode87→88, versionName1.1.8→1.1.9 | 없음 |
| `app.json` | 같은 버전 변경 | 없음 |
| `src/config/appVersion.ts` | 같은 버전 상수 변경 | 없음 |
| `src/config/accountDeletion.ts` | 구매·잔여 횟수·환불·과거 구독 고지 | 없음 |
| `src/config/aiDataDisclosure.ts` | 거래·미성년 구매 고지 및 고지 버전4→5 | 없음 |
| `src/config/privacyPolicy.ts` | 개인정보 개정·상품·구매·삭제 고지 | 없음 |

테스트는 `tests/security/aiDataDisclosure.test.ts`, `tests/security/release88Disclosure.test.ts`다. `package.json/lock`, Gradle wrapper/settings/properties, 네이티브 소스, 기존 Play 빌드 실행기, 앱 진입점, assets는 직접 Git 비교에서 동일했다. Metro/Babel 경로는 양쪽 파일 존재를 별도로 입증하지 않았으므로 동일 파일 검증에 포함하지 않는다. 기존 [앱88 검증](RELEASE-002-APP-VALIDATION.md)과도 일치한다. **현재 실패를 앱 기능 변경 탓으로 판단할 증거는 없다.**

## 3. 성공 당시와 현재 실행 방식의 차이

| 항목 | 성공 Alpha87 | 현재 공개 입력 빌드 |
|---|---|---|
| OS·작업 공간 | 기존 Windows 작업 공간·짧은 native staging | 새 Linux VM·격리 컨테이너·새 공개 사본 |
| 요청 task | `:app:bundleInternalPlayRelease` | `:app:bundleRelease` |
| 기능 | internalPlayCanary·transferWorkspace·accountVerificationClient·accountAiVerification·accountBilling=true | 기능 flag10개=false |
| 보호 입력 | 기존 Firebase 클라이언트 입력·Play 서명 경로 | Firebase·서명 입력 없음 |
| 캐시 | 기존 사용자 Gradle 캐시, `--offline` | 새 캐시·공식 공개 입력 관측/검증 |
| 재사용 | 249개 작업 UP-TO-DATE | 엄격 단계 전 관측 출력 격리, 컴파일 캐시 재사용 금지 |
| 입력 보호 | 기존 사용자 쓰기 권한 | root 소유 입력·정확한 출력 폴더·실행 전 권한 검사 |

Alpha87 동결 `scripts/buildAndroidPlayBundle.ps1`에서 복원되는 요청은 `gradlew.bat -p <공개 앱>/android :app:bundleInternalPlayRelease --offline --no-daemon --no-configuration-cache --console=plain`와 위 기능 flag·versionCode87이다. `EXPO_NO_DOTENV/EXPO_OFFLINE/EXPO_NO_TELEMETRY=1`, 기존 사용자 Gradle home을 사용했다. ARM64와 짧은 native staging은 실제 산출물 및 `release-plan.json`이 뒷받침한다. 원래 셸 호출문 전체가 보존됐다고 주장하지 않으며 보호 입력 경로·값은 공개하지 않는다.

현재 경로는 의도적으로 다른 **비서명·기능 비활성 default Release 후보**다. 같은 소스 버전이라는 이유로 Alpha87의 기능·서명·variant와 동등하다고 판정하지 않는다.

## 4. 이번에 확인해 고친 실행 환경 결함

이전 run5는 빈 `/work/home`을0555로 보호하고 `HOME`과 Java `user.home`을 그곳에 지정했지만 `ANDROID_USER_HOME`을 제공하지 않았다. Android 도구의 환경설정 폴더 생성과 충돌한다.

성공했던 [QA06 REWORK](RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)의 [실행기](../../scripts/androidQaAutonomous06/run-attempt.ps1)는 전용 `ANDROID_USER_HOME`을 지정했다. 보존된 공식 공개 JAR의 ZIP/class 메타데이터도 읽기 전용으로 확인했다. 다음 SHA는 기존 [엄격 검증 정책](RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml)과 일치한다.

- `com.android.tools:common:31.12.0` SHA256 `d14a75ad43d0bb92e0e704943854c5d735337175597ae0b4ad8e0054505d4ca6`: Android 위치 선택은 명시 환경값이 없으면 `user.home/HOME`의 `.android`로 돌아가며, preferences 조회에서 폴더를 생성한다.
- `com.android.tools.build:gradle:8.12.0` SHA256 `ac19aabdfb6736ed49697e107ba0d824c6f5078e203f2bce911e8a6bba6d91cb`: Android 위치 서비스가 폴더 생성기를 등록한다.

이는 **현재 실행기의 확인된 호환성 결함**이다. 그러나 run5의 실제 예외 본문은 이전 로그 요약기에서 누락됐으므로 **run5 실패 원인을 이 결함으로 소급 확정하지 않는다.** 다른 실패가 있을 가능성은 실제 재실행으로 판단한다.

최소 수정은 새 작업 안에만 `/work/android-user-home`을 만들고 정확한 `ANDROID_USER_HOME`에 연결하는 것이다. Gradle 호출 전에 실제 실행 UID로 전용 폴더의 쓰기·읽기와 기존 HOME의 읽기 전용·빈 상태를 함께 검사한다. 기존 HOME·SDK·캐시·원본 입력 보호를 완화하지 않는다. Java나 Gradle을 실행해 위 class 분석을 수행한 것은 아니다.

기존 보완인 정확한 프로젝트 출력 범위·`.kotlin` 격리·공식 검증된 원시 Maven 파일 이동·복수 실패 원인 우선 요약·PEM 본문 비식별화도 유지한다. 새 기능이나 의존성 버전 변경은 없다.

## 5. 실제 실행 결과와 확정한 중단 원인

[CI run6](https://github.com/guinevere-dk/just-speak/actions/runs/43582539577), 구현 `e4f6b67a1c28ba47fa6c71261bce0d782f26f29e`, workflow 등록 `57a64b05c636222a940d8fb73232d7f834c55174`. 기존 default 브랜치의 진단 workflow 한 파일만 정상 fast-forward 갱신했다. 자동 trigger와 다른 파일 변경은 없다.

- dispatch **1회**, npm **1회·18.090초·exit0**, Gradle **1/2회·217.498초**. **09:54:11.992318~09:57:49.490404 UTC**에 관측 빌드를 실행했다. 엄격 빌드0·실제 graph 증거0·확보/검증 AAB0, 각 종료 후 자손0.
- 실제 중단은 **`ISOLATION_FREE_SPACE`**다. Gradle의 정상 종료 코드가 아니라 외부 제어기가 공간 보호 조건에 따라 종료했으므로 `exitCode=null`이다. Gradle 컴파일 오류나 OOM이라고 바꾸어 보고하지 않는다. `ISOLATED_EXECUTION_BOUNDARY_FAILURE`/`FREE_SPACE_LIMIT`는 같은 중단의 상위 표기다.
- 실제 컨테이너/호스트·비밀 환경 배제·네트워크 부정 검사, JDK17/21 TLS, 프로젝트 폴더와 Android preferences 검사는 모두 통과했다. 원래 HOME은 빈 읽기 전용으로 유지했고 전용 설정 폴더에만 쓰기가 가능했다.
- CMake **3.22.1-g37088a8**, Ninja **1.10.2**, Clang **18.0.2**, AAPT2 **2.20-13193326**, Hermes compiler **1.0.0**의 실제 실행과 종료0을 확인했다. 각 실행 파일·명령·출력 SHA를 [원본 영수증](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/execution-receipt.json)에 남겼다. 이는 Linux 도구 로더 검증이며 Windows `0xC0000142` 수리 또는 Android native 전체 컴파일 성공을 뜻하지 않는다.
- 실제 명령 전체는 [run-accounting.json](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/run-accounting.json)의 `gradleCommand`에 보존했다. 고정 Gradle9.3.1 `:app:bundleRelease`, ARM64, 기능10개OFF, `--write-verification-metadata sha256` 관측 호출이며 생성 metadata를 신뢰 정책으로 자동 채택하지 않는다.

**현재 빌드를 직접 막은 단일 원인은 새 실행 환경의 디스크 용량 설계 부족이다.** 시작 여유는 **14,570,221,568bytes(13.57GiB)**였다. 실행 중 남겨야 할 **8,724,152,320bytes(8GiB+128MiB)**를 빼면 약 **5.45GiB**만 추가 사용 가능했다. 실제 작업 저장 관측 최고는 **5,879,315,564bytes**였고 공간 보호선에서 중단했다. `/mnt`와 `/tmp`는 같은 장치66305이므로 경로명만 바꾸는 방법은 해결책이 아니다.

전체 허용 작업10GiB와 잔여 공간 보호선을 동시에 수용하려면 빈 작업 시작 시 최소 **19,461,570,560bytes(18.125GiB)**, 운영 여유를 포함해 **20GiB 이상**이 필요하다. 기존12GiB 진입 검사만 통과한 VM에서 실행을 시작한 판단이 부족했다. [GitHub 공식 runner 사양](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)의 기본 저장 용량 표시는 작업에 충분한 실제 여유를 보증하지 않는다. 현재 코드의 실제 측정을 기준으로 판단한다.

## 6. 검증·증거와 계측 한계

실행 준비 중 전체 회귀 **227 PASS /0 FAIL/0 제외,13.550초**를 도구 출력에서 확인한 뒤, native 출력 해시 호환 보완에 대해 isolation **78 PASS**를 재확인했다. 별도 raw 시험 로그는 생성하지 않았으며 이를 존재하는 증거처럼 링크하지 않는다. `npm run workspace:check`와 diff 검사도 통과했다. 사후 용량 진입 검사·실패 영수증 보완의 정확한 최종 결과는 아래 제출 검증 기록과 결속한다.

- [기준 대조](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/baseline-comparison.json), [실행 원본](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/execution-receipt.json), [입력 검사 원본](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/source-integrity.json), [회계](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/run-accounting.json), [청구 관측](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/billing-observation.json).
- 결과 artifact **24,190bytes**, SHA256 `383fc675f1d3a2d5a6e5750ed62bfb8296919ce78d29c92293fef6098e07f13f`를 다운로드 후 직접 대조했다. ZIP 안에는 영수증과 입력 검사 JSON 두 개만 있다. 공간 종료 후 소스 쪽 AAB 파일 존재 검사가 완료되지 않아, 확보·검증한 AAB0과 후보 파일이 전혀 생성되지 않았다는 주장은 구분한다.
- npm 공개 tarball **876개 SHA512 SRI** 적용·설치 성공. npm 직후 소스389파일 불변은 확인했다. 그러나 공간 종료 예외 때문에 **Gradle 후 source/npm 전체 해시 재검사는 실행되지 않았다**. 입력 쓰기 보호 검사가 통과했다는 사실을 최종 해시 PASS로 바꾸지 않는다.
- 관측 이후 공식 Maven 전체 대조와 엄격 재빌드는 **NOT_REACHED**다. 기존821pin/대안3 정책과 앱88·runner·서버 Git refs는 불변이다. 실제 그래프/정식 AAB 검증 통과 주장은 없다.
- 원본 Gradle 로그13,040bytes의 SHA256은 `9bca8a7c21e811e239f9d3267b2fb81afe019bb4f774f876f55e3a7fec451ea5`다. 원문은 공개하지 않았다. 요약의 실패 블록0은 제어기 종료 이전 수집 로그에 해당 패턴이 없었다는 뜻이지 앱 빌드 성공이 아니다.
- 로컬 사전 차감 **594,144,162bytes**에는512MiB 후속 수신 예비가 포함된다. 준비 VM 누적 차감 **697,694,526bytes**, 실행 직전 보존된 누적 차감 **3,187,468,798bytes**. 공간 예외 때 마지막 계측 저장이 누락되어 **최종 RX와 정확한 실패 시 여유 bytes는 UNKNOWN**이다. 마지막 수치를 전체 다운로드량으로 보고하지 않는다. 로컬 종료 관측은 **1,050,968,998bytes**로 사전 차감/예비보다 **456,824,836bytes** 많았다(다른 프로세스 트래픽 포함). 이를 보정한 확인 가능 하한은 **3,644,293,634bytes**이며 최종 총량이 아니다. **전체8GiB 준수도 입증 완료로 표시하지 않는다.** [로컬 최종 관측](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/local-final-resource-observation.json).
- 저장 최고는 표본 관측치이며 **절대 peak/kernel quota/전체 누적 상한 입증은 미완료**다. 기존 세 세션 Gradle각1회·미입증 peak는 별도로 보존한다. 새 VM에서 남은1회와 회계를 초기화하지 않는다.
- CI 총 소요 **363초**. 포함 compute 표시는 **$0.44→$0.49/$12**, 추가 청구 **$0**, Actions 예산$0·Usage blocked 유지. 화면의 저장량0GB/0.5GB는 반올림 표시다. timing API billable0은 사용량이 없다는 증거로 쓰지 않았다.

## 7. 사후 최소 수정 및 다음 실행 한 묶음

이번에 확인한 공간 부족을 다시 빌드 중에 발견하지 않도록, **현재 작업이 아직 사용할 수 있는 저장 예산과 잔여 공간 보호선을 합산해 다운로드 전·Gradle 시작 전에 검사**하는 후보를 구현·검증했다. 보호선·작업 한도는 낮추지 않는다. 실패 순간의 자원 표본과 자손 종료 후 source/npm 검사 결과도 영수증에 남기도록 수정했다. 현재 run6에 없던 계측을 소급해 채우지 않는다.

사후 구현 커밋 **`dc31f3936f69444d875f9dc6c764799cc6412dca`**, 전체 **238 PASS /0 FAIL/0 제외,13.356초**. 최초 전체 실행의 합성 hardlink 시험1개는 Windows 권한 거부(WinError5)로 오류였고, 같은 코드·시험을 승인된 파일 권한으로 다시 실행해 모두 통과했다. workspace/diff 검사 통과. [검증 기록](RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-EVIDENCE/validation.json). 이 후보로 실제 추가 Gradle/CI를 실행하지 않았다.

**최소 다음 선택지는 ‘새 일회용 Linux VM의 공간 준비 + 같은 VM에서 비서명 관측/엄격 빌드’ 한 묶음이다.** 새 VM에서 사용하지 않을 공개 사전설치 Android SDK 등 정확한 경로·실제 용량을 먼저 조사하고, 그 VM의 불필요한 사전설치 도구에 한정한 정리 승인을 별도로 명시한다. Node22/JDK17·21/Docker/Python/공개 CA와 사용자 PC·자료·기존 cache·Git·증거는 보존한다. 새 VM 실제 여유 **20GiB 이상**을 확인한 경우에만 공개 의존성 준비와 같은 VM의 최대2회 비서명 빌드를 진행한다. 조건 미충족이면 다운로드 전에 중단하며 유료 runner나 보호선 완화로 우회하지 않는다. 이 문서는 정리나 새로운 실행 승인 자체가 아니다.

현재 세션은 09:32~10:32 UTC의 새 유한 범위였고 실행은09:57에 종료했다. 남은 호출1회는 미사용이다. 종료된 VM의 완전하지 않은 회계를 정상 이월로 바꾸거나 기존 관측 데이터를 없이 엄격 재빌드가 가능하다고 주장하지 않는다.

## 8. 보호·출시 판정

동결 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, 원본 runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`를 보존했다. 실제 키/암호/DPAPI/Firebase 보호 입력·사용자 DB/녹음·기기/Play/Render·실거래·유료AI 접근0, 기존 자료 삭제0. signed AAB **0/1**, RECOVERY-02 a3 **0/1**, TASK026/028·TrackB HOLD.

**판정: REVIEW / 구현 PARTIAL / 실제 AAB BLOCKED_FREE_SPACE.** L1~L5 BLOCKED/L6 UNKNOWN, 관문 해제0/6. 성공 Alpha87과의 제품 의존성 차이가 아니라 새 빌드 환경에서 발생한 문제를 구체적으로 분리했다. v88 AAB 생성 성공은 아직 달성하지 못했다. 다음 TASK를 자동 시작하지 않는다.
