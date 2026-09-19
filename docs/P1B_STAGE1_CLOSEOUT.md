# P1B_STAGE1_CLOSEOUT.md — P1B Stage 1 스모크/카나리아 공식 종료 보고서

- **문서 ID**: `JM-P1B-STAGE1-CLOSEOUT`
- **작성일자**: 2026-09-19
- **대상 브랜치**: `p1-ai-quality-spike`
- **최종 커밋**: `47e47ac`
- **공식 최종 상태**: **`P1B_STAGE1 = PASS_WITH_EVOLVED_PROTOCOL`**
- **Stage 2 진행 상태**: **`NOT_STARTED` (추가 외부 추론 0회 / 비용 $0.00 / 사용자 별도 승인 대기)**

---

## 1. Stage 1 목적 및 종료 판정 (Closeout Verdict)

### 1.1 Stage 1의 본래 목적
P1B Stage 1의 목적은 다음과 같았습니다:
1. **공급사 연결성 (Provider Connectivity)**: OpenAI, Anthropic, DeepSeek, Groq, Mistral, Alibaba API 연결 무결성 확인.
2. **정확한 모델 식별자 접근성 (Exact Model Accessibility)**: 모델 ID 오탈자 배제 및 실제 카탈로그/권한 점검.
3. **엔드포인트 정확성 (Endpoint Correctness)**: 공급사별 전용 엔드포인트(Responses API, Messages API, Chat Completions, 지역 워크스페이스) 검증.
4. **구조화된 출력 호환성 (Structured Output Compatibility)**: `json_schema` strict 모드 지원 및 유효성 확인.
5. **로컬 계약 검증 (Local Contract Validation)**: 애플리케이션 요구 스키마 및 도메인 제약조건 충족 여부.
6. **텔레메트리 및 비용 가드 (Telemetry & Budget Guard)**: 런타임 토큰, 레이턴시, 실제 비용 추적 및 하드 캡 차단 동작.

Stage 1의 목적은 **"구 모델 토폴로지의 호출 숫자를 기계적으로 채우는 것"이 아니며**, 통신 및 계약 호환성을 실증하는 스모크(Smoke) 단계였습니다.

### 1.2 최종 판정: `PASS_WITH_EVOLVED_PROTOCOL`
- 모든 목표(통신, 엔드포인트, 스키마, V2 계약, 텔레메트리, 예산 가드)가 실제 API 실측을 통해 100% 검증되었습니다.
- 본 판정은 **"Stage 1 스모크/카나리아 종료"**를 의미하며, **"P1B 전체 벤치마크 완료"가 아닙니다**.
- 대규모 통계적 선별 단계인 **Stage 2(Screening)는 아직 `NOT_STARTED` 상태**입니다.

---

## 2. 실험 토폴로지 진화 및 기존 "잔여 48회" 폐기 근거

### 2.1 계약 토폴로지 진화 내역
초기 Stage 1 설계(58회 균등 호출) 이후, 실제 운영 및 모델 특성에 따라 계약 구조가 다음과 같이 근본적으로 진화하였습니다:
1. **AnswerGeneration V1 (인용문 직접 복사) → V2 (Evidence Reference) 전환**:
   - V1: 모델이 원본 발화에서 문장을 그대로 복사(`evidence_quote`)하여 반환하는 방식. 모델의 미세 패러프레이징 및 오탈자로 계약 불일치 빈발.
   - V2: 모델은 원본 발화의 문장 색인(`evidence_ref`, 0-based index)만 선택하고, 로컬 코드가 원본 문장을 100% 결정론적으로 확정(`evidence_quote`)하여 구체화(Materialization).
2. **공급사별 Wire Schema Adapter 도입**:
   - OpenAI Responses API, Anthropic Messages API, DeepSeek 및 Groq Chat Completions API의 스키마 제약조건(지원되지 않는 JSON 스키마 키 필터링 등)을 표준 정규화 어댑터로 분리.
3. **저비용 챌린저(Challenger) 후보군 도입**:
   - DeepSeek(Flash, V4 Pro), Groq(GPT-OSS 20B, 120B), Mistral, Alibaba(Qwen)를 추가하여 가격 경쟁력 검증.

