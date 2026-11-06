# RELEASE-004-ALPHA87-FLIP5-SIGNER-QA — 기존 서명 일치 확인 및 데이터 보존형 실기기 QA

**상태: OWNER_GO_CONDITIONAL / GPT-6 Astra / Ultra / 2026-11-06 KST.**

**최신 근거:** [사용자 Flip5 전환 승인](../reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-AUTHORIZATION.md), [직전 Windows QA REVIEW](../reports/RELEASE-004-ALPHA87-WINDOWS-QA-RESULT.md), [기존 QA APK 검증](../reports/RELEASE-004-ALPHA87-APK-PREP-RESULT.md), [CURRENT](../CURRENT.md). **이번 지시가 이 Flip5 테스트에 한해 기존 신규 Windows 계정/AVD 우선 지시보다 최신이다.**

## 목적과 변하지 않는 사실

- 사용자 목표는 앱의 실제 출시 준비다. 이번은 **이미 연결된 본인 Flip5의 설치본 서명과 Documents의 just-speak 키 후보를 대조**하고, **정확한 동일 개인키가 있으면** 최소한의 안전한 QA APK 후보를 만들어 데이터 보존형 오프라인 QA를 진행하는 것이다. 신규 Windows 계정·AVD 안전성 입증을 반복하지 않는다.
- Flip5: Samsung SM-F731N (Android16), **다른 개인폰/Fold8·다른 AVD 접근 금지**. 과거 v24 직접 설치의 프로젝트 debug-keystore 서명 일치 기록은 *단서*이지 현재 설치본 확인 결과가 아니다.
- 기존 Alpha87 AAB `com.justspeak.app` 1.1.8(87), 26,418,191B / SHA256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`. 이미 준비한 QA universal APK 36,037,610B / SHA256 `5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`, **QA-only cert `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`**는 원본 설치본과 같다고 가정할 수 없다. 기존 파일·QA 키를 변경/삭제하지 않는다.
- 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. `AAB_READY=false`, `PRODUCTION_NO_GO`.

## 순서대로 실행 — 관문 실패 시 그 지점에서 REPORT/STOP

### 0. 동기화 및 침범 방지

`codex/isolated-learning-transfer` 최신 원격을 fetch/ff-only, dirty tree·작업 중인 다른 프로세스 점검, `npm run workspace:check`와 보호 SHA 확인. 사용자 파일·기존 기기 자료는 백업/삭제/재설정/원본 변경 대상으로 삼지 않는다. 이전 Windows 계정 생성은 Codex 0회였고 사용자 직접 생성 여부는 미확인; **이번에 계정/UAC/AVD 생성0, 새 AVD 첫 부팅0/1 미소진**. GitHub에는 문서/검증의 비밀 제외 요약만 커밋.

### 1. Flip5 현재 설치본 — 읽기 전용

1. 기기가 잠금해제되고 사용자가 USB debugging RSA 승인한 경우에만, 기존 연결에서 Flip5를 기종과 고유 serial로 명확히 식별한다. 현재 Windows 프로필의 정상 ADB 인증키 사용은 *이 Flip5에 한해* 사용자 승인으로 허용한다. 기존 키 파일의 본문/해시 열람, 다른 기기의 `adb shell`·설치·재부팅, `adb kill-server`·전역 USB 조작 금지. 대상 고정 `adb -s <verified_serial>` 사용; serial은 결과보고서에 기재하지 않는다.
2. `com.justspeak.app` 실제 **설치 여부·versionCode/name·설치 경로·설치 APK 인증서 SHA256**만 확인한다. 필요하면 해당 package의 base.apk만 별도 read-only 추출하고 현재 공개 SDK `apksigner verify --print-certs` 등으로 확인; `/data/data`·노트/음성/DB/로그인 토큰을 조회·추출하지 않는다. 앱이 없거나 패키지가 다르면 대체 기기에 설치하지 않고 STOP. 연결이 불안정해도 다른 기기로 대체하지 않는다.
3. `INSTALL_CERT_SHA256`을 설치본 실측으로 기록. 과거 v24/debug 서명 기록이나 Play 내부테스트 기록만으로 현재 signer를 판정하지 않는다. Play는 앱 서명키와 업로드 키가 다를 수 있다.

### 2. Documents 내 동일 서명키 후보 — 최소 범위

1. **프로젝트 just-speak의 Android debug-keystore 관련 경로와 Documents의 just-speak 전용 private-signing 영역**만 후보로 삼는다. 이전 사용자 제공 단서는 참고하되, SideClock/다른 프로젝트의 키·암호 파일·전체 Documents 무차별 탐색 금지. OS 링크/reparse point를 따라 다른 저장소로 나가지 않는다.
2. 키 본문·암호·암호 파일 내용·개인 절대경로를 출력하거나 Git/채팅에 옮기지 않는다. 공개 인증서만 좁게 조회하여 `SHA256` 비교. 암호가 필요하면 안전한 PC 로컬 대화형 비노출 경로에서 **사용자가 직접 입력**; CLI 인자/stdout/Git/env/자동 암호 추측/DPAPI 복호화 금지. 인증서만 있고 대응 개인키가 없다면 '실제 서명 가능' 판정 금지.
3. 후보별 공개 결과는 **일치/불일치, 키 유형(debug/upload/unknown), 실제 사용 가능/미검증**만 기록. 설치본과 **정확히 동일한 cert SHA256이며 정당한 개인키 사용이 입증된 키**만 활용한다. 특히 기존 AAB upload cert `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`가 Play 설치본의 앱 서명 cert와 같다고 가정하지 않는다.
4. 유효 키가 없거나 안전한 비밀번호 입력이 불가능하면 **APK 재서명·설치0**, `SIGNER_MISMATCH_OR_KEY_UNAVAILABLE`로 REVIEW/STOP. 새로운 키 생성으로 기존 설치본을 업데이트할 수 없다.

### 3. 업데이트 실행 가능성/데이터 보존 관문

- 후보의 `package=com.justspeak.app`, `versionCode=87`이 설치본과 호환돼야 한다. **설치본 versionCode가 87보다 높으면 downgrade하지 않고 STOP**. 같은 코드의 덮어쓰기도 안전성을 검토한다.
- 설치본의 노트·녹음·DB가 보호되어야 한다. Android 서명 일치 업데이트가 플랫폼 차원에서 데이터 삭제를 요구하지 않더라도, 앱 첫 실행 시 schema migration은 데이터를 바꿀 수 있다. 기존 사용자 데이터가 **복구 불가능한 상태로 위험에 노출**될 수 있다면 설치하지 않는다. 사용자가 확인한 복구 가능한 보호 방법 또는 테스트 전용·복구 가능한 상태라는 근거가 없으면 `DATA_PRESERVATION_GATE_BLOCKED`로 멈추고 설치본의 무해한 수동 UI 확인만 진행한다. 개인 데이터 백업·복사·클라우드 업로드를 임의 실행하지 않는다.
- 상기 모든 관문을 충족해야만, 기존 고정 AAB/QA universal 입력을 이용해 **새 별도 경로에** 동일 실제 signer로 서명한 후보 APK **1개**를 준비한다. 기존 QA APK/APKS/AAB/키는 원형 보존. 공개 검증 도구만 사용하고 재빌드/Gradle/새 AAB 생성 금지. 산출물의 실제 signer SHA, v2/v3, package/version, min/target SDK, ARM64/Hermes와 파일 SHA/bytes 확인. 사용 키의 출처를 비밀 없이 요약. 출력이 불완전하거나 서명검증 오류면 설치0 STOP.
- 설치 직전 결과를 다시 대조. **`adb uninstall`, `pm clear`, `-d` 강제 downgrade, `-r` 실패 후 uninstall 재시도, 사용자 데이터 삭제/앱 재설정 절대 금지.** 서명·버전 조건이 충족된 일반적인 in-place update만 한 번 시도하며 실패 시 재시도 없이 STOP.

### 4. 오프라인 실기능 QA — 설치 성공 시에만

1. 사용자가 Flip5 오프라인 상태(셀룰러/Wi-Fi/USB tethering 등 실제 외부 연결 비활성화)를 직접 확인하고, Codex가 승인 범위의 네트워크 비접촉을 검증한다. 불확실하면 앱 기동/실API 가능 작업 전에 STOP. 다른 앱 설정이나 OS 전체 방화벽은 건드리지 않는다. 종료 시 사용자가 기존 통신 상태를 복원할 수 있게 기록한다.
2. 사용자가 직접 터치해도 되고 **검증한 Flip5 serial에 고정된 Codex 입력**도 가능하다. 테스트용 질문노트 생성/수정·영구 저장, **실제 마이크** 녹음/재생·영속 파일, 앱 강제종료 후 노트/음성 보존, 읽기 완료 정확히10회/미완료 무집계, 다시 말하기1회/중복 방지. 앱 데이터 검사에는 사용자 본인의 테스트 내용만 사용하고 실제 개인정보를 Git·채팅/원시 로그에 남기지 않는다.
3. Google 로그인/실구매/유료 AI/Play/Render/Firebase/OpenAI 실제 호출 금지. 오프라인에서 특정 흐름이 불가능하면 해당 항목은 `BLOCKED/NOT_RUN`으로 명확히 표기. 화면 자동화 불가 시 사용자의 직접 조작 증거(비민감 요약)로 진행; 실녹음이 없으면 PASS 아님. 앱 실행 전후 기타 사용자 데이터/앱은 변경하지 않는다.

### 5. 보고 및 종료

- 새 보고서: `coordination/reports/RELEASE-004-ALPHA87-FLIP5-SIGNER-QA-RESULT.md`. CURRENT도 업데이트. 설치본 package/version/cert 실측 여부, 후보 signer matching 판단, 기존 비밀 접근 범위/비공개 준수, 새 APK bytes/hash/sign cert (생성 시), 설치 전 데이터 관문, 실제 install 시도 수, 오프라인 QA 항목별 PASS/FAIL/BLOCKED/NOT_RUN, Flip5/기존 데이터 보존 결과, 권한/소진 횟수, 원격 SHA를 보고. 비밀 키·암호·원시 파일경로·device serial·개인자료·사용자 원시 로그는 **Git 및 채팅 금지**.
- 이번 승인으로 Windows QA 표준계정 생성/새 AVD/Play 업로드/Render 배포/운영DB 작업을 실행하지 않는다. `88 AAB sign 0/1`, `Gradle probe 0/1`, `Track B backup/restore 0/1` 미소진. TASK-026/028 HOLD.
- 변경 문서만 지정 stage/일반 commit/push, remote SHA 대조 후 **REVIEW로 STOP**. 다른 release 브랜치 병합·다음 TASK 자동 발행 금지.

**중요한 구분:** 설치된 v24의 동일 debug 키가 발견되면 *가능성*은 높지만, 현재 실제 signer와 데이터 보호·업데이트 조건을 확인하기 전에는 설치 GO가 아니다. 새 QA APK 서명만 성공해도 앱88 출시 가능/Play-ready로 표기하지 않는다.
