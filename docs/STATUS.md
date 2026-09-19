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

## 3. P1B 단계: JM-P1B-STAGE1-CLOSEOUT (Stage 1 스모크/카나리아 공식 종료 및 토폴로지 확립)
- **상태**: **`P1B_STAGE1_PASS_WITH_EVOLVED_PROTOCOL` (Stage 1 스모크/카나리아 공식 종료, 누적 지출 $0.12704 USD)**
- **커밋**: `47e47ac` (`test(ai): record Qwen final targeted retest`), `bb09965` (`fix(ai): correct Qwen workspace identity and canonical ledger`)
- **완료 범위**:
  - **스모크/카나리아 목표 완결**:
    - 공급사 연결성, 정확한 모델 ID, 공식 엔드포인트, 구조화된 출력(`json_schema`), 로컬 계약 검증 완료.
  - **도메인 계약 토폴로지 진화**:
    - 인용문 복사(V1)에서 색인 선택 및 로컬 결정론적 구체화(V2 Evidence Reference)로의 성공적 전환.
    - OpenAI, Anthropic, DeepSeek, Groq 전용 정규화 와이어 어댑터 구축.
  - **비용 결산 및 구 지표 폐기**:
    - Stage 1 승인 한도 $2.00 중 실제 실측 누적 지출 $0.12704 USD로 경제적 완결.
    - 구 토폴로지 기준 기계적 잔여 48회 지표 공식 폐기(`DEPRECATED_OBSOLETE_TOPOLOGY`).
  - **Stage 2 Screening 6개 GEN 후보 확정**:
    - 프로덕션/품질: `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`
    - 연구용 챌린저: `deepseek-flash`, `openai/gpt-oss-120b`
    - 예비군 보존: `deepseek-v4-pro`, `openai/gpt-oss-20b`, `mistral-small-2603`, `qwen3.7-plus`
  - **보고서 발행**: `docs/P1B_STAGE1_CLOSEOUT.md`, `docs/P1B_STAGE2_SCREENING_PLAN.md`
- **외부 경계 및 무과금 준수**:
  - Stage 1 승인 scope 공식 종료, Stage 2 `NOT_STARTED` 유지 (추가 외부 호출 0건, $0.00 유지).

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
  - 후보군: GEN 6개 모델 + ASR 2개 모델
  - 호출 매트릭스: 총 280회 외부 추론 (GEN 240회 + ASR 40회, 자동 재시도 0회)
  - 예산 하드 캡: **$2.50 USD** (예상 비용 ~$1.21 USD, 보수적 봉투 ~$1.94 USD)
  - 데이터 경계: 연구용 모델(DeepSeek/Groq) 비식별 텍스트 전용, 실제 오디오 전송 절대 금지
- 사용자 승인 완료 시 Stage 2 Screening 스크립트 작성 및 단계적 실행 착수

