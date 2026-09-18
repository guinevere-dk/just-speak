# STATUS.md — ‘그냥 말해’ 구현 현황 및 로드맵

- **최종 업데이트**: 2026-09-18
- **현재 브랜치**: `p1-ai-quality-spike`

## 1. P0 단계: JM-P0-CLOSEOUT (Android 로컬 학습 기반 수용 기준 실증 완료)
- **최종 상태**: **`P0_LOCAL_FOUNDATION_PASS` (FROZEN PASS / 불변 봉인)**
- **Git 해시 구분**:
  - **Target Commit Hash**: `110de15052a3c9ba25c4c6a58bb23114241203f5` (`110de15`)
  - **Annotated Tag Object Hash**: `130b8ceb54853bd3514201ed96759880e3c2c493`
  - **Tag 명**: `jm-p0-local-foundation-pass`
- **완료 범위**:
  - Expo SDK 57 + React Native 0.86.3 + TypeScript 환경 구축
  - SQLite 영속 데이터 모델 및 마이그레이션 (엄격한 복합 외래키, 순차 round 제약, 유일성, 멱등키 제약)
  - `initial_stories` (질문노트당 1개 불변 원본)와 `answer_versions` 완전 분리
  - 가짜 Variant ID 완전 제거 및 실제 QuestionVariant ID(`var_travel_desc_1`) 참조
  - Reading(10회 순차 강제) 및 Speaking(독립 세션, 멱등키 `speak:<noteId>:<answerVersionId>:<clientActionId>`) 세션 분리
  - 오디오 파일 실패 시 보상 트랜잭션(정리 콜백) 및 `INSERT INTO audio_assets`
  - 실제 오디오 `duration_ms > 0`, `file_size_bytes > 0` 엄격 기록 (InitialStory: 55.58s, 100,355B / Speaking: 36.46s, 65,579B)
  - 새 대본 추가 시 `setAsCurrent = false` 적용
  - 자동화 테스트 슈트 (4개 스위트, 26개 테스트 전원 통과)
  - Standalone Clean APK 빌드 (`SHA-256: 9DC20466F08BC2BEA39013246BED81F1FD89CEDEA7B90108F58767F4569A884F`)
  - 실물 기기(삼성 갤럭시 Z Flip 5, `R3CW70K1F9N`) T01~T12 런타임 QA 및 SQLite DB 덤프 검증 완료
  - `RECORD_AUDIO` 권한 거절 시 안내 및 글 fallback 동작 실증
  - Metro 및 네트워크 미연결 Standalone 오프라인 동작 실증
- **개발용 Fixture / 경계**:
  - 질문 5개 Family, 10개 Variant 시드 데이터
  - 명시적 "개발용 예시 대본 불러오기" 동작 시 대본만 채워지고 사용자 이야기 원본 보존
  - 임의 입력에 가짜 분석을 생성하지 않고 `PROVIDER_NOT_CONNECTED` 상태 유지

## 2. P1A 단계: JM-P1A-AI-QUALITY-SPIKE (AI 품질 스파이크 및 계약 확립)
- **상태**: **`P1A_AI_QUALITY_SPIKE_PASS` (PASS / 확립 완료)**
- **기준 P1A 커밋**: `d812900`
- **완료 범위**:
  - 공급사 독립적 AI 계약 (`src/ai/contracts/`: 공통, 전사, 대본생성, 연습분석, 텔레메트리, 전사계보)
  - 전사 원본(`TranscriptRaw`)과 사용자 수정본(`TranscriptCorrected`)의 분리 및 불변 계보 모델
  - `TEXT_GOLD_CORPUS_V1` 32개 텍스트 픽스처 코퍼스 구축 (한국어 7, 영어 7, 한영 혼합 18 / 교차 검증)
  - F1~F7 품질 평가 루브릭 및 CRITICAL(`0 / N observed critical failures`)/MAJOR/MINOR 체계
  - 허위 인용 차단, 표현수 제한(<=3), 관리필드 침범 차단 런타임 검증기 구현
  - 결정론적 가상 프로바이더(`FakeAiQualityProvider`) 구현
  - 자동화 테스트 슈트 (7개 스위트, 49개 테스트 전원 통과 / P0 26개 100% 회귀 통과)
  - P1A 기술 명세서 작성 (`docs/P1A_AI_QUALITY_SPIKE.md`)
- **외부 경계 준수**:
  - 외부 유료 AI API 호출 0건, API 키 요구/저장 없음, 비용 0원 유지
  - P0 SQLite DB 스키마 및 Git 태그(`jm-p0-local-foundation-pass`) 불변 유지

