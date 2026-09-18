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

## 3. P1B 단계: JM-P1B-BENCHMARK-READINESS-REAUDIT (실험 3계층 분리 및 벤치마크 준비 재감사)
- **상태**: **`P1B_READY_FOR_USER_BUDGET_APPROVAL` (재감사 완료 / 사용자 예산 및 데이터 처리 승인 대기)**
- **완료 범위**:
  - P0 해시 정합성 규명: 실제 태그 대상 커밋 `110de15052a3c9ba25c4c6a58bb23114241203f5`, 태그 객체 `130b8ceb54853bd3514201ed96759880e3c2c493`, 과거 메모의 `110de15b...`는 오탈자로 인한 유령(phantom) 해시임을 Git DB 전수 조사로 입증
  - 3계층 실험 아키텍처 분리: P1B-ASR(음성 전사 단독), P1B-GEN(텍스트 대본/코칭 단독), P1B-E2E(결합 파이프라인)
  - `AUDIO_GOLD_CORPUS_V1` 20개 오디오 클립 매니페스트 및 캡처 방법론(자연발화 vs 프롬프트 vs 스크립트 엣지케이스, 골드 상태 생애주기) 확립 (`tests/ai-quality/audio/`)
  - A1~A7 ASR 독립 평가 지표 및 `SEMANTIC_REVERSAL` 하드 게이트 구현 (`src/ai/evaluation/asrMetrics.ts`)
  - 2026-09-18 공식 문서 스냅샷 기준 활성 후보 모델 레지스트리 재검증 (`src/ai/benchmark/modelRegistry.v1.ts`):
    - ASR 전용 3개 클라우드(`gemini-3.5-transcribe`, `gpt-transcribe`, `gpt-4o-mini-transcribe`) + 로컬 온디바이스(`android-speech-recognizer`)
    - GEN 확정 6개 후보(`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`)
    - 퇴역 모델(`claude-3-7-sonnet-20250219`, `claude-3-5-haiku-20241022`, `claude-3-5-sonnet`) 실행 대상 영구 배제
  - 과금 단위 분리(Cloud ASR vs Local ASR vs Gen Answer vs Analyze Practice) 호출 매트릭스 및 보수적 비용 봉투 산출
  - 공급사별 데이터 처리 정책(Google Paid Tier 강제 등) 및 재감사 프로토콜 명세서 작성 (`docs/P1B_BENCHMARK_PROTOCOL.md`)
  - 종합 자동화 테스트 슈트 (8개 스위트, 73개 테스트 전원 통과 / P0·P1A 100% 회귀 통과)
- **외부 경계 및 무과금 준수**:
  - 외부 유료 AI API 호출 0건, API 키 미사용, 비용 $0.00 유지
  - 실제 API 벤치마크는 사용자 예산 및 데이터 정책 승인 전까지 일절 실행하지 않음

## 4. 남은 V1 기능 (P1B 승인 이후 마일스톤)
- P1B 유료 벤치마크 실행: 사용자 예산 승인 후 Stage 1 -> Stage 2 -> Stage 3 단계적 실행
- 최적 공급사 선정(ASR/GEN) 및 실서버 프롬프트/전사 연결
- Google 로그인 및 계정 텍스트 동기화
- 이용권 결제 및 이용량 원장 관리
- 질문은행 확장 (300~500 핵심 질문 및 1,000+ 변형)
- 표현장 복습 기능 상세화 및 PDF 공부책 내보내기

## 5. V2 PENDING
- 온디바이스 음성 인식을 통한 10회 읽기 구절 하이라이트 표시
- 정교한 카드 개봉/전환 시각 효과

## 6. 다음 작업 (Next Step)
- 사용자에게 ASR/GEN 후보 모델, 2026-09-18 단가, Stage 1/2 예상 비용 상한 제시 후 유료 벤치마크 예산 승인 획득

