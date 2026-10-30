# TASK-007 네이티브 QA 근거

**PRODUCTION_GO=false.** 이번 산출물은 인증·구매가 닫힌 `com.justspeak.app.dev` 테스트 APK다. Play용 AAB, ARM64 출시 후보, 실계정·실결제 검증이 아니다. 구현 SHA는 RESULT에 기록한다.

## TASK-006 실패 원인 정정

TASK-006의 마지막 `FIREBASE_CLIENT_CONFIG_INVALID`를 단순한 Firebase 입력 부족으로 설명한 것은 부정확했다. 생성기는 입력 없는 `debug`, auth=false, internalPlayCanary=false를 지원한다. 그러나 출력은 저장소 `android` 아래에 `build` 경로 요소를 포함하고 `generated/res/veroryFirebaseClient`로 끝나야 한다. TASK-006 init은 이를 `artifacts/task-006-native-*/app-*/generated/res/...`로 옮겼으므로 **출력 경로 검증**에서 거부된다.

동일한 무입력·인증 OFF 조건으로 artifacts 경로가 실패하고 `android/build/task-007-*/app-*/...`가 성공하는 합성 테스트를 추가했다. 실제 Gradle의 `generateDevLocalResources`도 성공했고 생성 XML은 auth/account_vault/google_auth 세 bool=false만 포함했다. 외부 Firebase 파일·토큰·서명 입력을 읽거나 가짜 설정을 주입하지 않았다. 정식 계정 앱의 Firebase 입력 게이트가 해결됐다는 의미는 아니다.

## 빌드 격리와 명령

추가 도구:

```text
node scripts/androidIsolatedQa.cjs --resources
node scripts/androidIsolatedQa.cjs --build
```

도구는 install/release/추가 인자를 거절한다. Gradle은 `--offline --no-daemon --no-configuration-cache --no-problems-report --max-workers=2`로 실행하며 프로젝트 출력·캐시는 새 `android/build/task-007-*`에 쓴다. 별도 `q7-*` 시스템 임시 폴더에 CMake 중간 파일을 둔다. 포함 Gradle 플러그인 프로젝트의 buildDirectory도 분리한다. 초기 시도에서 생긴 Kotlin 캐시는 삭제하지 않고 Git 제외하며 이후 실행은 `kotlin.project.persistent.dir`도 격리한다.

환경은 OS·JDK·SDK 실행에 필요한 이름만 전달한다. Expo dotenv/telemetry OFF, offline ON. signing 변수, NODE_OPTIONS, GRADLE_OPTS, ORG_GRADLE_PROJECT 주입은 상속하지 않는다. init은 암묵적 외부 Firebase/Debug keystore/Play version/native staging property를 거부하고 모든 인증·결제·transfer/preview flag=false를 요구한다. 실제 적용 task는 devLocal 리소스 생성 또는 assembleDevLocal만 허용한다. 기존 signing/Firebase/release wrapper는 수정하거나 실행하지 않았다.

RN settings의 autolinking cache는 프로젝트 buildDirectory와 별개의 고정 경로를 사용한다. 현재 lockfile SHA와 유효 metadata가 이미 일치할 때만 진행하고, 해당 metadata를 새 출력으로 복사한다. 이전 cache를 갱신하는 방식이 아니다. 각 완료 결과에서 cache SHA 불변을 확인했다. stale/missing cache 환경에서는 도구가 `QA_AUTOLINKING_CACHE_NOT_CURRENT`로 중단한다.

safe-area-context의 CMake는 `node_modules/.../android/build/generated/...`를 고정 참조한다. 이번 빌드의 새 격리 codegen 14개 파일과 그 고정 참조 파일 14개가 모두 SHA256 일치했다. 이 비교는 [NATIVE-EVIDENCE.json](TASK-007-NATIVE-EVIDENCE.json)에 남긴다. 기존 캐시를 새 구현 소스로 수정·복사하지 않았다. 이후 의존성/codegen이 바뀌면 이 일치 조건을 다시 확인해야 하며, 이번 성공을 모든 custom buildDir 호환성으로 일반화하지 않는다.

| 시도 | 결과 |
| --- | --- |
| task-007-949J3G, 리소스 | 포함 빌드의 taskNames도 앱 task로 제한한 초기 init 오류, exit1. 앱 컴파일 전 실패. 기본 Gradle problems report cache가 기록됐고 기존 앱 outputs는 건드리지 않음 |
| task-007-7gsxny, 리소스 | 포함 빌드와 최상위 task 제한 분리 후 **성공**, 38 tasks. 비밀 입력 없는 비활성 XML |
| task-007-CaYg0x, APK | Kotlin 통과, 긴 CMake staging 경로에서 Ninja 260자 경로 제한으로 실패 |
| task-007-dtl86P, APK | 고유한 짧은 시스템 임시 staging으로 **assembleDevLocal 성공** |

