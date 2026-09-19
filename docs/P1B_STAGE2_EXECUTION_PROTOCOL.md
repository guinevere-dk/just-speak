# P1B_STAGE2_EXECUTION_PROTOCOL.md — Stage 2 스크리닝 실행 및 재개(Resumption) 프로토콜

- **문서 ID**: `JM-P1B-STAGE2-EXECUTION-PROTOCOL`
- **작성일자**: 2026-09-19
- **대상 브랜치**: `p1-ai-quality-spike`
- **실행 모듈**: `src/ai/benchmark/stage2Runner.v1.ts`, `scripts/runStage2Benchmark.ts`
- **현재 상태**: **`STAGE2_NOT_STARTED` (외부 추론 0회 / 비용 $0.00 / 사전 승인 대기)**

---

## 1. 실행 인프라 개요 (Execution Infrastructure)

P1B Stage 2 Screening(280회 외부 호출)은 네트워크 중단, 프로세스 충돌, 시스템 재부팅 등의 예기치 못한 환경에서도 **이미 성공한 유료 호출을 중복 발생시키지 않고 안전하게 이어서 실행(Resume)**할 수 있도록 설계되었습니다.

### 1.1 핵심 실행 원칙
1. **Stage 1 러너와의 완전한 분리**: Stage 1(스모크/카나리아) 러너를 확장하지 않고, Stage 2 전용 러너(`stage2Runner.v1.ts`)를 독립 운용합니다.
2. **불변 실행 매니페스트 (Run Manifest)**: 실행 시작 전 `run_id`, 커밋 SHA, 픽스처/모델 ID, 프롬프트 해시, $2.50 예산 상한을 포함하는 불변 매니페스트를 생성하고 SHA-256을 고정합니다.
3. **결정론적 280-Call Plan**: 즉석에서 호출을 결정하지 않고 `CALL-0001`부터 `CALL-0280`까지 280개 호출 계획을 사전 생성하여 해시로 보존합니다.
4. **자동 재시도 0회 (`automatic_retries = 0`)**: 개별 호출 실패 시 자동 재시도하지 않고 포렌식 기록을 남깁니다.
5. **엄격한 예산 장부 (`Stage2BudgetLedger`)**: Stage 1 미사용 잔액과 분리된 $2.50 하드 캡을 적용하며, 다음 호출 예약금이 잔여 예산을 초과하면 즉시 실행을 중단합니다.
6. **공급사 시스템 오류 서킷 브레이커 (`Stage2CircuitBreaker`)**: 동일 공급사에서 2개의 서로 다른 픽스처에 걸쳐 시스템 오류(인증 실패, 결제 오류, 모델 접근 거부, 스키마 거부)가 연속 발생하면 서킷을 오픈(`PROVIDER_CIRCUIT_OPEN`)하여 후속 호출을 즉시 건너뜁니다.
7. **연구용 모델 오디오 차단**: `deepseek-flash` 및 `openai/gpt-oss-120b`에 오디오 파일이나 ASR 작업을 절대 할당할 수 없도록 정적/동적 검증을 강제합니다.

---

## 2. 체크포인트 및 멱등 재개 메커니즘 (Durable Checkpoint & Resume)

### 2.1 아티팩트 디렉터리 구조
모든 실행 데이터는 `artifacts/p1b-stage2/<run-id>/` 하위에 저장됩니다:

```
artifacts/p1b-stage2/<run-id>/
├── run_manifest.json          # 불변 실행 매니페스트
├── call_plan.json             # 280회 결정론적 호출 계획
├── blind_review_mapping.json  # 120개 블라인드 리뷰 익명 매핑
├── checkpoint_summary.json    # 진행률, 지출, 성공/실패 집계
└── results/
    ├── CALL-0001.json         # 호출별 독립 실행 결과
    ├── CALL-0002.json
    └── ...
```

### 2.2 재개(Resume) 동작 흐름
1. `loadStage2Checkpoint(runDir)`가 `results/` 내의 완료된 `CALL-xxxx.json` 파일들을 스캔합니다.
2. 이미 성공한 호출은 절대 재호출하지 않습니다.
3. 아직 완료되지 않은 잔여 호출만 선별하여 순차 실행합니다.
4. 각 호출 완료 즉시 해당 결과를 파일시스템에 원자적으로 저장합니다.

---

## 3. 부분 실행 상태 라이프사이클 (Lifecycle Statuses)

Stage 2는 단순 성공/실패가 아닌 명확한 세부 라이프사이클 상태를 가집니다:

- **`STAGE2_NOT_STARTED`**: 실행 시작 전 (현재 상태).
- **`STAGE2_RUNNING`**: 280회 호출 진행 중.
- **`STAGE2_PARTIAL`**: 중단되었으나 일부 호출이 성공하여 재개 대기 중인 상태.
- **`STAGE2_INFERENCE_COMPLETED`**: 280회 호출이 모두 완료된 상태 (품질 평가 전).
- **`STAGE2_REVIEW_COMPLETED`**: 120개 블라인드 휴먼 리뷰 및 일관성 검사가 완료된 상태.
- **`STAGE2_SCREENING_COMPLETE`**: 하드 게이트, 품질 리뷰, 재검토 신뢰도, 중재가 모두 완료된 최종 완료 상태.
- **`STAGE2_STOPPED_BY_BUDGET`**: $2.50 예산 한도 도달로 안전하게 중단된 상태.
- **`STAGE2_STOPPED_BY_SYSTEMIC_ERROR`**: 공급사 장애 등으로 서킷 브레이커가 작동하여 중단된 상태.
- **`STAGE2_APPROVAL_REJECTED`**: 사용자 예산 승인 플래그(`STAGE2_USER_BUDGET_APPROVED = false`)로 인해 실행이 차단된 상태.

---

## 4. CLI 실행 인터페이스

```bash
# 1. 드라이런 (시뮬레이션, 네트워크 호출 0건, 비용 $0)
npx ts-node scripts/runStage2Benchmark.ts --dry-run

# 2. 보호된 실행 (사용자 승인 플래그 false 시 자동 차단)
npx ts-node scripts/runStage2Benchmark.ts --execute
```
