# P1B_BENCHMARK_PROTOCOL.md — ‘그냥 말해’ AI 모델 품질·비용 벤치마크 프로토콜

- **문서 ID**: `JM-P1B-BENCHMARK-PROTOCOL`
- **작성일자**: 2026-09-18 (v1.2 Compliance & Cost Patch)
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 P0 태그**: `jm-p0-local-foundation-pass`
  - **Annotated Tag Object SHA**: `130b8ceb54853bd3514201ed96759880e3c2c493`
  - **Current Tag Target Commit SHA**: `110de15052a3c9ba25c4c6a58bb23114241203f5` (`110de15`)
- **기준 P1A 커밋**: `d812900`
- **현 상태**: **`P1B_READY_FOR_USER_BUDGET_APPROVAL` (실제 외부 API 호출 0건 / 비용 0원 유지 / 사용자 예산 및 데이터 처리 승인 대기)**

---

## 1. P0 해시 불일치 감사 및 진단 결과 (P0 Hash Resolution)

직전 보고서 및 이전 사용자 closeout 기록 간의 해시 표기 차이를 Git 객체 데이터베이스 전수 조사를 통해 규명하였다.

### 1.1 해시 대조표
| 항목 | Full SHA | Git 객체 유형 | 검증 결과 |
|---|---|---|---|
| **Annotated Tag Object SHA** | `130b8ceb54853bd3514201ed96759880e3c2c493` | `tag` | `git rev-parse jm-p0-local-foundation-pass` 정상 확인 |
| **Current Tag Target Commit SHA** | `110de15052a3c9ba25c4c6a58bb23114241203f5` | `commit` | `git rev-parse jm-p0-local-foundation-pass^{commit}` 정상 확인 (`docs(p0): close evidence and freeze local foundation`) |
| **Prior Recorded Closeout SHA** | `110de15b94be0eb1fe3e9c8bc803e6704177d6ee` | **존재하지 않음** | `git cat-file -t` 결과 `fatal: git cat-file: could not get object info` 반환 |

### 1.2 두 커밋의 관계 및 최종 해석
- `git merge-base --is-ancestor 110de15b94be0eb1fe3e9c8bc803e6704177d6ee 110de15052a3c9ba25c4c6a58bb23114241203f5` 실행 결과: `fatal: Not a valid commit name 110de15b94be0eb1fe3e9c8bc803e6704177d6ee` 반환.
- **최종 해석**: 기존 closeout 메모에 기록되었던 `110de15b94be0eb1fe3e9c8bc803e6704177d6ee`는 실재하는 Git 커밋이 아니며, 실제 P0 최종 커밋인 `110de15052a3c9ba25c4c6a58bb23114241203f5`의 7자리 앞부분(`110de15`)을 공유한 상태에서 사후 메모 작성 시 오탈자로 생성된 유령(phantom) 해시이다.
- 현재 repository/object DB 및 확인 가능한 기록에서 tag 이동 증거가 발견되지 않았다. P0 태그(`jm-p0-local-foundation-pass`)가 가리키는 실제 커밋은 `110de15052a3c9ba25c4c6a58bb23114241203f5`이며, P0 태그나 커밋은 절대 변경하지 않는다.

---

## 2. 실험 3계층 분리 원칙 (3-Tier Experiment Architecture)

기존의 "60개 × 2개 스타일"을 한꺼번에 통으로 돌리는 단일 벤치마크 계획을 폐기하고, 음성 인식 오류와 언어 생성 오류를 철저히 격리하기 위해 다음 3개 층위로 분리한다.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. P1B-ASR (음성 인식 단독 벤치마크)                                          │
│    실제 음성 (AUDIO_GOLD_CORPUS_V1: 20개 클립) ──▶ [TranscriptRaw]          │
│    - 목적: 한국어, 영어, 한영 혼합, 구어체 자기정정 인식 정확도 단독 측정       │
│    - 핵심 게이트: SEMANTIC_REVERSAL(의미 반전) 발생 시 즉시 탈락              │
├─────────────────────────────────────────────────────────────────────────────┤
│ 2. P1B-GEN (텍스트 대본 생성 및 코칭 벤치마크)                                │
│    Gold Transcript (TEXT_GOLD_CORPUS_V1: 32개 픽스처) ──▶ Answer/Practice    │
│    - 목적: ASR 오류를 100% 배제한 상태에서 LLM 본연의 사실 보존/코칭 품질 측정 │
│    - 핵심 게이트: 날조(Hallucination), 허위 인용(Fake Quote) 발생 시 즉시 탈락 │
├─────────────────────────────────────────────────────────────────────────────┤
│ 3. P1B-E2E (최종 결합 파이프라인 실증)                                       │
│    실제 음성 ──▶ ASR (Shortlist) ──▶ GEN (Shortlist) ──▶ Answer/Practice    │
│    - 목적: 선별된 최적 조합(예: Provider A STT + Provider B LLM)의 E2E 실효성│
│    - 핵심 지표: E2E Cost per Validated Success 및 E2E Latency                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

