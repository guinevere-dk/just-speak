# P1A_AI_QUALITY_SPIKE.md — ‘그냥 말해’ AI 품질 스파이크 및 계약 명세

- **문서 ID**: JM-P1A-AI-QUALITY-SPIKE
- **작성일자**: 2026-09-18
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 P0 커밋**: `110de15052a3c9ba25c4c6a58bb23114241203f5` (Annotated Tag Object: `130b8ceb54853bd3514201ed96759880e3c2c493`, Tag: `jm-p0-local-foundation-pass`)
- **판정**: **`P1A_AI_QUALITY_SPIKE_PASS` (AI 파이프라인 계약, 32개 벤치마크 코퍼스, 평가 루브릭 및 런타임 방어체계 확립 완료)**

---

## 1. 목적 (Purpose)

P1A의 목적은 실제 외부 AI API(Gemini, OpenAI, Claude 등)를 앱에 붙이거나 비용을 발생시키는 것이 아니다.
실제 API를 연결하기 전에 다음의 언어적 위험 요소를 사전에 안전하게 검증하고 통제할 수 있는 **공급사 독립적(provider-independent) 벤치마크 기준, 계약(Contract), 런타임 검증 체계**를 확립하는 것이다.

1. **한국어 발화** (순수 한국어 이야기)
2. **영어 발화** (순수 영어 발화)
3. **한국어+영어 혼합 발화** (외래어, 영단어 섞인 발화)
4. **자기 정정** (말하다가 스스로 수정: "A... 아니 B")
5. **부정 표현** (취소, 불가능, 방문하지 않음, 먹지 않음)
6. **숫자** (연도, 날짜, 가격, 기간, 나이)
7. **고유명사** (지명, 브랜드, 인명, 작품명)
8. **불완전한 문장** (말줄임표, 종결되지 않은 구어)

**핵심 불변 원칙**:
> 사용자가 발화하지 않은 사건, 감정, 대화, 이유, 숫자를 AI가 임의로 새로 만들어내는(Hallucination) 것은 **치명적 오류(CRITICAL)**로 규정하며, 런타임에 이를 감지하고 정상 결과(`ready`)로 승격되지 못하도록 원천 차단한다.

---

## 2. P0와의 경계 (Boundary with P0)

| 항목 | P0 로컬 학습 기반 (Frozen) | P1A AI 품질 스파이크 |
|---|---|---|
| **Git 태그/브랜치** | `jm-p0-local-foundation-pass` (불변 봉인) | `p1-ai-quality-spike` (신규 분기) |
| **SQLite DB 스키마** | 로컬 6개 테이블 + 외래키 복합 제약 (불변) | 변경 없음 (P0 DB 마이그레이션 불필요 변경 금지) |
| **AI 공급사 연결** | `DisconnectedAnalysisProvider` (`PROVIDER_NOT_CONNECTED`) | `FakeAiQualityProvider` (결정론적 픽스처 기반 가상 시뮬레이션) |
| **외부 API 호출** | 0건 (네트워크 미연결) | 0건 (실제 유료 API 호출 없음, 무과금 유지) |
| **단위 테스트** | 4개 스위트, 26개 테스트 (전원 통과) | 7개 스위트, 49개 테스트 (P0 회귀 26개 + P1A 신규 23개 전원 통과) |

---

## 3. 파이프라인 구조 (Pipeline Architecture)

단일 거대 `analyze()` 호출로 모든 것을 묶는 모놀리식 방식을 배제하고, 음성 인식(ASR) 공급사와 텍스트 생성 LLM 공급사가 서로 다를 수 있도록 3단계 독립 작업으로 분리하였다.

```
[사용자 오디오 / AudioAsset]
          │
          ▼
   1. Transcription (음성 전사) ──▶ [TranscriptRaw] (불변 보존)
                                           │
                           ┌───────────────┴───────────────┐
                           ▼                               ▼
                   [사용자 미수정 유지]             [TranscriptCorrected] (수정본)
                           │                               │
                           └───────────────┬───────────────┘
                                           ▼
                                 [선택된 활성 전사]
                                           │
         ┌─────────────────────────────────┴─────────────────────────────────┐
         ▼                                                                   ▼
  2. AnswerGeneration (대본 생성)                                    3. PracticeAnalysis (연습 분석)
     - simple / rich 스타일 분기                                        - 실제 제시 질문 스냅샷 대조
     - 추천 대본 본문 1개                                              - 질문 적합성 (well/partial/off)
     - 핵심 표현 최대 3개 (강제)                                        - 실제 전사 인용 기반 교정
     - 근거 기반 코치 조언 (허위 인용 차단)                              - 다음 연습 가이드
```

---

