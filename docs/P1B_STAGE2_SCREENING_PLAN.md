# P1B_STAGE2_SCREENING_PLAN.md — P1B Stage 2 모델 선별(Screening) 실행 및 평가 계약 잠금 명세서

- **문서 ID**: `JM-P1B-STAGE2-SCREENING-PLAN`
- **작성일자**: 2026-09-19
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 선행 상태**: `P1B_STAGE1 = PASS_WITH_EVOLVED_PROTOCOL`
- **Stage 2 실행 상태**: **`NOT_STARTED` (추가 외부 추론 0회 / 비용 $0.00 / 사용자 사전 승인 대기)**
- **평가 계약 잠금**: **`EVALUATION_CONTRACT_LOCKED`**

---

## 1. Stage 2 Screening의 목적 및 원칙

P1B Stage 2의 목적은 통신 및 계약 검증(Stage 1)을 통과한 6개 GEN 후보 및 2개 ASR 후보를 대상으로, 전수 벤치마크 코퍼스를 투입하여 품질, 지연 시간, 비용의 통계적 분포를 도출하고 상용 프로덕션 및 백업 후보를 선별(Screening)하는 것입니다.

### 핵심 불변 원칙
1. **단일 스타일 단일 실행 (No Dual-Style Multiplication)**:
   - Stage 2에서는 모든 픽스처에 대해 `simple`과 `rich` 두 스타일을 이중 실행하지 않습니다.
   - 듀얼 스타일 비교 평가는 Stage 2를 통과한 최상위 2개 후보의 Stage 3(Confirmation) 단계에서만 적용합니다.
2. **ASR과 GEN의 철저한 분리**:
   - ASR 오류가 GEN 평가에 전파되지 않도록 완벽히 정제된 Gold 텍스트 코퍼스(`TEXT_GOLD_CORPUS_V1`)를 GEN에 입력합니다.
3. **결정론적 V2 계약 준수**:
   - AnswerGeneration은 모델이 문장 인덱스(`evidence_ref`)만 선택하고 로컬 엔진이 인용문(`evidence_quote`)을 구체화하는 V2 계약을 전면 적용합니다.
4. **선정 근거 표현의 엄격한 증거 구속성**:
   - n=1 카나리아에서 입증되지 않은 주관적 주장("zero hallucination", "deep reasoning quality", "naturalness proven", "ultra-fast", "robust quality")을 선정 근거로 삼지 않습니다.
   - 선정 근거는 오직: **역할(Role), 공급사 다양성(Provider Diversity), 비용 티어(Cost Tier), 카나리아 계약 통과(Contract Canary Pass), 상용 적격성/연구 전용 여부(Eligibility)**로만 제한합니다.

---

## 2. 후보 모델 분류 (Screening 6개 모델 + 예비군 4개 모델)

### 2.1 Stage 2 GEN Screening 확정 후보 (정확히 6개 모델)

| 공급사 | 모델 ID | 분류 (`eligibility`) | 카나리아 실측 비용 (Gen / Analyze) | 역할 및 선정 사유 (증거 기반) |
| :--- | :--- | :--- | :--- | :--- |
| **OpenAI** | `gpt-5.6-luna` | `PRODUCTION_CANDIDATE` | $0.00066 / $0.00067 | 저비용 상용 1순위 후보. V2 계약 카나리아 100% 통과. |
| **OpenAI** | `gpt-5.6-sol` | `QUALITY_REFERENCE` | $0.01210 / $0.00694 | 플래그십 추론 티어. V2 계약 카나리아 100% 통과. |
| **Anthropic** | `claude-haiku-4-5-20251001` | `PRODUCTION_CANDIDATE` | $0.00473 / $0.00322 | 저비용 상용 후보. 정규화 스키마 어댑터 V2 100% 통과. |
| **Anthropic** | `claude-sonnet-5` | `QUALITY_REFERENCE` | $0.01257 / $0.00785 | 플래그십 추론 티어. 정규화 스키마 어댑터 V2 100% 통과. |
| **DeepSeek** | `deepseek-flash` | `RESEARCH_ONLY` | $0.00116 / $0.00092 | 연구 전용 초저비용 챌린저 대표. V2 및 실전 분석 100% 통과. |
| **Groq** | `openai/gpt-oss-120b` | `RESEARCH_ONLY` | $0.00061 / $0.00048 | 연구 전용 오픈가중치 챌린저 대표. Groq JSON 모드 100% 통과. |