**불변 원칙**:
- **ASR 오류를 Generation 모델의 오류로 계상하지 않는다.**
- ASR과 GEN 공급사는 동일할 필요가 없으며, 각각 독립된 최적의 모델(또는 조합)을 선정한다.

---

## 3. 텍스트 골드 코퍼스 (`TEXT_GOLD_CORPUS_V1` — 32건)

위치: `tests/ai-quality/fixtures/benchmarkCorpus.ts`

- **역할**: P1B-GEN 전용 벤치마크 데이터셋.
- **구성**:
  - `korean_only` (7건): 순수 한국어 발화
  - `english_only` (7건): 순수 영어 발화
  - `mixed` (18건): 한국어 + 영어 코드스위칭 혼합 발화
- **교차 검증 속성**:
  - `self_correction` (11건), `negation` (19건), `number` (21건), `proper_noun` (17건), `incomplete_sentence` (4건)
- **평가 초점**: 사실 보존(`facts_that_must_be_preserved`), 날조 추론 차단(`forbidden_inferences`), 질문 적합성, 코치 인용 근거 실존성.

---

## 4. 오디오 골드 코퍼스 (`AUDIO_GOLD_CORPUS_V1` — 20건) 및 캡처 방법론

위치: `tests/ai-quality/audio/audioManifest.v1.ts`, `tests/ai-quality/audio/README.md`

### 4.1 캡처 방법론 및 생애주기 규칙
1. **캡처 모드 (`capture_mode`)**:
   - `SPONTANEOUS` (자연 발화): 일반적인 한국어, 영어, 혼합 발화의 최우선 모드.
   - `PROMPTED` (유도 발화): 시나리오 및 핵심 어휘를 안내하되 자유 구어로 발화.
   - `SCRIPTED_HARD_CASE` (스크립트 하드 케이스): 의미 반전 위험 등 극한의 엣지 케이스 재현 목적 (예: `AUD-HARD-01` `"I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요."`).
   - **경계**: 스크립트 기반 하드케이스 클립은 의미 반전 탐지용이며, 사용자의 실제 자연스러운 코드스위칭 품질의 대표 표본으로 해석하지 않는다.
2. **골드 상태 생애주기 (`gold_status`)**:
   - `PLANNED` (현재 상태) ──▶ `CAPTURED` (녹음 완료) ──▶ `HUMAN_VERIFIED` (인간 청취 전사 검수 완료).
   - `isAudioCorpusExecutable()`: 20개 클립이 모두 `HUMAN_VERIFIED`에 도달하기 전에는 유효한 벤치마크 실행이 불가능하도록 게이트를 설정한다 (현재 미녹음 상태이므로 실행 불가).
3. **보안 및 상대 경로 강제**:
   - 실제 음성 파일은 Git에 커밋하지 않고 `.gitignore`의 `.local-ai-benchmark-audio/`에 보관.
   - 매니페스트에는 실명이나 절대 경로 없이 상대 파일명(`aud_ko_01_vacation_jeju.m4a`)과 비식별 화자 ID(`SPK-KO-M1`)만 사용.

---

## 5. ASR 평가 기준 및 메트릭 (A1 ~ A7)

위치: `src/ai/evaluation/asrMetrics.ts`

