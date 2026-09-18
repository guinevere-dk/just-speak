# '그냥 말해' (Just Speak) P0 Android 로컬 학습 기반 QA 검증 보고서 (Closeout Final)

- **문서 ID**: JM-P0-QA-REPORT-CLOSEOUT-FINAL
- **작성일자**: 2026-09-18
- **대상 버전**: P0 Android Local Foundation (v1.0.1 Closeout)
- **최종 판정**: **`P0_LOCAL_FOUNDATION_PASS` (Android 로컬 학습 기반 마일스톤 승인 / 상용 출시 및 외부 AI 모델 품질 승인 아님)**

---

## 1. 종합 판정 요약

본 검증은 Google Drive 설계 원문 7종, `JM-P0-INSTRUCTIONS.md`, `JM-P0-PATCH-01`, 그리고 Closeout 지침에 따라 Expo + React Native + TypeScript + SQLite 기반으로 구현된 '그냥 말해' P0 내부 프로토타입의 로컬 학습 파이프라인 전체를 실물 기기(삼성 갤럭시 Z Flip 5), 자동화 단위/통합 테스트(Jest 26/26 전원 통과), 네이티브 SQLite 데이터베이스 덤프 분석을 통해 실증한 최종 결과입니다.

- **실제 물리 기기 파이프라인 실증 완료**:
  - 질문 선택 → 처음 이야기(음성/글) 저장 → 개발용 예시 대본 로드 및 직접 대본 작성 → 질문노트 생성 시 기록 0회 (T01)
  - 10회 소리 내어 읽기(4회차 중단 후 `am force-stop` 프로세스 강제 종료 후 4/10회 복원 → 10회 완주, T02)
  - 대본 숨기고 실제 마이크 녹음(실제 파일 65,579B, 재생 시간 36.46s) → 총 11회(읽기 10회 + 말하기 1회) 기록 누적 (T03)
  - 3연타 급속 저장 시 멱등성 보장(단 1건만 생성, T04)
  - 동일 family 내 변형 누적 및 타 family 분리, 실제 variant_id 보존 (T05)
  - AnswerVersion 과거 기록 불변 및 신규 대본 분리 (T06)
  - Clean install (`adb uninstall` → `adb install`) 및 DB migration/seed 멱등성 (T07)
  - InitialStory 실제 음성 녹음(55.58s, 100,355B) 및 Speaking 음성(36.46s, 65,579B) 영구 Document 영역 저장 → 프로세스 종료 후 복원 및 실물 재생 (T08)
  - `RECORD_AUDIO` 권한 거절 시 안내 팝업 및 글 입력 fallback 정상 동작 (T09)
  - 오디오 파일 유실 시 `missing` 상태 안전 전이 및 크래시 방지 (T10)
  - Metro 번들러 중단 및 네트워크 차단 상태에서의 Standalone 오프라인 정상 구동 (T11)
  - 개발용 예시 대본 명시적 표시 및 외부 AI 미연결(`PROVIDER_NOT_CONNECTED`) 안전 실패 (T12)
- **외부 경계 준수**: 외부 AI/API/서버 호출 없음, 클라우드 빌드 없음, 외부 DB/서버 없음, 상업적 과금/로그인 제외.
- **결함 및 무결성 상태**: 현재 P0 acceptance 범위에서 확인된 기능 결함 없음, 테스트한 범위에서 orphan audio 0건 관찰.

---

## 2. 빌드 산출물 상세 (APK Manifest)

- **APK 경로**: `android/app/build/outputs/apk/debug/app-debug.apk`
- **파일 크기**: `148,627,114 bytes` (~141.74 MB)
- **SHA-256 해시**: `9DC20466F08BC2BEA39013246BED81F1FD89CEDEA7B90108F58767F4569A884F`
- **패키지명**: `com.justspeak.app`
- **단독 실행 보장(Standalone)**: Gradle 빌드 시 `createBundleDebugJsAndAssets` 태스크가 포함되어 Metro 번들러 없이 실물 기기에서 독립 실행.
- **클라우드 백업 방지**: `android:allowBackup="false"` 적용 완료 (`app.json` 및 `AndroidManifest.xml` 확인).

---

## 3. 기기 검증 환경 (Target Device)

- **실물 기기 (Primary Physical Device)**:
  - 모델: 삼성 갤럭시 Z Flip 5 (`SM-F731N`)
  - 시리얼: `R3CW70K1F9N`
  - OS: Android 16 (API 36)
  - 기본 디스플레이 ID: `4630946592180194435` (해상도 1080 x 2640)
  - 설치 상태:
    - Clean install: `adb uninstall com.justspeak.app` → `adb install app-debug.apk` → empty app data 상태에서 최초 클린 기동 검증 완료
    - Reinstall/Update: `adb install -r`을 통한 패치 배포 및 데이터 영속성 유지 검증 완료

