# RELEASE-004-PUBLIC-CAPACITY-19 — 격리 Android QA에서 비개인 AAC 원본 A1/A2 생성·검증

- **상태: READY / 사용자 한정 승인된 실제 Android QA.**
- **권장 모델: GPT-6 Astra / High.** 일회용 OS/네트워크 격리, Android MediaRecorder와 파일 identity/codec 검증이 결합되므로 보수적인 위험 판단을 권장한다. 실제 사용 모델·추론 강도는 보고서에 별도 기재.
- 브랜치 `codex/isolated-learning-transfer`. 최신 원격 fetch와 clean/ff-only 확인; 시작 기준 [CURRENT](../CURRENT.md), [CAP18 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md), [CAP18 ChatGPT REVIEW](../reports/RELEASE-004-PUBLIC-CAPACITY-18-CHATGPT-REVIEW.md), [CAP17 RESULT](../reports/RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md), `android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt`, `src/accounts/nativeVaultRecording.ts`, `src/server/accounts/m4aContainer.ts`, `tests/fixtures/capacity16`.
- **승인 근거:** 2026-11-11 사용자가 **“격리된 빈 QA 가상기기에서 Codex가 비개인 녹음 두 개를 생성”**하도록 승인했다. 이 승인으로만 CAP18의 **Android 생성/검증 0회 제한을 이번 일회용 QA 한정으로 해제**한다. **OpenAI 실제 호출/결제, 운영 프로젝트·키·한도 변경, 기존 개인 기기·파일 접근, 정식 앱/출시 빌드**는 승인하지 않았다.
- **목표:** Android OS의 실제 AAC/MPEG-4 녹음으로 **A1 연속 1~3초**, **A2 pause/resume 유효 총1~3초** 파일 2개를 생성하고 구조/디코딩/시간·해시·프로젝트 native 경로 호환성을 판정한다. 생성 불가 시 그 실패만 증명하고 즉시 중단. 실제 OpenAI provider/billing 확인까지 확대하지 않는다.

## 0. 실행 전 필수 PROVE-OR-STOP

1. 기존 SDK/emulator/system image의 출처·버전·무결성 및 별도 깨끗한 Android QA system image 이용 가능 여부를 read-only 확인한다. **신규 다운로드/설치·불명 실행파일·공급망 미검증 도구 실행 금지.** 일회용 AVD는 작업 전용 **명시된 신규 경로**에만 만들고 기존 AVD/가상기기·캐시/사용자 작업폴더/기기 파일 접근·복제·삭제 금지. 공간 부족, 현재 다른 작업 실행·자원 충돌, SDK 소유권 불명확 시 생성 전 STOP.
2. 호스트 마이크·카메라·개인 오디오/클립보드·공유 폴더·실 계정·USB/ADB 타깃과 격리한다. 실제 개인 Fold8 또는 QA Flip5 **모두 연결/접근 금지**. guest는 신규/빈 프로필이고 시험 전 Google 로그인·운영 API 설정·사용자 파일이 없음을 증명한다.
3. **네트워크 차단 정책의 실제 효력**을 호스트 수준에서 AVD 실행 전에 검문하고, 신규 빈 AVD가 부팅된 직후 외부 인터넷·내부망·host 서비스 접근 실패를 비개인 probe로 실측한다. **녹음 앱/fixture 실행 전** 이 검문을 완료한다. 단순 비행기 모드 표시나 명령행 옵션만으로 “완전 차단”이라고 쓰지 않는다. 검증된 OS 수준 경계와 별도 loopback-only ADB 제어만 허용하며, 권한 부족·차단 실측 실패 시 즉시 종료한다. 호스트 광역 방화벽/ACL/시스템 환경 임의 변경 금지.
4. **호스트 물리 마이크 입력은 절대 사용하지 않는다.** guest가 수신할 source는 재현 가능한 수학적 tone 또는 검증된 null/silent virtual source뿐이어야 한다. 가짜 음성/사람 목소리·실환경 배경음이 섞일 수 있으면 녹음하지 않는다. source signal 입력·sample rate·duration 경로가 증명되지 않으면 “Android 실제 입력 PASS” 금지.
5. 비용/자원: **신규 작업 공간 및 AVD 데이터 증가량 상한 6GiB, 최대 30분 경과, A1/A2 승인 캡처 각 최대 1회**. 측정·중단/cleanup 전략을 실행 전 기록. 임시/새 작업 소유 파일만 후보 대상으로 정확히 식별하고 기존 데이터는 손대지 않는다. 임의 삭제·광역 정리·재시도 금지. AVD 디스크/CPU/RAM 상한을 사전에 입증하지 못하면 STOP.

## 1. Android 자료 획득 — 정확히 2개