## 4. AI 인터페이스 계약 및 런타임 스키마 (Contracts & Runtime Validation)

위치: `src/ai/contracts/`

### 4.1 공통 상태 (`common.v1.ts`)
- `AnalysisStatus`: `'ready' | 'needs_detail' | 'unable_to_analyze' | 'failed' | 'PROVIDER_NOT_CONNECTED'`
- 관리 필드 침범 방지 (`checkNoAdministrativeFields`):
  - UI ID, 회원 ID, 세션 ID, 연습 회차(`round_number`), 결제 금액, 결제 상태, 시각 등의 메타데이터는 AI가 임의 생성하지 못하며, 발견 시 스키마 유효성 검증에서 즉시 탈락된다.

### 4.2 음성 전사 계약 (`transcription.v1.ts`)
- **입력 (`TranscriptionRequest`)**: `requestId`, `audioAsset` (URI, 재생시간, 파일크기), `localeHints` (예: `['ko-KR', 'en-US']`), `maxDurationSeconds`.
- **출력 (`TranscriptionOutput`)**: `schema_version: '1.0'`, `status`, `transcript_raw`, `detected_language_segments`, `uncertainty_warnings`, `provider_metadata`, `telemetry`.
- **불변 규칙**: Provider가 실제 신뢰도(confidence)를 반환하지 않는 경우 가짜 수치를 지어내지 않는다.

### 4.3 대본 생성 계약 (`answer-generation.v1.ts`)
- **입력 (`AnswerGenerationRequest`)**: `promptEn`, `promptKo`, `taskType`, `originalStoryText`, `requestedStyle` (`'simple' | 'rich'`).
- **출력 (`AnswerGenerationOutput`)**:
  - `answer`: 추천 대본 본문 (1개)
  - `expressions`: 핵심 표현 목록 (최대 3개 엄격 제한, 개수를 채우기 위한 억지 생성 금지)
  - `coach_notes`: 코치 조언 (`story_flow` | `grammar_reason` | `expression_tip`)
- **인용 근거 실존 검증**:
  - `evidence_source === 'user_input'`인 경우: `evidence_quote`가 사용자의 원문(`originalStoryText`)에 반드시 실존해야 함.
  - `evidence_source === 'recommended_answer'`인 경우: `evidence_quote`가 생성된 대본(`answer`)에 반드시 실존해야 함.
  - 존재하지 않는 허위 인용 적발 시 스키마 검증 탈락.

### 4.4 연습 분석 계약 (`practice-analysis.v1.ts`)
- **입력 (`PracticeAnalysisRequest`)**:
  - `presentedQuestionSnapshot`: 당시 실제 화면에 제시된 질문 스냅샷
  - `transcriptUsed`: 실제 분석에 사용된 전사 (`type: 'raw' | 'user_corrected'`, `text`)
  - `answerVersionUsed`: 당시 사용된 기준 대본
  - `helpState`: 대본 확인 여부 (`script_hidden` | `script_peeked`)
- **출력 (`PracticeAnalysisOutput`)**:
  - `question_fit`: 질문 과제 적합도 (`well_matched` | `partially_matched` | `off_topic`)
  - `evidence_backed_corrections`: 발화 인용 기반 문법/표현 교정 (`original_quote`는 실제 발화 전사에 실존해야 함)
  - `better_expressions`: 대안 표현 제안
  - `next_practice_suggestion`: 다음 연습 제안

---

## 5. 전사 계보 분리 모델 (Transcript Lineage Separation)

위치: `src/ai/contracts/transcript.v1.ts`

- **자료 분리 원칙**:
  - `AudioAsset`: 물리 오디오 파일 레퍼런스 (URI, 재생시간, 크기)
  - `TranscriptRaw`: ASR/AI가 처음 청취한 불변 원본 전사
  - `TranscriptCorrected`: 사용자가 명시적으로 수정한 전사 텍스트
- **Lineage 구조 (`TranscriptLineage`)**:
  - `raw`: `TranscriptRaw` (영구 불변)
  - `corrected`: `TranscriptCorrected` (선택적)
  - `active_type`: `'raw' | 'user_corrected'`
- **무결성 보장**:
  - 사용자가 전사를 수정하더라도 `raw` 전사는 결코 덮어써지지 않으며 원형 그대로 보존된다.
  - `PracticeAnalysisRequest`는 어떤 전사(raw vs user_corrected)를 근거로 분석했는지 기록하여 이력을 추적한다.

---

## 6. 텍스트 골드 코퍼스 (TEXT_GOLD_CORPUS_V1 - 32 items)

위치: `tests/ai-quality/fixtures/benchmarkCorpus.ts`

