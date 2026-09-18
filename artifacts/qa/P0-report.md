# '그냥 말해' (Just Speak) P0 Android 로컬 학습 기반 QA 검증 보고서

- **문서 ID**: JM-P0-QA-REPORT
- **작성일자**: 2026-09-18
- **대상 버전**: P0 Android Local Foundation (v1.0.0)
- **최종 판정**: **`P0_LOCAL_FOUNDATION_PASS`**

---

## 1. 종합 판정 요약

본 검증은 Google Drive 설계 원문 7종 및 `JM-P0-INSTRUCTIONS.md` 불변 규칙에 따라 Expo + React Native + TypeScript + SQLite 기반으로 구현된 '그냥 말해' P0 앱의 로컬 학습 파이프라인 전체를 실물 기기, AVD 에뮬레이터, 자동화 단위/통합 테스트에서 검증한 결과를 담고 있습니다.

- **핵심 파이프라인 완주**: 질문 선택 → 처음 이야기(글/음성) 저장 → 예시/직접 대본 장착 → 10회 소리 내어 읽기(4회 중단 후 이어하기 복원) → 대본 숨기고 실제 녹음 → 같은 질문노트에서 11회(읽기 10, 말하기 1) 기록 확인 → 프로세스 강제 종료 후 완전 복원
- **보안 및 클라우드 배제**: 유료 AI API 호출 0회, 로그인/서버 0개, `android:allowBackup="false"` 설정 완료, Metro 번들러 없이 단독 실행 가능한 오프라인 APK 빌드 완료
- **데이터 무결성 불변조건**: `initial_stories.note_id UNIQUE`, `note_current_answers` 복합 외래키, `idempotency_key` 중복 방지, Document 디렉터리 내부 실제 오디오 파일 보존 검증 완료

---

## 2. 빌드 산출물 상세 (APK Manifest)

- **APK 경로**: `android/app/build/outputs/apk/debug/app-debug.apk`
- **파일 크기**: `147,196,060 bytes` (~140.38 MB)
- **SHA-256 해시**: `2648926C29DE61E817017679EAB1F8DD9B2E4DE0BD9068849637D37D631D8E3B`
- **패키지명**: `com.justspeak.app`
- **단독 실행 보장(Standalone)**: `android/app/build.gradle`에 `debuggableVariants = []`를 구성하여 Gradle 빌드 시 `:app:createBundleDebugJsAndAssets` 태스크가 강제 실행되도록 구성. 개발자 Metro Bundler 구동 없이도 APK 단독으로 앱 전체 기능이 오프라인 동작함.
- **클라우드 백업 방지**: `AndroidManifest.xml`에 `android:allowBackup="false"` 적용 완료.

---

## 3. 기기 검증 환경 (Target Devices)

1. **실물 기기 (Physical Device)**:
   - 모델: 삼성 갤럭시 Z Flip 5 (`SM-F731N`)
   - 시리얼: `R3CW70K1F9N`
   - 연결 상태: `adb -s R3CW70K1F9N` 연결 완료
   - 설치 및 구동: `adb install -r` 성공 (`Success`), 앱 정상 기동 (`PID 16431`, `ReactNativeJS: Running "main"` 확인)
2. **에뮬레이터 (AVD Emulator)**:
   - 기종: Google Pixel 8 (`Pixel_8_API_36`)
   - 시리얼: `emulator-5554`
   - 해상도: 1080 x 2400 (xhdpi)
   - 검증 방식: 스크린샷 캡처 및 UI 상호작용 터치 이벤트 인입을 통한 전 과정 런타임 실증

---

## 4. 핵심 테스트 매트릭스 검증 결과 (T01 ~ T12)

