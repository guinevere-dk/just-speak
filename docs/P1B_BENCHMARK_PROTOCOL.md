# P1B_BENCHMARK_PROTOCOL.md — ‘그냥 말해’ AI 모델 품질·비용 벤치마크 프로토콜

- **문서 ID**: `JM-P1B-BENCHMARK-PROTOCOL`
- **작성일자**: 2026-09-18 (v1.1 Re-audited)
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
- P0 태그(`jm-p0-local-foundation-pass`)가 가리키는 실제 커밋은 태그 생성 시점부터 현재까지 일관되게 `110de15052a3c9ba25c4c6a58bb23114241203f5`이며, P0 태그나 커밋이 임의로 변경된 사실이 없다.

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

## 6. 공식 문서 기준 활성 후보 모델 레지스트리 (2026-09-18 Snapshot)

위치: `src/ai/benchmark/modelRegistry.v1.ts`

> [!NOTE]
> 모든 모델 정보, 단가, 라이프사이클은 **2026-09-18 공식 공급사 문서 기준 스냅샷**입니다.
> 2026년 2월 19일부로 공식 퇴역한 `claude-3-7-sonnet-20250219`, `claude-3-5-haiku-20241022`, `claude-3-5-sonnet`은 실행 대상(runnable candidates)에서 영구 배제되었습니다.

### 6.1 ASR 후보 모델 (음성 인식)

| 공급사 | 모델 ID | capability | 단가 스냅샷 (2026-09-18) | 역할 | 비고 |
|---|---|---|---|---|---|
| **Google** | `gemini-3.5-transcribe` | `TRANSCRIPTION_DEDICATED` | ~$0.005 / 분 (오디오 $2.00/1M, 텍스트 $12.00/1M) | 1순위 후보 | 전용 STT, 다국어/코드스위칭 지원 |
| **OpenAI** | `gpt-transcribe` | `TRANSCRIPTION_DEDICATED` | $0.0045 / 분 | 1순위 후보 | OpenAI 공식 표준 파일 전사 |
| **OpenAI** | `gpt-4o-mini-transcribe` | `TRANSCRIPTION_DEDICATED` | $0.0030 / 분 | 저비용 기준 | 초저비용 경량 전사 |
| **On-Device** | `android-speech-recognizer` | `TRANSCRIPTION_DEDICATED` | $0.00 (무과금) | 로컬 기준 | 기기 제조사/언어팩/런타임 가용성 의존 |
| **Google (탐색)** | `gemini-3.8-flash` (Audio) | `AUDIO_UNDERSTANDING_EXPLORATORY` | 입력 $0.75 / 출력 $3.75 (per 1M) | 탐색적 후보 | 전용 STT 기능(타임스탬프/어휘바이어싱) 미지원, 일반 멀티모달 오디오 이해 모드 |

### 6.2 GEN Screening 후보 모델 (대본 생성 및 코칭 분석 — 6개 확정 후보)

| 공급사 | 모델 ID | 입력 단가 (per 1M) | 출력 단가 (per 1M) | 역할 | 공식 검증 및 비고 |
|---|---|---|---|---|---|
| **Google** | `gemini-3.8-flash` | $0.75 | $3.75 | 1순위 후보 | 최고 지능 Flash, 2026-12-31까지 프로모션 단가 |
| **Google** | `gemini-3.5-flash-lite` | $0.30 | $2.50 | 저비용 기준 | 공식 표준 단가: 입력 $0.30, 출력 $2.50 |
| **OpenAI** | `gpt-5.6-luna` | $0.20 | $1.20 | 1순위 후보 | OpenAI 최신 초경량 고효율 모델 |
| **OpenAI** | `gpt-5.6-sol` | $4.00 | $20.00 | 프론티어 기준 | OpenAI 플래그십 (2026-11-21까지 프로모션 요율) |
| **Anthropic** | `claude-haiku-4-5-20251001` | $1.00 | $5.00 | 1순위 후보 | Anthropic 현행 고속 경량 모델 |
| **Anthropic** | `claude-sonnet-5` | $3.00 | $15.00 | 프론티어 기준 | 현행 표준 단가 (출시 프로모션 $2.00/$10.00은 2026-08-31 종료 확인) |

*참고: OpenAI `gpt-5.6-terra` (입력 $2.00/1M, 출력 $12.00/1M)는 중간 밸런스 참고 메타데이터(`REFERENCE_TIER`)로 등록되어 있으며, 기본 6개 screening 후보군에는 포함하지 않음.*

---

## 7. 모델 Reasoning / Thinking 설정 기록