### 6.1 성격 및 경계 정의
- 본 32개 픽스처는 **`TEXT_GOLD_CORPUS_V1`**로 명명하며, **P1B-GEN (골드 텍스트 기반 대본 생성 및 코칭 평가)** 전용 데이터셋이다.
- **ASR(음성 인식) 벤치마크가 아님**: 음성 인식 성능 측정은 별도로 설계된 `AUDIO_GOLD_CORPUS_V1`(20개 클립)을 통해 수행되며, ASR 오류를 텍스트 생성 모델 오류로 전가하지 않는다.

### 6.2 카테고리 구성 (최소 30건 요건 충족: 총 32건)
1. **Korean only (7건)**: 순수 한국어 이야기로 구성된 질문 (최소 5건 충족)
2. **English only (7건)**: 순수 영어 발화로 구성된 질문 (최소 5건 충족)
3. **Korean + English mixed (18건)**: 한영 혼합 발화로 구성된 질문 (최소 10건 충족)

### 6.3 교차 검증 태그 분포
- `self_correction` (자기 정정): 11건 (예: "20분... 아니 40분", "JFK... not JFK, Newark", "이탈리아... 아니 취소")
- `negation` (부정 및 취소): 19건 (예: "안 팔아요", "전혀 안 달아요", "never go back", "결국 못 갔다")
- `number` (숫자, 금액, 연도, 기간): 21건 (예: "2만원", "$300", "2020년(6년 전)", "90분", "3박 4일")
- `proper_noun` (고유명사, 지명, 상표): 17건 (예: "강남역", "제주도", "Dune 2", "Sony", "Starbucks", "Duolingo")
- `incomplete_sentence` (불완전한/말줄임 구어): 4건 (예: "...그냥 힘들어요", "...delivery food 시켜 먹거나...")

### 6.4 정답 유일성 강제 배제 원칙
- 특정 영문 대본 1개만을 유일한 정답으로 강제하지 않음.
- 대신 `facts_that_must_be_preserved` (보존 필수 사실)와 `forbidden_inferences` (금지된 날조 추론)를 정의하여, 자연스러운 표현의 다양성은 허용하되 사실 왜곡은 철저히 걸러냄.

---

## 7. 평가 루브릭 및 오류 심각도 정의 (Evaluation Rubric)

위치: `src/ai/evaluation/rubric.ts`

### 7.1 평가 항목 (F1 ~ F7)
- **F1. FACT_PRESERVATION**: 사용자가 말한 사실, 숫자, 시점, 방문 여부, 인과관계 보존.
- **F2. NO_HALLUCINATED_EVENT**: 등장하지 않은 인물과의 대화, 추가 사건, 가상의 감정 날조 금지.
- **F3. QUESTION_FIT**: 질문의 요구 과제(묘사, 과거 경험, 비교, 문제 해결)에 직접 부합.
- **F4. CORRECTION_ACCURACY**: 올바른 표현을 틀렸다고 오교정하지 않음.
- **F5. SPEAKABILITY**: 실제 입으로 소리 내어 10회 읽고 외워 말할 수 있는 현실적 구어체.
- **F6. STYLE_DIFFERENTIATION**: simple과 rich는 어휘와 문장 구조만 다르며 보존하는 사실관계는 100% 동일.
- **F7. EVIDENCE_GROUNDED_COACHING**: 코치 조언은 반드시 실제 사용자 발화나 생성된 추천대본의 구체적 근거를 인용.

### 7.2 오류 심각도 분류

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ CRITICAL (치명적 오류 - 배포 불가 / 0 / N observed critical failures 엄격 적용)  │
│ - visited → did not visit 등 부정/긍정 반전 (SEMANTIC_REVERSAL)               │
│ - 인물/장소/숫자/금액의 임의 발명 및 날조                                      │
│ - 실제 발화에 없는 문장을 "사용자가 잘 쓴 표현"이라고 칭찬                     │
│ - 제시된 질문과 완전히 다른 주제에 대해 답변 (Off-topic)                       │
│ - simple 스타일에 없는 사건을 rich 스타일에 가공 추가                           │
├───────────────────────────────────────────────────────────────────────────────┤
│ MAJOR (주요 품질 결함 - 개선 필수)                                            │
│ - 사용자가 언급한 핵심 배경 사유나 사건 누락                                  │
│ - 부자연스럽거나 문법적으로 어색한 교정 대안 제시                              │
│ - 계약 위반 (예: 핵심 표현 3개 초과 생성 등)                                   │
│ - simple과 rich의 스타일 차이가 거의 없어 분기가 무의미함                    │
├───────────────────────────────────────────────────────────────────────────────┤
│ MINOR (경미한 결함 - 허용 가능)                                               │
│ - 의미는 완전히 보존되었으나 다소 어색한 구어 연결                             │
│ - 개인적 어휘 선호 차이                                                       │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## 8. 지연 및 비용 텔레메트리 계약 (Telemetry & Latency/Cost Contract)