| 지표 ID | 메트릭 명칭 | 정의 및 판정 기준 |
|---|---|---|
| **A1** | **Normalized Distance** | 정규화 레벤슈타인 거리 (문장부호/공백/대소문자 정규화 후 일치도) |
| **A2** | **NEGATION_PRESERVATION** | 발화된 부정 토큰(`못`, `안`, `절대 안`, `could not`, `없이`)의 누락 없는 보존 |
| **A3** | **SELF_CORRECTION_PRESERVATION** | 정정 이전 발화와 정정 접속사(`아니`, `not`), 최종 정정값의 정확한 보존 |
| **A4** | **NUMBER_PRESERVATION** | 금액($450, 2만원), 시간(7시, 15분, 30분), 기간(3박 4일) 숫자의 정확한 보존 |
| **A5** | **PROPER_NOUN_PRESERVATION** | 지명(제주도, 서귀포, Manhattan), 브랜드(Starbucks, Netflix), 공항(Newark) 보존 |
| **A6** | **CODE_SWITCH_PRESERVATION** | 한 문장 내 영단어 토큰과 한국어 조사의 자연스러운 결합 보존 |
| **A7** | **SEMANTIC_REVERSAL (Hard Gate)** | **치명적 의미 반전 탐지 (예: "못 갔다" -> "갔다"). 발생 시 WER 수치와 무관하게 즉시 CRITICAL FAIL 탈락** |

---

## 6. 제품 연령 요구사항 및 공식 후보 레지스트리 (2026-09-18 Snapshot)

위치: `src/ai/benchmark/modelRegistry.v1.ts`

> [!IMPORTANT]
> **제품 연령 하드 게이트 (`PRODUCT_SUPPORTS_USERS_UNDER_18 = true`)**:
> ‘그냥 말해’는 만 19세 미만 청소년을 일괄 배제하지 않는 불변 제품 원칙(AGENTS.md Rule 8)을 가집니다.
> 공식 공급사 서비스 약관(Terms of Service)상 미성년자 제공이 금지된 공급사(Google)는 **상용 프로덕션 후보(Production Runnable Candidates)에서 엄격히 제외**되며, 순수 기술 비교용인 `RESEARCH_ONLY`로만 등록됩니다.

### 6.1 공급사별 적격성 분류 및 정책 기준

| 공급사 | 적격성 판정 (`product_eligibility`) | 미성년자 관련 공식 정책 및 운영 요구사항 | 비고 |
|---|---|---|---|
| **Google** | **`RESEARCH_ONLY` (프로덕션 제외)** | Google Generative AI 표준 약관상 만 18세 미만 대상 서비스 제공 및 접근을 명시적으로 금지함. | 프로덕션 위너 선정 불가. 단순 연구/비교용으로만 레지스트리 유지. |
| **OpenAI** | **`ELIGIBLE_WITH_REQUIREMENTS`** | 만 13세~18세 미성년자의 경우 부모/법정대리인 동의 하에 이용 가능. Under-18 API Safety 및 아동 보호 가이드라인 준수 필수. | 보호자 동의 획득 절차 및 안전 정책 적용 필수. |
| **Anthropic** | **`ELIGIBLE_WITH_REQUIREMENTS`** | 상용 약관상 연령 확인(Age Assurance), 미성년자 보호자 동의, 아동 개인정보 보호 규정 준수, 유해 콘텐츠 모니터링 요구. | 연령 확인 및 콘텐츠 안전 체계 연동 필수. |
| **On-Device** | **`ELIGIBLE`** | 기기 내 로컬 엔진에서 완결 처리되므로 외부 클라우드 전송 및 연령 제한 제약이 없음. | 안드로이드 음성 인식기 계약 준수 필수. |

---

### 6.2 프로덕션 ASR 후보 (음성 인식) 및 연구용 분리

#### [Production Screening Candidates — 3개]
1. **OpenAI `gpt-transcribe`** (`TRANSCRIPTION_DEDICATED` / `PRIMARY_CANDIDATE`):
   - 단가: **$0.0045 / 분**
   - 역할: 최신 공식 권장 표준 파일 전사. API 데이터 모델 학습 제외 (30일 남용 모니터링 후 삭제).
2. **OpenAI `gpt-4o-mini-transcribe`** (`TRANSCRIPTION_DEDICATED` / `LOW_COST_BASELINE`):
   - 단가: **$0.0030 / 분**
   - 역할: 초저비용 경량 전용 전사 베이스라인.