벤치마크 결과가 모델 명칭뿐만 아니라 추론(Reasoning) 설정 차이로 왜곡되는 것을 방지하기 위해 각 모델의 설정을 벤치마크 런타임에 명시적으로 기록한다:

- `gemini-3.8-flash`: `reasoning_mode: 'thinking'`, `thinking_level: 'low_or_default'`, `explicit`, `max_output_tokens: 4096`
- `gemini-3.5-flash-lite`: `reasoning_mode: 'minimal'`, `default`, `max_output_tokens: 4096`
- `gpt-5.6-luna`: `reasoning_mode: 'minimal'`, `default`, `max_output_tokens: 4096`
- `gpt-5.6-sol`: `reasoning_mode: 'reasoning'`, `thinking_level: 'medium'`, `explicit`, `max_output_tokens: 4096`
- `claude-haiku-4-5-20251001`: `reasoning_mode: 'standard'`, `default`, `max_output_tokens: 4096`
- `claude-sonnet-5`: `reasoning_mode: 'standard'`, `default`, `max_output_tokens: 4096`

---

## 8. 호출 수 매트릭스 및 과금 단위 분리 (Billable Call Matrix)

기존의 단순 곱셈 추정을 폐기하고, 작업별(ASR vs GEN Answer vs Practice Analysis) 및 과금 여부(Cloud vs Local)를 명확히 분리하여 산출한다.

### 8.1 산출 공식 및 작업 구성
- `TEXT_GOLD_CORPUS_V1` 32개 픽스처는 이야기 발화 기반의 `GENERATE_ANSWER` 과제임.
- 계약 유효성 검증을 위해 각 단계별로 대표 연습 분석(`ANALYZE_PRACTICE`) 과제를 함께 실행함.
- ASR은 3개 Cloud 모델에 대해서만 과금되며, `android-speech-recognizer`는 로컬 실행(`LOCAL_ASR_RUNS`, 과금 $0)으로 분리함.

### 8.2 단계별 호출 수 매트릭스

| 실행 지표 | Stage 1 (Smoke) | Stage 2 (Screening) | Stage 3 (Confirmation) |
|---|---|---|---|
| 대상 ASR 클립 수 | 5개 | 20개 (`AUDIO_GOLD_CORPUS_V1` 전수) | 20개 |
| 대상 GEN 픽스처 수 | 8개 | 32개 (`TEXT_GOLD_CORPUS_V1` 전수) | 60개 (확장) |
| **BILLABLE_CLOUD_ASR_CALLS** | **15회** (5클립 × 3클라우드) | **60회** (20클립 × 3클라우드) | **40회** (20클립 × 2선별) |
| **LOCAL_ASR_RUNS** (무과금) | **5회** (5클립 × 1온디바이스) | **20회** (20클립 × 1온디바이스) | **20회** |
| OPTIONAL_EXPLORATORY_CALLS | 5회 (Gemini 3.8 Audio) | 20회 (Gemini 3.8 Audio) | 0회 |
| **BILLABLE_GEN_GENERATE_ANSWER** | **48회** (8픽스처 × 6모델) | **192회** (32픽스처 × 6모델) | **240회** (60케이스 × 2모델 × 2스타일) |
| **BILLABLE_GEN_ANALYZE_PRACTICE** | **24회** (4연습 × 6모델) | **48회** (8연습 × 6모델) | **60회** (30연습 × 2모델) |
| **TOTAL_BILLABLE_EXTERNAL_CALLS** | **87회** (ASR 15 + GEN 72) | **300회** (ASR 60 + GEN 240) | **340회** (ASR 40 + GEN 300) |
| **TOTAL_LOCAL_RUNS** | **5회** | **20회** | **20회** |

---

## 9. 근거 기반 비용 추정 (Cost Estimation with Envelopes)

### 9.1 비용 산정 기본 가정
1. **ASR 비용 가정**:
   - 클립당 평균 재생시간: ~13.25초 (~0.22분).
   - Stage 1 (5개 클립): ~1.1분.
   - Stage 2 (20개 클립): ~4.4분.
   - 분당 단가: `gemini-3.5-transcribe` ~$0.005, `gpt-transcribe` $0.0045, `gpt-4o-mini-transcribe` $0.0030.
2. **GEN 토큰 봉투 (Token Envelopes)**:
   - **`GENERATE_ANSWER`**: 입력 봉투 1,000 토큰, 출력 봉투 1,200 토큰 (대본 + 핵심표현 3개 + 코치노트 + 추론 토큰 여유분 포함).
   - **`ANALYZE_PRACTICE`**: 입력 봉투 1,200 토큰, 출력 봉투 1,000 토큰.
   - 6개 모델 1회 호출 평균 비용합(Conservative Envelope): 호출당 **약 $0.0662** (6개 모델 합산).