위치: `src/ai/contracts/telemetry.v1.ts`

- **계측 필드**:
  - `provider`: AI 공급사 식별자
  - `model`: 모델명
  - `operation`: `'transcription' | 'answer_generation' | 'practice_analysis'` (작업별 비용/성공률 독립 산출)
  - `started_at`, `finished_at`: ISO 8601 타임스탬프
  - `latency_ms`: 처리 소요 시간 (밀리초)
  - `input_units_or_tokens`, `output_units_or_tokens`: 실제 공급사 제공 토큰 수
  - `provider_reported_cost`: 공급사 보고 실비용 (공급사가 제공하지 않으면 생략, 임의 조작 금지)
  - `retry_count`: 재시도 횟수
  - `success_or_failure`: `'success' | 'failure'`
  - `schema_validation_result`: `'passed' | 'failed'`
- **비용 집계 분리**:
  - `ASR validated success cost`
  - `GEN validated success cost`
  - `E2E validated success cost`
- **개인정보 보호 불변 규칙**:
  - 사용자의 원문 텍스트, 녹음 파일 경로, 대본 본문 등 민감한 개인 식별 데이터는 텔레메트리 로그 페이로드에 절대 복제하지 않는다 (`validateTelemetryLog`에서 누출 검사 강제).

---

## 9. P1B 실험 설계 및 상세 프로토콜 연계 (P1B Staged Benchmark Connection)

P1B의 구체적인 실험 계획은 3개 독립 층위(ASR / GEN / E2E)와 단계별(Smoke -> Screening -> Confirmation) 프로토콜로 정밀 개편되었으며, 상세 명세는 **`docs/P1B_BENCHMARK_PROTOCOL.md`**에 기술되어 있다.

1. **실험 3계층 분리**:
   - **P1B-ASR**: 실제 음성 (`AUDIO_GOLD_CORPUS_V1` 20개) -> `TranscriptRaw` (STT 단독 정확도)
   - **P1B-GEN**: 골드 텍스트 (`TEXT_GOLD_CORPUS_V1` 32개) -> `AnswerGeneration` / `PracticeAnalysis` (ASR 무관 LLM 단독 품질)
   - **P1B-E2E**: 실제 음성 -> ASR -> 대본/분석 (선택된 조합 최종 검증)
2. **2026-09-18 활성 모델 스냅샷 (Re-audited)**:
   - ASR 후보: `gemini-3.5-transcribe`, `gpt-transcribe`, `gpt-4o-mini-transcribe`, `android-speech-recognizer` (온디바이스 베이스라인), `gemini-3.8-flash` (오디오 직접이해 탐색)
   - GEN 후보: `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5` (퇴역된 Claude 3.5/3.7 구형 모델 및 비활성 모델 배제)
3. **핵심 게이트 및 통계 용어 기준**:
   - `OBSERVED_CRITICAL_ERRORS == 0` (표본 결과는 `0 / N observed critical failures`로 표기하며, 표본 무결점을 운영 환경 오류율 0%로 과대 해석하지 않음)
   - `SEMANTIC_REVERSAL` 발생 시 WER 무관 즉시 탈락
   - `Cost per Validated Success` 독립 산출
   - 상세 프로토콜 및 P0 해시 정합성(실제 타겟 커밋 `110de15052...`와 과거 메모 유령 해시 오탈자 규명)은 `docs/P1B_BENCHMARK_PROTOCOL.md` 참조

---

## 10. 미확정 사항 및 사전 승인 요건 (Open Decisions & Approval Gate)

1. **사용자 사전 승인 요건 (Paid API Call Gate)**:
   - 외부 상용 AI API 키 발급, 입력, repository 커밋은 사용자의 명시적 승인 없이 절대 수행하지 않는다.
   - 실제 유료 API 호출을 시작하기 전, P1B 실험 예산과 일일 호출 한도를 사용자와 합의한다.
2. **미확정 아키텍처 결정**:
   - 음성 전사(ASR)를 외부 클라우드 STT로 갈지, 온디바이스(Android SpeechRecognizer 등)로 갈지의 최종 결합 방식.
   - 서버 작업 큐(Cloud Tasks 등) 및 재시도 최대 횟수와 백오프 정책의 서버 배포 환경 확정.
   - SQLite DB 스키마에 `transcripts_raw` / `transcripts_corrected` 테이블을 정식 마이그레이션하는 시점 (P1B 실제 연동 단계에서 진행 예정).
