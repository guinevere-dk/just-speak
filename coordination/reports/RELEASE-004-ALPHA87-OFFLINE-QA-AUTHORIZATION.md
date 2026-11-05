# RELEASE-004 — Alpha87 AAB 기반 신규 AVD 오프라인 QA 조건부 승인

- 승인일: **2026-11-05 KST**.
- 소유자 상태: **OWNER_APPROVED_CONDITIONAL_ALPHA87_OFFLINE_QA**.
- 권장 모델/추론: **GPT-6 Astra / Ultra**.
- 대상: **기존 불변 Alpha 1.1.8(87) AAB**. 신규 빌드 또는 앱88 후보가 아님.

## 사용자 승인 원문

> 매일 오픽 RELEASE-004의 기존 Alpha87 AAB를 이용한 격리 오프라인 QA를 조건부 승인한다. 권장 모델 GPT-6 Astra / Ultra. 기존 AAB의 크기·SHA256·서명 기록을 검증한 뒤 사용자 데이터가 없는 신규 독립 AVD에서만 테스트용 인증서로 설치 가능한 APK를 생성하고, 오프라인 녹음·노트·강제종료 후 재생·저장 복원·10회 읽기·다시 말하기를 시험하라. 기존 Flip5와 다른 AVD·사용자 파일·원본 AAB 변경 금지. 실구매·유료 AI·Play 업로드·운영 서버 호출·새 AAB 빌드 금지. 새 AVD/ADB/네트워크 격리 또는 ARM64 실행이 안전하게 확인되지 않으면 해당 실행 전에 중단. 결과를 REVIEW로 제출하고 원격 SHA 확인 후 중단하라. 88 서명 승인 0/1, Gradle 진단 승인 0/1, 트랙 B 및 TASK-026/028 HOLD 유지.

## 고정 증거 (GitHub의 과거 메타데이터, 원본 바이트 검증은 Codex에서 새로 실시)

- 배포 메타: `docs/releases/1.1.8-87.json`.
- AAB SHA-256 `dc252905989b66a9786ed4562168fe8feda5c69b6549203d7e492d8903643a63`, 크기 **26,418,191 bytes**, versionName `1.1.8`, versionCode `87`, package `com.justspeak.app`.
- 과거 Play **upload signing certificate** SHA-256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`; **Play app signing key와 동일하다고 주장하지 않는다.** AAB 원본의 JAR signature 검증과 인증서 지문 직접 비교, 파일 해시/크기 불일치 시 즉시 STOP.
- 87 빌드 소스 SHA `5a22872d21263f33bdcb90e1b5164101fa03e68b`. 기준 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 P0 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`는 불변.

## 조건부 허용 범위