### 9.2 단계별 예상 비용 및 보수적 상한 (Conservative Estimates)

| 단계 | ASR 예상 비용 | GEN 예상 비용 | 총 예상 비용 (Expected) | 보수적 추정 상한 (Conservative Estimate) |
|---|---|---|---|---|
| **Stage 1 (Smoke)** | ~$0.014 | ~$0.397 | **~$0.41** | **$0.55 USD** 이하 |
| **Stage 2 (Screening)** | ~$0.056 | ~$1.589 | **~$1.65** | **$2.25 USD** 이하 |
| **Stage 3 (Confirmation)** | ~$0.038 | ~$1.800 | **~$1.84** | **$2.50 USD** 이하 |
| **P1B 전체 누적** | **~$0.11** | **~$3.79** | **~$3.90** | **<$6.00 USD (권장 예산 상한: $10.00 USD)** |

> [!NOTE]
> 위 수치는 실측 이전의 **계산 가능한 보수적 추정치(CONSERVATIVE_ESTIMATE)**이며, API 호출 전 현재 시점의 실제 발생 비용은 정확히 **$0.00 USD**입니다.

---

## 10. 공급사별 데이터 처리 및 학습 제외 승인 게이트 (Data Handling Approval Gate)

실제 사람 음성 및 발화 데이터를 외부 API에 전송하기 전에 공급사별 데이터 처리 조건을 확인하고 승인해야 합니다:

### 10.1 Google Gemini API
- **Free Tier (Unpaid Services) 경고**: Google 이용약관상 Free Tier를 사용할 경우 프롬프트, 오디오/비디오 파일, 응답이 **Google 모델 학습 및 서비스 개선에 사용되며 인간 검수자(Human Reviewer)가 열람할 수 있음**.
- **원칙**: **실제 개인 음성 벤치마크 시 Free Tier 사용을 엄격히 금지하며, 반드시 Paid Tier(학습 미사용 보장)로만 실행한다.**
- **Zero Data Retention (ZDR)**: 적격 엔드포인트에 대해 처리 후 디스크 비영속 ZDR 지원.

### 10.2 OpenAI API
- **기본 정책**: OpenAI API(`v1/audio/transcriptions`, `v1/chat/completions`)로 전송된 데이터는 기본적으로 모델 학습에 사용되지 않음 (API Data Excluded from Training).
- **보관 기간**: 남용 모니터링(Abuse Monitoring)을 위해 기본 30일간 보관 후 자동 삭제됨 (Zero Data Retention 계약 가능).

### 10.3 Anthropic API
- **상용 API 정책**: 상용 API를 통해 제공된 고객 입력 및 출력은 Anthropic 생성형 모델 학습에 사용되지 않음.
- **보관 기간**: 신뢰 및 안전(Trust & Safety) 모니터링을 위해 최대 30일간 보관됨.

---

## 11. 통계적 한계 및 해석 지침 (Statistical Limitations)

- **`0 / N observed critical failures` 표기 준수**:
  - 표본 N개에서 치명적 오류가 관측되지 않았다는 사실(`OBSERVED_CRITICAL_ERRORS == 0`)을 "실제 서비스 운영 환경에서 오류율이 0.00%"라고 과대 해석하지 않는다.
  - 표본 크기($N=20$ 또는 $N=32$)에서의 95% 신뢰구간 상한을 인지하고 지속적인 모니터링 텔레메트리를 유지한다.

---

## 12. 최종 사용자 사전 승인 요건 (Approval Checklist)

> [!IMPORTANT]
> **본 작업(JM-P1B-BENCHMARK-READINESS-REAUDIT)은 외부 추론 API 호출을 일절 수행하지 않고 정지합니다.**
> 
> 실제 유료 벤치마크 시작 전 사용자가 승인해야 할 항목:
> 1. ASR 3개 클라우드 후보 모델 (`gemini-3.5-transcribe`, `gpt-transcribe`, `gpt-4o-mini-transcribe`)
> 2. GEN 6개 확정 후보 모델 (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`)
> 3. 공식 2026-09-18 단가 스냅샷 확인
> 4. Stage 1 예산 상한 ($0.55 USD) 및 Stage 2 예산 상한 ($2.25 USD)
> 5. Google Paid Tier 강제 (무료 티어 학습 데이터 활용 방지) 및 OpenAI/Anthropic 데이터 보존 조건 승인