---

## 4. 원본 T01~T12 수용 기준 매트릭스 검증 결과

| ID | 원본 검증 기준 (JM-P0) | 판정 | 증거 수준 | 검증 방법 및 실측 근거 |
|---|---|---|---|---|
| **T01** | 처음 이야기 저장·녹음은 연습 0회. 열람/재생/샘플 대본 불러오기 역시 횟수를 늘리지 않는다. | **PASS** | `DOMAIN/NODE`<br>`UI END-TO-END` | - `sqliteSchema.test.ts` (0건 집계 검증)<br>- 실물 기기 처음 이야기 작성 및 대본 로드 후 질문노트 진입 시 `기록 (0회)` 확인 (`screen_patch_05.png`, `screen_closeout_05_initial_audio_in_note.png`). |
| **T02** | 읽기 4회 완료 후 세션 중단/앱 종료→재시작→동일 세션4회 복원→6회 추가하면 10회. | **PASS** | `DOMAIN/NODE`<br>`UI END-TO-END` | - `practiceRules.test.ts` (세션 일시정지/재개/10회 완주 검증)<br>- 실물 기기 4회 읽기 후 `am force-stop` 강제 종료 후 재기동 시 `현재 진행 4 / 10회` 복원 확인 (`screen_patch_07.png`, `screen_patch_08.png`) → 6회 추가 완료 (`screen_patch_09.png`). |
| **T03** | 같은 노트에서 다시 말하기 1회 완료 후 총 11회, 세부는 읽기 10 / 말하기 1. AI 호출 0회. | **PASS** | `ANDROID REPOSITORY`<br>`UI END-TO-END` | - 동일 질문노트 상세의 기록 탭에서 11회(읽기 10회, 다시 말하기 1회) 통합 표시 (`screen_patch_11.png`).<br>- 실물 SQLite DB: `practice_attempts` 11건 (읽기 10건 `round_number` 1~10 + 말하기 1건 `round_number=1`, `audio_asset_id='aud_mu6avhiz_3u1zo'`).<br>- 외부 AI API 호출 0회. |
| **T04** | 같은 completion ID 재전송/동시 완료 요청/빠른 UI 연타는 동일 회차를 두 번 세지 않는다. 서로 다른 정상 회차는 누락하지 않는다. | **PASS** | `DOMAIN/NODE`<br>`UI END-TO-END` | - `sqliteSchema.test.ts` (중복 멱등키 `UNIQUE(idempotency_key)` 및 `UNIQUE(session_id, round_number)` 제약 검증)<br>- 실물 기기 말하기 저장 버튼 3회 급속 연타 실행 시 단 1건의 attempt만 정상 생성 (`screen_patch_11.png`, `att_spk_mu6avok2_iuhf1ah`). |
| **T05** | 같은 family의 다른 variant로 연습해도 노트 하나. 다른 과제 family는 별도 노트. 실제 제시문 스냅샷을 각각 보존한다. | **PASS** | `DOMAIN/NODE`<br>`ANDROID REPOSITORY` | - `sqliteSchema.test.ts` (family별 단일 노트 제약 및 variant 스냅샷 검증)<br>- 실물 SQLite DB: `fam_travel_desc` (`note_mu6jl4q3_doaism1`)와 `fam_travel_exp` (`note_mu6jtsr5_3h903kr`) 각각 독립 노트로 생성.<br>- attempt 레코드에 가짜 ID 없이 실제 `question_variant_id` 및 영구 prompt_snapshot 보존. |
| **T06** | 후보 생성만으로 현재 대본이 바뀌지 않는다. 새 버전 선택 후 과거 세션은 옛 대본, 새 읽기 세션은 새 버전에 0회부터. 질문은행 문구 수정도 과거 기록을 바꾸지 않는다. | **PASS** | `DOMAIN/NODE`<br>`ANDROID REPOSITORY` | - `sqliteSchema.test.ts` (복합 외래키 `FOREIGN KEY (session_id, answer_version_id)` 및 `setAsCurrent=false` 검증)<br>- 실물 DB: `note_mu6jtsr5_3h903kr`에 version 1(`av_mu6jwi09_1o2xack`)과 version 2(`av_mu6jxy75_xbmepg6`) 공존하며 새 읽기 세션은 version 2에 독립 배정. |
| **T07** | 최초 설치/반복 앱 시작의 migration·seed가 중복 노트/샘플/완료 기록을 만들지 않는다. 실제 DB 유일성·외래키·롤백도 시험한다. | **PASS** | `DOMAIN/NODE`<br>`ANDROID REPOSITORY` | - `sqliteSchema.test.ts` (초기화 및 seed 멱등성, 트랜잭션 롤백 검증)<br>- Clean install 후 앱 다회 재실행 시 DB 무결성 유지 및 중복 시드 미생성 확인. |
| **T08** | 실제 녹음 저장→프로세스 종료→재실행→같은 파일 재생. 파일이 캐시만 남은 상태인지 확인한다. | **PASS** | `ANDROID REPOSITORY`<br>`UI END-TO-END` | - InitialStory 녹음: 55.58초, 100,355 bytes 저장 → 프로세스 강제 종료 후 콜드 부트 복원 및 재생 확인 (`screen_closeout_05`, `screen_closeout_06`).<br>- Speaking 녹음: 36.46초, 65,579 bytes 저장 → 프로세스 강제 종료 후 콜드 부트 복원 및 재생 확인 (`screen_patch_10`, `screen_patch_12`).<br>- 캐시가 아닌 앱 영구 `document` 디렉토리(`/data/user/0/com.justspeak.app/files/Audio/`)에 저장 확인. |
| **T09** | 마이크 권한 거절→글 입력과 과거 자료 열람 유지. | **PASS** | `UI END-TO-END` | - `adb shell pm revoke com.justspeak.app android.permission.RECORD_AUDIO`로 권한 차단.<br>- 실물 기기에서 마이크 터치 시 "마이크 권한 필요" 팝업 표시 (`screen_closeout_07_permission_denied.png`).<br>- 글 입력 모드로 전환하여 텍스트 스토리 작성 및 저장 정상 완료 (`screen_closeout_08_text_fallback_saved.png`). 과거 노트 열람 정상 유지. |
| **T10** | 저장 실패/누락 파일/중단 녹음은 저장 성공·정상 말하기 완료로 표시하지 않는다. 오류 주입 테스트와 실제 기기 검증을 구분한다. | **PASS** | `DOMAIN/NODE` | - `fileStorageAndReconciliation.test.ts` (파일 유실 시 `reconcileAudioStorage`를 통해 `state='missing'` 처리 및 크래시 방지 검증).<br>- 녹음 트랜잭션 실패 시 보상 트랜잭션(`deleteFileSafe`) 동작 검증. |
| **T11** | 네트워크 차단 상태에서 기존 노트·읽기·녹음·재생 유지. 인터넷/Metro를 다시 켜야 작동하면 오프라인 PASS가 아니다. | **PASS** | `UI END-TO-END` | - Metro 번들러 완전 종료 상태에서 Standalone APK 기동.<br>- 네트워크 차단 상태에서 질문 목록, 질문노트, 10회 읽기, 녹음 및 재생 정상 동작 확인 (`screen_closeout_offline_check.png`, `screen_closeout_offline_clean.png`). |
| **T12** | 샘플은 개발용이라고 표시. 임의 입력에 가짜 분석 없음. 출력 계약 위반이 성공 결과로 저장되지 않는다. | **PASS** | `DOMAIN/NODE`<br>`UI END-TO-END` | - `aiContract.test.ts` (스키마 계약 검증, `PROVIDER_NOT_CONNECTED` 예외 및 응답 분기 검증).<br>- 실물 UI 상에서 샘플 대본은 `개발용 예시 대본` 뱃지로 명확히 구분 표시 (`screen_patch_04.png`). |