각 명령의 종료 코드와 원본 Gradle 로그 SHA는 NATIVE-EVIDENCE에 있다. 원본 로그/실패 출력은 보존했다. 기존 `android/app/build/outputs`의 두 파일은 이번 작업 전인 2026-10-26의 수정 시각을 유지했다. 기존 `.local-beta`, 기존 QA AVD, 개인 기기, 운영 DB/녹음은 사용하지 않았다. 사전 원본 전체 해시를 측정한 것으로 주장하지 않는다.

## 실제 APK

| 항목 | 결과 |
| --- | --- |
| 경로 | `android/build/task-007-dtl86P/app-2b92b705/outputs/apk/devLocal/app-devLocal.apk` |
| SHA256 / bytes | `36b4dd663df8bc3655c53b334e6ade8b4408e1c5749b82d122715c1d718a53eb` / 56,073,720 |
| applicationId / build type | `com.justspeak.app.dev` / devLocal, debuggable=true |
| versionName / code | `1.1.9.local-dev` / 88 |
| SDK / ABI | min24, target/compile36, **x86_64만** |
| 서명 | APK v2 검증 성공, CN=Android Debug. certificate SHA256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |
| native flags | LOCAL_FAST_DEV=true; account verification/AI/billing/internal canary/transfer/offline metadata=false |
| APK 리소스 | auth/vault/google-auth/internal-canary=false, google_app_id/google_api_key/default_web_client_id string 리소스 없음 |
| JS | devLocal은 Metro `index.local.ts`를 읽음. APK에 production JS/Hermes가 포함된 standalone 출시 앱이 아님 |

`aapt dump badging/resources`, `apksigner verify --verbose --print-certs`, 생성 BuildConfig/XML을 확인했다. 기존 Android Debug signer를 빌드가 사용했으며 Play 키·비밀번호 파일을 직접 읽지 않았다. 권한은 INTERNET, MODIFY_AUDIO_SETTINGS, READ/WRITE_EXTERNAL_STORAGE(max32), RECORD_AUDIO, SYSTEM_ALERT_WINDOW, VIBRATE, ACCESS_NETWORK_STATE, WAKE_LOCK, READ_GSERVICES, BILLING, .dev DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION이다. 권한 선언이 있어도 판매/인증 활성화는 OFF이며 실결제·녹음 권한 승인·오디오 녹음을 하지 않았다.

## 새 에뮬레이터와 네트워크

설치된 Android36 google_apis x86_64 이미지만 사용해 고유 Git 제외 `artifacts/task-007-visual-311ee69f6a8b42a9a138cdfd98e2d571` 아래 새 AVD `Task007Isolated`를 만들었다. ANDROID_USER_HOME/EMULATOR_HOME/AVD_HOME도 그 폴더에 분리했다. 기존 `JustSpeakQa07D`를 시작하거나 덮어쓰지 않았다.

대상은 **emulator-5574**만. 변경 전마다 `ro.kernel.qemu=1`과 AVD 이름을 확인했다. 설치 전 .dev 패키지 없음과 APK 해시를 확인하고 **`adb install`로 최초 설치**했다. `install -r`, uninstall, clear, snapshot 초기화는 하지 않았다. 테스트 자료/로그인·계정 미리보기 버튼도 누르지 않았다.

시작 시 외부 HTTP proxy/DNS를 루프백 차단 주소로 지정하고, 앱 설치 전에 Wi-Fi/data OFF와 `cmd connectivity airplane-mode enable`을 확인했다. 처음 사용한 AIRPLANE_MODE broadcast는 권한 거부되어 성공으로 집계하지 않았으며 지원되는 connectivity 명령으로 적용했다. Metro만 `--localhost --port 8097`, dotenv/telemetry OFF, offline ON으로 실행하고 ADB reverse를 사용했다. 첫 Metro의 IPv6 localhost 바인딩으로 IPv4 연결이 실패해 이번 작업에서 만든 프로세스만 종료한 뒤 `--dns-result-order=ipv4first`로 재시작했다. QA 앱의 개발 메뉴에서 debug host를 `127.0.0.1:8097`로 지정하고 앱 프로세스만 재시작하자 실제 게스트 UI가 실행됐다. 초반 오류/빈 화면도 캡처에 남겼다.

## 실제 화면 검증