## 3. P1B 단계: JM-P1B-STAGE1-DURABLE-AUDIO-EXPORT (오디오 영속화, SAF 번들 내보내기 및 PC 가져오기 구축)
- **상태**: **`P1B_DURABLE_AUDIO_EXPORT_INFRASTRUCTURE_READY` (오디오 영속화 및 SAF 내보내기/PC 가져오기 인프라 구축 완료)**
- **커밋**: `19e324d` (`fix(ai): correct adb binary path in importStage1AudioBundle`), `ccb4c31` (`feat(ai): persist and export P1B stage1 audio bundle`)
- **완료 범위**:
  - **컴포넌트 휘발성 버그 진단 (`CAPTURE_STATE_WAS_EPHEMERAL`)**:
    - `DevAudioCaptureScreen.tsx`에서 검수 상태 및 전사 텍스트가 React `useState` 메모리에만 존재하여 앱 재로드 시 리셋되던 문제 진단.
  - **오디오 캡처 영속화 서비스 구현 (`src/ai/benchmark/stage1CaptureStorage.ts`)**:
    - 앱 문서 디렉터리(`just-speak-benchmark/stage1_capture_state.json`)에 피스처별 상태, 실제 음성 URI, 전사 텍스트, 시간, 바이트 크기, 필수 보존 토큰 상태 즉시 직렬화 저장.
    - 앱 재시작 시 자동 복원 및 물리 파일 유실(`NEEDS_RECAPTURE`), 전사 누락(`NEEDS_HUMAN_REVERIFICATION`) 자동 감지.
  - **Android Storage Access Framework (SAF) 내보내기 구현 (`src/ai/benchmark/stage1BundleExporter.ts`)**:
    - 5개 피스처가 모두 `HUMAN_VERIFIED`이고 유효한 경우에만 동작하는 하드 게이트 적용.
    - Android 시스템 디렉터리 피커(`requestDirectoryPermissionsAsync`)를 통해 사용자가 지정한 외부 폴더(`Download/just-speak-stage1/`)로 5개 `.m4a` 파일(바이트 원본)과 `stage1_gold_manifest.json` 내보내기.
  - **PC 무결성 검증 및 로컬 가져오기 스크립트 구현 (`scripts/importStage1AudioBundle.ts`)**:
    - 5개 오디오 존재 여부, 비어있지 않은 전사, SHA-256 해시 계산, `.local-ai-benchmark-audio/stage1/` 복사 및 Git 무시(`gitignore`) 확인.
    - `--pull-adb` 옵션을 통해 `/sdcard/Download/just-speak-stage1/`에서 원클릭으로 직접 가져오기 지원.
  - **자동화 테스트 슈트 확장**:
    - 11개 스위트, 134개 테스트 전원 통과 (`tests/ai-quality/durableAudioExport.test.ts` 추가).
- **외부 경계 및 무과금 준수**:
  - 외부 유료 AI API 호출 0건, API 키 미사용, 실제 지출 $0.00 유지.
  - Stage 1 실행 대기 및 Stage 2 `NOT_STARTED` 유지.

## 4. 남은 V1 기능 (P1B 완료 이후 마일스톤)
- P1B Stage 1 실제 네트워크 실행 (기기 번들 내보내기 -> PC 가져오기 -> 환경변수 설정 후)
- P1B Stage 2 (Screening) 및 Stage 3 (Finalist) 단계적 실행
- 최적 공급사 선정(ASR/GEN) 및 실서버 프롬프트/전사 연결
- Google 로그인 및 계정 텍스트 동기화
- 이용권 결제 및 이용량 원장 관리
- 질문은행 확장 (300~500 핵심 질문 및 1,000+ 변형)
- 표현장 복습 기능 상세화 및 PDF 공부책 내보내기

## 5. V2 PENDING
- 온디바이스 음성 인식을 통한 10회 읽기 구절 하이라이트 표시
- 정교한 카드 개봉/전환 시각 효과

## 6. 다음 작업 (Next Step)
- 안드로이드 기기 화면에서 P1B Audio Capture 진입 후 5개 녹음 청취 및 검수 확정 -> "📦 Stage 1 번들 내보내기" 탭하여 `Download/just-speak-stage1`로 내보내기
- PC에서 `npx ts-node scripts/importStage1AudioBundle.ts --pull-adb` 실행하여 `.local-ai-benchmark-audio/stage1/`로 무결성 검증 가져오기 완료
- 터미널 환경변수 설정 후 58회 실측 스모크 벤치마크 실행 (`npx ts-node scripts/runStage1Benchmark.ts --execute`)

