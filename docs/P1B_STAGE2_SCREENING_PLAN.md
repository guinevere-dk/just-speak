# P1B_STAGE2_SCREENING_PLAN.md — P1B Stage 2 모델 선별(Screening) 실행 설계서

- **문서 ID**: `JM-P1B-STAGE2-SCREENING-PLAN`
- **작성일자**: 2026-09-19
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 선행 상태**: `P1B_STAGE1 = PASS_WITH_EVOLVED_PROTOCOL`
- **Stage 2 실행 상태**: **`NOT_STARTED` (추가 외부 추론 0회 / 비용 $0.00 / 사용자 사전 승인 대기)**

---

## 1. Stage 2 Screening의 목적 및 범위

P1B Stage 2의 목적은 통신 스모크(Stage 1)를 통과한 검증된 모델들을 대상으로, 전수 벤치마크 코퍼스를 투입하여 품질, 지연 시간, 비용의 통계적 분포를 도출하고 상용 프로덕션 및 백업 후보를 선별(Screening)하는 것입니다.

### 핵심 원칙
1. **단일 스타일 단일 실행 (No Dual-Style Multiplication)**:
   - Stage 2에서는 모든 픽스처에 대해 `simple`과 `rich` 두 스타일을 이중 실행하지 않습니다.
   - 두 스타일 비교 평가는 Stage 2를 통과한 최상위 2개 후보의 Stage 3(Confirmation) 단계에서만 적용합니다.
2. **ASR과 GEN의 철저한 분리**:
   - ASR 오류가 GEN 평가에 전파되지 않도록 완벽히 정제된 Gold 텍스트 코퍼스를 GEN에 입력합니다.
3. **결정론적 V2 계약 준수**:
   - AnswerGeneration은 모델이 문장 인덱스(`evidence_ref`)만 선택하고 로컬 엔진이 인용문(`evidence_quote`)을 구체화하는 V2 계약을 전면 적용합니다.

---

## 2. 후보 모델 분류 (Screening 6개 모델 + 예비군 4개 모델)

### 2.1 Stage 2 GEN Screening 확정 후보 (정확히 6개 모델)

| 공급사 | 모델 ID | 분류 (`eligibility`) | 카나리아 실측 비용 (Gen / Analyze) | 역할 및 선정 사유 |
| :--- | :--- | :--- | :--- | :--- |
| **OpenAI** | `gpt-5.6-luna` | `PRODUCTION_CANDIDATE` | $0.00066 / $0.00067 | 저비용 상용 1순위 후보 (미성년자 지원 적격) |
| **OpenAI** | `gpt-5.6-sol` | `QUALITY_REFERENCE` | $0.01210 / $0.00694 | 플래그십 최고 정확도 골드 기준선 |
| **Anthropic** | `claude-haiku-4-5-20251001` | `PRODUCTION_CANDIDATE` | $0.00473 / $0.00322 | 고속/고안정 상용 후보 (정규화 스키마 100% 통과) |
| **Anthropic** | `claude-sonnet-5` | `QUALITY_REFERENCE` | $0.01257 / $0.00785 | 심층 추론 및 품질 골드 기준선 ($2/$10 영구 단가) |
| **DeepSeek** | `deepseek-flash` | `RESEARCH_ONLY` | $0.00116 / $0.00092 | 초저지연·초저비용 연구용 챌린저 대표 |
| **Groq** | `openai/gpt-oss-120b` | `RESEARCH_ONLY` | $0.00061 / $0.00048 | LPU 기반 초고속 오픈가중치 챌린저 대표 |

### 2.2 Stage 2 ASR Screening 확정 후보 (2개 모델)
1. **`gpt-4o-mini-transcribe`** (`PRODUCTION_CANDIDATE`): 분당 $0.0030. 초저비용 전용 파일 전사.
2. **`gpt-transcribe`** (`QUALITY_REFERENCE`): 분당 $0.0045. 최신 표준 고정밀 전사용 엔드포인트.
*로컬 베이스라인*: `android-speech-recognizer` (무과금). 동일 음성 주입 검증 시에만 비교하며, 미검증 시 `NOT_COMPARABLE`로 기록하되 Stage 2의 블로커가 아님.

