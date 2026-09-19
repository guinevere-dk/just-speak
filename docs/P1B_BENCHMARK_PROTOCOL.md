# P1B_BENCHMARK_PROTOCOL.md — ‘그냥 말해’ AI 모델 품질·비용 벤치마크 프로토콜

- **문서 ID**: `JM-P1B-BENCHMARK-PROTOCOL`
- **작성일자**: 2026-09-19 (v1.3 Stage 1 Closeout & Stage 2 Screening Design)
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 P0 태그**: `jm-p0-local-foundation-pass`
  - **Annotated Tag Object SHA**: `130b8ceb54853bd3514201ed96759880e3c2c493`
  - **Current Tag Target Commit SHA**: `110de15052a3c9ba25c4c6a58bb23114241203f5` (`110de15`)
- **기준 P1A 커밋**: `d812900`
- **Stage 1 공식 상태**: **`P1B_STAGE1 = PASS_WITH_EVOLVED_PROTOCOL` (스모크/카나리아 공식 종료, 누적 지출 $0.12704 USD)**
- **Stage 2 현 상태**: **`STAGE2 = NOT_STARTED` (Screening 280회 매트릭스 설계 완료, 제안 예산 $2.50 USD, 사용자 사전 승인 대기)**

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

## 8. 호출 수 매트릭스 및 단계별 실행 구조 (Call Matrix & Stage Architecture)

초기 58회 단순 반복 설계는 인용문 직접 복사(V1) 계약 및 구 토폴로지를 가정한 것이었으며, Evidence Reference V2 계약 확립, 프로바이더 와이어 어댑터 구축, 멀티 챌린저 카나리아 검증을 거치며 진화하였습니다. 이에 따라 **Stage 1은 `PASS_WITH_EVOLVED_PROTOCOL`로 공식 종료**되었으며, 과거의 단순 잔여 48회 지표는 공식 폐기(`DEPRECATED_OBSOLETE_TOPOLOGY`)되었습니다.

### 8.1 확정된 단계별 실행 매트릭스

| 실행 지표 | Stage 1 (Smoke / Canary) — **종료됨** | Stage 2 (Screening) — **설계 확정** | Stage 3 (Confirmation) — **예정** |
|---|---|---|---|
| 상태 | **공식 종료 (`PASS_WITH_EVOLVED_PROTOCOL`)** | **`NOT_STARTED` (승인 대기)** | `NOT_STARTED` |
| 대상 ASR 클립 수 | 1개 (AUD-KO-01 카나리아 실측 완료) | 20개 (`AUDIO_GOLD_CORPUS_V1` 전수) | 20개 |
| 대상 GEN 픽스처 수 | 2개 (FIX-KO-01, FIX-KO-02 카나리아) | 32개 (`TEXT_GOLD_CORPUS_V1` 전수) | 60개 (확장) |
| 대상 GEN 모델 수 | 10개 (챌린저 포함 전수 카나리아 검증) | **6개 확정** (4 프로덕션/품질 + 2 연구용) | 2개 (최종 선별) |
| **BILLABLE_CLOUD_ASR_CALLS** | **2회** (실측 완료) | **40회** (20클립 × 2개 클라우드 모델) | **40회** |
| **LOCAL_ASR_RUNS** (무과금) | 0회 (검증 인프라 구축 완료) | 최대 20회 (`NOT_COMPARABLE` 시 비차단) | 20회 |
| **BILLABLE_GEN_ANSWER_GENERATION** | **14회** (다양한 V2 카나리아 실측) | **192회** (32픽스처 × 6모델) | 120회 (30픽스처 × 2모델 × 2스타일) |
| **BILLABLE_GEN_PRACTICE_ANALYSIS** | **10회** (실측 완료) | **48회** (8대표 픽스처 × 6모델) | 60회 (30연습 × 2모델) |
| **TOTAL_EXTERNAL_INFERENCE_CALLS** | **26회** (실측 완료, 원장 보존) | **280회** (GEN 240 + ASR 40) | 220회 (GEN 180 + ASR 40) |
| **실제/예상 지출 비용** | **실측 $0.12704 USD (승인 $2.00 한도 내)** | **예상 $1.21 USD (제안 캡 $2.50 USD)** | 예상 ~$1.80 USD 이하 |

---

## 9. 실측 기반 비용 추정 및 Stage 2 예산 제안