해상도를 각각 **320×1000, 360×1000, 600×1000px**, density=160으로 설정하여 폭 **320/360/600dp**, system font_scale=**1.8**을 재현했다. 실제 픽셀 캡처와 UIAutomator XML을 함께 저장했고 아래 개인정보/AI 본문의 모든 캡처를 직접 이미지로 검토했다. 글자 배율은 Android 시스템 설정이며 Android16의 비선형 글자 확대까지 임의 선형 배율로 환산하지 않았다.

| 화면 | 320dp / 360dp / 600dp, 모두 180% | 실제 확인과 제한 |
| --- | --- | --- |
| 개인정보처리방침 Modal | 전체 10 / 10 / 6페이지 캡처, 마지막 문장 도달 | 가로 잘림·말줄임·본문 겹침 없음. 무료 월3회·일회성5/15/30·자동결제 없음·미성년 제한·접수≠삭제 완료를 실제 읽음. 화면 위/아래 스크롤 경계에서 가려진 문장은 이어서 스크롤해 확인 |
| AI 데이터 처리 안내, 읽기 전용 | 전체 12 / 11 / 7페이지 캡처, 닫기 버튼 도달 | 최신 계정·결제 정보/보호자 이용 허락≠결제 승인 확인. 본문·URL·문의처 줄바꿈. 360/600dp 닫기 버튼 터치, 320dp Android Back으로 복귀 확인 |
| 설정→횟수권·결제 | 세 폭 실제 픽셀 확인 | 자동결제 없음·계정 잔액 유지 문구와 문의 링크 버튼이 읽힘. 좁은 폭에서 버튼 문구가 두 줄로 늘며 잘리지 않음. 외부 Play/환불/메일 링크는 실행하지 않음 |
| 개인정보/하위 설정 Back | 세 폭에서 복귀 확인 | 360/600dp 개인정보 Android Back, 320dp 개인정보 화면 내 뒤로가기. Modal 닫힘 후 부모 화면/설정 메뉴 정상 유지 |
| 전용 구매 가격표·인증 잔액 | **INACCESSIBLE_NO_AUTH / NOT_VISUALLY_VERIFIED** | 게스트 내 정보는 잔액 `—회`, 구매 버튼 비활성. 2,900/6,900/11,900원의 실제 구매 시트/Play offer를 본 것으로 주장하지 않음 |
| AccountDeletionSection·삭제 요청/확인 | **INACCESSIBLE_NO_AUTH / NOT_VISUALLY_VERIFIED** | 실제 게스트 계정·백업 메뉴에는 로컬 자료 안내만 있음. 접수≠완료 문구는 개인정보/AI 안내에서 확인했지만 전용 삭제 UI나 실제 삭제는 미검증 |
| 가입 연령/보호자 입력·AI 요청 동의 확인/취소 | **NOT_VISUALLY_VERIFIED** | 연령 안내 본문은 확인. 인증/계정 제공자를 열지 않았고 로그인·계정 UI 미리보기를 사용해 우회하지 않음. 읽기 전용 AI Modal에는 동의 확인 버튼이 없으므로 해당 동의 흐름을 실제 검증했다고 하지 않음 |

총 **56장의 개인정보/AI 본문 연속 캡처**를 확인했다. 별도 설정/결제/복귀/진단 캡처도 보존했다. 확인한 범위에서 수정이 필요한 UI 결함을 발견하지 않아 앱 화면 소스는 수정하지 않았다. 제품 전체, 다른 Android/실기기, 다른 높이/배율 또는 인증 화면까지 시각 통과로 확대하지 않는다. Jest host 검사는 별도 자동 검사 근거다.

픽셀 캡처와 UIAutomator XML은 위 고유 폴더에만 있으며 Git에는 이미지 대신 파일 해시를 기록한다. 실제 사용자 계정·UID·거래 데이터는 없으며 본문 자체의 공개 사업자 안내와 문의처는 앱 정책 문구다. 종료 시 원래 **1080×1920px / density420 / font_scale1.0**으로 복원해 재조회했고 Wi-Fi/data OFF와 비행기 모드 유지도 확인했다. ADB reverse를 제거한 뒤 **이번에 만든 AVD와 Metro만 종료**했다. 새 AVD/QA 앱의 자료는 삭제하지 않았다.

## Play AAB 게이트

현재 Play 최대 versionCode/88 충돌, 법률 담당의 시행일·기존 사용자 고지 승인, Firebase 클라이언트의 명시적 안전 공급/바인딩, 승인된 Play signing wrapper와 기존 출력 보존, 실제 release 인증/결제/AI flags는 **NOT_EXECUTED/NO-GO**다. `docs/releases/1.1.9-88-candidate.json`을 생성하지 않았다. 이번 에뮬레이터는 Play 라이선스 결제/RTDN/실제 AI/개인 기기 검증의 대안이 아니다.