### 2.3 예비군(Reserve) 모델 상세 사유 (영구 탈락 아님)
- **`deepseek-v4-pro`** (`RESERVE_REDUNDANT_PROVIDER_TIER`): Flash와 동일 공급사이며 둘 다 통과함. Screening 단계에서는 공급사 다양성을 위해 최저비용 Flash만 투입하고, V4 Pro는 Stage 3 심층 품질 비교용으로 유보.
- **`openai/gpt-oss-20b`** (`RESERVE_CONTRACT_UNSTABLE`): Analyze는 통과했으나 AnswerGen에서 엄격 스키마 미준수(HTTP 400). 상위 120B가 모두 안정 통과하고 비용도 충분히 저렴($0.00061)하므로 20B의 계약 불확실성을 감수할 이유가 없음.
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
│    8개 대표 연습 픽스처 × 6개 모델 = 48회                  │
├────────────────────────────────────────────────────────────┤
│ 3. Cloud ASR                                               │
│    20개 Gold 음성 클립 × 2개 모델 = 40회                   │
├────────────────────────────────────────────────────────────┤
│ 총 외부 API 호출: 192 + 48 + 40 = 280회                   │
│ 자동 재시도 (Automatic Retries): 0회 (엄격 강제)           │
└────────────────────────────────────────────────────────────┘
```

---

## 4. 결정론적 비용 추정 및 보수적 예산 제안

### 4.1 실측 카나리아 단가 기반 예상 비용 (Expected Cost)
카나리아 1회 호출 실측치 기준 모델별 Stage 2 소요 비용:
- `gpt-5.6-luna`: (32 × $0.00066) + (8 × $0.00067) = **$0.02648**
- `gpt-5.6-sol`: (32 × $0.012096) + (8 × $0.00694) = **$0.44259**
- `claude-haiku-4-5-20251001`: (32 × $0.004729) + (8 × $0.00322) = **$0.17709**
- `claude-sonnet-5`: (32 × $0.012572) + (8 × $0.00785) = **$0.46510**
- `deepseek-flash`: (32 × $0.001159) + (8 × $0.000917) = **$0.04442**
- `openai/gpt-oss-120b`: (32 × $0.000609) + (8 × $0.000479) = **$0.02332**
- **GEN 소계 (240회)**: **$1.17901 USD**
- **ASR 소계 (40회)**: 20개 클립 (약 4.4분) × 2개 모델 = **$0.03300 USD**
- **Stage 2 총 예상 비용 (`EXPECTED_COST`)**: **$1.21201 USD** (~$1.21 USD)

### 4.2 보수적 비용 봉투 및 상한 제안 (Budget Proposal)
- **보수적 안전 봉투 (`CONSERVATIVE_ENVELOPE`)**:
  - 긴 문맥 발화 및 추론 토큰 분산 버퍼 1.6배 적용 (GEN ~$1.89, ASR ~$0.05)
  - 총합: **~$1.94 USD**
- **제안 예산 하드 캡 (`PROPOSED_STAGE2_BUDGET_CAP_USD`)**: **$2.50 USD**
- **예산 승인 게이트**:
  - **`user_budget_approved: false` (기본값 false)**.
  - Stage 1 미사용분($1.87296)은 자동 이월되지 않으며, 사용자 명시적 승인 시에만 실행됩니다.

---

## 5. 연구 전용(Research-Only) 데이터 경계 지침

> [!CAUTION]
> **연구용 모델(`deepseek-flash`, `openai/gpt-oss-120b`) 데이터 처리 불변 규칙**:
> 1. **비식별/합성 텍스트만 전송**: `TEXT_GOLD_CORPUS_V1`의 32개 비식별 텍스트 픽스처만 전송 허용.
> 2. **실제 음성 전송 절대 금지**: Stage 1 또는 사용자의 실제 음성 파일은 OpenAI STT 모델 2종에만 전송되며, 연구용 공급사에는 바이트나 URL을 일절 전송하지 않음.
> 3. **개인정보(PII) 및 프로덕션 트래픽 차단**: 실제 사용자 식별 정보나 라이브 앱 요청을 라우팅하지 않음.

---

## 6. 품질 평가 루브릭 및 하드 게이트

### 6.1 모델 레벨 하드 게이트 (Hard Gates)
다음 조건 중 하나라도 위반 시 `validated_success = false` 판정:
1. HTTP 200 외의 에러 상태 코드 반환.
2. JSON 스키마 유효성 실패 (`schema_valid = false`).
3. 도메인 계약 실패 (Answer V2 구체화 실패, 문장 인덱스 범위 초과, 누락 필드 등).
4. 금지된 추론(`forbidden_inferences`) 위반.
5. 치명적 의미 반전 (ASR A7 또는 코칭 의미 반전).

### 6.2 품질 평가 메트릭 (Quality Rubric)
- **GEN**: 사실 보존율, 질문 적합도, 허위 사실/날조 여부, 교정 정확도, 스타일 차별화, 코칭 실효성, 한국어 자연스러움, 영어 자연스러움, 코드스위칭 보존도.
- **ASR (A1~A7)**: 정규화 레벤슈타인 거리(A1), 부정 보존(A2), 자기정정 보존(A3), 숫자 보존(A4), 고유명사 보존(A5), 코드스위칭 보존(A6), 의미 반전(A7, CRITICAL override).
- **보고 표기 규칙**:
  - 치명적 오류 표기 시 반드시 **`0 / N observed critical failures`** 형태 준수 ("오류율 0%" 단정 금지).
  - 지표 산출 시 `attempted`, `successful`, `schema_valid`, `contract_valid`, `validated_success`를 명확히 구분.

---

## 7. 지연 시간(Latency) 및 토큰 텔레메트리

- 단일 카나리아 관측값(예: DeepSeek 180~200ms)으로 결론을 내리지 않습니다.
- Stage 2 실행 후 모델/작업별로 `n`, `median(p50)`, `p95`, `min`, `max`를 산출하여 실제 체감 성능을 다각도로 평가합니다.
- 실제 입력 토큰, 출력 토큰, 추론(Reasoning) 토큰, 캐시 토큰을 정밀 집계합니다.

---

## 8. Jev 의사결정 모델 벤치마크와의 순서 관계 (Sequencing)

- **순서 원칙**: **Stage 2 Screening 완결 → 품질 및 오류 레이블 생성 → Jev Decision Benchmark 실행**.
- **사유**:
  - Jev가 판정할 과제(`QUESTION_FIT`, `OFF_TOPIC`, `SEMANTIC_REVERSAL`, `COACHING_ESCALATION`, `MODEL_ROUTING`)는 Stage 2에서 도출될 다양한 픽스처 결과물과 품질 레이블 데이터셋이 준비되어야만 정밀한 의사결정 평가가 가능합니다.
  - 따라서 Jev 평가는 Stage 2 완료 전까지 실행이 원천 차단됩니다 (`canRunJevBenchmark(false) == false`).

---

## 9. 요약 및 사용자 승인 대기 체크리스트

1. **GEN 대상 모델 (6개)**: `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`, `deepseek-flash`, `openai/gpt-oss-120b`
2. **ASR 대상 모델 (2개)**: `gpt-4o-mini-transcribe`, `gpt-transcribe`
3. **총 호출 수**: 280회 (GEN 240회 + ASR 40회)
4. **예상 비용**: $1.21 USD (보수적 봉투 ~$1.94 USD)
5. **제안 예산 하드 캡**: $2.50 USD
6. **현 런타임 상태**: **`STAGE2_STATUS = NOT_STARTED` (추가 추론 호출 0건, $0.00 유지)**