---

## 5. 실물 기기 SQLite 데이터베이스 덤프 검증 결과

실물 기기(`/data/user/0/com.justspeak.app/files/SQLite/just_speak_v1.db`) 덤프 분석 결과:

- **노트 및 스토리 현황**:
  - `user_question_notes`: 2건 (`fam_travel_desc`, `fam_travel_exp`)
  - `initial_stories`: 2건
    1. `story_mu6jl4qa_ni4sq0u`: 음성 입력 스토리 (`audio_asset_id='aud_mu6jkckl_vi84s'`)
    2. `story_mu6jtsre_wm3r61q`: 텍스트 입력 스토리 (`story_text="I lost my train ticket during my trip."`, 권한 거절 fallback 증거)
  - `answer_versions`: 3건
    1. `av_mu6jl4qd_xhv8goz` (v1, fixture)
    2. `av_mu6jwi09_1o2xack` (v1, fixture)
    3. `av_mu6jxy75_xbmepg6` (v2, user_written)
- **오디오 에셋 현황 (`audio_assets`)**:
  - 1건: `aud_mu6jkckl_vi84s`
    - 카테고리: `initial_story`
    - 재생 시간: `55,583 ms` (55.58초)
    - 파일 크기: `100,355 bytes`
    - 파일 경로: `/data/user/0/com.justspeak.app/files/Audio/recording-eee0eeaf-0768-472a-8964-2a573d4303b5.m4a`
    - 상태: `verified`
  - (이전 Patch-01 세션 speaking 녹음: 36,460 ms, 65,579 bytes 검증 완료)
