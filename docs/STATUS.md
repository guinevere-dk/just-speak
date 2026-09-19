# STATUS.md — ‘그냥 말해’ 구현 현황 및 로드맵

- **최종 업데이트**: 2026-09-19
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

## 3. P1B 단계: JM-P1B-STAGE2-READINESS-CORRECTION (Stage 2 실행 준비도 5대 계약 교정 완료)
- **상태**: **`P1B_STAGE2_READINESS_CORRECTED` (두 개 트랙 분리, 실제 32개 픽스처 전수 순회, 실제 사람 오디오 검수 5/20 상태, 권위 있는 7대 차원 루브릭 및 120+12 리뷰 체계, 세부 스코프 서킷 브레이커 잠금 완료)**
- **완료 범위**:
  - **GEN / ASR 두 트랙 분리 운용**: `STAGE2_GEN` (240회 호출, `READY=true`, `APPROVED=false`) vs `STAGE2_ASR` (40회 호출, `READY=false`, `STATUS=BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES`).
  - **TEXT_GOLD_CORPUS_V1 실제 32개 픽스처 전수 사용**: 임의의 가상 연속 ID(`FIX-KO-01..32`) 생성을 제거하고, 원천 32개 픽스처 ID(`FIX-KO-01..07`, `FIX-EN-01..07`, `FIX-MIX-01..18`) 전수 순회.
  - **PracticeAnalysis 정확한 8개 ID 잠금**: `FIX-KO-01`, `FIX-KO-03`, `FIX-EN-01`, `FIX-EN-03`, `FIX-MIX-01`, `FIX-MIX-08`, `FIX-MIX-14`, `FIX-MIX-16` exact set 강제.
  - **ASR 실제 사람 검수 오디오(HUMAN_VERIFIED) 엄격 한정**: 합성/TTS/스크래치 오디오 원천 거부, 현재 5/20건 검수 완료 상태를 사실대로 반영하여 ASR 트랙 안전 차단.
  - **권위 있는 7대 차원 루브릭 복원**: `FACT_PRESERVATION`, `QUESTION_FIT`, `ENGLISH_NATURALNESS`, `KOREAN_TO_ENGLISH_TRANSFER_QUALITY`, `STORY_FLOW`, `COACHING_USEFULNESS`, `CORRECTION_QUALITY` (임의의 '3개 문장 제약' 기준 전면 배제).
  - **120 Unique + 12 Repeat (총 132 Review Events) 체계**: 1차 고유 120개 출력 블라인드 평가 + 2차 12개(10%) 재평가 일관성 게이트(`within_1_agreement >= 90%`).
  - **듀러블 콜 라이프사이클 및 충돌 복구 규칙**: `PLANNED -> PREPARED -> IN_FLIGHT -> RECEIVED -> COMMITTED`, 비정상 종료된 `IN_FLIGHT` 호출은 `UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION`으로 격리하여 중복 호출 차단.
  - **세부 스코프 서킷 브레이커**: Provider 레벨(인증/결제/장애), Model 레벨(접근 거부/미존재), Operation 레벨(특정 모델+오퍼레이션 스키마 거부)로 스코프 세분화.
  - **트랙별 승인 플래그 분리**: `STAGE2_GEN_BUDGET_APPROVED = false`, `STAGE2_ASR_BUDGET_APPROVED = false`.
- **외부 경계 및 무과금 준수**:
  - 신규 외부 추론 호출 0건, 추가 비용 $0.00, Stage 2 승인 플래그 엄격 false 유지.

## 4. 남은 V1 기능 (P1B 완료 이후 마일스톤)
- P1B Stage 2 (Screening) 280회 호출 실행 (사용자 별도 예산 승인 후)
- P1B Stage 3 (Confirmation) 최종 후보 2종 대조군 확정
- Jev 경량 의사결정 모델 평가 (Stage 2 레이블 산출 후)
- 최적 공급사 선정(ASR/GEN) 및 앱 프롬프트/전사 실서버 연결
- Google 로그인 및 계정 텍스트 동기화
- 이용권 결제 및 이용량 원장 관리
- 질문은행 확장 (300~500 핵심 질문 및 1,000+ 변형)
- 표현장 복습 기능 상세화 및 PDF 공부책 내보내기

## 5. V2 PENDING
- 온디바이스 음성 인식을 통한 10회 읽기 구절 하이라이트 표시
- 정교한 카드 개봉/전환 시각 효과

## 6. 다음 작업 (Next Step)
- 사용자로부터 **P1B Stage 2 Screening 실행 승인** 획득:
  - 후보군: GEN 6개 모델 + ASR 2개 모델 (`gpt-transcribe`, `gpt-4o-mini-transcribe`)
  - 호출 매트릭스: 총 280회 외부 추론 (GEN 240회 + ASR 40회, 자동 재시도 0회)
  - 휴먼 블라인드 리뷰: 사전 고정 120개 결과물
  - 예산 하드 캡: **$2.50 USD** (예상 비용 ~$1.21 USD, 보수적 봉투 ~$1.94 USD)
  - 데이터 경계: 연구용 모델(DeepSeek/Groq) 비식별 텍스트 전용, 실제 오디오 전송 절대 금지
- 사용자 승인 완료 시 Stage 2 Screening 스크립트 실행 착수 (`npx ts-node scripts/runStage2Benchmark.ts --execute`)