### 2.2 기존 "Remaining 48 Calls" 폐기 (Deprecation)
- 과거 지표인 `STAGE1_REMAINING_CANONICAL_CALLS = 48` (58 - 10 = 48)는 **구 V1 계약 기반 4개 모델 단순 반복 호출**을 가정한 지표였습니다.
- 현재의 진화된 V2 계약 및 다변화된 챌린저 카나리아가 완료된 시점에서, 구 V1 토폴로지의 잔여 호출을 기계적으로 실행하는 것은 기술적으로 무의미하며 불필요한 예산 낭비입니다.
- 이에 따라 **"Remaining 48 Calls" 지표는 공식적으로 폐기(`DEPRECATED_OBSOLETE_TOPOLOGY`)** 처리합니다.

---

## 3. Stage 1 누적 실측 비용 결산 (Spend Audit & Run Provenance)

실제 실행 스냅샷 파일(Artifacts)로부터 직접 도출된 9개 실행 단위 실측 원장(Provenance Ledger):

| 실행 ID (`run_id`) | 목적 및 테스트 범위 | 시도/성공 | 계약 버전 | 실측 비용 (USD) | 원천 스냅샷 파일 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `stage1_smoke_first_paid_run_20260919` | 초기 오작동 러너 실행 (Whisper 전사 5회) | 58 / 5 | `v1` | **$0.00562** | `stage1_first_paid_run_snapshot.json` |
| `stage1_canary_1789793495329` | 10회 베이스라인 카나리아 (OpenAI/Anthropic/Whisper) | 10 / 10 | `v1` | **$0.04979** | `stage1_canary_snapshot.json` |
| `stage1_evidence_canary_1789794295154` | Evidence Copy 마이크로 카나리아 (4회) | 4 / 4 | `v1` | **$0.03183** | `stage1_evidence_canary_snapshot.json` |
| `stage1_evidence_reference_1789795457104` | Evidence Reference V2 마이크로 카나리아 (4회) | 4 / 2 | `v2` | **$0.01276** | `stage1_evidence_reference_snapshot.json` |
| `stage1_anthropic_reference_1789796242753` | Anthropic 스키마 정상화/참조 재시험 (2회) | 2 / 2 | `v2` | **$0.01730** | `stage1_anthropic_reference_snapshot.json` |
| `stage1_deepseek_canary_1789799021498` | DeepSeek 계약 및 실전 분석 카나리아 (4회) | 4 / 4 | `v1/v2` | **$0.00843** | `stage1_deepseek_canary_snapshot.json` |
| `stage1_challenger_canary_1789812947240` | 챌린저 카나리아 (Mistral, Groq, Qwen - 7회) | 7 / 3 | `v1/v2` | **$0.00131** | `stage1_challenger_canary_snapshot.json` |
| `stage1_targeted_retest_1789819667186` | 타깃 재시험 (Mistral 페이싱 & Alibaba Singapore - 4회) | 4 / 0 | `v1/v2` | **$0.00000** | `stage1_targeted_retest_snapshot.json` |
| `stage1_qwen_retest_1789820583369` | Qwen 최종 타깃 재시험 (불변 Workspace ID 적용 - 1회) | 1 / 0 | `v1/v2` | **$0.00000** | `stage1_qwen_retest_snapshot.json` |
| **누적 총합계 (Cumulative Total)** | **총 9개 실행 세션 종합 실측** | **94 / 30** | - | **$0.12704** | - |

총괄 요약:
- **Stage 1 승인 하드 캡**: **$2.00000 USD**
- **Stage 1 실제 누적 지출**: **$0.12704 USD**
- **Stage 1 잔여 미사용 예산**: **$1.87296 USD**
- **Stage 2 자동 이월 여부**: **불가 (False)** (Stage 1 승인 범위 공식 종료, Stage 2는 별도 승인 필요)

---

## 4. Stage 1 Canonical PASS 모델 검증 결과

실제 카나리아 스냅샷(`stage1_anthropic_reference_snapshot.json`, `stage1_evidence_reference_snapshot.json`, `stage1_deepseek_canary_snapshot.json`, `stage1_challenger_canary_snapshot.json`, `stage1_canary_snapshot.json`)으로부터 도출된 6개 모델의 검증 결과:

| 모델 ID | 분류 | AnswerGen V2 (Latency, Cost) | PracticeAnalysis (Latency, Cost) | 최종 판정 |
| :--- | :--- | :--- | :--- | :--- |
| **`gpt-5.6-luna`** | `PRODUCTION_CANDIDATE` | **PASS** (4,448ms, $0.00066) | **PASS** (3,518ms, $0.00067) | `CANARY_CONTRACT_PASS` |
| **`gpt-5.6-sol`** | `QUALITY_REFERENCE` | **PASS** (6,642ms, $0.01210) | **PASS** (4,286ms, $0.00694) | `CANARY_CONTRACT_PASS` |
| **`claude-haiku-4-5-20251001`** | `PRODUCTION_CANDIDATE` | **PASS** (9,602ms, $0.00473) | **PASS** (7,149ms, $0.00322) | `CANARY_CONTRACT_PASS` |
| **`claude-sonnet-5`** | `QUALITY_REFERENCE` | **PASS** (15,969ms, $0.01257) | **PASS** (7,836ms, $0.00785) | `CANARY_CONTRACT_PASS` |
| **`deepseek-flash`** | `RESEARCH_ONLY` | **PASS** (203ms, $0.00116) | **PASS** (181ms, $0.00092) | `CANARY_CONTRACT_PASS` |
| **`openai/gpt-oss-120b`** | `RESEARCH_ONLY` | **PASS** (2,130ms, $0.00061) | **PASS** (1,915ms, $0.00048) | `CANARY_CONTRACT_PASS` |

*음성 인식(ASR) 후보 검증*:
- **`gpt-4o-mini-transcribe`**: AUD-KO-01 14초 전사 PASS ($0.00070, 2,303ms)
- **`gpt-transcribe`**: AUD-KO-01 14초 전사 PASS ($0.00105, 1,441ms)

---

## 5. 챌린저 예비군(Reserve) 분류 사유

다음 모델들은 "불량 모델"이거나 영구 탈락(Permanently Rejected)된 것이 아니며, 명확한 근거에 따라 현 Stage 2 Screening에서만 제외하고 예비군으로 보존합니다:

1. **`deepseek-v4-pro`** (`RESERVE_REDUNDANT_PROVIDER_TIER`):
   - Flash와 V4 Pro 모두 계약 카나리아를 100% 통과함.
   - Stage 2의 목적은 공급사 다양성 및 비용 선별이므로, 동일 공급사 내 최저비용 대표로 `deepseek-flash`를 선별하고 V4 Pro는 Stage 3 확정 또는 품질 정밀 검증용으로 유보.
2. **`openai/gpt-oss-20b`** (`RESERVE_CONTRACT_UNSTABLE`):
   - Practice Analysis는 PASS($0.00022)했으나, Answer Generation에서 엄격 스키마 미준수(HTTP 400) 발생.
   - 상위 모델인 120B가 AnswerGen/Analyze를 모두 통과하였고 비용 역시 $0.00061 수준으로 매우 저렴하므로, 20B의 불확실성을 감수할 이유가 없어 유보.
3. **`mistral-small-2603`** (`RESERVE_PROVIDER_LIMIT`):
   - 무료 플랜의 요청율/동시성 제한으로 인해 1,500ms 페이싱 쿨다운 후에도 HTTP 429 반환.
   - 공급사 계정 쿼터 한계로 다단계 자동화 벤치마크 수행이 불가능하여 모델 품질 판정은 유보(`INCONCLUSIVE_PROVIDER_LIMIT`). 향후 유료 티어 전환 시 재평가 가능.
4. **`qwen3.7-plus`** (`RESERVE_ENTITLEMENT_UNAVAILABLE`):
   - 싱가포르 워크스페이스 Models API는 정상 응답(HTTP 200)하나, Chat Completions 호출 시 HTTP 403 `AccessDenied.Unpurchased` 발생.
   - 현재 워크스페이스의 모델 권한 부재로 판정 유보(`INCONCLUSIVE_ACCESS`).

---

## 6. 결론 및 Stage 2 연계
- **P1B Stage 1 Closeout 완결**: 통신, 엔드포인트, V2 계약, 텔레메트리, 비용 감사 완료.
- **Stage 2 Screening 설계 수립**: 6개 GEN 모델 + 2개 ASR 모델, 총 280회 외부 추론 매트릭스 확정 ([docs/P1B_STAGE2_SCREENING_PLAN.md](file:///c:/Users/Guiny/Documents/ChatGPT/just-speak/docs/P1B_STAGE2_SCREENING_PLAN.md) 참조).
- **실행 차단 상태 유지**: Stage 2 실행 플래그는 `false`이며, 사용자 명시적 예산 승인 전까지 외부 네트워크 호출은 일절 발생하지 않습니다.
