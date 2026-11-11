# RELEASE-004-PUBLIC-CAPACITY-20 — Flip5 비개인 AAC 실녹음 2건과 오프라인 M4A 호환 검증

- **상태: READY / 조건부 실기기 QA 한정.**
- **권장 모델: GPT-6 Astra / High.** 개인 자료가 존재할 수 있는 USB 실기기에서 패키지·파일 접근 범위를 통제하는 작업이다. 실제 모델·추론 수준 확인 가능 여부 별도 기록.
- 대상: `guinevere-dk/just-speak` / `codex/isolated-learning-transfer`. 시작 전 최신 remote HEAD, clean worktree, ff-only 동기화 확인. [CURRENT](../CURRENT.md), [CAP19 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-19-CHATGPT-REVIEW.md), [CAP19 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-19-RESULT.md), [CAP18 REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-18-CHATGPT-REVIEW.md), [QA06 APK 결과](../reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md), `android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt`, `src/accounts/nativeVaultRecording.ts`, `src/server/accounts/m4aContainer.ts`를 읽을 것.
- **사용자 승인(2026-11-11):** CAP19의 격리 AVD 대신 **Galaxy Flip5(SM-F731N) QA 실기기**에서 비개인 녹음 A1/A2 2개를 생성하고 **그 두 파일만 추출·오프라인 검증**. 이전 사용자 개인 데이터, 계정, 저장 자료·기존 녹음 접근 금지. **Fold8/Fold8 Ultra 및 다른 개인 기기는 대상이 아니다.**
- **절대 금지:** 실제 OpenAI/ASR/Terra 호출·키/토큰 조회·운영 계정/DB/API·결제/Play/Render/Firebase·실구매·배포·앱88 원본/runner/server/08 수정·새 앱/Gradle/AAB 빌드·재서명·기존 앱 업데이트/삭제/데이터 초기화·root/권한 상승·개인 파일/오디오 열람. 기능 OFF, 출시 HOLD.

## 0. 사전 문턱 — PROVE OR STOP

1. **기기와 ADB:** 사용자가 연결한 승인 Flip5 1대만 검증한다. 기존 ADB 서버를 종료·재시작하거나 인증키/기본 설정을 바꾸지 않는다. 안전한 최소 `adb devices` 1회로 대상이 정확히 하나임을 확인하고, 그 serial만 명시적으로 `-s` 지정한다. 다중 기기·무허가 연결·모델 불일치·USB debug 승인 화면 실패 시 STOP; 다른 serial을 대상으로 명령하지 않는다. 대상의 `ro.product.model`은 `SM-F731N`, OS는 예상 Android16인지 확인하되 다르면 보고 후 STOP. **Fold8은 절대 접근하지 않는다.**
2. **기기 privacy/네트워크:** 사용자가 직접 Flip5에서 비행기 모드와 Wi-Fi/Bluetooth OFF를 확인하고, 알림음·통화·인식 가능한 대화/배경음을 차단한 상태로 진행한다. 설정 변경이 불가능하거나 다른 사람 음성이 녹음될 위험이 있으면 STOP. 민감한 알림·계정 화면 캡처 금지. ADB로 시스템 설정/권한을 광역 변경하거나 기기 외부 저장소를 나열하지 않는다. 종료 시 설정 복구는 사용자에게 맡기고 변경/복구 여부 보고.
3. **독립 QA APK 우선:** [QA06 보고](../reports/RELEASE-004-QA-AUTONOMOUS-06-REWORK-RESULT.md)의 로컬 APK **`C:/b/q06-99bc944/android/app/build/outputs/apk/qaDebug/app-qaDebug.apk`**가 그 경로에 존재할 때만 정확한 파일을 read-only 검증한다. 크기 **59,689,501bytes**, SHA256 **`6c6a5d9689bb42dfa726dc116c58f4048dffc5ac6ed4c5bbea68416163cbc7f6`**, package **`com.justspeak.app.qa`**, code **88**, signer cert SHA256 **`2643e2b373b40097790ff6a184d172ef3db5ad56b40ef18e0518711db4f84116`**, debug·ARM64·embedded Hermes/오프라인 QA flags를 실제 APK에서 재검증. 원본 APK/키/Gradle/캐시 수정0. 하나라도 불일치·파일 부재면 **새 빌드·대체 APK 검색·설치 없이 STOP**.
4. **앱 저장 상태:** Flip5에 `com.justspeak.app.qa`가 이미 설치되어 있으면 기존 QA data가 있을 수 있으므로 **업데이트·재설치·그 데이터 열람 없이 STOP/OWNER_DECISION_REQUIRED**. 실제 제품 `com.justspeak.app`의 설치/데이터에는 손대지 않는다. `com.justspeak.app.qa`가 미설치로 확인되고 위 APK 검증이 모두 PASS이면, 해당 패키지를 **최초 설치 최대 1회**만 허용한다. `-r`/downgrade/uninstall/clear/signer 우회 금지. 설치 후 정확한 패키지/버전 재확인. 설치 발생 사실을 종료 보고에 적고 임의 제거하지 않는다.
5. **동작 경로:** 인증 없는 QA standalone 플래그가 있다고 실제 앱이 오프라인·무계정으로 동작한다고 단정하지 않는다. 개인 Google 로그인, 권한 확대, 결제, 원격 API가 필요하면 즉시 STOP. 새로 생성한 비식별 QA 전용 로컬 상태만 허용. 녹음은 검증 APK의 실제 UI → `AccountVaultModule` native `MediaRecorder(MIC/MPEG_4/AAC/44100Hz/mono/128000bps)` 연결을 증명할 때만 진행한다. 별도 앱/삼성 녹음기/FFmpeg 가짜 fixture로 제품 경로 PASS를 대신하지 않는다. A2 pause/resume UI가 없으면 임의 브리지 호출·프로그램 수정으로 우회하지 않는다.

