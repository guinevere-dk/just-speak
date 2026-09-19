# P1B_STAGE2_EXECUTION_PROTOCOL.md — Stage 2 스크리닝 실행 및 재개(Resumption) 프로토콜

- **문서 ID**: `JM-P1B-STAGE2-EXECUTION-PROTOCOL`
- **작성일자**: 2026-09-19 (교정 반영: `JM-P1B-STAGE2-READINESS-CORRECTION`)
- **대상 브랜치**: `p1-ai-quality-spike`
- **실행 모듈**: `src/ai/benchmark/stage2Runner.v1.ts`, `scripts/runStage2Benchmark.ts`
- **현재 상태**: **`STAGE2_NOT_STARTED` (외부 추론 0회 / 비용 $0.00 / 사전 승인 대기)**

---

## 1. 실행 인프라 개요 (Execution Infrastructure)

P1B Stage 2 Screening(총 280회 외부 호출: GEN 240회 + ASR 40회)은 **STAGE2_GEN**과 **STAGE2_ASR** 두 개의 독립된 트랙으로 분리 운용되며, 네트워크 중단 및 충돌 상황에서도 안전하게 이어서 실행(Resume)할 수 있도록 내구성 있는 콜 라이프사이클을 갖추고 있습니다.

### 1.1 트랙 분리 및 준비도 (Two-Track Decoupled Readiness)
- **Track 1 (`STAGE2_GEN`)**: 
  - 총 240회 호출 (192 AnswerGen + 48 PracticeAnalysis)
  - 픽스처: `TEXT_GOLD_CORPUS_V1`의 실제 32개 ID 전수 + 정확히 잠긴 8개 PracticeAnalysis ID
  - 대상 모델: 6개 GEN 모델
  - 상태: **`STAGE2_GEN_READY = true` (`READY_FOR_EXECUTION`)** / 승인 대기 (`STAGE2_GEN_BUDGET_APPROVED = false`)
- **Track 2 (`STAGE2_ASR`)**:
  - 총 40회 호출 (20개 오디오 클립 × 2개 클라우드 ASR 모델)
  - 오디오 코퍼스: `AUDIO_GOLD_CORPUS_V1` (실제 사람 녹음 및 검수 오디오만 허용, 합성/TTS/스크래치 절대 금지)
  - 검수 현황: 실제 검수 완료 음성 5건 (`AUD-KO-01`, `AUD-EN-01`, `AUD-MIX-01`, `AUD-MIX-02`, `AUD-HARD-01`) / 필요 20건
  - 상태: **`STAGE2_ASR_READY = false` (`BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES`)**
  - *본 ASR 차단 상태는 GEN 트랙의 실행을 방해하지 않습니다.*

---

## 2. 결정론적 코퍼스 픽스처 ID 계약 (Exact Fixture IDs)

가상 연속 ID 생성을 일체 금지하며, 원천 코퍼스의 식별자를 그대로 순회합니다:

1. **AnswerGeneration 32 Fixtures**:
   - Korean (7): `FIX-KO-01`, `FIX-KO-02`, `FIX-KO-03`, `FIX-KO-04`, `FIX-KO-05`, `FIX-KO-06`, `FIX-KO-07`
   - English (7): `FIX-EN-01`, `FIX-EN-02`, `FIX-EN-03`, `FIX-EN-04`, `FIX-EN-05`, `FIX-EN-06`, `FIX-EN-07`
   - Mixed (18): `FIX-MIX-01` ~ `FIX-MIX-18`
2. **PracticeAnalysis 8 Exact Locked Fixtures**:
   - `FIX-KO-01`, `FIX-KO-03`, `FIX-EN-01`, `FIX-EN-03`, `FIX-MIX-01`, `FIX-MIX-08`, `FIX-MIX-14`, `FIX-MIX-16`

---

## 3. 체크포인트 및 듀러블 콜 라이프사이클 (Durable Call Lifecycle & Crash Recovery)

### 3.1 호출별 생명주기 상태
개별 API 호출은 디스크 상에 다음 상태 전이를 거칩니다:
```
PLANNED ──> PREPARED ──> IN_FLIGHT ──> RECEIVED ──> COMMITTED (완료)
                                              └──> FAILED_CONFIRMED (실패 기록, 재시도 0)
```

### 3.2 충돌 복구 규칙 (Crash Recovery Rule)
재개(Resume) 시 파일시스템 스캔 동작:
- **`COMMITTED`**: 이미 정상 완료 및 저장되었으므로 건너뜀 (Skip).
- **`FAILED_CONFIRMED`**: 이미 실패가 확정되었으므로 재시도 없이 건너뜀 (Skip, no retry).
- **`PLANNED`**: 아직 호출되지 않았으므로 안전하게 실행.
- **`IN_FLIGHT` 또는 `PREPARED`**: 프로세스 비정상 종료 시 결과 미확인 상태로 남아있으므로 자동 재호출을 금지하고 **`UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION`**으로 분류하여 사람이 공급사 사용량 대시보드를 확인 후 수동 조정하도록 격리합니다.

---

## 4. 세부 스코프 서킷 브레이커 (Scoped Circuit Breaker)

공급사 전체 장애와 특정 모델/오퍼레이션 장애를 분리하여 차단합니다:

1. **Provider Scope (`AUTH_ERROR`, `BILLING_ERROR`, `PROVIDER_OUTAGE`)**:
   - 동일 공급사에서 서로 다른 2개 픽스처에 걸쳐 인증/결제/서버장애 연속 발생 시 해당 공급사 전체 서킷 오픈.
2. **Model Scope (`MODEL_NOT_ACCESSIBLE`)**:
   - 특정 모델의 권한 부족(`403 AccessDenied`) 또는 미존재(`404`) 발생 시 **해당 모델만** 서킷 오픈 (동일 공급사의 타 모델은 정상 진행).
3. **Operation Scope (`SCHEMA_REJECTION`)**:
   - 특정 모델의 특정 오퍼레이션에서 스키마 거부(HTTP 400) 발생 시 **해당 모델+오퍼레이션만** 서킷 오픈 (타 오퍼레이션 및 타 모델 정상 진행).

---

## 5. 불변 실행 매니페스트 원천 지문 (Manifest Source Fingerprints)

매니페스트 생성 시 다음 원천 지문을 SHA-256으로 고정합니다:
- `text_corpus_fixture_ids_hash`: `TEXT_GOLD_CORPUS_V1` 32개 픽스처 ID 해시
- `practice_analysis_8_set_hash`: PracticeAnalysis 8개 잠금 ID 집합 해시
- `audio_manifest_hash`: `AUDIO_GOLD_CORPUS_V1` 20개 메타데이터 해시
- `verified_human_audio_count`: 5 / `required_human_audio_count`: 20
- `answer_gen_contract_fingerprint` & `practice_analysis_contract_fingerprint`
- `review_rubric_version` (`v1.0.0-7dim`) & `review_rubric_hash`

---

## 6. CLI 실행 인터페이스

```bash
# 1. 드라이런 (두 트랙 상태 및 32/8개 픽스처 출력, 0 네트워크 호출, $0.00 spend)
npx ts-node scripts/runStage2Benchmark.ts --dry-run

# 2. 실행 (승인 플래그 미해제 시 안전 가드 차단)
npx ts-node scripts/runStage2Benchmark.ts --execute
```