### 9.1 카나리아 실측치 기반 Stage 2 예상 비용 (`calculateStage2TotalExpectedCostUsd`)
Stage 1 카나리아에서 실측된 토큰 및 단가를 직접 대입하여 산출:
- **`gpt-5.6-luna`**: (32 × $0.00066) + (8 × $0.00067) = **$0.02648 USD**
- **`gpt-5.6-sol`**: (32 × $0.012096) + (8 × $0.00694) = **$0.44259 USD**
- **`claude-haiku-4-5-20251001`**: (32 × $0.004729) + (8 × $0.00322) = **$0.17709 USD**
- **`claude-sonnet-5`**: (32 × $0.012572) + (8 × $0.00785) = **$0.46510 USD**
- **`deepseek-flash`**: (32 × $0.001159) + (8 × $0.000917) = **$0.04442 USD**
- **`openai/gpt-oss-120b`**: (32 × $0.000609) + (8 × $0.000479) = **$0.02332 USD**
- **GEN 소계 (240회)**: **$1.17901 USD**
- **ASR 소계 (40회)**: 20개 클립 (약 4.4분) × 2개 모델 = **$0.03300 USD**
- **Stage 2 총 예상 비용**: **$1.21201 USD** (~$1.21 USD)

### 9.2 보수적 비용 봉투 및 제안 예산 상한 (`PROPOSED_STAGE2_BUDGET_CAP_USD`)
- **보수적 안전 봉투**: 긴 텍스트 발화 및 토큰 길이 분산(1.6배) 적용 시 **~$1.94 USD**.
- **제안 예산 하드 캡**: **$2.50 USD**.
- **미사용 예산 처리 원칙**: Stage 1 미사용분($1.87296 USD)은 Stage 2로 자동 이월되지 않으며, 사용자 명시적 승인에 의해서만 Stage 2가 활성화됩니다.

---

## 10. 연구 전용 모델 데이터 경계 및 공급사 데이터 처리 정책

### 10.1 연구 전용(Research-Only) 모델 경계 (`deepseek-flash`, `openai/gpt-oss-120b`)
1. **텍스트 전용**: `TEXT_GOLD_CORPUS_V1` 비식별 벤치마크 합성 텍스트만 전송.
2. **음성 전송 절대 금지**: 실제 음성 데이터는 OpenAI ASR 엔드포인트에만 전송되며, 연구용 공급사에는 바이트나 URL을 일절 전송하지 않음.
3. **개인정보 및 프로덕션 트래픽 금지**: 실제 사용자 개인정보나 운영 트래픽 라우팅 금지.

### 10.2 상용 프로덕션 후보 데이터 처리
- **OpenAI / Anthropic**: 상용 API를 통한 프롬프트/응답은 모델 학습에 사용되지 않으며, 30일 남용 모니터링 후 영구 삭제됨.

---

## 11. 통계적 한계, 품질 루브릭 및 보고 규약

- **치명적 오류 표기**: 반드시 **`0 / N observed critical failures`** 형태 준수 ("오류율 0%" 단정 금지).
- **하드 게이트**: HTTP 200, 스키마 유효성, V2 계약 유효성, 금지된 추론 차단, 의미 반전 차단.
- **ASR 평가**: A1~A7 평가 및 A7 SEMANTIC_REVERSAL 치명적 실패 오버라이드 유지.
- **Jev 의사결정 모델 평가**: Stage 2 완료 후 품질 및 오류 레이블이 확정된 데이터셋 위에서만 실행 (Stage 2 이전 실행 차단).

---

## 12. Stage 2 사용자 사전 승인 요건 (Stage 2 Approval Checklist)

> [!IMPORTANT]
> **현재 런타임 상태: `STAGE2_STATUS = NOT_STARTED` (외부 추론 호출 0회, 비용 $0.00 유지)**
> 
> Stage 2 실행을 위해 필요한 사용자 사전 승인 항목:
> 1. **Stage 1 공식 종료 확인**: `PASS_WITH_EVOLVED_PROTOCOL` (실제 지출 $0.12704 USD 결산).
> 2. **Stage 2 GEN 후보군 (6개 모델)**:
>    - 프로덕션/품질: `gpt-5.6-luna`, `gpt-5.6-sol`, `claude-haiku-4-5-20251001`, `claude-sonnet-5`
>    - 연구용 챌린저: `deepseek-flash`, `openai/gpt-oss-120b`
> 3. **예비군 유보 확인 (4개 모델)**: `deepseek-v4-pro`, `openai/gpt-oss-20b`, `mistral-small-2603`, `qwen3.7-plus`
> 4. **Stage 2 ASR 후보군 (2개 모델)**: `gpt-transcribe`, `gpt-4o-mini-transcribe`
> 5. **로컬 베이스라인**: `android-speech-recognizer` (조건부 비교)
> 6. **호출 수 매트릭스**: 총 280회 외부 추론 호출 (GEN 240회 + ASR 40회, 자동 재시도 0회).
> 7. **휴먼 블라인드 리뷰**: 사전 고정 120개 결과물 (AnswerGen 72개 + PracticeAnalysis 48개).
> 8. **예산 한도 승인**: 제안 하드 캡 **$2.50 USD** (예상 비용 ~$1.21 USD, 보수적 봉투 ~$1.94 USD).
> 9. **연구용 모델 텍스트 전용 데이터 경계 확인** (오디오 전송 절대 금지).