## 1. 정확히 두 번의 비개인 녹음

- **A1:** 한 번의 연속 활성 녹음, 1–3초.
- **A2:** 실제 pause→resume 포함, 활성 녹음 합계 1–3초. 일시정지 구간의 실제 경과시간은 별도 기록. A1/A2 각각 **최대 1회** 시도, 실패 시 반복·리셋·대체/복제 금지.
- 사용자는 조용하고 개인 대화가 없는 공간에서 시험을 감독한다. 음원은 비식별 순수 tone 또는 말소리 없는 환경음만 허용한다. 사람 목소리·이름·통화·알림/개인 소리·위치 단서가 우발적으로 포함됐다면 음원 추출/전송/Git push를 하지 않고 `PRIVATE_AUDIO_RISK / BLOCKED`로 보고. user의 실제 음성은 사용하지 않는다.
- 앱 UI에서 시작/일시정지/재개/종료 확인. 각 단계 stopwatch 시간과 UI 화면의 초 표시, 앱이 제공하는 실제 native `durationMillis`/URI/size(노출된 경우만)를 따로 기록. **UI 타이머와 파일 길이를 동일하다고 가정하지 않는다.** 종료/디스크 fsync 결과를 확인한다.
- 수집된 QA 앱의 새 오디오만 대상. 녹음 2개 외 썸네일, 로그, 사용자 데이터, 다른 앱 저장소 수집0. 개인정보 포함 여부가 불확실할 때 내용을 열람해 판단하려 하지 말고 사용자 확인/STOP.

## 2. 출력 획득과 바이트 무결성