1. 최우선은 **이미 서명·해시 검증된 기존 격리 QA APK**를 **새 빈 AVD**에만 설치해 Android native `AccountVaultModule`의 start/stop, pause/resume을 호출하는 방법이다. 미지원 로그인·서버 연결·개인 파일 읽기가 필요하거나 출처/서명이 불명확하면 이 방법을 실행하지 않는다. 기존 앱88 원본·릴리스 키·runner·Play 서명/기기 설치본은 불변.
2. 위 제품 경로가 불가능하나 안전한 **독립 Android MediaRecorder 최소 harness**가 이미 검증되어 있으면 `MPEG_4 / AAC / 44100Hz / mono / 128kbps` 동일 설정으로 생성할 수 있다. 새 harness가 필수라면 별도 격리 환경·공개 소스만 이용한 **한 번의 디버그 전용 최소 harness 빌드**까지 허용하되, 기존 Android 앱/Gradle 그래프·서명 키/캐시·배포 코드는 0회 수정하고 신규 패키지 설치/네트워크/키 접근을 금지한다. 격리된 빌드 증명 불가 시 빌드 전 STOP.
3. **증거 등급을 분리:** 제품 QA APK의 실제 native method 호출·asset hash까지 입증되면 `PRODUCT_NATIVE_CAPTURE`; 동등 설정의 독립 MediaRecorder harness는 `ANDROID_MEDIARECORDER_EQUIVALENT_ONLY`. FFmpeg로 단순 생성한 파일·공유 기존 fixture·mock 테이블은 새 Android 실녹음으로 대체 불가.
4. A1 = 연속 활성 녹음 1~3초, A2 = pause/resume 포함 활성 구간 합계 1~3초. 사용자/제3자 음성0, 전화/실 계정/파일 접촉0. 파일 생성과 stop/fsync 완료를 확인한 후 **그대로의 원본 Buffer**만 복사/해시; 변환·trim·edit-list 제거·encoder metadata 수정 금지.
5. 각 파일의 source/환경, Android 버전·API/MediaRecorder 파라미터, 앱 또는 harness SHA, 종료/일시정지 시각, 파일 byte 길이·SHA256, UI/native elapsed 값(제품 경로에서 실제 관측될 때만), 저장 위치·개인성 체크·보존 정책을 기록한다. 파일당 최대 1~3초, 두 개 초과 생성 금지.

## 2. 포맷/실제 디코딩·서버 호환성 검증

- 기존 무결성·출처 확인된 **오프라인 도구**만 사용하며 새 설치/다운로드 금지. 실제 `ftyp/moov/mdat`, AAC-LC track/handler/codec, edit-list/priming/padding, metadata, `mdhd/stts/stsz/stsc/stco/co64`, chunk/sample offset 및 180초 상한을 독립 구조 방법으로 분석한다.
- 가능한 경우 출처/무결성 확인된 decoder로 파일을 **실제 AAC→PCM 완전 디코딩**하고 채널·sample rate·PCM sample 수·이상 유무를 기록한다. 구조 파서 PASS는 bitstream validity와 다르다. 두 독립 도구가 같은 FFmpeg 배포본이면 독립 codec 구현으로 과장하지 않는다.
- 테스트 전용 `inspectM4aContainer`를 **원본 byte 그대로** 실행해 ACCEPT/REJECT를 기록하되, 실제 Android 파일이 합법적인 edit-list/metadata 때문에 거부되면 그 자체가 **호환성 미충족 증거**다. 원본 수정·파서 검문 완화·더미 변환·강제 통과 금지.
- A1/A2 각각 **원본 캡처 길이/제품 UI·native elapsed(가능하면)/`stts` 시간/완전 AAC frame bound/decoded PCM**을 분리 표로 제출. pause/resume의 타이머 합계와 실제 파일 길이가 일치한다고 가정하지 않는다. provider `usage.seconds` 또는 청구액은 **NOT_TESTED**.
- 결과가 유효하면 비개인 합성 자산임을 확인한 새 SHA 고정 fixture와 작은 증거만 C등급으로 보존. 원본이 개인 음성/환경 metadata를 포함하면 Git push·공개 링크·유료 업로드 금지, 격리 경계 보존 후 BLOCKED로 종료. 기존 fixture·원본 수정0.
- 사용 가능한 실제 생성이 1개뿐이면 `PARTIAL`; 안전한 격리/디코딩이 불가능하면 `BLOCKED`. 하나를 복제해서 A1/A2 둘 다 PASS로 세지 않는다.

## 3. 검증·보존·종료

- 설치된 도구/OS·실효 격리·출력 파일의 SHA·각 단계 성공/실패·캡처 횟수·자원 사용량을 원시 근거와 함께 기록. 독립 QA 2개 성공 시 `ANDROID_AAC_CORPUS_READY_FOR_REVIEW`, 부분/차단 시 근거별 `PARTIAL/BLOCKED`. 실제 OpenAI provider/billing/운영 호환성은 `NOT_PROVEN` 유지.
- 기존 CAP17 508 PASS를 새 검증으로 재집계하지 않는다. 코드 변경이 없다면 관련 parser 테스트/TypeScript/workspace/diff만 안전하게 선택 실행. 실제 앱88/runner/server/08·기존 캐시·P12/DPAPI/키·Firebase/Play/Render·운영 DB·개인 녹음 보존. AAB/릴리스 그래프·서명 승인 소진0.
- 결과: `coordination/reports/RELEASE-004-PUBLIC-CAPACITY-19-RESULT.md`, 정규화 VALIDATION(필요 시), 신규 비개인 fixture 위치/해시 및 `coordination/CURRENT.md`로 **REVIEW** 제출; 원격 SHA 대조 후 **다음 CAP20·main 병합 없이 중단**. 시험 AVD/작업 소유 파일 정리 여부와 잔여 저장량을 명시하고 승인 외 삭제 금지.
- **실 gpt-transcribe/Terra/AI 계수·운영 API/키·실결제/Play 업로드/Render 배포·원장/프로젝트 한도 변경0.** OpenAI 전용 프로젝트/강제 cap·최대2회 실 호출 승인은 계속 OWNER_INPUT_REQUIRED.
- 기능 기본 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