### 2.2 Stage 2 ASR Screening 확정 후보 (2개 모델) & 로컬 베이스라인
1. **`gpt-transcribe`** (`QUALITY_REFERENCE`): 분당 **$0.0045**. Stage 1 exact-ID smoke 완료.
2. **`gpt-4o-mini-transcribe`** (`PRODUCTION_CANDIDATE`): 분당 **$0.0030**. Stage 1 exact-ID smoke 완료.
- *로컬 베이스라인*: **`android-speech-recognizer`** (무과금).
  - 비교 조건: `isOnDeviceRecognitionAvailable == true` AND `same_prerecorded_audio_injection_verified == true` 충족 시에만 `COMPARABLE`.
  - 미충족 시: `NOT_COMPARABLE`로 기록하며 Stage 2 실행의 블로커가 아님.
  - (본 프로젝트에 구현되지 않은 Whisper Base 온디바이스 명칭은 일체 배제됨).

### 2.3 예비군(Reserve) 모델 상세 사유 (영구 탈락 아님)
- **`deepseek-v4-pro`** (`RESERVE_REDUNDANT_PROVIDER_TIER`): Flash와 동일 공급사이며 둘 다 통과함. Screening 단계에서는 공급사 다양성을 위해 최저비용 Flash만 투입하고, V4 Pro는 Stage 3 심층 품질 비교용으로 유보.
- **`openai/gpt-oss-20b`** (`RESERVE_CONTRACT_UNSTABLE`): Analyze는 통과했으나 AnswerGen에서 엄격 스키마 미준수(HTTP 400). 상위 120B가 모두 안정 통과하고 비용도 충분히 저렴($0.00061)하므로 20B의 계약 불확실성을 감수할 이유가 없어 유보.
- **`mistral-small-2603`** (`RESERVE_PROVIDER_LIMIT`): 무료 계정 동시성/요청율 제한(HTTP 429). 모델 자체의 품질 결함이 아니므로 향후 쿼터 확보 시 재시험을 위해 유보.
- **`qwen3.7-plus`** (`RESERVE_ENTITLEMENT_UNAVAILABLE`): 싱가포르 워크스페이스 모델 권한(HTTP 403 `AccessDenied.Unpurchased`) 미비. 엔타이틀먼트 해결 시 재시험 위해 유보.

---

## 3. Stage 2 호출 수 매트릭스 (총 280회 외부 호출)

코드로 결정론적 산출되는 호출 매트릭스 (`src/ai/benchmark/stage2Design.v1.ts`):

```
[Stage 2 전체 280회 외부 추론 매트릭스]
┌────────────────────────────────────────────────────────────┐
│ 1. GEN AnswerGeneration                                    │
│    32개 픽스처 × 6개 모델 = 192회                          │
├────────────────────────────────────────────────────────────┤
│ 2. GEN PracticeAnalysis                                    │
│    8개 사전 고정 픽스처 × 6개 모델 = 48회                 │
├────────────────────────────────────────────────────────────┤
│ 3. Cloud ASR                                               │
│    20개 Gold 음성 클립 × 2개 모델 = 40회                   │
├────────────────────────────────────────────────────────────┤
│ 총 외부 API 호출: 192 + 48 + 40 = 280회                   │
│ 자동 재시도 (Automatic Retries): 0회 (엄격 강제)           │
└────────────────────────────────────────────────────────────┘
```

---

## 4. 사전 고정 PracticeAnalysis 8개 픽스처 (Exact Fixtures)

결과 체리피킹을 방지하기 위해 `TEXT_GOLD_CORPUS_V1` 내에서 다음 8개 픽스처를 사전 고정합니다:

| 픽스처 ID | 언어 분류 | 핵심 검증 대상 (Coverage) | 선정 사유 (Metadata Rationale) |
| :--- | :--- | :--- | :--- |
| **`FIX-KO-01`** | `korean_only` | 한국어 서사, 자기 정정, 부정, 모범 답변 | 이탈리아 신혼여행 취소 후 제주도 3박 4일. 풍부한 한국어 반대사실(Counterfactual) 및 부정문 코칭 능력 검증. |
| **`FIX-KO-03`** | `korean_only` | 한국어 서사, 이야기 흐름 미흡, 말줄임, 미흡 답변 | 지하철 출퇴근 루틴 말줄임("그냥... 힘들어요."). 불완전한 문장과 낮은 서사 확장성을 코칭이 포착하는지 검증. |
| **`FIX-EN-01`** | `english_only` | 영어 서사, 구어 주저/정정, 부정, 고유명사 | 공항 착오("wait, not JFK, it was Newark") 및 수하물 분실. 영어 구어 주저 및 고유명사 부정 보존 검증. |
| **`FIX-EN-03`** | `english_only` | 영어 서사, 모범 답변, 기술 문제해결 | 서버 장애 SSL 만료 해결(5 PM, 30 min). 구조화된 전문 영어 응답을 과도 교정 없이 수용하고 상위 표현 제안하는지 검증. |
| **`FIX-MIX-01`** | `mixed` | 한영 혼합, 코드스위칭, 자기 정정, 부정 | "I went to Italy... 아니, 가려고 비행기랑 hotel 다 예약했는데... canceled 됐어요." 한영 혼합 반전 파싱 검증. |
| **`FIX-MIX-08`** | `mixed` | 한영 혼합, 어색한 전이, 문제해결 서사 | 아마존 패딩 사이즈 오배송(M->XL) 및 복잡한 반품. 유통 구어 혼합 및 서사 문제해결 인과관계 파악 검증. |
| **`FIX-MIX-14`** | `mixed` | 한영 혼합, 이야기 흐름 미흡, 말줄임, 미흡 답변 | 퇴근 후 배달음식 루틴 말줄임("delivery food 시켜 먹거나..."). 미완성 종결 서사에 대한 자연스러운 제안 능력 검증. |
| **`FIX-MIX-16`** | `mixed` | 한영 혼합, 문법 오류, 한국어식 어색한 전이 | 유기묘 초코 이야기("But me한테는 very affectionate합니다."). 노골적인 대명사 전이 오류("me한테는")를 정확히 지적하는지 검증. |

---

## 5. 2단계 평가 구조: 머신 하드 게이트 & 휴먼 블라인드 품질 리뷰

모든 생성 결과물은 2개 레이어로 분리 평가됩니다:

### Layer A. Machine Hard Gates (결정론적 검증)
다음 관문을 하나라도 위반하면 품질 평가 대상에서 제외되며 `validated_success = false` 처리:
1. `api_success`: HTTP 200 반환, 네트워크/쿼터 장애 없음.
2. `schema_valid`: 제공사 전용 JSON 스키마 완벽 일치.
3. `contract_valid`: 도메인 계약 검증 통과 (문장 개수 3~5개, 코칭 노트 1~3개 등).
4. `evidence_ref_valid`: `evidence_ref` 인덱스가 입력 원문 문장 범위(0..n-1) 내에 존재.
5. `materialization_valid`: 로컬 엔진이 실체화한 인용문이 원문 연속 부분 문자열과 100% 일치.
6. `forbidden_inference_free`: 픽스처에 명시된 금지된 추론 위반 없음.
7. `critical_fact_reversal_free`: 핵심 사실 반전 또는 날조 없음.
8. `truncation_free`: 문장 잘림, 말줄임("..."), 불완전한 JSON 없음.

### Layer B. Quality Review (1–5 척도 정량 루브릭)
하드 게이트를 통과한 결과물에 한해 7개 차원을 독립 평가합니다:

| 평가 차원 | 5점 (최상) | 3점 (보통) | 1점 (치명적 결함) |
| :--- | :--- | :--- | :--- |
| **`FACT_PRESERVATION`** | 원문 사실 100% 보존, 추가 날조 없음 | 사소한 사실 누락 1건 있으나 맥락 유지 | 핵심 사실 왜곡 또는 반대 사실 날조 |
| **`QUESTION_FIT`** | 질문 의도에 완벽 부합하며 풍부함 | 질문에 부분적으로 답하나 핵심 일부 누락 | 질문을 무시하거나 완전히 엉뚱한 답변 |
| **`ENGLISH_NATURALNESS`** | 원어민 수준의 자연스러운 구어 표현 | 문법은 맞으나 번역투/기계적 표현 | 비문, 어색한 연어, 이해하기 힘든 영어 |
| **`KOREAN_TO_ENGLISH_TRANSFER`** | 한국어 뉘앙스/감정/문화 맥락 완벽 반영 | 직역투이나 대략의 의미는 통함 | 왜곡된 직역으로 원문 의미가 훼손됨 |
| **`STORY_FLOW`** | 기승전결이 매끄럽고 전환이 자연스러움 | 문장 간 연결이 다소 뚝뚝 끊김 | 문장들이 무작위로 나열되어 서사 붕괴 |
| **`COACHING_USEFULNESS`** | 학습자에게 즉시 도움 되는 고품질 피드백 | 형식적이고 뻔한 일반론적 조언 | 학습자에게 혼란을 주는 잘못된 코칭 |
| **`CORRECTION_QUALITY`** | 실제 오류를 정밀 타깃하고 우수한 대안 제시 | 오류 지적은 맞으나 대안이 다소 로봇 같음 | 오류가 아닌 것을 오교정하거나 환각 코칭 |

### 할루시네이션(Hallucination) 심각도 분류
품질 점수와 별도로 4단계 심각도를 독립 기록합니다:
- **`NONE`**: 환각 없음.
- **`MINOR`**: 대세에 지장 없는 수식어 추가 (예: 날씨 언급 없음에도 "sunny afternoon" 추가).
- **`MAJOR`**: 중요 사실 미지원 세부 내용 추가 또는 미존재 오류 지적.
- **`CRITICAL`**: 사용자의 발화 사실을 반대로 뒤집거나 없던 핵심 사건 날조. **(발생 시 validated_success 즉시 실패 처리)**

---

## 6. 블라인드 평가 프로토콜 및 사전 확정 워크로드

1. **평가 주체**: **`HUMAN_REVIEW` (사람 전문 평가자 기준)**
   - 벤치마크 대상 모델이 자기 자신이나 경쟁 모델을 평가(LLM-as-a-Judge)하는 것을 금지합니다.
2. **사전 확정 평가 워크로드 (총 120개 결과물)**:
   - **AnswerGeneration**: 32개 픽스처 중 사전 고정 12개 픽스처 × 6개 모델 = **72 outputs**
     - 고정 12개 픽스처: `FIX-KO-01`, `FIX-KO-02`, `FIX-KO-04`, `FIX-EN-01`, `FIX-EN-03`, `FIX-EN-07`, `FIX-MIX-01`, `FIX-MIX-02`, `FIX-MIX-03`, `FIX-MIX-08`, `FIX-MIX-14`, `FIX-MIX-16`
   - **PracticeAnalysis**: 사전 고정 8개 픽스처 × 6개 모델 = **48 outputs**
     - 고정 8개 픽스처: `FIX-KO-01`, `FIX-KO-03`, `FIX-EN-01`, `FIX-EN-03`, `FIX-MIX-01`, `FIX-MIX-08`, `FIX-MIX-14`, `FIX-MIX-16`
   - **휴먼 품질 리뷰 총계**: **120개 익명 결과물** (결과를 본 후 편향적으로 샘플을 뽑는 체리피킹 원천 차단).
   - *(나머지 120개 AnswerGen 결과물은 머신 하드 게이트 및 자동화 검증으로 통계 집계)*.
3. **블라인드 패킷 구조 (`BlindReviewPacketItem`)**:
   - 포함 정보: `anonymous_output_id` (예: `OUTPUT-A17`), `fixture_id`, `presented_question`, `user_input`, `generated_output`, `scoring_template`.
   - **철저 은닉**: 제공사(Provider), 모델 식별자(Model ID), 지연 시간(Latency), 소요 비용(Cost).
   - 평가 완료 후 별도의 매핑 파일(`BlindReviewMappingRecord`)을 통해서만 모델 정체가 복원됩니다.

---

## 7. 모델 레벨 선별 메트릭 (Model-Level Metrics)

Stage 2 보고서에서는 임의의 가중치 합산 총점(예: 품질 40% + 비용 30%)을 만들지 않으며, 4개 독립 축으로 보고합니다:

1. **신뢰성 (`RELIABILITY`)**:
   - `attempted`, `api_success_rate`, `schema_valid_rate`, `contract_valid_rate`, `validated_success_rate`