1. **불변 AAB 검증:** 과거 보존된 AAB 1개를 읽기 전용으로 지정하고 bytes/SHA256, 실제 JAR signature 검증과 upload certificate fingerprint를 증거와 대조한다. 경로나 과거 로그 존재만으로 본문 검증 PASS 처리 금지. Android manifest/package/version/minSdk/ABI는 bundletool 등 신뢰된 공개 도구의 읽기 전용 검사로 확인한다. 입력 불일치·서명 인증서 오류 시 APK 생성 전에 STOP.
2. **QA 전용 APK 추출/테스트 서명:** 검증된 *기존 AAB*에서만 신뢰 버전이 고정된 bundletool로 APK set/universal 또는 기기 호환 APK를 생성. **QA 전용 새 인증서/keystore**는 이번 작업의 신규 격리 비밀 경로에만 생성, 공개 저장소/채팅/로그에 인증값 전송 금지. 운영 Play upload key·DPAPI 및 기존 개발/QA 서명키는 열거나 재사용하지 않는다. 테스트 APK의 지문이 운영 upload 지문과 **다른지** 검사한다. 새로운 Android 앱 AAB compilation/Gradle/node_modules/서버 빌드 금지.
3. **AVD 사전 안전 관문:** 사용할 AVD 이름·데이터·스냅샷·storage·프로세스와 ADB 타깃은 완전히 **신규 식별자**여야 하고 신규 AVD의 Android 이미지/API/ABI가 AAB 및 호스트에서 지원됨을 정적 검증한다. AVD·Android SDK/SDK Manager를 기존 AVD나 Flip5와 구분할 수 없거나 불필요한 OS/가상화/관리자 권한/ACL 변경이 필요하면 미실행 STOP. 기존 AVD/Flip5/앱 설치본·사용자 DB·노트·녹음·개인 스냅샷은 조회·수정·삭제·덮어쓰기 금지. 전역 `adb kill-server`, 임의 device 선택(`adb -d`, `-e`, 기본 `adb install`, `adb shell`), 다른 AVD 종료/재부팅 금지.
4. **ADB·네트워크 차단 관문:** 신규 AVD의 adb serial을 명시적으로 바인딩한 모든 명령에만 `adb -s <NEW_QA_SERIAL>` 사용(필요하면 별도 ADB server endpoint). 작업 전과 중에 호스트/AVD 경계에서 실서비스 API/Render/Firebase/OpenAI/Play/계정/결제가 네트워크로 나가지 않게 **실제 강제되는 차단 증거** 확인. 단순 `EXPO_OFFLINE` 또는 화면의 airplane-mode 아이콘만으로 오프라인 보장을 주장하지 않는다. 다른 기기/호스트 전체 방화벽 변경, 시스템 프록시 설정 변경, 새 유료 외부 리소스 사용 금지. 격리/차단을 입증할 수 없으면 앱 시작·설치 이전 STOP.
5. **테스트 데이터/범위:** 신규 AVD에 가짜 질문·노트만 입력. 로그인/인증 또는 온라인 AI 기능이 필수로 나타나면 실계정·운영 서비스 우회 없이 해당 시나리오 **BLOCKED** 표시, 가짜 성공 기록 금지. 오프라인에서 가능한 UI·질문노트 생성/수정, 마이크 권한·**실제 녹음** 저장(테스트 환경이 실제 입력/재생 가능한 경우만 PASS), 앱 강제 종료/재시작 뒤 영구 저장·녹음 재생, 읽기 완료10회 정확한 카운트·다시 말하기 1회와 중복 카운트/연타 방지 검사. 무음·가짜 recording fixture로 '실제 녹음 성공'이라 주장하지 않는다. 테스트 중 네트워크가 필요하거나 마이크/input 지원이 없으면 STOP/BLOCKED를 구분한다.
6. **증거·종료:** AAB/A PK 해시와 실제 서명 인증서 구분, bundletool 도구 검증, 새 AVD identity 및 기존 AVD/Flip5 무변경, 네트워크 차단 및 ADB 타깃 바인딩 증거, QA 각 단계 PASS/FAIL/BLOCKED/NOT_RUN·기기 UI 캡처(개인정보 없음)·로컬 DB/녹음 보존 범위, 실제 테스트 수행 횟수·시간·오류. 민감 원본 로그·keystore·사용자 파일은 Git/채팅에 기록 금지. **신규 QA AVD/증거도 임의 삭제하지 않는다.**

## 명시적 미승인

- 실제 앱88 Gradle/AAB 빌드, Play upload/prod/테스터 설정, 운영 signing key/DPAPI/Firebase 본문 열람·복사·사용, Google 로그인/실계정/실구매/유료 AI/서버 API/Render 운영, 운영 DB/키/백업·복원, 기존 AVD/Flip5와 사용자 자료 접촉, TASK-026/028 또는 CI 재개. 기존 **88 AAB 서명 0/1**, 공개 Gradle graph 진단 **0/1**, 트랙 B backup/restore 각 **0/1** 그대로.
- **Alpha87 QA PASS라도 Alpha88 출시·정식 Play 생산 검증 PASS로 승격 금지.** Alpha87은 이전 UI/기능 스모크와 오프라인 저장 증거일 뿐 새 개인정보 고지 P/E null·계정/구매/AI/서버 문제를 해결하지 않는다.

## 제출

- `coordination/reports/RELEASE-004-ALPHA87-OFFLINE-QA-RESULT.md`와 `coordination/CURRENT.md`를 협업 브랜치에 일반 commit/push 후 remote SHA 대조. 앱88/runner/server/source branch는 변경하지 않는다. REVIEW로 중단하고 자동 다음 TASK 발행 금지.

**ALPHA87_OFFLINE_QA_CONDITIONAL_READY / STOP_IF_AAB_IDENTITY_OR_AVD_NETWORK_ISOLATION_UNPROVEN / AAB88_SIGN_0_OF_1 / GRADLE_PROBE_0_OF_1 / TRACK_B_HOLD / TASK_026_HOLD / TASK_028_HOLD / NO_PLAY_PUBLISH / NO_LIVE_DEPLOY / PRODUCTION_NO_GO.**