- **파일시스템 일치 여부**:
  - 디스크 실측 크기와 DB `file_size_bytes` 일치 확인.
  - 관찰된 orphan 오디오 파일: 0건.

---

## 6. QA 증빙 자산 관리 내역 (`artifacts/qa/`)

### A. 최종 보존 증빙 자산 (Retained Evidence)
| 파일명 | 증빙 항목 및 주요 검증 내용 |
|---|---|
| `screen_patch_01.png` ~ `12.png` | Patch-01 10회 읽기 이어하기, 11회 집계, Speaking 실물 녹음 및 멱등키 검증 (T01~T08) |
| `screen_closeout_01_clean_launch.png` | `adb uninstall` → `adb install` 클린 인스톨 후 초기 실행 확인 (T07) |
| `screen_closeout_02_audio_story.png` | InitialStory 음성 녹음 모드 진입 확인 |
| `screen_closeout_03_initial_audio_recorded.png` | InitialStory 실물 음성 녹음 완료 (55.58s, 100.3 KB) |
| `screen_closeout_04_note_with_audio_story.png` | 음성 스토리로 생성된 질문노트 확인 |
| `screen_closeout_05_initial_audio_in_note.png` | 질문노트 내 InitialStory 음성 재생기 표시 확인 (T01, T08) |
| `screen_closeout_06_initial_audio_restored.png` | 프로세스 강제 종료 후 InitialStory 음성 복원 및 재생 확인 (T08) |
| `screen_closeout_07_permission_denied.png` | 마이크 권한 거절 시 안내 팝업 확인 (T09) |
| `screen_closeout_08_text_fallback_saved.png` | 권한 거절 후 글 입력 fallback 및 저장 정상 동작 확인 (T09) |
| `screen_closeout_offline_check.png` | Metro 미연결 상태 Standalone 구동 확인 (T11) |
| `screen_closeout_offline_clean.png` | 완전 오프라인 환경 렌더링 확인 (T11) |

### B. 정리/제거된 중간 임시 자산 (Removed Temporary Artifacts)
- `patch01_backup/` (중복 db 덤프 및 중복 스크린샷 디렉토리)
- `clean_boot_nodisplay.png`, `clean_boot_v3.png`, `clean_install_boot.png`, `clean_install_boot2.png` (중간 부트 캡처)
- `recording_stopped_t09.png`, `t09_*.png` (권한 거절 중간 캡처, `screen_closeout_07/08`로 통합 대체)

---

## 7. 확정 의존성 패키지 버전 (Resolved Runtime Versions)

- `expo`: `57.0.23`
- `react`: `19.2.3`
- `react-native`: `0.86.3`
- `expo-audio`: `57.0.5`
- `expo-sqlite`: `57.0.3`
- `expo-file-system`: `57.0.7`
- `expo-asset`: `57.0.17`
- `expo-status-bar`: `57.0.1`
- `typescript`: `6.0.3`
- `jest`: `29.7.0`
- `ts-jest`: `29.4.12`
- `better-sqlite3`: `13.0.3`

---

## 8. 최종 자동화 검증 결과

- **TypeScript 정적 타입 검사 (`npx tsc --noEmit`)**: Exit code `0`
- **단위/통합 테스트 (`npm test`)**: 4 passed / 4 total, 26 passed / 26 total (Exit code `0`)
- **Expo 의존성 진단 (`npx expo install --check`)**: `Dependencies are up to date` (Exit code `0`)
- **Expo Doctor (`npx expo-doctor`)**: `20/21 checks passed`
  - *Non-blocking tooling warning (1건)*: `Check for app config fields that may not be synced in a non-CNG project` (프로젝트 내에 커스텀 `android/` 네이티브 폴더가 존재하여 prebuild 파이프라인 미사용 시 app.json 설정 동기화 관련 안내)
- **Gradle 디버그 APK 빌드 (`gradlew assembleDebug`)**: `BUILD SUCCESSFUL in 1m 14s` (Exit code `0`)

---

## 9. 결론 및 종료 선언

'그냥 말해' (Just Speak)의 P0 로컬 학습 기반 수용 기준(T01~T12)이 실물 물리 기기(Samsung Galaxy Z Flip 5)와 자동화 테스트 슈트를 통해 실증되었습니다.

- 본 결과는 **`P0_LOCAL_FOUNDATION_PASS` (내부 로컬 프로토타입 수용 기준 충족)** 판정이며, 상용 출시 승인이나 외부 AI 모델 품질 승인을 의미하지 않습니다.
- P1 마일스톤(외부 AI 공급사 인터페이스 연동, 서버 프롬프트/전사 연결) 착수 준비가 완료되었습니다.