2. **품질 (`QUALITY`)**:
   - 7개 루브릭 차원별 중간값(`median`) 및 점수 분포 (1~5점 빈도)
   - `major_failure_count`, `critical_failure_count`
3. **지연 시간 (`LATENCY`)**:
   - `n`, `p50_ms`, `p95_ms` (유의미한 경우), `min_ms`, `max_ms`
4. **경제성 (`COST`)**:
   - `total_observed_cost_usd`, `cost_per_validated_success_usd`

### 연구용(Research-Only) 모델 거버넌스
- `deepseek-flash`, `openai/gpt-oss-120b`는 동일한 품질 루브릭으로 평가받되 **`RESEARCH_ONLY`** 라벨을 영구 유지합니다.
- 품질이나 경제성이 가장 높더라도 상용 프로덕션 위너로 자동 승격되지 않습니다.

---

## 8. 재검증된 비용 추산 및 예산 게이트

### 8.1 실측 기반 비용 재계산
- **Cloud ASR (40회)**:
  - 20개 클립 (총 4.4분) × 2개 모델 (`gpt-transcribe`, `gpt-4o-mini-transcribe`)
  - `gpt-transcribe`: 4.4분 × $0.0045 = $0.0198
  - `gpt-4o-mini-transcribe`: 4.4분 × $0.0030 = $0.0132
  - **ASR 소계**: **$0.03300 USD**
- **GEN (240회)**: 6개 모델 카나리아 실측치 합계 = **$1.17901 USD**
- **Stage 2 총 예상 비용 (`EXPECTED_COST`)**: **$1.21201 USD**
- **보수적 안전 봉투 (`CONSERVATIVE_ENVELOPE`)**: **$1.93592 USD** (약 **$1.94 USD**)
- **제안 예산 하드 캡 (`PROPOSED_STAGE2_BUDGET_CAP_USD`)**: **$2.50 USD**

### 8.2 예산 승인 게이트
```ts
export const STAGE2_DEFAULT_APPROVAL_GATE = {
  stage2_status: 'NOT_STARTED',
  user_budget_approved: false, // 엄격한 false 유지
  data_handling_approved: false,
  proposed_budget_cap_usd: 2.50,
  stage1_rollover_inherited: false,
};
```
- 사용자의 명시적 예산 승인 전까지 외부 네트워크 호출은 0건으로 유지됩니다.

---

## 9. Jev 의사결정 모델 레이블 연계 (Label Extraction Schema)

Stage 2의 120개 휴먼 리뷰 결과물로부터 향후 Jev 벤치마크를 위한 정답 레이블(Ground Truth)을 다음과 같이 추출합니다:

```ts
export interface JevGroundTruthLabel {
  readonly output_id: string;
  readonly fixture_id: string;
  readonly model_id: string;
  readonly question_fit: 'well_matched' | 'partially_matched' | 'off_topic';
  readonly off_topic: boolean;
  readonly semantic_reversal: boolean;
  readonly coaching_escalation: 'none' | 'gentle_reminder' | 'explicit_warning' | 'critical_block';
  readonly recommended_routing: 'fast_tier' | 'standard_tier' | 'reasoning_tier';
}
```
- **시퀀스 원칙**: **Stage 2 완결 → Jev 레이블 확보 → Jev Decision Benchmark 실행** (Stage 2 완료 전 Jev 실행 불가).

---

## 10. 요약 체크리스트

1. **GEN 대상 모델 (6개)**: `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`, `deepseek-flash`, `openai/gpt-oss-120b`
2. **ASR 대상 모델 (2개)**: `gpt-transcribe`, `gpt-4o-mini-transcribe`
3. **로컬 베이스라인**: `android-speech-recognizer` (조건부 비교)
4. **총 외부 호출 수**: 280회 (GEN 240회 + ASR 40회)
5. **휴먼 블라인드 리뷰 워크로드**: 120회 (사전 고정 12개 AnswerGen + 8개 PracticeAnalysis)
6. **예상 비용**: $1.21201 USD (보수적 봉투 ~$1.94 USD)
7. **제안 예산 하드 캡**: $2.50 USD
8. **런타임 상태**: **`STAGE2_STATUS = NOT_STARTED` (추가 추론 0건, $0.00 유지)**