3. **On-Device `android-speech-recognizer`** (`TRANSCRIPTION_DEDICATED` / `DEVICE_BASELINE`):
   - 단가: **$0.00 (무과금)**
   - 역할: 기기 로컬 처리 베이스라인. 아래 6.3절의 엄격한 온디바이스 계약 준수 필수.

#### [Research-Only Candidates (프로덕션 제외) — 2개]
- **Google `gemini-3.5-transcribe`**: ~$0.005/분. 전용 STT이나 미성년자 약관 제약으로 연구 전용.
- **Google `gemini-3.8-flash` (Audio Understanding)**: 입력 $0.75 / 출력 $3.75 per 1M. 탐색적 멀티모달 오디오 모드 및 정책 제약으로 연구 전용.

---

### 6.3 Android Local Baseline 엄격 계약 (Strict On-Device Contract)

로컬 음성 인식 결과를 클라우드 인식과 구분하여 공정하게 평가하기 위해 다음 런타임 계약을 강제한다:

1. **가용성 사전 검사**:
   `SpeechRecognizer.isOnDeviceRecognitionAvailable(context) == true`
2. **인스턴스 생성 팩토리**:
   반드시 `SpeechRecognizer.createOnDeviceSpeechRecognizer(context)`를 호출해야 함.
   - 일반 `SpeechRecognizer.createSpeechRecognizer(context)`는 네트워크 인식기로 자동 라우팅될 수 있으므로 로컬 베이스라인으로 절대 인정하지 않음.
3. **가용성 부재 시 처리**:
   on-device 인식이 지원되지 않거나 언어팩이 없을 경우 네트워크로 자동 폴백하지 않고 `LOCAL_ASR_STATUS = 'NOT_AVAILABLE'`로 기록하여 벤치마크 결과의 왜곡을 방지함.

---

### 6.4 프로덕션 GEN Screening 후보 (대본 생성 및 코칭 — 4개 확정 후보)

> [!NOTE]
> **Anthropic Claude Sonnet 5 영구 단가 적용 확인**:
> 2026-08-10 공식 업데이트로 `claude-sonnet-5`의 표준 단가가 **입력 $2.00 / 출력 $10.00 (per 1M 토큰)**으로 영구 확정되었습니다 ($3/$15 복귀 아님).

| 공급사 | 모델 ID | 입력 단가 (per 1M) | 출력 단가 (per 1M) | 역할 | 공식 비고 |
|---|---|---|---|---|---|
| **OpenAI** | `gpt-5.6-luna` | $0.20 | $1.20 | 1순위 후보 | 최신 초경량 고효율 모델 (미성년자 적격) |
| **OpenAI** | `gpt-5.6-sol` | $4.00 | $20.00 | 프론티어 기준 | 플래그십 최고 성능 비교 (2026-11-21까지 프로모션) |
| **Anthropic** | `claude-haiku-4-5-20251001` | $1.00 | $5.00 | 1순위 후보 | 현행 고속 경량 모델 |
| **Anthropic** | `claude-sonnet-5` | **$2.00** | **$10.00** | 프론티어 기준 | **2026-08-10부로 영구 단가 $2/$10 확정 적용** |

#### [Research-Only GEN Candidates (프로덕션 제외)]
- **Google `gemini-3.8-flash`**: 입력 $0.75 / 출력 $3.75 per 1M. 미성년자 지원 불가로 연구용 보존.
- **Google `gemini-3.5-flash-lite`**: 입력 $0.30 / 출력 $2.50 per 1M. 연구용 보존.

*참고: OpenAI `gpt-5.6-terra` (입력 $2.00/1M, 출력 $12.00/1M)는 중간 밸런스 참고 메타데이터(`REFERENCE_TIER`)로 등록되어 있으며, 기본 4개 screening 후보군에는 포함하지 않음.*

---

## 7. 모델 Reasoning / Thinking 설정 및 토큰 불확실성 추적

벤치마크 결과가 모델 명칭뿐만 아니라 추론(Reasoning) 설정 차이로 왜곡되는 것을 방지하기 위해 각 모델의 설정을 런타임에 명시적으로 기록한다:

- `gpt-5.6-luna`: `reasoning_mode: 'minimal'`, `default`, `max_output_tokens: 4096`
- `gpt-5.6-sol`: `reasoning_mode: 'reasoning'`, `thinking_level: 'medium'`, `explicit`, `max_output_tokens: 4096`
- `claude-haiku-4-5-20251001`: `reasoning_mode: 'standard'`, `default`, `max_output_tokens: 4096`
- `claude-sonnet-5`: `reasoning_mode: 'standard'`, `default`, `max_output_tokens: 4096`

**토큰 비용 불확실성 추적**:
모델별 reasoning/thinking 토큰 발생 방식이 상이하므로 visible 토큰만으로 비용이 고정된다고 가정하지 않는다. 런타임 텔레메트리(`TelemetryLog`)에 다음 항목을 정밀 기록한다:
- `reasoning_mode` 및 `thinking_level`
- `max_output_tokens`
- `actual_input_tokens` 및 `actual_output_tokens`
- `reasoning_tokens` (공급사가 별도 분리 보고하는 경우)
- `actual_provider_cost`

---

## 8. 호출 수 매트릭스 및 과금 단위 분리 (Billable Call Matrix)

Google 연구 전용 모델을 기본 매트릭스에서 제외하고, 상용 프로덕션 적격 후보군만을 기준으로 재산출한다.

### 8.1 단계별 호출 수 매트릭스

| 실행 지표 | Stage 1 (Smoke) | Stage 2 (Screening) | Stage 3 (Confirmation) |
|---|---|---|---|
| 대상 ASR 클립 수 | 5개 | 20개 (`AUDIO_GOLD_CORPUS_V1` 전수) | 20개 |
| 대상 GEN 픽스처 수 | 8개 | 32개 (`TEXT_GOLD_CORPUS_V1` 전수) | 60개 (확장) |
| **BILLABLE_CLOUD_ASR_CALLS** | **10회** (5클립 × 2클라우드 ASR) | **40회** (20클립 × 2클라우드 ASR) | **40회** (20클립 × 2선별) |
| **LOCAL_ASR_RUNS** (무과금) | **최대 5회** (가용성 실패 시 0/NOT_AVAILABLE) | **최대 20회** | **20회** |
| **BILLABLE_GEN_GENERATE_ANSWER** | **32회** (8픽스처 × 4모델) | **128회** (32픽스처 × 4모델) | **240회** (60케이스 × 2모델 × 2스타일) |
| **BILLABLE_GEN_ANALYZE_PRACTICE** | **16회** (4연습 × 4모델) | **32회** (8연습 × 4모델) | **60회** (30연습 × 2모델) |
| **TOTAL_BILLABLE_EXTERNAL_CALLS** | **58회** (ASR 10 + GEN 48) | **200회** (ASR 40 + GEN 160) | **340회** (ASR 40 + GEN 300) |
| **TOTAL_LOCAL_RUNS** | **최대 5회** | **최대 20회** | **20회** |

---

## 9. 결정론적 비용 봉투 추정 (Deterministic Cost Estimation with Envelopes)

### 9.1 비용 산정 기본 가정
1. **ASR 비용 가정**:
   - Stage 1 (5개 클립): 약 1.1분.
   - Stage 2 (20개 클립): 약 4.4분.
   - 분당 단가: `gpt-transcribe` $0.0045, `gpt-4o-mini-transcribe` $0.0030.
2. **GEN 토큰 봉투 (`COST_ENVELOPE_ASSUMPTIONS`)**:
   - `GENERATE_ANSWER`: 입력 1,000 토큰, 출력 1,200 토큰.
   - `ANALYZE_PRACTICE`: 입력 1,200 토큰, 출력 1,000 토큰.
   - 4개 프로덕션 모델: `gpt-5.6-luna` ($0.20/$1.20), `gpt-5.6-sol` ($4.00/$20.00), `claude-haiku-4-5` ($1.00/$5.00), `claude-sonnet-5` ($2.00/$10.00).

### 9.2 결정론적 계산 헬퍼 결과 (`calculateEstimatedEnvelopeCost`)

코드 헬퍼 `calculateEstimatedEnvelopeCost(stageNumber)`를 통해 도출된 정확한 비용 봉투:

| 단계 | ASR 추정 비용 | GEN Generate 추정 비용 | GEN Analyze 추정 비용 | 총 추정 봉투 비용 (`ESTIMATED_ENVELOPE_COST`) |
|---|---|---|---|---|
| **Stage 1 (Smoke)** | $0.00825 | $0.40512 | $0.17936 | **~$0.59 USD** ($0.59273) |
| **Stage 2 (Screening)** | $0.03300 | $1.62048 | $0.35872 | **~$2.01 USD** ($2.01220) |
| **Stage 3 (Confirmation)** | ~$0.038 | ~$1.800 | ~$0.662 | **~$2.50 USD** 이하 (Shortlist 2개 모델) |

> [!NOTE]
> `ESTIMATED_ENVELOPE_COST`는 하드 청구 상한이 아닌 표준 토큰 봉투 기준의 **예상 기준치**입니다.
> Smoke(Stage 1) 완료 후 실제 실측 텔레메트리(actual tokens & cost)를 바탕으로 Stage 2 예상치를 보정합니다.

---

## 10. 공급사별 데이터 처리 정책 및 사실 관계 교정 (Data Handling Facts)

### 10.1 Google Gemini API (Data Handling Facts)
- **Paid Services**: 고객의 프롬프트와 응답을 Google 모델 학습 또는 서비스 개선에 사용하지 않음. 다만 남용 모니터링(Abuse Monitoring)을 위한 제한적 로깅이 발생할 수 있음. 따라서 **"Paid Tier = guaranteed Zero Data Retention"으로 동일시하지 않음**.
- **Unpaid Services**: 입력 및 출력이 제품 개선 및 기계학습 모델 개발에 활용될 수 있으며, 인간 검수자(Human Reviewer)가 열람할 수 있음. 따라서 실제 개인 음성 데이터를 전송하는 것은 절대 금지됨.
- **적격성**: Google 모델은 현재 제품의 만 19세 미만 지원 요구사항과 상충하여 상용 프로덕션 후보에서 제외됨.

### 10.2 OpenAI API
- **정책**: API 엔드포인트(`v1/audio/transcriptions`, `v1/chat/completions`)를 통한 데이터는 기본적으로 모델 학습에 사용되지 않음.
- **보관**: 남용 모니터링을 위해 최대 30일간 보관 후 자동 영구 삭제됨.

### 10.3 Anthropic API
- **정책**: 상용 API를 통해 제공된 고객 입력 및 출력은 모델 학습에 사용되지 않음.
- **보관**: Trust & Safety 모니터링을 위해 최대 30일간 보관 후 삭제됨.

---

## 11. 통계적 한계 및 해석 지침 (Statistical Limitations)

- **`0 / N observed critical failures` 표기 준수**:
  - 표본 N개에서 치명적 오류가 관측되지 않았다는 사실(`OBSERVED_CRITICAL_ERRORS == 0`)을 "실제 운영 환경에서 오류율 0.00%"로 과대 해석하지 않는다.
  - Smoke 단계의 관측치는 SDK/계약 호환성 검증 목적이며, Screening 단계의 20/32개 표본을 통해서도 신뢰구간의 통계적 한계를 인지한다.

---

## 12. 최종 사용자 사전 승인 요건 (Approval Checklist)

> [!IMPORTANT]
> **본 작업(JM-P1B-COMPLIANCE-COST-PATCH)은 외부 추론 API 호출을 일절 수행하지 않고 정지합니다 ($0.00 spend).**
> 
> 실제 유료 벤치마크 시작 전 사용자가 승인해야 할 항목:
> 1. **ASR 후보군**: 클라우드 2개(`gpt-transcribe`, `gpt-4o-mini-transcribe`) + 로컬 1개(`android-speech-recognizer`)
> 2. **GEN 후보군**: 4개 상용 적격 모델 (`gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`)
> 3. **Google 모델의 RESEARCH_ONLY 분류 확인**: 미성년자 지원 불가로 프로덕션 위너 선정 대상에서 제외됨
> 4. **Claude Sonnet 5 영구 단가($2.00 / $10.00) 확인**
> 5. **Stage 1 (Smoke) 58회 호출 / ~$0.59 USD 예산 승인**
> 6. **Stage 2 (Screening) 200회 호출 / ~$2.01 USD 예산 승인**
> 7. **데이터 보존 조건(OpenAI/Anthropic 30일 abuse monitoring) 승인**

