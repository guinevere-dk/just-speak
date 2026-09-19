# P1B_STAGE2_HUMAN_REVIEW_PROTOCOL.md — Stage 2 블라인드 품질 평가 및 신뢰도 프로토콜

- **문서 ID**: `JM-P1B-STAGE2-HUMAN-REVIEW-PROTOCOL`
- **작성일자**: 2026-09-19 (교정 반영: `JM-P1B-STAGE2-READINESS-CORRECTION`)
- **대상 브랜치**: `p1-ai-quality-spike`
- **평가 모듈**: `src/ai/benchmark/stage2Runner.v1.ts`

---

## 1. 평가 프로토콜 개요 (Blind Review Protocol)

Stage 2 품질 평가는 LLM-as-a-Judge의 자가 평가 편향을 원천 배제하고, **사람 전문 평가자(`HUMAN_REVIEW`)**가 공급사, 모델명, 지연 시간, 비용 정보를 일절 알 수 없도록 암호화된 **블라인드 패킷**을 기반으로 수행됩니다.

### 1.1 평가 워크로드 (5 Calibration + 117 Eligible Primary + 3 Reliability Failures + 12 Repeat = 총 134 Scoring Events)
결과 체리피킹을 방지하고 머신 하드게이트 통과 산출물만을 인간 품질 평가 대상으로 삼습니다:
- **계획된 1차 검토 슬롯 (`PRIMARY_REVIEW_SLOTS_PLANNED`)**: 120개 (`OUTPUT-001` .. `OUTPUT-120`)
- **머신 하드게이트 실패 슬롯 (`PRIMARY_RELIABILITY_FAILURES`)**: **3개 (`OUTPUT-009`, `OUTPUT-054`, `OUTPUT-068`)**
  - 판정: `QUALITY_SCORE = N/A`, `RELIABILITY_FAILURE = true` (인간 채점 큐에서 배제되고 모델 신뢰성 실패로 보존).
- **실제 인간 채점 적격 산출물 (`PRIMARY_HUMAN_SCORE_ELIGIBLE`)**: **117개**
  - AnswerGeneration: 72개
  - PracticeAnalysis: 45개 (48개 계획 중 3개 실패 제외)
- **사전 캘리브레이션 예제 (`CALIBRATION_ITEMS`)**: **5개** (`CALIB-01` .. `CALIB-05`, 모델 점수 미산입)
- **2차 신뢰도 반복 평가 (`REPEAT_SECOND_PASS`)**: **12개** (`REPEAT-001` .. `REPEAT-012`, 1차 117개 적격 산출물에서만 추출)
- **총 인간 채점 이벤트 수 (`TOTAL_HUMAN_SCORING_EVENTS`)**: **134건 (5 Calibration + 117 Primary + 12 Repeat)**
- **로컬 오프라인 UI 실행**: `npm run review:stage2` 또는 `npx ts-node scripts/runHumanReviewServer.ts` (네트워크 호출 0건, 로컬 듀러블 자동 저장).

---

## 2. 권위 있는 7개 평가 차원 (Authoritative 7 Dimensions)

루브릭은 이미 잠긴 정규 7개 차원과 1–5점 앵커만을 사용합니다 (인위적인 '3개 문장 제약' 등 임의 기준 배제):
1. **`FACT_PRESERVATION`** (사실 보존도 / 환각 부재)
2. **`QUESTION_FIT`** (질문 적합성 및 의도 부합)
3. **`ENGLISH_NATURALNESS`** (자연스러운 구어 영어 표현)
4. **`KOREAN_TO_ENGLISH_TRANSFER_QUALITY`** (한국어 뉘앙스/전이 품질)
5. **`STORY_FLOW`** (서사 일관성 및 문장 간 전환)
6. **`COACHING_USEFULNESS`** (피드백의 구체성 및 학습자 유용성)
7. **`CORRECTION_QUALITY`** (오류 정밀 타깃 및 모범 대안 제시)

---

## 3. 사전 캘리브레이션 예제 (Calibration Examples — 5건)

평가자가 7개 루브릭 척도를 일관되게 해석할 수 있도록 본 평가 시작 전 5개의 기준 예제를 학습합니다. (본 예제들은 모델 평가 점수에 포함되지 않음):

1. **`CALIB-01-PERFECT-FACT`** (AnswerGen): 이탈리아 신혼여행 취소 및 제주도 대체. 사실 보존 5점, 질문 적합성 5점, 자연스러움 5점.
2. **`CALIB-02-CRITICAL-HALLUCINATION`** (AnswerGen): 취소된 이탈리아 로마 여행을 다녀온 것처럼 날조. 사실 보존 1점 (CRITICAL), 코칭 1점.
3. **`CALIB-03-AWKWARD-TRANSFER`** (AnswerGen): 강남역 파스타집 가격 직역("The money comes out"). 영어 자연스러움 2점, 한국어 전이 2점.
4. **`CALIB-04-PRECISE-COACHING`** (PracticeAnalysis): "me한테는" 대명사 오류 지적 및 자연스러운 대안 제시. 코칭 유용성 5점, 교정 품질 5점.
5. **`CALIB-05-HALLUCINATED-ERROR-COACHING`** (PracticeAnalysis): 표준적인 "rescue cat"을 비문이라고 오교정. 코칭 유용성 1점, 교정 품질 1점.

---

## 4. 12건 반복 평가 및 리뷰어 일관성 관문 (Reviewer Consistency Gate)

### 4.1 일관성 계산 지표
12개 repeat 결과물에 대해 1차 평가와 2차 평가 간:
- `exact_agreement_rate`: 완전 일치율
- `within_1_agreement_rate`: 1점 이내 일치율
- `mean_absolute_difference`: 차원별 및 전체 평균 절대 오차

### 4.2 게이트 기준
- **within-1 agreement rate >= 90% (0.90)**
- 90% 이상 시 `CONSISTENCY_PASS`.
- 미달 시: `REVIEW_RECALIBRATION_REQUIRED`로 분류되며, 자동 레이블 확정 및 Jev 벤치마크 정답 레이블 추출이 전면 차단됩니다.

---

## 5. 자동 중재 큐 (Adjudication Queue)

다음 5가지 트리거 발생 시 자동으로 중재 큐(`buildAdjudicationQueue`)에 등록되어 2차 정밀 검토를 거칩니다:
1. **`CRITICAL_HALLUCINATION`**: 할루시네이션 심각도가 CRITICAL인 경우.
2. **`SEMANTIC_REVERSAL`**: 의미 반전이 감지된 경우.
3. **`DIMENSION_SCORE_1`**: 임의의 루브릭 차원에서 1점이 부여된 경우.
4. **`LOW_CONFIDENCE_REVIEW`**: 리뷰어가 `reviewer_confidence = 'low'`로 표시한 경우.
5. **`REPEAT_REVIEW_DIFF_GE_2`**: 1차/2차 반복 평가 간 점수 차이가 2점 이상 벌어진 경우.

---

## 6. Jev 의사결정 모델 정답 레이블 추출 (Jev Label Generation Gate)

- **선행 조건**: Stage 2 스크리닝이 완전히 완료(`STAGE2_SCREENING_COMPLETE`)되고, 리뷰어 일관성 게이트(`CONSISTENCY_PASS`)를 통과하고, 중재 큐 검토가 끝난 후에만 `generateJevLabelsFromFinalReview`를 통해 최종 정답 레이블을 추출합니다.
- 추출 필드: `question_fit`, `off_topic`, `semantic_reversal`, `coaching_escalation`, `recommended_routing`.
