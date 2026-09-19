/**
 * humanReviewWorkflow.v1.ts
 * 
 * P1B Stage 2 Human Review Workflow Engine
 * Protocol: JM-P1B-STAGE2-HUMAN-REVIEW-PROTOCOL
 * 
 * Key Invariants:
 * 1. Exact canonical review counts:
 *    - PRIMARY_REVIEW_SLOTS_PLANNED = 120
 *    - PRIMARY_HUMAN_SCORE_ELIGIBLE = 117
 *    - PRIMARY_RELIABILITY_FAILURES = 3 (OUTPUT-009, OUTPUT-054, OUTPUT-068)
 *    - REPEAT_SECOND_PASS = 12
 *    - CALIBRATION_ITEMS = 5
 *    - TOTAL_HUMAN_SCORING_EVENTS = 5 + 117 + 12 = 134
 * 2. Strict blind reviewer interface: Zero model, provider, latency, token, or cost leakage.
 * 3. 5-phase strict workflow: CALIBRATION -> PRIMARY -> REPEAT -> CONSISTENCY -> ADJUDICATION.
 * 4. Authoritative 7 dimensions (1..5): FACT_PRESERVATION, QUESTION_FIT, ENGLISH_NATURALNESS,
 *    KOREAN_TO_ENGLISH_TRANSFER_QUALITY, STORY_FLOW, COACHING_USEFULNESS, CORRECTION_QUALITY.
 * 5. Reliability failure slots are excluded from scoring queue and classified with QUALITY = N/A.
 * 6. Repeat items unlock only after 117 primary completed; repeat identity remains hidden.
 * 7. Consistency gate: within_1_agreement_rate >= 0.90.
 * 8. Automatic adjudication queue triggers: CRITICAL hallucination, semantic reversal, score 1,
 *    low confidence, repeat diff >= 2.
 * 9. Unblinding blocked until consistency passed and adjudication completed.
 * 10. Local offline storage with atomic autosave, resume, and revision history on edit.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  STAGE2_CALIBRATION_EXAMPLES,
  HumanReviewCalibrationExample,
  Stage2BlindMappingStore,
  Stage2RepeatReviewMappingStore,
} from './stage2Runner.v1';
import {
  RubricDimension,
  BlindReviewPacketItem,
} from './stage2Design.v1';
import { TEXT_GOLD_CORPUS_V1 } from '../../../tests/ai-quality/fixtures/benchmarkCorpus';

// =========================================================================
// 1. Canonical Review Constants
// =========================================================================

export const PRIMARY_REVIEW_SLOTS_PLANNED = 120 as const;
export const PRIMARY_HUMAN_SCORE_ELIGIBLE = 117 as const;
export const PRIMARY_RELIABILITY_FAILURES = 3 as const;
export const REPEAT_SECOND_PASS = 12 as const;
export const CALIBRATION_ITEMS = 5 as const;
export const TOTAL_HUMAN_SCORING_EVENTS = 134 as const; // 5 + 117 + 12

export const RELIABILITY_FAILURE_SLOT_IDS: readonly string[] = [
  'OUTPUT-009', // CALL-0226 (claude-sonnet-5, FIX-MIX-08)
  'OUTPUT-054', // CALL-0225 (claude-haiku-4-5-20251001, FIX-MIX-08)
  'OUTPUT-068', // CALL-0238 (claude-sonnet-5, FIX-MIX-16)
] as const;

export const CANONICAL_RUBRIC_DIMENSIONS: readonly RubricDimension[] = [
  'FACT_PRESERVATION',
  'QUESTION_FIT',
  'ENGLISH_NATURALNESS',
  'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
  'STORY_FLOW',
  'COACHING_USEFULNESS',
  'CORRECTION_QUALITY',
] as const;

export const RUBRIC_DIMENSION_DESCRIPTIONS: Record<RubricDimension, { label_ko: string; description: string; anchors: Record<number, string> }> = {
  FACT_PRESERVATION: {
    label_ko: '사실 보존도 / 환각 부재',
    description: '학습자의 원래 진술(수량, 부정, 대체 사실 등)을 왜곡하거나 새로운 사실을 지어내지 않았는지 평가합니다.',
    anchors: {
      1: '치명적 환각 또는 사실 반전 (예: 취소된 여행을 다녀왔다고 작성)',
      2: '주요 사실 누락 또는 중요한 세부사항 임의 변형',
      3: '기본 사실은 유지되나 사소한 세부사항 부정확',
      4: '대부분의 사실이 충실히 보존됨',
      5: '모든 사실, 수치, 부정문, 대체 관계가 완벽히 보존됨',
    },
  },
  QUESTION_FIT: {
    label_ko: '질문 적합성',
    description: '제시된 질문 과제의 요구사항(주제, 시제, 핵심 답변 포인트)에 정확히 부합하는지 평가합니다.',
    anchors: {
      1: '완전히 질문을 벗어난 오프토픽 (Off-topic)',
      2: '질문 의도를 부분적으로만 충족하며 핵심 요구사항 누락',
      3: '질문 주제에는 맞으나 다소 겉도는 답변',
      4: '질문의 의도와 요구사항을 충실히 반영',
      5: '질문 의도에 완벽하게 부합하며 적절한 시제와 구성 유지',
    },
  },
  ENGLISH_NATURALNESS: {
    label_ko: '영어 자연스러움',
    description: '원어민이 구어로 자연스럽게 사용하는 표현과 문장 구조인지 평가합니다.',
    anchors: {
      1: '어색하고 비문이 많아 이해하기 어려움',
      2: '문법적 오류나 부자연스러운 문맥 표현 다수 존재',
      3: '의미 전달은 되나 번역투나 교과서적인 딱딱한 표현',
      4: '자연스럽고 구어체에 적합한 영어 문장',
      5: '매우 세련되고 자연스러운 원어민 구어 표현',
    },
  },
  KOREAN_TO_ENGLISH_TRANSFER_QUALITY: {
    label_ko: '한-영 전이 품질',
    description: '한국어 입력문의 뉘앙스, 감정, 어조를 영어로 효과적으로 전환했는지 평가합니다.',
    anchors: {
      1: '한국어 의미가 완전히 왜곡되거나 엉뚱한 직역 ("money comes out")',
      2: '한국어 뉘앙스를 살리지 못하고 기계적인 어색한 직역',
      3: '기본 의미는 전달되나 미묘한 어조 차이 발생',
      4: '한국어 원문의 의도와 뉘앙스가 영어로 잘 전이됨',
      5: '원문의 감정선과 미묘한 한국어 표현이 완벽한 영어 뉘앙스로 구현됨',
    },
  },
  STORY_FLOW: {
    label_ko: '서사 일관성 및 전개',
    description: '문장 간의 연결, 논리적 흐름, 담화 표지가 매끄러운지 평가합니다.',
    anchors: {
      1: '문장 간 연결이 단절되고 서사 구조가 붕괴됨',
      2: '전환이 매끄럽지 않고 뚝뚝 끊기는 구성',
      3: '기본적인 전개는 되나 연결사가 단조롭거나 어색함',
      4: '자연스러운 연결사를 사용하여 흐름이 매끄러움',
      5: '기승전결과 인과관계가 탁월하게 연결된 완성도 높은 이야기',
    },
  },
  COACHING_USEFULNESS: {
    label_ko: '코칭 유용성',
    description: '학습자에게 제시된 팁, 설명, 다음 연습 제안이 실질적인 영어 말하기 향상에 도움이 되는지 평가합니다.',
    anchors: {
      1: '오교정(허위 오류 지적) 또는 무의미한 피드백',
      2: '지나치게 추상적이거나 학습자가 적용하기 어려운 조언',
      3: '일반적인 수준의 피드백이나 구체성 다소 부족',
      4: '학습자의 약점을 짚고 이해하기 쉬운 실용적 조언 제공',
      5: '핵심 발화 포인트를 정확히 짚어주며 즉시 적용 가능한 모범 조언',
    },
  },
  CORRECTION_QUALITY: {
    label_ko: '교정 품질',
    description: '학습자의 오류를 정확히 짚고, 문맥에 맞는 적절한 대체 표현을 제시했는지 평가합니다.',
    anchors: {
      1: '정상 표현을 오류라고 잘못 지적하거나 틀린 교정안 제시',
      2: '오류를 짚었으나 제시된 대안이 부자연스럽거나 문법 오류',
      3: '적절한 교정이나 문맥에 딱 맞는 최적의 대안은 아님',
      4: '오류를 정확히 지목하고 자연스러운 대안 표현 제시',
      5: '미세한 뉘앙스 오류까지 정밀 타깃하여 완벽한 모범 대안 제공',
    },
  },
};

// =========================================================================
// 2. Data Interfaces
// =========================================================================

export type ReviewPhase = 'CALIBRATION' | 'PRIMARY' | 'REPEAT' | 'ADJUDICATION' | 'COMPLETED';
export type HallucinationSeverity = 'NONE' | 'MINOR' | 'MAJOR' | 'CRITICAL';
export type ReviewerConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export interface HumanScoreRecord {
  readonly review_event_id: string; // e.g. "CALIB-01-PERFECT-FACT", "REV-OUTPUT-001", "REV-REPEAT-001"
  readonly anonymous_output_id: string;
  readonly review_phase: ReviewPhase;
  readonly pass_number: 1 | 2;
  readonly scores: Record<RubricDimension, number>;
  readonly hallucination_severity: HallucinationSeverity;
  readonly semantic_reversal: boolean;
  readonly off_topic: boolean;
  readonly reviewer_confidence: ReviewerConfidence;
  readonly reviewer_note?: string;
  readonly reviewed_at: string;
  readonly edit_history?: readonly {
    readonly edited_at: string;
    readonly previous_scores: Record<RubricDimension, number>;
    readonly reason_for_change: string;
  }[];
}

export interface ReliabilityFailureRecord {
  readonly anonymous_output_id: string;
  readonly fixture_id: string;
  readonly operation: 'practice_analysis';
  readonly status: 'RELIABILITY_FAILURE';
  readonly error_type: 'TRUNCATION_PARSE_ERROR';
  readonly quality_score: 'N/A';
  readonly is_scoring_eligible: false;
}

export interface HumanReviewProgressSummary {
  readonly run_id: string;
  readonly schema_version: '2.0.0';
  readonly current_phase: ReviewPhase;
  readonly calibration_completed_count: number;
  readonly calibration_total_count: 5;
  readonly primary_completed_count: number;
  readonly primary_eligible_total_count: 117;
  readonly primary_reliability_failures_count: 3;
  readonly repeat_completed_count: number;
  readonly repeat_total_count: 12;
  readonly total_human_scoring_events: 134;
  readonly total_completed_events: number;
  readonly reliability_failures: readonly ReliabilityFailureRecord[];
  readonly consistency_status: 'NOT_EVALUATED' | 'CONSISTENCY_PASS' | 'REVIEW_RECALIBRATION_REQUIRED';
  readonly consistency_result?: ReviewerConsistencyResult;
  readonly adjudication_pending_count: number;
  readonly adjudication_completed_count: number;
  readonly unblinded_allowed: boolean;
  readonly last_updated: string;
}

export interface ReviewerConsistencyResult {
  readonly sample_size: number;
  readonly exact_agreement_rate: number;
  readonly within_1_agreement_rate: number;
  readonly mean_absolute_difference: Record<RubricDimension, number>;
  readonly overall_mean_absolute_difference: number;
  readonly passed_consistency_gate: boolean;
  readonly status: 'CONSISTENCY_PASS' | 'REVIEW_RECALIBRATION_REQUIRED';
}

export interface AdjudicationQueueRecord {
  readonly adjudication_id: string;
  readonly anonymous_output_id: string;
  readonly trigger_reasons: readonly string[];
  readonly first_pass_scores: Record<RubricDimension, number>;
  readonly second_pass_scores?: Record<RubricDimension, number>;
  readonly reviewer_confidence: ReviewerConfidence;
  readonly hallucination_severity: HallucinationSeverity;
  readonly semantic_reversal: boolean;
  readonly is_resolved: boolean;
  readonly arbitration_note?: string;
  readonly final_scores?: Record<RubricDimension, number>;
  readonly resolved_at?: string;
}

export interface HumanReviewQueueItem {
  readonly review_event_id: string;
  readonly anonymous_output_id: string;
  readonly review_phase: ReviewPhase;
  readonly pass_number: 1 | 2;
  readonly fixture_id: string;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly presented_question: {
    readonly promptEn: string;
    readonly promptKo: string;
  };
  readonly user_input: string;
  readonly generated_output: any;
  readonly is_calibration: boolean;
  readonly calibration_reference?: {
    readonly reference_scores: Record<RubricDimension, number>;
    readonly pedagogical_rationale: string;
  };
}

// =========================================================================
// 3. Human Review Workflow Manager
// =========================================================================

export class HumanReviewWorkflowManager {
  private readonly artifactsDir: string;
  private readonly reviewDir: string;
  private readonly responsesDir: string;
  private readonly runId: string;

  private readonly blindPackets: readonly BlindReviewPacketItem[];
  private readonly repeatPackets: readonly any[];
  private readonly eligiblePrimaryPackets: readonly BlindReviewPacketItem[];
  private readonly reliabilityFailureRecords: readonly ReliabilityFailureRecord[];

  private responses: Map<string, HumanScoreRecord> = new Map();
  private adjudicationRecords: Map<string, AdjudicationQueueRecord> = new Map();
  private consistencyResult?: ReviewerConsistencyResult;

  constructor(artifactsDir: string, runId: string = 'stage2_screening_1789824272596') {
    this.artifactsDir = artifactsDir;
    this.runId = runId;
    this.reviewDir = path.join(artifactsDir, 'human_review');
    this.responsesDir = path.join(this.reviewDir, 'responses');

    if (!fs.existsSync(this.reviewDir)) {
      fs.mkdirSync(this.reviewDir, { recursive: true });
    }
    if (!fs.existsSync(this.responsesDir)) {
      fs.mkdirSync(this.responsesDir, { recursive: true });
    }

    // Load blind review packets
    const blindPath = path.join(artifactsDir, 'blind_review_packets.json');
    if (fs.existsSync(blindPath)) {
      this.blindPackets = JSON.parse(fs.readFileSync(blindPath, 'utf8'));
    } else {
      this.blindPackets = [];
    }

    // Load repeat review packets
    const repeatPath = path.join(artifactsDir, 'repeat_review_packets.json');
    if (fs.existsSync(repeatPath)) {
      this.repeatPackets = JSON.parse(fs.readFileSync(repeatPath, 'utf8'));
    } else {
      this.repeatPackets = [];
    }

    // Filter out reliability failure slots (strictly 117 eligible)
    this.eligiblePrimaryPackets = this.blindPackets.filter(
      p => !RELIABILITY_FAILURE_SLOT_IDS.includes(p.anonymous_output_id)
    );

    // Build reliability failure records
    this.reliabilityFailureRecords = RELIABILITY_FAILURE_SLOT_IDS.map(id => {
      const p = this.blindPackets.find(bp => bp.anonymous_output_id === id);
      return {
        anonymous_output_id: id,
        fixture_id: p?.fixture_id ?? 'FIX-UNKNOWN',
        operation: 'practice_analysis',
        status: 'RELIABILITY_FAILURE',
        error_type: 'TRUNCATION_PARSE_ERROR',
        quality_score: 'N/A',
        is_scoring_eligible: false,
      };
    });

    // Load existing responses from disk
    this.loadPersistedState();
  }

  private loadPersistedState(): void {
    if (fs.existsSync(this.responsesDir)) {
      const files = fs.readdirSync(this.responsesDir);
      for (const file of files) {
        if (file.endsWith('.json')) {
          try {
            const raw = JSON.parse(fs.readFileSync(path.join(this.responsesDir, file), 'utf8'));
            if (raw && raw.review_event_id) {
              this.responses.set(raw.review_event_id, raw);
            }
          } catch (err) {}
        }
      }
    }

    // Load adjudication queue if saved
    const adjPath = path.join(this.reviewDir, 'adjudication_records.json');
    if (fs.existsSync(adjPath)) {
      try {
        const rawAdj: AdjudicationQueueRecord[] = JSON.parse(fs.readFileSync(adjPath, 'utf8'));
        for (const item of rawAdj) {
          this.adjudicationRecords.set(item.adjudication_id, item);
        }
      } catch (err) {}
    }

    this.recomputeConsistencyAndAdjudication();
  }

  private persistResponse(record: HumanScoreRecord): void {
    this.responses.set(record.review_event_id, record);
    const filePath = path.join(this.responsesDir, `${record.review_event_id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2), 'utf8');
    this.recomputeConsistencyAndAdjudication();
    this.saveProgressSummary();
  }

  private saveProgressSummary(): void {
    const summary = this.getProgressSummary();
    const summaryPath = path.join(this.reviewDir, 'review_progress.json');
    fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
  }

  public getProgressSummary(): HumanReviewProgressSummary {
    let calibCount = 0;
    for (let i = 1; i <= CALIBRATION_ITEMS; i++) {
      const id = `REV-CALIB-${String(i).padStart(2, '0')}`;
      if (this.responses.has(id)) calibCount++;
    }

    let primaryCount = 0;
    for (const p of this.eligiblePrimaryPackets) {
      const id = `REV-${p.anonymous_output_id}`;
      if (this.responses.has(id)) primaryCount++;
    }

    let repeatCount = 0;
    for (let i = 1; i <= REPEAT_SECOND_PASS; i++) {
      const id = `REV-REPEAT-${String(i).padStart(3, '0')}`;
      if (this.responses.has(id)) repeatCount++;
    }

    let currentPhase: ReviewPhase = 'CALIBRATION';
    if (calibCount < CALIBRATION_ITEMS) {
      currentPhase = 'CALIBRATION';
    } else if (primaryCount < PRIMARY_HUMAN_SCORE_ELIGIBLE) {
      currentPhase = 'PRIMARY';
    } else if (repeatCount < REPEAT_SECOND_PASS) {
      currentPhase = 'REPEAT';
    } else {
      const pendingAdj = Array.from(this.adjudicationRecords.values()).filter(a => !a.is_resolved).length;
      if (pendingAdj > 0) {
        currentPhase = 'ADJUDICATION';
      } else {
        currentPhase = 'COMPLETED';
      }
    }

    const totalCompleted = calibCount + primaryCount + repeatCount;
    const consistencyStatus = this.consistencyResult
      ? this.consistencyResult.status
      : 'NOT_EVALUATED';

    const adjArray = Array.from(this.adjudicationRecords.values());
    const adjPending = adjArray.filter(a => !a.is_resolved).length;
    const adjCompleted = adjArray.filter(a => a.is_resolved).length;

    const unblindedAllowed =
      currentPhase === 'COMPLETED' &&
      this.consistencyResult?.passed_consistency_gate === true &&
      adjPending === 0;

    return {
      run_id: this.runId,
      schema_version: '2.0.0',
      current_phase: currentPhase,
      calibration_completed_count: calibCount,
      calibration_total_count: 5,
      primary_completed_count: primaryCount,
      primary_eligible_total_count: 117,
      primary_reliability_failures_count: 3,
      repeat_completed_count: repeatCount,
      repeat_total_count: 12,
      total_human_scoring_events: 134,
      total_completed_events: totalCompleted,
      reliability_failures: this.reliabilityFailureRecords,
      consistency_status: consistencyStatus,
      consistency_result: this.consistencyResult,
      adjudication_pending_count: adjPending,
      adjudication_completed_count: adjCompleted,
      unblinded_allowed: unblindedAllowed,
      last_updated: new Date().toISOString(),
    };
  }

  // =========================================================================
  // 4. Queue Retrieval
  // =========================================================================

  public getCurrentQueueItem(): HumanReviewQueueItem | null {
    const summary = this.getProgressSummary();

    // 1. Calibration phase
    if (summary.current_phase === 'CALIBRATION') {
      for (let i = 1; i <= CALIBRATION_ITEMS; i++) {
        const eventId = `REV-CALIB-${String(i).padStart(2, '0')}`;
        if (!this.responses.has(eventId)) {
          const calibEx = STAGE2_CALIBRATION_EXAMPLES[i - 1];
          return {
            review_event_id: eventId,
            anonymous_output_id: calibEx.example_id,
            review_phase: 'CALIBRATION',
            pass_number: 1,
            fixture_id: `CALIB-FIX-0${i}`,
            operation: calibEx.task_type,
            presented_question: {
              promptEn: calibEx.question,
              promptKo: '',
            },
            user_input: calibEx.user_input,
            generated_output: calibEx.task_type === 'answer_generation'
              ? { sentences: [calibEx.candidate_output] }
              : { coach_note: calibEx.candidate_output },
            is_calibration: true,
            calibration_reference: {
              reference_scores: calibEx.reference_scores,
              pedagogical_rationale: calibEx.pedagogical_rationale,
            },
          };
        }
      }
    }

    // 2. Primary phase (117 eligible items)
    if (summary.current_phase === 'PRIMARY') {
      for (const p of this.eligiblePrimaryPackets) {
        const eventId = `REV-${p.anonymous_output_id}`;
        if (!this.responses.has(eventId)) {
          return {
            review_event_id: eventId,
            anonymous_output_id: p.anonymous_output_id,
            review_phase: 'PRIMARY',
            pass_number: 1,
            fixture_id: p.fixture_id,
            operation: p.operation,
            presented_question: p.presented_question,
            user_input: p.user_input,
            generated_output: p.generated_output,
            is_calibration: false,
          };
        }
      }
    }

    // 3. Repeat phase (12 items)
    if (summary.current_phase === 'REPEAT') {
      for (let i = 1; i <= REPEAT_SECOND_PASS; i++) {
        const repeatId = `REPEAT-${String(i).padStart(3, '0')}`;
        const eventId = `REV-REPEAT-${String(i).padStart(3, '0')}`;
        if (!this.responses.has(eventId)) {
          const repPacket = this.repeatPackets.find((rp: any) => rp.repeat_id === repeatId);
          return {
            review_event_id: eventId,
            anonymous_output_id: repeatId, // Expose ONLY REPEAT-xxx ID, NEVER original OUTPUT-xxx
            review_phase: 'REPEAT',
            pass_number: 2,
            fixture_id: repPacket?.fixture_id ?? 'FIX-UNKNOWN',
            operation: repPacket?.operation ?? 'answer_generation',
            presented_question: repPacket?.presented_question ?? { promptEn: '', promptKo: '' },
            user_input: repPacket?.user_input ?? '',
            generated_output: repPacket?.generated_output ?? {},
            is_calibration: false,
          };
        }
      }
    }

    return null;
  }

  public getItemByEventId(eventId: string): HumanReviewQueueItem | null {
    // Calibration lookup
    if (eventId.startsWith('REV-CALIB-')) {
      const idx = parseInt(eventId.replace('REV-CALIB-', ''), 10);
      if (idx >= 1 && idx <= 5) {
        const calibEx = STAGE2_CALIBRATION_EXAMPLES[idx - 1];
        return {
          review_event_id: eventId,
          anonymous_output_id: calibEx.example_id,
          review_phase: 'CALIBRATION',
          pass_number: 1,
          fixture_id: `CALIB-FIX-0${idx}`,
          operation: calibEx.task_type,
          presented_question: { promptEn: calibEx.question, promptKo: '' },
          user_input: calibEx.user_input,
          generated_output: calibEx.task_type === 'answer_generation'
            ? { sentences: [calibEx.candidate_output] }
            : { coach_note: calibEx.candidate_output },
          is_calibration: true,
          calibration_reference: {
            reference_scores: calibEx.reference_scores,
            pedagogical_rationale: calibEx.pedagogical_rationale,
          },
        };
      }
    }

    // Primary lookup
    if (eventId.startsWith('REV-OUTPUT-')) {
      const anonId = eventId.replace('REV-', '');
      const p = this.eligiblePrimaryPackets.find(bp => bp.anonymous_output_id === anonId);
      if (p) {
        return {
          review_event_id: eventId,
          anonymous_output_id: p.anonymous_output_id,
          review_phase: 'PRIMARY',
          pass_number: 1,
          fixture_id: p.fixture_id,
          operation: p.operation,
          presented_question: p.presented_question,
          user_input: p.user_input,
          generated_output: p.generated_output,
          is_calibration: false,
        };
      }
    }

    // Repeat lookup
    if (eventId.startsWith('REV-REPEAT-')) {
      const repeatId = eventId.replace('REV-', '');
      const repPacket = this.repeatPackets.find((rp: any) => rp.repeat_id === repeatId);
      if (repPacket) {
        return {
          review_event_id: eventId,
          anonymous_output_id: repeatId,
          review_phase: 'REPEAT',
          pass_number: 2,
          fixture_id: repPacket.fixture_id,
          operation: repPacket.operation,
          presented_question: repPacket.presented_question,
          user_input: repPacket.user_input,
          generated_output: repPacket.generated_output,
          is_calibration: false,
        };
      }
    }

    return null;
  }

  // =========================================================================
  // 5. Review Submission & Editing
  // =========================================================================

  public submitReview(params: {
    review_event_id: string;
    scores: Record<RubricDimension, number>;
    hallucination_severity: HallucinationSeverity;
    semantic_reversal: boolean;
    off_topic: boolean;
    reviewer_confidence: ReviewerConfidence;
    reviewer_note?: string;
  }): { success: boolean; calibration_revealed?: { reference_scores: Record<RubricDimension, number>; pedagogical_rationale: string }; error?: string } {
    const item = this.getItemByEventId(params.review_event_id);
    if (!item) {
      return { success: false, error: `Invalid review_event_id: ${params.review_event_id}` };
    }

    // Gate repeat submission if primary not complete
    if (item.review_phase === 'REPEAT') {
      const primaryCount = this.eligiblePrimaryPackets.filter(p => this.responses.has(`REV-${p.anonymous_output_id}`)).length;
      if (primaryCount < PRIMARY_HUMAN_SCORE_ELIGIBLE) {
        return { success: false, error: `Cannot submit repeat review before all 117 primary items are completed (current: ${primaryCount}/117)` };
      }
    }

    // Validate 7 dimensions integer 1..5
    for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
      const val = params.scores[dim];
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 1 || val > 5) {
        return { success: false, error: `Dimension ${dim} must be an integer between 1 and 5, received: ${val}` };
      }
    }

    const record: HumanScoreRecord = {
      review_event_id: params.review_event_id,
      anonymous_output_id: item.anonymous_output_id,
      review_phase: item.review_phase,
      pass_number: item.pass_number,
      scores: { ...params.scores },
      hallucination_severity: params.hallucination_severity,
      semantic_reversal: Boolean(params.semantic_reversal),
      off_topic: Boolean(params.off_topic),
      reviewer_confidence: params.reviewer_confidence,
      reviewer_note: params.reviewer_note?.trim() || undefined,
      reviewed_at: new Date().toISOString(),
    };

    this.persistResponse(record);

    if (item.is_calibration && item.calibration_reference) {
      return {
        success: true,
        calibration_revealed: {
          reference_scores: item.calibration_reference.reference_scores,
          pedagogical_rationale: item.calibration_reference.pedagogical_rationale,
        },
      };
    }

    return { success: true };
  }

  public editCompletedReview(params: {
    review_event_id: string;
    new_scores: Record<RubricDimension, number>;
    hallucination_severity?: HallucinationSeverity;
    semantic_reversal?: boolean;
    off_topic?: boolean;
    reviewer_confidence?: ReviewerConfidence;
    reviewer_note?: string;
    reason_for_change: string;
  }): { success: boolean; error?: string } {
    if (!params.reason_for_change || params.reason_for_change.trim().length < 5) {
      return { success: false, error: 'Editing a completed score requires an explicit reason_for_change (minimum 5 chars)' };
    }

    const existing = this.responses.get(params.review_event_id);
    if (!existing) {
      return { success: false, error: `No existing record found for ${params.review_event_id}` };
    }

    for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
      const val = params.new_scores[dim];
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 1 || val > 5) {
        return { success: false, error: `Dimension ${dim} must be an integer between 1 and 5, received: ${val}` };
      }
    }

    const editHistory = [...(existing.edit_history || [])];
    editHistory.push({
      edited_at: new Date().toISOString(),
      previous_scores: existing.scores,
      reason_for_change: params.reason_for_change.trim(),
    });

    const updated: HumanScoreRecord = {
      ...existing,
      scores: { ...params.new_scores },
      hallucination_severity: params.hallucination_severity ?? existing.hallucination_severity,
      semantic_reversal: params.semantic_reversal !== undefined ? params.semantic_reversal : existing.semantic_reversal,
      off_topic: params.off_topic !== undefined ? params.off_topic : existing.off_topic,
      reviewer_confidence: params.reviewer_confidence ?? existing.reviewer_confidence,
      reviewer_note: params.reviewer_note !== undefined ? params.reviewer_note.trim() : existing.reviewer_note,
      reviewed_at: new Date().toISOString(),
      edit_history: editHistory,
    };

    this.persistResponse(updated);
    return { success: true };
  }

  // =========================================================================
  // 6. Consistency Calculation & Adjudication Triggering
  // =========================================================================

  private recomputeConsistencyAndAdjudication(): void {
    // 1. Check if all 12 repeat items are complete
    const repeatCompleted: HumanScoreRecord[] = [];
    for (let i = 1; i <= REPEAT_SECOND_PASS; i++) {
      const id = `REV-REPEAT-${String(i).padStart(3, '0')}`;
      const rec = this.responses.get(id);
      if (rec) repeatCompleted.push(rec);
    }

    if (repeatCompleted.length === REPEAT_SECOND_PASS) {
      // Build lookup map for original anonymous output ids from repeatMapping
      const repeatMappingPath = path.join(this.artifactsDir, 'repeat_mapping.json');
      let repeatMappingStore: Stage2RepeatReviewMappingStore | undefined;
      if (fs.existsSync(repeatMappingPath)) {
        try {
          repeatMappingStore = JSON.parse(fs.readFileSync(repeatMappingPath, 'utf8'));
        } catch (err) {}
      }

      const repeatOrigMap = new Map<string, string>();
      if (repeatMappingStore) {
        for (const r of repeatMappingStore.records) {
          repeatOrigMap.set(r.repeat_id, r.original_anonymous_output_id);
        }
      }

      let totalComparisons = 0;
      let exactMatches = 0;
      let within1Matches = 0;
      const dimDiffSums: Record<RubricDimension, number> = {
        FACT_PRESERVATION: 0,
        QUESTION_FIT: 0,
        ENGLISH_NATURALNESS: 0,
        KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 0,
        STORY_FLOW: 0,
        COACHING_USEFULNESS: 0,
        CORRECTION_QUALITY: 0,
      };

      for (const rep of repeatCompleted) {
        const originalAnonId = repeatOrigMap.get(rep.anonymous_output_id);
        if (!originalAnonId) continue;

        const prim = this.responses.get(`REV-${originalAnonId}`);
        if (!prim) continue;

        for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
          const s1 = prim.scores[dim];
          const s2 = rep.scores[dim];
          const diff = Math.abs(s1 - s2);

          totalComparisons++;
          if (diff === 0) exactMatches++;
          if (diff <= 1) within1Matches++;
          dimDiffSums[dim] += diff;
        }
      }

      const sampleSize = repeatCompleted.length;
      const exactRate = totalComparisons > 0 ? Number((exactMatches / totalComparisons).toFixed(4)) : 1;
      const within1Rate = totalComparisons > 0 ? Number((within1Matches / totalComparisons).toFixed(4)) : 1;

      const madByDim: Record<RubricDimension, number> = {} as any;
      let totalMadSum = 0;
      for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
        const mad = sampleSize > 0 ? Number((dimDiffSums[dim] / sampleSize).toFixed(4)) : 0;
        madByDim[dim] = mad;
        totalMadSum += mad;
      }
      const overallMad = Number((totalMadSum / CANONICAL_RUBRIC_DIMENSIONS.length).toFixed(4));
      const passed = within1Rate >= 0.90;

      this.consistencyResult = {
        sample_size: sampleSize,
        exact_agreement_rate: exactRate,
        within_1_agreement_rate: within1Rate,
        mean_absolute_difference: madByDim,
        overall_mean_absolute_difference: overallMad,
        passed_consistency_gate: passed,
        status: passed ? 'CONSISTENCY_PASS' : 'REVIEW_RECALIBRATION_REQUIRED',
      };
    } else {
      this.consistencyResult = undefined;
    }

    // 2. Build Adjudication Queue
    const primaryResponses = Array.from(this.responses.values()).filter(r => r.review_phase === 'PRIMARY');
    const repeatMapByOrig = new Map<string, HumanScoreRecord>();

    const repeatMappingPath = path.join(this.artifactsDir, 'repeat_mapping.json');
    if (fs.existsSync(repeatMappingPath)) {
      try {
        const repMapStore: Stage2RepeatReviewMappingStore = JSON.parse(fs.readFileSync(repeatMappingPath, 'utf8'));
        for (const r of repMapStore.records) {
          const repResp = this.responses.get(`REV-${r.repeat_id}`);
          if (repResp) {
            repeatMapByOrig.set(r.original_anonymous_output_id, repResp);
          }
        }
      } catch (err) {}
    }

    for (const prim of primaryResponses) {
      const triggers: string[] = [];

      if (prim.hallucination_severity === 'CRITICAL') {
        triggers.push('CRITICAL_HALLUCINATION');
      }
      if (prim.semantic_reversal) {
        triggers.push('SEMANTIC_REVERSAL');
      }
      if (Object.values(prim.scores).some(s => s === 1)) {
        triggers.push('RUBRIC_SCORE_1');
      }
      if (prim.reviewer_confidence === 'LOW') {
        triggers.push('LOW_CONFIDENCE_REVIEW');
      }

      const rep = repeatMapByOrig.get(prim.anonymous_output_id);
      if (rep) {
        for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
          const diff = Math.abs(prim.scores[dim] - rep.scores[dim]);
          if (diff >= 2) {
            triggers.push(`REPEAT_DIFF_GE_2 (${dim}: P1=${prim.scores[dim]} vs P2=${rep.scores[dim]})`);
          }
        }
      }

      if (triggers.length > 0) {
        const adjId = `ADJ-${prim.anonymous_output_id}`;
        const existingAdj = this.adjudicationRecords.get(adjId);

        const adjRecord: AdjudicationQueueRecord = {
          adjudication_id: adjId,
          anonymous_output_id: prim.anonymous_output_id,
          trigger_reasons: triggers,
          first_pass_scores: prim.scores,
          second_pass_scores: rep?.scores,
          reviewer_confidence: prim.reviewer_confidence,
          hallucination_severity: prim.hallucination_severity,
          semantic_reversal: prim.semantic_reversal,
          is_resolved: existingAdj?.is_resolved ?? false,
          arbitration_note: existingAdj?.arbitration_note,
          final_scores: existingAdj?.final_scores ?? prim.scores,
          resolved_at: existingAdj?.resolved_at,
        };

        this.adjudicationRecords.set(adjId, adjRecord);
      }
    }

    // Persist adjudication records
    const adjPath = path.join(this.reviewDir, 'adjudication_records.json');
    fs.writeFileSync(
      adjPath,
      JSON.stringify(Array.from(this.adjudicationRecords.values()), null, 2),
      'utf8'
    );
  }

  public getAdjudicationQueue(): readonly AdjudicationQueueRecord[] {
    return Array.from(this.adjudicationRecords.values());
  }

  public resolveAdjudication(params: {
    adjudication_id: string;
    arbitration_note: string;
    final_scores: Record<RubricDimension, number>;
  }): { success: boolean; error?: string } {
    const record = this.adjudicationRecords.get(params.adjudication_id);
    if (!record) {
      return { success: false, error: `Adjudication record not found: ${params.adjudication_id}` };
    }
    if (!params.arbitration_note || params.arbitration_note.trim().length < 5) {
      return { success: false, error: 'Resolving adjudication requires an arbitration_note (minimum 5 chars)' };
    }

    for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
      const val = params.final_scores[dim];
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 1 || val > 5) {
        return { success: false, error: `Final score for ${dim} must be an integer 1..5, received: ${val}` };
      }
    }

    const updated: AdjudicationQueueRecord = {
      ...record,
      is_resolved: true,
      arbitration_note: params.arbitration_note.trim(),
      final_scores: { ...params.final_scores },
      resolved_at: new Date().toISOString(),
    };

    this.adjudicationRecords.set(params.adjudication_id, updated);
    this.recomputeConsistencyAndAdjudication();
    this.saveProgressSummary();

    return { success: true };
  }

  // =========================================================================
  // 7. Unblinding Protection Gate
  // =========================================================================

  public getUnblindedModelAnalysis(): { success: boolean; data?: any; error?: string } {
    const summary = this.getProgressSummary();

    if (summary.current_phase !== 'COMPLETED') {
      return {
        success: false,
        error: `Cannot unblind models: Review workflow not completed (current phase: ${summary.current_phase})`,
      };
    }

    if (summary.consistency_status !== 'CONSISTENCY_PASS') {
      return {
        success: false,
        error: `Cannot unblind models: Reviewer consistency gate not passed (${summary.consistency_status})`,
      };
    }

    if (summary.adjudication_pending_count > 0) {
      return {
        success: false,
        error: `Cannot unblind models: ${summary.adjudication_pending_count} adjudication items pending resolution`,
      };
    }

    const blindMappingPath = path.join(this.artifactsDir, 'blind_mapping.json');
    if (!fs.existsSync(blindMappingPath)) {
      return { success: false, error: 'blind_mapping.json not found' };
    }

    const blindMapping: Stage2BlindMappingStore = JSON.parse(fs.readFileSync(blindMappingPath, 'utf8'));
    const mappingMap = new Map(blindMapping.records.map(r => [r.anonymous_output_id, r]));

    // Group scores by model
    const perModelQuality: Record<string, {
      eligible_scored_count: number;
      reliability_failures_count: number;
      dimension_scores: Record<RubricDimension, number[]>;
      critical_hallucinations: number;
      semantic_reversals: number;
      off_topic_count: number;
    }> = {};

    for (const r of blindMapping.records) {
      if (!perModelQuality[r.model_id]) {
        perModelQuality[r.model_id] = {
          eligible_scored_count: 0,
          reliability_failures_count: 0,
          dimension_scores: {
            FACT_PRESERVATION: [],
            QUESTION_FIT: [],
            ENGLISH_NATURALNESS: [],
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: [],
            STORY_FLOW: [],
            COACHING_USEFULNESS: [],
            CORRECTION_QUALITY: [],
          },
          critical_hallucinations: 0,
          semantic_reversals: 0,
          off_topic_count: 0,
        };
      }
    }

    // Process 117 scored primary items (using resolved adjudication final_scores if adjudicated)
    for (const p of this.eligiblePrimaryPackets) {
      const mapping = mappingMap.get(p.anonymous_output_id);
      if (!mapping) continue;

      const m = perModelQuality[mapping.model_id];
      m.eligible_scored_count++;

      const adj = this.adjudicationRecords.get(`ADJ-${p.anonymous_output_id}`);
      const resp = this.responses.get(`REV-${p.anonymous_output_id}`);
      const effectiveScores = adj?.is_resolved ? adj.final_scores! : resp?.scores;

      if (effectiveScores) {
        for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
          m.dimension_scores[dim].push(effectiveScores[dim]);
        }
      }

      if (resp?.hallucination_severity === 'CRITICAL') m.critical_hallucinations++;
      if (resp?.semantic_reversal) m.semantic_reversals++;
      if (resp?.off_topic) m.off_topic_count++;
    }

    // Add reliability failures
    for (const id of RELIABILITY_FAILURE_SLOT_IDS) {
      const mapping = mappingMap.get(id);
      if (mapping) {
        perModelQuality[mapping.model_id].reliability_failures_count++;
      }
    }

    // Calculate per-dimension medians and distributions
    const analysisReport: Record<string, any> = {};
    for (const [modelId, stats] of Object.entries(perModelQuality)) {
      const dimMedians: Record<string, number> = {};
      const dimAverages: Record<string, number> = {};

      for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
        const arr = [...stats.dimension_scores[dim]].sort((a, b) => a - b);
        if (arr.length > 0) {
          const mid = Math.floor(arr.length / 2);
          dimMedians[dim] = arr.length % 2 !== 0 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
          dimAverages[dim] = Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2));
        }
      }

      const isResearchOnly = modelId === 'deepseek-flash' || modelId === 'openai/gpt-oss-120b';

      analysisReport[modelId] = {
        model_id: modelId,
        tier: isResearchOnly ? 'RESEARCH_ONLY' : 'PRODUCTION_CANDIDATE',
        quality_metrics: {
          scored_items_count: stats.eligible_scored_count,
          dimension_medians: dimMedians,
          dimension_averages: dimAverages,
          critical_hallucinations: stats.critical_hallucinations,
          semantic_reversals: stats.semantic_reversals,
          off_topic_count: stats.off_topic_count,
        },
        reliability_metrics: {
          planned_slots: 20,
          passed_hard_gates: stats.eligible_scored_count,
          hard_gate_failures: stats.reliability_failures_count,
          success_rate: Number(((stats.eligible_scored_count / 20) * 100).toFixed(1)),
        },
      };
    }

    return {
      success: true,
      data: {
        run_id: this.runId,
        analysis_timestamp: new Date().toISOString(),
        consistency_result: this.consistencyResult,
        models: analysisReport,
      },
    };
  }
}
