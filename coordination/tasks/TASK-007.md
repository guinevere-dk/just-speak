# TASK-007 — Android 1.1.9(88) 격리 QA 네이티브 빌드 및 실제 화면 검증

- 작성자: ChatGPT
- 작성일: 2026-10-31 (Asia/Seoul)
- 상태: **PASS (격리 devLocal 로컬 QA 범위)**
- 권장 Codex 모델: **GPT-6 Astra / High**
- 대상: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`
- 기준 검토: TASK-006 로컬 PASS 커밋 `f30561190c46417b5103edca1435640cf3f12823`; 이후 CURRENT READY 문서 커밋은 정상.
- **PRODUCTION_GO=false**. 이번 task는 신규 Play AAB 생성/서명/업로드가 아니며, 계정·구매·외부 인증을 닫은 순수 로컬 QA 변형에서 88의 앱 UI를 검증하는 작업이다.

## 배경과 목표
TASK-006에서 버전 1.1.9(88)의 결제/개인정보·AI 처리 안내 소스 정합성은 검증됐고 Android production JS/Hermes 생성도 성공했다. 하지만 `compileDebugKotlin --offline`은 `FIREBASE_CLIENT_CONFIG_INVALID`로 실패했으며 AAB/APK·실제 렌더링/Back/가독성은 미검증이다. Firebase/Play 자격 파일이나 서명 키를 임의로 탐색·읽거나 가짜로 만들어 이를 통과 처리해선 안 된다.

소스에 이미 `devLocal` 변형이 있다: `android/app/local-fast-development.gradle`은 `com.justspeak.app.dev`·디버그 서명·인증/계정/Play 활성화 플래그 OFF를 정의한다. `android/app/firebase-client-config.gradle`·`scripts/firebaseAndroidClientConfig.cjs`는 **인증 비활성 debug에서 별도 Firebase 입력 없이 비활성 리소스를 생성하는 기능**을 가진다. `scripts/androidFastDev.cjs`는 오직 emulator-5556의 `JustSpeakQa07D` AVD·.dev 앱을 대상으로 하나 현재는 기존 QA APK/데이터에 업데이트할 수 있으므로 **그대로 무조건 실행해선 안 된다**.

**목표:** 외부 비밀/서명 파일 없이 가능한 비공개 `devLocal` 네이티브 빌드 경로를 파악·수정(필요한 경우)하고, 실제 Android 에뮬레이터의 320/360/600dp와 글자 180%에서 88의 개인정보/결제/AI 안내를 촬영·가독성 검증한다. 이 결과를 Play용 `com.justspeak.app`의 signed AAB 준비 완료로 오인하지 않게 한다.

## 단계 A — 빌드 실패 재현과 원인 분리
1. `AGENTS.md`, `coordination/PROTOCOL.md`, TASK-006 REPORT/COPY-MATRIX/BUNDLE, `npm run workspace:check`, HEAD/branch/status. 최신 소스 1.1.9/88과 server API/가격·모델·데이터 보존 규칙은 그대로.
2. `android/app/build.gradle`, `firebase-client-config.gradle`, `internal-play-canary.gradle`, `local-fast-development.gradle`, `scripts/firebaseAndroidClientConfig.cjs`, `scripts/androidFastDev.cjs`, `scripts/buildAndroidPlayBundle.ps1`, `android/gradle.properties`, 기존 Native QA 테스트를 감사한다.
3. 지난 `FIREBASE_CLIENT_CONFIG_INVALID`가 **빌드 변형/Gradle property 오염, 상대/절대 생성 경로, init script의 buildDirectory 분리, 설정 파일 부재, 잘못된 활성화 플래그** 중 무엇으로 인해 발생했는지 합성 Gradle invocation과 소스 코드로 좁혀라. 로그에서 실패 이유를 명확히 구분하되 환경 변수 값·외부 파일 경로·토큰을 절대 출력하지 마라.
4. `devLocal`은 `veroryDevelopmentAccountAuth=false`, `veroryDevelopmentAccountCanary=false`, `veroryInternalPlayAccountCanary=false`, `veroryInternalPlayAccountBilling=false`, `veroryInternalPlayAccountAiVerification=false`, `veroryInternalPlayAccountVerificationClient=false`, `veroryLocalLearningTransferPreview=false` 등 **인증·판매 flag OFF**만 허용한다. 임의 `veroryFirebaseConfigFile`을 넣거나 승인되지 않은 실제 Firebase 클라이언트 설정을 재사용하지 않는다.
5. 필요하다면 `devLocal` 전용의 **작고 명확한 빌드 프리플라이트/출력 격리**를 추가하되, release/internalPlayRelease의 Firebase/서명 검증을 완화하거나 공통 제품 정책을 끄면 안 된다. 새로운 production bypass·임의 synthetic google-services.json·가짜 Google OAuth/Play 테스터를 만들지 않는다.

## 단계 B — 데이터 보존형 오프라인 native QA
1. `node scripts/firebaseAndroidClientConfig.cjs`의 **입력 없음→인증 비활성 XML** 경로가 실제 Gradle `devLocal` task graph에서 안전하게 연결되는지 검사한다. 생성 리소스에 Firebase app/API key, 인증 ON, 프로덕션 토큰/구매 활성화 정보가 없어야 한다. 이는 **debug 로컬 QA 한정**이며 정식 계정 버전의 Firebase 누락을 해결한 것으로 주장하지 않는다.
2. 기존 로컬 JDK/Android SDK/Gradle 캐시와 `--offline --no-daemon --no-configuration-cache`만 사용한다. 가능한 경우 `:app:assembleDevLocal`을 성공시키고 native manifest/appId `com.justspeak.app.dev`, debug/devLocal, versionName suffix `.local-dev`, 디버그 서명, 권한, ABIs, 실제 APK 해시·크기를 검증한다.
3. **기존 `android/app/build/outputs`·`.local-beta`·QA AVD·개인 기기 APK/자료를 덮어쓰지 말 것.** 고유 Git 제외 임시 출력 경로를 사용하며, Gradle의 autolinking/native state가 custom buildDir에서 깨지면 원인을 테스트/문서로 분리하고, 원본 빌드 출력 오염 없이 되돌릴 안전한 방법이 없을 때는 BLOCKED로 보고한다. 로그/테스트는 무해한 비식별 값만.
4. 이미 존재하는 `JustSpeakQa07D` 또는 다른 AVD의 사용자 QA 데이터가 있을 수 있다. 기존 AVD에서 `adb install -r`, 앱 데이터 삭제/clear, uninstall, snapshot 초기화, 다른 사용자/개인 기기 연결 금지. **새로 만든 고유한 비공개 QA AVD 또는 데이터 없음이 입증된 별도 일회성 emulator**에만 QA APK를 설치할 수 있다. 새 AVD/시뮬레이터가 현재 도구/공간으로 불가능하면 설치·화면 검증을 미실행으로 보고하고 코드를 통한 로컬 검증을 완료하라.
5. ADB 대상은 `ro.kernel.qemu=1`, 선택 AVD 이름·serial, `com.justspeak.app.dev` 패키지 및 개발 서명으로 반복 확인한다. 실제 `com.justspeak.app`/Flip5 SM-F731N/사용자 Fold/Play 가입·기존 계정 데이터에 접근하지 말 것. QA 과정에서 어떤 외부 OpenAI/Play/Firebase/Render 계정·AI·구매 호출도 시작하지 않는다. 필요하면 에뮬레이터의 인터넷 연결을 차단하되 로컬 Metro 경로만 별도 허용; 원격 서비스 모드·실계정 로그인·녹음 전송/결제 금지.

## 단계 C — 실제 화면/상호작용
1. 실제 QA Android 인스턴스에서 320, 360, 600dp 및 글자 크기 180%를 재현한다. 같은 에뮬레이터에서 해상도/밀도를 변경하면 이전 원상태를 신뢰 가능하게 기록·복구하고 화면마다 실제 dp를 로그에 기록하라. 가능한 화면: 설정→개인정보처리방침, 계정 삭제 안내, AI 데이터 처리 안내, 횟수권 구매/잔액 안내, 연령 보호자 안내. 앱에서 로그인 없이 접근할 수 없는 화면을 임의 인증으로 우회하지 않는다.
2. 실제 픽셀 캡처에서 text clipping/ellipsis/겹침, ScrollView로 마지막 문장/버튼 도달 가능 여부, 글자 180% 버튼 누름·Android Back·취소/확인 동작, 가격·자동결제 없음·삭제 접수≠완료·미성년 제한이 실제 읽히는지 점검한다. 권장 캡처는 식별정보 없는 고유 Git 제외 `artifacts/task-007-visual-*/`에만 기록, 이름/UID/계정·결제 정보는 포함하지 않는다.
3. 검사 불가 화면은 **INACCESSIBLE_NO_AUTH**, 앱이 그 화면을 실제로 렌더링하지 못했다면 **NOT_VISUALLY_VERIFIED**로 보고한다. React/Jest host 구조 검사, JS/Hermes 존재, Metro bundle, 이미지 미리보기를 실제 네이티브 스크린샷이라고 주장하지 않는다.
4. UI에서 오버플로우·Back/동의 취소 오류를 발견하면 **최소한의 앱 UI 수정**과 실제 재검증만 허용한다. 결제 상품/횟수/가격·법률 본문·개인정보 보관기간·AI 모델·Firebase/서명/Play 설정 변경은 금지. 문제를 외부 승인이 필요한 정책 문제로 판단하면 P0 BLOCKED 보고한다.

## 단계 D — 출시 후보 증거 및 아직 남은 실제 Play AAB 게이트
1. `coordination/reports/TASK-007-NATIVE-QA.md`에 명령·로그 sha·Gradle 실패 원인·파일/출력 격리·빌드 variant/package/version/권한 및 실제 QA 화면별 결과/시뮬레이터 유형을 상세 기록한다. 성공한 QA APK는 **테스트 전용 .dev**임을 분명히 표시한다. 실제 `docs/releases/1.1.9-88-candidate.json`을 **생성하지 말 것** — 이 파일은 Play용 실제 AAB 생성·서명·검증 때만 허용.
2. Play용 AAB를 여는 사전조건: **현재 Play 최대 versionCode 88 충돌 확인**, 법률 담당의 변경된 방침 시행일/기존 사용자 공지 승인, 외부 Firebase 클라이언트 입력의 명시적 안전 공급/바인딩, 승인된 기존 Play upload signing wrapper, 기존 AAB/인증정보 파일 보존 및 출력 충돌 회피, 실제 release flags(계정/결제/AI) 검증. 이 중 하나라도 현재 미확인이면 **NOT_EXECUTED/NO-GO**. `scripts/buildAndroidPlayBundle.ps1`의 검증·서명 경계를 완화하거나 임의 실행하지 말 것.
3. 에뮬레이터를 QA에 사용해도 이는 라이선스 테스트 Play 결제/RTDN/실제 AI/개인 기기 검증의 대안이 아니다. 현장 GO/NO-GO는 여전히 false.

## 검증/완료 기준
- Gradle/Firebase 생성 경계의 실패 원인과, 비밀 입력 없이 인증 닫힌 devLocal 전용 빌드가 가능한지 재현 가능한 증거. 가능하면 실제 APK 및 Android 화면 검증; 불가능하면 구체적 blocker·코드/QA fixture 테스트와 안전한 후속 조건.
- 기존 debug/devLocal/native/Play 빌드 인증 격리·Firebase config 테스트를 추가해 **debug OFF가 release bypass를 열지 않는지** 검증. 실제 앱에 누적된 학습 노트·녹음과 기존 Alpha/source·서명·백업·Firebase/Play 원본 변경 0.
- `npm run workspace:check`, `npx tsc --noEmit`, 관련 Android UI·계정·결제·안내 테스트. 가능한 경우 전체 분할 Jest; 테스트 원본/재실행/생략을 중복 집계하지 않는다.
- `coordination/reports/TASK-007-RESULT.md`에 구현 SHA, QA artifact/APK SHA(실제 있으면), native/visual 통과·미검증 단계, 환경 및 제한, PRODUCTION_GO=false, 별도 운영 승인/실결제·AAB 게이트를 기술.
- 구현 커밋→보고서+`coordination/CURRENT.md` REVIEW 커밋을 분리해 일반 push, GitHub remote SHA 확인. Codex는 스스로 PASS를 선언하지 않는다.

## 절대 금지
실제 Firebase/Play/Render/Cloudflare/OpenAI/운영 DB/계정·키 파일 열람, 비밀값 탐색/생성/출력/복사, signed Play AAB·기존 서명 wrapper 실행, Play/Render 배포·게시, 실결제·실환불·유료 AI, 개인 기기 설치/삭제·녹음 접근, 기존 QA AVD/앱 데이터 파괴, EAS/네트워크 설치/유료 리소스, force push/파괴적 Git. 필요한 로컬 SDK·에뮬레이터·의존성이 없다면 BLOCKED/미실행으로 정직하게 보고한다.

## ChatGPT 검토
미검토. 리뷰는 실제 native/visual 증거 범위만 PASS/REWORK로 판정하며, Play AAB·운영 출시를 자동 승인하지 않는다.


## ChatGPT 최종 검토 — 2026-10-31

- **판정: PASS — 격리된 devLocal Android APK 빌드 및 인증 없는 게스트 안내의 보고된 네이티브 QA 범위로 한정.** Play AAB/서명·ARM64·운영 출시/실결제/계정·유료 AI·개인 기기 승인 아님. **PRODUCTION_GO=false**.
- 실제 구현 커밋: `36ded1994dea47b446fcaf50da53fb3b830865f7`, 결과보고 커밋: `5f1931e17c88bbdbb14d03f6bf1020101892da34`.
- 코드 감사: `scripts/androidIsolatedQa.cjs`는 `--resources`/`--build`만 허용, Gradle `--offline` 실행, 허용 환경변수만 전달, Firebase·계정·결제 활성화/Play 입력을 거절하고 고유 `android/build/task-007-*` 및 짧은 CMake 임시 출력에 생성한다. `androidIsolatedQa.init.gradle`은 전체 `devLocal` 태스크·명시적 OFF 플래그를 강제하고, 공통 Release/Play 인증을 완화하지 않는다. 이전 TASK-006 `FIREBASE_CLIENT_CONFIG_INVALID`의 근본 원인은 누락된 Firebase 인증정보가 아닌 검증 대상 밖 생성 output 경로였음을 합성 fixture 및 실제 `generateDevLocalResources` 성공으로 정정.
- 네이티브 근거: 내부 Debug/인증 OFF `com.justspeak.app.dev`, `1.1.9.local-dev(88)`, x86_64, debug signature v2, 56,073,720바이트, APK SHA256 `36b4dd663df8bc3655c53b334e6ade8b4408e1c5749b82d122715c1d718a53eb`가 `TASK-007-NATIVE-EVIDENCE.json`/NATIVE-QA 문서에 일치. 이 APK는 Metro `index.local.ts` 기반이므로 Play용 독립 실행 AAB와 다르다.
- 시각 QA 증거: 신규 격리 Android API36 `Task007Isolated`/emulator-5574, 320/360/600dp 및 180% 글자 배율. Git 제외 캡처 85개의 파일명/바이트/SHA256과 보고된 개인정보/AI 연속 본문 총 56개 화면, 모달 스크롤/Back/취소, 일반 설정·결제 안내의 관찰 범위를 교차 확인. **Git에는 실제 PNG 이미지 바이트가 없으므로 검토자가 픽셀 내용을 독립 재검토하지는 못했다**. Codex 시각 검토 보고/해시 증거로 한정하며 사용자 데이터 없는 새 AVD만 사용했고 원래 디스플레이 설정으로 복원했다고 보고.
- 자동 검사: `TASK-007-TESTS.json`에 고유 **254 테스트 파일**, 총 **2,898 PASS / 0 FAIL / 온라인 2 SKIP**, 개별 파일 집계 교차 계산. 전체 최초 실행은 2,894 PASS/1 FAIL 및 Windows 3221226505 비정상 종료 2묶음. 실패 `serverSnapshot` 5000ms timeout은 원본 변경 없는 파일 단독 31 PASS, 신규 QA 테스트 7→10 PASS 및 실패 묶음 파일별 재실행으로 **최종 결과 대체**, 더해 계산하지 않음. `npm run workspace:check`·`npx tsc --noEmit`는 Codex 성공 보고이며 ChatGPT가 로컬 PC에서 재실행한 사실은 없음.
- 미검증 경계: Play-ready `com.justspeak.app`/ARM64/signed AAB, 실제 Play 가격·versionCode88 충돌/라이선스 지급·RTDN·AI, 법률 시행일·기존 사용자 고지·유료 계정 삭제·독립 백업·Render 배포는 모두 별도 P0. 전용 구매 가격·계정 잔액·삭제 신청/가입/동의 확인 등 **인증 필요 실제 화면은 INACCESSIBLE_NO_AUTH/NOT_VISUALLY_VERIFIED**. `PRODUCTION_GO=false` 유지.
- **다음 TASK-008**: production 계정/결제 인증을 우회하지 않는 **별도 devLocal 전용 UI-only 합성 미리보기**로 로그인 필요 화면의 실제 픽셀·큰 글자/Back·오작동 안전성 검증을 준비한다. 원격 인증·결제/실삭제·사용자 DB/업로드·서명 AAB는 시작하지 않는다. 이 후 실제 출시 P0는 법률·Firebase 클라이언트/Play versionCode/운영 evidence에 대한 별도 승인과 현장 검증이 필요하다.