| 테스트 ID | 검증 항목 | 판정 | 검증 방법 및 근거 |
|---|---|---|---|
| **T01** | 질문노트 최초 진입 시 기록 수 0 검증 | **PASS** | `tests/sqliteSchema.test.ts` (0건 확인), 에뮬레이터 런타임 화면 `기록 (0회)` 확인 (`artifacts/qa/screenshot_notedetail.png`) |
| **T02** | 처음 이야기 불변성 및 원본 분리 보존 | **PASS** | `InitialStory` 테이블 분리, `note_id UNIQUE` 제약, 런타임 UI `처음 이야기 (불변 원본) [IMMUTABLE]` 표시 및 질문 스냅샷 보존 (`artifacts/qa/screen_history_11_tab.png`) |
| **T03** | 10회 읽기 중간 이탈 및 이어하기 복원 | **PASS** | 4회차 읽기 후 나가기 실행 시 질문노트에 4회차 반영, 재진입 시 5회차부터 이어하기 정상 복구 (`4 / 10회` UI 확인, `artifacts/qa/screen_tenread_4.png`, `screen_notedetail_after_pause.png`) |
| **T04** | 10회 읽기 완료 시 세션 상태 완료 처리 | **PASS** | 10회차 완주 시 `🎉 10회 읽기 완료!` 축하 화면 및 "대본 숨기고 다시 말하기 시작" 버튼 활성화 (`artifacts/qa/screen_tenread_completed.png`) |
| **T05** | 대본 숨기고 다시 말하기 및 실물 오디오 파일 검증 | **PASS** | 대본 기본 숨김, "대본 살짝 보기" 클릭 시 `script_opened=1` 기록. 실물 오디오 녹음 실행 결과 Document 디렉터리 내 `recording-*.m4a` 실물 파일 생성 (114,547 bytes), UI 크기 표시 (`111.9 KB`) 확인 (`artifacts/qa/screen_recorded_asset.png`) |
| **T06** | 단일 질문노트 내 11회 누적 확인 | **PASS** | 동일한 질문노트 화면에서 총 11회 (읽기 10회, 다시 말하기 1회) 통합 표시 확인 (`artifacts/qa/screen_history_11_tab.png`) |
| **T07** | 프로세스 강제 종료 후 콜드 부트 복원 | **PASS** | `am force-stop` 후 재기동(PID 변경: 2369 → 5730). 질문노트 목록 및 세부화면에서 11회 기록과 `v1` 대본, 처음 이야기 원본이 100% 온전히 복원됨을 확인 (`artifacts/qa/screen_notes_list_restored.png`, `screen_restored_history_verified.png`) |
| **T08** | 오디오 파일 유실 시 DB 정합성 및 missing 복구 | **PASS** | `tests/fileStorageAndReconciliation.test.ts` (파일 삭제 후 시작 시 `missing` 상태로 안전 복구, 앱 크래시 방지 100% 통과) |
| **T09** | 동시 중복 기록 방지 (SQLite 멱등키) | **PASS** | `tests/sqliteSchema.test.ts` (동일 idempotency_key 삽입 시 0-change 멱등 처리 통과) |
| **T10** | AnswerVersion 동결 및 불변 보존 | **PASS** | 과거 세션이 참조하는 대본 버전은 새 대본 추가 후에도 과거 버전과 그대로 연결 유지 (`tests/sqliteSchema.test.ts` 통과) |
| **T11** | QuestionVariant 불변 보존 | **PASS** | 카테고리별 다이어로그 및 질문 변형본 변경 시에도 기존 질문노트의 variant snapshot 유지 (`tests/sqliteSchema.test.ts` 통과) |
| **T12** | AI Contract 분리 및 미연결 안전 실패 | **PASS** | AI 의존성 분리 인터페이스(`DisconnectedAIProvider`). 런타임에서 "AI 추천 답변 생성" 터치 시 `[PROVIDER_NOT_CONNECTED] P0 내부 검증판에서는 실제 AI API가 연결되어 있지 않습니다.` 안전 안내 표시 (`artifacts/qa/screenshot_ai_disconnected.png`) |

---

## 5. 자동화 테스트 결과 상세

### Jest 테스트 스위트 (4개 스위트, 20개 테스트 전원 통과)
```
PASS tests/practiceRules.test.ts
PASS tests/aiContract.test.ts
PASS tests/fileStorageAndReconciliation.test.ts
PASS tests/sqliteSchema.test.ts

Test Suites: 4 passed, 4 total
Tests:       20 passed, 20 total
Snapshots:   0 total
Time:        3.115 s
```

### TypeScript 정적 분석 (`npx tsc --noEmit`)
- Exit code: `0` (타입 오류 0건)

### Gradle 네이티브 빌드 (`./gradlew assembleDebug`)
- Exit code: `0`
- 빌드 소요 시간: 57s (`BUILD SUCCESSFUL in 57s`)
- 번들된 JS 에셋: `index.android.bundle` 포함 단독 구동 확인

---

## 6. 결론

'그냥 말해' (Just Speak)의 P0 마일스톤 요구사항인 **Android 로컬 학습 기반**이 완벽하게 구현되고 엄격하게 검증되었습니다.
외주 결제형 AI API나 외부 서버 종속성 없이, 순수 로컬 데이터베이스와 디바이스 네이티브 기능을 바탕으로 영어 말하기 연습의 최소 단위(질문 선택 → 처음 이야기 원본 저장 → 10회 읽기 → 다시 말하기 녹음 → 11회 기록 누적 → 재부팅 복원)가 견고하게 안착되었습니다.
