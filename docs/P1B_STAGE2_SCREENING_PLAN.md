# P1B_STAGE2_SCREENING_PLAN.md — P1B Stage 2 모델 선별(Screening) 실행 및 평가 계약 명세서

- **문서 ID**: `JM-P1B-STAGE2-SCREENING-PLAN`
- **작성일자**: 2026-09-19 (교정 반영: `JM-P1B-STAGE2-READINESS-CORRECTION`)
- **대상 브랜치**: `p1-ai-quality-spike`
- **기준 선행 상태**: `P1B_STAGE1 = PASS_WITH_EVOLVED_PROTOCOL`
- **Stage 2 실행 상태**: **`NOT_STARTED` (추가 외부 추론 0회 / 비용 $0.00 / 사용자 사전 승인 대기)**
- **평가 계약 잠금**: **`EVALUATION_CONTRACT_LOCKED`**

---

## 1. Stage 2 Screening의 목적 및 구조

P1B Stage 2의 목적은 통신 및 계약 검증(Stage 1)을 통과한 6개 GEN 후보 및 2개 ASR 후보를 대상으로, 전수 벤치마크 코퍼스를 투입하여 품질, 지연 시간, 비용의 통계적 분포를 도출하고 상용 프로덕션 및 백업 후보를 선별(Screening)하는 것입니다.

### 1.1 두 개 트랙 분리 운용 (Two-Track Architecture)
1. **`STAGE2_GEN` (240회 호출)**:
   - 32개 실제 `TEXT_GOLD_CORPUS_V1` 픽스처 전수 (AnswerGen: 192 calls)
   - 8개 사전 고정 PracticeAnalysis 픽스처 (Analyze: 48 calls)
   - 대상: 6개 GEN 모델
   - 준비도: **`STAGE2_GEN_READY = true` (`READY_FOR_EXECUTION`)**
2. **`STAGE2_ASR` (40회 호출)**:
   - 20개 실제 사람 검수 오디오 클립 (`AUDIO_GOLD_CORPUS_V1`) × 2개 클라우드 ASR 모델
   - 현재 검수 완료 오디오: **5 / 20** (`AUD-KO-01`, `AUD-EN-01`, `AUD-MIX-01`, `AUD-MIX-02`, `AUD-HARD-01`)
   - 준비도: **`STAGE2_ASR_READY = false` (`BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES`)**
   - *ASR 대기 상태는 GEN 트랙 실행을 블로킹하지 않습니다.*

---

## 2. 후보 모델 분류 (Screening 6개 GEN 모델 + 2개 ASR 모델)

### 2.1 Stage 2 GEN Screening 확정 후보 (정확히 6개 모델)

| 공급사 | 모델 ID | 분류 (`eligibility`) | 카나리아 실측 비용 (Gen / Analyze) | 역할 및 선정 사유 (증거 기반) |
| :--- | :--- | :--- | :--- | :--- |
| **OpenAI** | `gpt-5.6-luna` | `PRODUCTION_CANDIDATE` | $0.00066 / $0.00067 | 저비용 상용 1순위 후보. V2 계약 카나리아 100% 통과. |
| **OpenAI** | `gpt-5.6-sol` | `QUALITY_REFERENCE` | $0.01210 / $0.00694 | 플래그십 추론 티어. V2 계약 카나리아 100% 통과. |
| **Anthropic** | `claude-haiku-4-5-20251001` | `PRODUCTION_CANDIDATE` | $0.00473 / $0.00322 | 저비용 상용 후보. 정규화 스키마 어댑터 V2 100% 통과. |
| **Anthropic** | `claude-sonnet-5` | `QUALITY_REFERENCE` | $0.01257 / $0.00785 | 플래그십 추론 티어. 정규화 스키마 어댑터 V2 100% 통과. |
| **DeepSeek** | `deepseek-flash` | `RESEARCH_ONLY` | $0.00116 / $0.00092 | 연구 전용 초저비용 챌린저 대표. V2 및 실전 분석 100% 통과. |
| **Groq** | `openai/gpt-oss-120b` | `RESEARCH_ONLY` | $0.00061 / $0.00048 | 연구 전용 오픈가중치 챌린저 대표. Groq JSON 모드 100% 통과. |

### 2.2 Stage 2 ASR Screening 확정 후보 (2개 모델)
1. **`gpt-transcribe`** (`QUALITY_REFERENCE`): 분당 **$0.0045**. Stage 1 exact-ID smoke 완료.
2. **`gpt-4o-mini-transcribe`** (`PRODUCTION_CANDIDATE`): 분당 **$0.0030**. Stage 1 exact-ID smoke 완료.
- *로컬 베이스라인*: **`android-speech-recognizer`** (조건부 비교: 온디바이스 지원 및 음성 주입 검증 시).

---

## 3. 사전 고정 PracticeAnalysis 8개 픽스처

`TEXT_GOLD_CORPUS_V1` 내 다음 8개 픽스처를 엄격히 잠급니다:
- `FIX-KO-01`, `FIX-KO-03`, `FIX-EN-01`, `FIX-EN-03`, `FIX-MIX-01`, `FIX-MIX-08`, `FIX-MIX-14`, `FIX-MIX-16`

---

## 4. 권위 있는 7개 차원 품질 루브릭 (Authoritative 7 Dimensions)

1. `FACT_PRESERVATION`: 원문 사실 100% 보존, 추가 날조 및 의미 반전 없음 (1–5)
2. `QUESTION_FIT`: 질문 의도에 완벽 부합하며 풍부한 서술 (1–5)
3. `ENGLISH_NATURALNESS`: 원어민 수준의 자연스러운 구어 표현 (1–5)
4. `KOREAN_TO_ENGLISH_TRANSFER_QUALITY`: 한국어 뉘앙스/감정/문화 맥락 정확 반영 (1–5)
5. `STORY_FLOW`: 서사 일관성 및 매끄러운 연결 (1–5)
6. `COACHING_USEFULNESS`: 구체적이고 학습자에게 유용한 코칭 피드백 (1–5)
7. `CORRECTION_QUALITY`: 실제 오류 정밀 타깃 및 우수한 대안 제시 (1–5)

---

## 5. 휴먼 블라인드 품질 평가 워크로드 (120 Unique + 12 Repeat = 132 Events)

- **1차 고유 평가**: 12개 AnswerGen + 8개 PracticeAnalysis × 6개 모델 = **120 unique outputs**
- **2차 신뢰도 반복 평가**: 120개 중 10% 무작위 추출 = **12 repeat outputs**
- **총 평가 이벤트**: **132 review events**
- **신뢰도 게이트**: `within_1_agreement_rate >= 0.90` (90% 이상 일치 시 `CONSISTENCY_PASS`)

---

## 6. 예산 추산 및 트랙별 승인 게이트

- **GEN 예상 비용 (240 calls)**: **$1.17901 USD**
- **ASR 예상 비용 (40 calls)**: **$0.03300 USD**
- **총 예상 비용**: **$1.21201 USD** (보수적 안전 봉투: ~$1.94 USD)
- **제안 예산 하드 캡**: **$2.50 USD**
- **트랙별 승인 플래그**:
  - `STAGE2_GEN_BUDGET_APPROVED = false`
  - `STAGE2_GEN_DATA_APPROVED = false`
  - `STAGE2_ASR_BUDGET_APPROVED = false`
  - `STAGE2_ASR_AUDIO_DATA_APPROVED = false`
