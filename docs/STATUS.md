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

## 3. P1B 단계: JM-P1B-COMPLIANCE-COST-PATCH (미성년자 정책 게이트, 영구 가격, 결정론적 비용 및 안드로이드 계약 패치)
- **상태**: **`P1B_READY_FOR_USER_BUDGET_APPROVAL` (정책·단가 패치 완료 / 사용자 예산 및 데이터 처리 승인 대기)**
- **완료 범위**:
  - **제품 연령 요구사항 하드 게이트 확립 (`PRODUCT_SUPPORTS_USERS_UNDER_18 = true`)**:
    - Google Generative AI 표준 약관상 만 18세 미만 이용 금지 제약으로 인해 Google 모델(`gemini-3.5-transcribe`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`)을 상용 프로덕션 후보에서 전면 제외하고 `RESEARCH_ONLY`로만 등록 (프로덕션 위너 선정 불가).
    - OpenAI 및 Anthropic 모델은 `ELIGIBLE_WITH_REQUIREMENTS`로 분류하고 보호자 동의 및 안전 규정 준수 메타데이터 명시.
    - Android 온디바이스는 `ELIGIBLE`로 등록.
  - **Anthropic Claude Sonnet 5 영구 단가 교정**:
    - 2026-08-10 공식 업데이트 기준 영구 표준 단가 입력 $2.00 / 출력 $10.00 (per 1M 토큰) 확정 적용 ($3/$15 복귀 아님).
  - **Android On-Device SpeechRecognizer 엄격 계약 확립**:
    - `SpeechRecognizer.isOnDeviceRecognitionAvailable(context) == true` 및 `createOnDeviceSpeechRecognizer(context)` 팩토리 메서드 호출 계약 강제.
    - 일반 `createSpeechRecognizer`의 로컬 계상 금지 및 미지원 시 `LOCAL_ASR_STATUS = 'NOT_AVAILABLE'` 처리.
  - **호출 매트릭스 재산출 (연구 전용 모델 제외)**:
    - Stage 1 (Smoke): 10 Cloud ASR + 32 Gen Answer + 16 Analyze Practice = **58회 billable calls**, 최대 5회 local runs.
    - Stage 2 (Screening): 40 Cloud ASR + 128 Gen Answer + 32 Analyze Practice = **200회 billable calls**, 최대 20회 local runs.
  - **결정론적 비용 산출 헬퍼 구현 (`calculateEstimatedEnvelopeCost`)**:
    - Stage 1: **~$0.59 USD** ($0.59273)
    - Stage 2: **~$2.01 USD** ($2.01220)
    - `TelemetryLog`에 추론 모드(`reasoning_mode`), 토큰 실측(`actual_input_tokens`, `actual_output_tokens`, `reasoning_tokens`), 실측 비용(`actual_provider_cost`) 기록 필드 추가.
  - **Google 데이터 처리 사실 관계 교정**:
    - "Paid Tier = Zero Data Retention 보장" 허위 등치 문구 제거. Paid Services는 모델 학습에 사용되지 않으나 abuse monitoring 목적 로깅 가능, Unpaid Services는 학습/인간검수 가능함을 명확히 구분.
  - **P0 해시 역사 서술 정밀화**:
    - "현재 repository/object DB 및 확인 가능한 기록에서 tag 이동 증거가 발견되지 않았다"는 증거 기반(evidence-bound) 서술 적용 (P0 태그 불변 유지).
  - **종합 자동화 테스트 슈트**:
    - 8개 스위트, 86개 테스트 전원 통과 (P0·P1A 회귀 100% 통과).
- **외부 경계 및 무과금 준수**:
  - 외부 유료 AI API 호출 0건, API 키 미사용, 실제 지출 $0.00 유지.
  - P1B Stage 1은 시작하지 않았으며 사용자 예산 승인 대기 상태 유지.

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
- 사용자에게 프로덕션 적격 ASR/GEN 후보 모델, 2026-09-18 확정 단가, Stage 1(58회, ~$0.59) / Stage 2(200회, ~$2.01) 예상 비용 봉투 제시 후 유료 벤치마크 예산 승인 획득