1. 기존 앱 데이터에 접근하지 않는다. 이번 TASK에서 **신규 최초 설치된 QA 패키지**만 대상으로, 녹음 전 `files/Audio`의 새 파일이 없음을 경로 한정으로 확인할 수 있을 때만 계속한다. 확실한 소유 구별 불가 시 STOP. QA 내부 path는 `AccountVaultModule.kt`의 `context.filesDir/Audio/vault-recording-<UUID>.m4a`. 앱이 제공한 URI 또는 새 생성물 정확한 basename을 두 건 모두 식별한다.
2. `run-as com.justspeak.app.qa`는 해당 신규 QA package의 **정확히 식별된 새 파일 두 개 읽기**만 허용. `run-as`로 앱 DB/계정/key/no_backup이나 그 부모를 열람·복사·목록화하지 않는다. 외부 `/sdcard` 전수 조회·`adb backup`·root·다른 앱 `run-as` 금지. 파일 접근이 막히면 추측 경로·권한 우회 없이 `EXPORT_BLOCKED`로 종료.
3. 새 작업 소유 로컬 증거 root 1개를 생성할 수 있다. 최대 두 M4A 파일과 정규화 메타데이터만 저장하고 초기/종료 바이트·free space를 기록. 캡처 파일을 인코딩/trim/normalize/metadata rewrite하지 않고 **raw byte 그대로** 복사해 파일별 SHA256/크기 대조(가능한 경우 phone-side와 host-side 두 곳). 최대 30분, 전체 신규 payload 50MiB 관측 상한. 경계 초과/계측 실패 시 즉시 STOP; 기존 자료 삭제 금지.
4. 원본 M4A 음성은 **Git, 외부 링크, OpenAI/API, 운영 서버에 업로드하지 않는다**. 로컬에서만 보존하고 경로·해시·크기·정적 기술 정보만 비식별 보고한다. 장기 보존/삭제/fixture 공개 전환은 별도 승인 사항.

## 3. 두 실제 Android 파일의 오프라인 검증

- 검증된 설치 도구로 각 원본 M4A를 독립 BMFF 구조 분석: ftyp/moov/mdat, audio track, AAC-LC, 44.1k/mono 여부, edit-list/priming, mdhd/stts/stsz/stsc/stco/co64, chunk offsets, sample bounds, duration 및 180s 상한.
- 독립 오프라인 AAC→PCM 완전 디코딩이 가능하면 decoded sample count/duration/오류 여부 기록. 가능하지 않으면 `PCM_NOT_PROVEN`, 구조 PASS와 구분. 새 codec 설치/네트워크 다운로드 금지.
- 기존 test-only `inspectM4aContainer`에 **원본 바이트 그대로** A1/A2를 1회씩 입력해 ACCEPT/REJECT 및 정확한 이유 기록. 정상 Android 파일이 edit-list 또는 metadata 때문에 거부되면 `PRODUCT_COMPATIBILITY_FAIL`; 원본 편집/검문 완화로 통과시키지 않는다.
- 비교 표: 시도, 모델/API, APK SHA, 1–3s 활성시간, pause 경과시간, UI/native 표시, stts/media/edit-list 길이, 완전 AAC PCM 길이, container 검사, 원본 SHA/bytes, 유출/권리/개인성 여부. **공급자 usage/청구액은 NOT_TESTED**.
- 전체 제품 native 호출·2개 새 파일 identity와 offline 검사 모두 증명한 경우에만 `PRODUCT_NATIVE_CAPTURE_READY_FOR_REVIEW`. 하나만 가능하면 `PARTIAL`, 다르면 근거 있는 `BLOCKED`. 이전 CAP17 508개 테스트를 이번 실행 수치로 재표기하지 않는다. 제품 설정과 동일한 타 앱 녹음은 product-native PASS가 아니다.

## 4. 결과·기기 보존·HOLD

- `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-20-RESULT.md`와 필요한 정규화 validation, `coordination/CURRENT.md`를 REVIEW로 GitHub push하고 SHA 확인. 실제 오디오 원본·사용자/시스템 설정 스크린샷·serial/식별자/로컬 비밀 경로는 push 금지. 실행 명령은 민감값 제거된 범위·종류와 횟수만 보고.
- 실제 대상 기기/QA 설치 여부/USB 연결·원상 복구의 사용자 담당 사항/파일 복사 수·잔여 디스크·미해결 단계를 정확히 기록. 신규 QA 앱은 임의로 제거·초기화하지 않고 사용자에게 상태를 명시한다. 기기에 설치돼 있던 생산 앱과 사용자 자료는 접근·수정·삭제0.
- 원본 앱88·runner·서버·08, TASK-026/028·Track B, signed AAB 0/1, release graph 0/1 보존. **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false / 기능 OFF**.
- OpenAI 전용 프로젝트/강제 예산 한도/키·최다2회 실제 ASR 호출은 **여전히 별도 OWNER_INPUT_REQUIRED**. 이번 지시서는 결코 유료 실호출 승인이 아니다.
- 성공/부분/차단 어느 경우에도 CAP21 자동 발행·main 병합·배포 없이 REVIEW 중단.
