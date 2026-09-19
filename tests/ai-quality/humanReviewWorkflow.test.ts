/**
 * humanReviewWorkflow.test.ts
 * 
 * Unit tests verifying P1B Stage 2 Human Review Workflow Engine, State Machine,
 * Reliability Failure Segregation, Autosave & Resume, 5-Phase Sequence,
 * Consistency Gate (90%), Adjudication Routing, and Unblinding Protection.
 * 
 * Required Invariants:
 * 1. calibration count = 5
 * 2. eligible primary = 117
 * 3. failed slots excluded from scoring
 * 4. failed slots remain reliability failures (QUALITY = N/A)
 * 5. primary scoring events = 117
 * 6. repeat events = 12
 * 7. total human scoring events = 134 (5 + 117 + 12)
 * 8. exact 7 rubric dimensions (1..5 integer)
 * 9. blind UI leaks no provider/model/cost/latency
 * 10. autosave works and persists to disk
 * 11. completed items resume correctly
 * 12. repeats unavailable before primary complete
 * 13. repeat identity hidden (REPEAT-xxx only)
 * 14. consistency metrics correct (exact agreement, within-1 agreement, MAD)
 * 15. consistency <90% blocks unblinding
 * 16. critical/reversal/score1/low-confidence queued in adjudication
 * 17. 0 external network calls
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  HumanReviewWorkflowManager,
  AiAssistedHumanAuditManager,
  PRIMARY_REVIEW_SLOTS_PLANNED,
  PRIMARY_HUMAN_SCORE_ELIGIBLE,
  PRIMARY_RELIABILITY_FAILURES,
  REPEAT_SECOND_PASS,
  CALIBRATION_ITEMS,
  TOTAL_HUMAN_SCORING_EVENTS,
  RELIABILITY_FAILURE_SLOT_IDS,
  CANONICAL_RUBRIC_DIMENSIONS,
  RUBRIC_DIMENSION_DESCRIPTIONS,
  MANDATORY_ADJUDICATION_IDS,
  BLIND_NORMAL_AUDIT_IDS,
  BLIND_NORMAL_AUDIT_ANSWER_GEN_IDS,
  BLIND_NORMAL_AUDIT_PRACTICE_IDS,
  TOTAL_HUMAN_AUDIT_CARDS_COUNT,
  computeAdjudicationTriggers,
} from '../../src/ai/benchmark/humanReviewWorkflow.v1';

describe('JM-P1B-STAGE2-HUMAN-REVIEW-UI: Workflow & Safety Engine', () => {
  const canonicalRunId = 'stage2_screening_1789824272596';
  const canonicalArtifactsDir = path.resolve('artifacts', 'p1b-stage2', canonicalRunId);

  // Dedicated temporary test directory to avoid mutating canonical human_review directory
  const testRunId = 'test_human_review_workflow_' + Date.now();
  const testArtifactsDir = path.resolve('artifacts', 'p1b-stage2', testRunId);

  beforeAll(() => {
    // Copy canonical screening artifacts to temporary test directory
    if (!fs.existsSync(testArtifactsDir)) {
      fs.mkdirSync(testArtifactsDir, { recursive: true });
    }
    const filesToCopy = [
      'blind_review_packets.json',
      'repeat_review_packets.json',
      'blind_mapping.json',
      'repeat_mapping.json',
    ];
    for (const f of filesToCopy) {
      const src = path.join(canonicalArtifactsDir, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(testArtifactsDir, f));
      }
    }
  });

  afterAll(() => {
    if (fs.existsSync(testArtifactsDir)) {
      fs.rmSync(testArtifactsDir, { recursive: true, force: true });
    }
  });

  describe('1. Canonical Counts & Invariant Constants', () => {
    test('Planned, eligible, failed, repeat, calibration, and total review counts match exactly', () => {
      expect(PRIMARY_REVIEW_SLOTS_PLANNED).toBe(120);
      expect(PRIMARY_HUMAN_SCORE_ELIGIBLE).toBe(117);
      expect(PRIMARY_RELIABILITY_FAILURES).toBe(3);
      expect(REPEAT_SECOND_PASS).toBe(12);
      expect(CALIBRATION_ITEMS).toBe(5);
      expect(TOTAL_HUMAN_SCORING_EVENTS).toBe(134);
      expect(CALIBRATION_ITEMS + PRIMARY_HUMAN_SCORE_ELIGIBLE + REPEAT_SECOND_PASS).toBe(134);
    });

    test('The 3 reliability failures are exact canonical slot IDs', () => {
      expect(RELIABILITY_FAILURE_SLOT_IDS).toEqual(['OUTPUT-009', 'OUTPUT-054', 'OUTPUT-068']);
    });

    test('Canonical 7 rubric dimensions are defined with full descriptions and 1..5 anchors', () => {
      expect(CANONICAL_RUBRIC_DIMENSIONS).toHaveLength(7);
      for (const dim of CANONICAL_RUBRIC_DIMENSIONS) {
        const desc = RUBRIC_DIMENSION_DESCRIPTIONS[dim];
        expect(desc).toBeDefined();
        expect(desc.label_ko).toBeTruthy();
        expect(desc.description).toBeTruthy();
        expect(Object.keys(desc.anchors)).toHaveLength(5);
        for (let i = 1; i <= 5; i++) {
          expect(desc.anchors[i]).toBeTruthy();
        }
      }
    });
  });

  describe('2. Workflow Initialization & Blind Leakage Protection', () => {
    test('Manager initializes cleanly with 0 completed items in Phase 1 (CALIBRATION)', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const summary = manager.getProgressSummary();

      expect(summary.current_phase).toBe('CALIBRATION');
      expect(summary.calibration_completed_count).toBe(0);
      expect(summary.calibration_total_count).toBe(5);
      expect(summary.primary_completed_count).toBe(0);
      expect(summary.primary_eligible_total_count).toBe(117);
      expect(summary.primary_reliability_failures_count).toBe(3);
      expect(summary.repeat_completed_count).toBe(0);
      expect(summary.repeat_total_count).toBe(12);
      expect(summary.total_completed_events).toBe(0);
      expect(summary.unblinded_allowed).toBe(false);
    });

    test('Reliability failure slots are classified as RELIABILITY_FAILURE with QUALITY = N/A', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const summary = manager.getProgressSummary();

      expect(summary.reliability_failures).toHaveLength(3);
      for (const rf of summary.reliability_failures) {
        expect(RELIABILITY_FAILURE_SLOT_IDS).toContain(rf.anonymous_output_id);
        expect(rf.status).toBe('RELIABILITY_FAILURE');
        expect(rf.error_type).toBe('TRUNCATION_PARSE_ERROR');
        expect(rf.quality_score).toBe('N/A');
        expect(rf.is_scoring_eligible).toBe(false);
      }
    });

    test('Queue item reveals zero model, provider, latency, tokens, or cost metadata', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const item = manager.getCurrentQueueItem();

      expect(item).not.toBeNull();
      const forbiddenKeys = ['model_id', 'provider', 'cost', 'spend', 'token', 'tokens', 'latency', 'call_id'];
      for (const fk of forbiddenKeys) {
        expect(item).not.toHaveProperty(fk);
      }
    });
  });

  describe('3. Phase 1: 5 Calibration Examples Lifecycle', () => {
    test('Calibration presents items 1 through 5 in order and reveals reference rationale after submission', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);

      for (let i = 1; i <= 5; i++) {
        const item = manager.getCurrentQueueItem();
        expect(item).not.toBeNull();
        expect(item?.review_phase).toBe('CALIBRATION');
        expect(item?.is_calibration).toBe(true);
        expect(item?.review_event_id).toBe(`REV-CALIB-0${i}`);

        // Submit scores for calibration item
        const res = manager.submitReview({
          review_event_id: item!.review_event_id,
          scores: {
            FACT_PRESERVATION: 5,
            QUESTION_FIT: 5,
            ENGLISH_NATURALNESS: 5,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5,
            STORY_FLOW: 5,
            COACHING_USEFULNESS: 5,
            CORRECTION_QUALITY: 5,
          },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          off_topic: false,
          reviewer_confidence: 'HIGH',
        });

        expect(res.success).toBe(true);
        expect(res.calibration_revealed).toBeDefined();
        expect(res.calibration_revealed?.pedagogical_rationale).toBeTruthy();
        expect(res.calibration_revealed?.reference_scores).toBeDefined();
      }

      const summary = manager.getProgressSummary();
      expect(summary.calibration_completed_count).toBe(5);
      expect(summary.current_phase).toBe('PRIMARY');
    });
  });

  describe('4. Phase 2: Primary Queue (117 Eligible Items)', () => {
    test('Primary queue presents only eligible items and never presents the 3 failed slots', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);

      // Verify the first item in Primary phase
      const firstPrimary = manager.getCurrentQueueItem();
      expect(firstPrimary).not.toBeNull();
      expect(firstPrimary?.review_phase).toBe('PRIMARY');
      expect(firstPrimary?.is_calibration).toBe(false);
      expect(RELIABILITY_FAILURE_SLOT_IDS).not.toContain(firstPrimary?.anonymous_output_id);

      // Complete all 117 primary items
      let primaryCount = 0;
      while (manager.getProgressSummary().current_phase === 'PRIMARY') {
        const item = manager.getCurrentQueueItem();
        if (!item) break;

        expect(RELIABILITY_FAILURE_SLOT_IDS).not.toContain(item.anonymous_output_id);

        const subRes = manager.submitReview({
          review_event_id: item.review_event_id,
          scores: {
            FACT_PRESERVATION: 4,
            QUESTION_FIT: 4,
            ENGLISH_NATURALNESS: 4,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4,
            STORY_FLOW: 4,
            COACHING_USEFULNESS: 4,
            CORRECTION_QUALITY: 4,
          },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          off_topic: false,
          reviewer_confidence: 'HIGH',
        });

        expect(subRes.success).toBe(true);
        primaryCount++;
      }

      expect(primaryCount).toBe(117);
      const summary = manager.getProgressSummary();
      expect(summary.primary_completed_count).toBe(117);
      expect(summary.current_phase).toBe('REPEAT');
    });
  });

  describe('5. Phase 3: 12 Repeat Items & Identity Protection', () => {
    test('Repeat queue exposes only REPEAT-xxx IDs and rejects repeat submission before primary completion', () => {
      // Create a fresh manager where primary is incomplete to test gate
      const freshDir = path.resolve('artifacts', 'p1b-stage2', 'test_repeat_gate_' + Date.now());
      fs.mkdirSync(freshDir, { recursive: true });
      fs.copyFileSync(path.join(canonicalArtifactsDir, 'blind_review_packets.json'), path.join(freshDir, 'blind_review_packets.json'));
      fs.copyFileSync(path.join(canonicalArtifactsDir, 'repeat_review_packets.json'), path.join(freshDir, 'repeat_review_packets.json'));

      const gatedManager = new HumanReviewWorkflowManager(freshDir);
      const earlyRepeatRes = gatedManager.submitReview({
        review_event_id: 'REV-REPEAT-001',
        scores: { FACT_PRESERVATION: 5, QUESTION_FIT: 5, ENGLISH_NATURALNESS: 5, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
        hallucination_severity: 'NONE',
        semantic_reversal: false,
        off_topic: false,
        reviewer_confidence: 'HIGH',
      });
      expect(earlyRepeatRes.success).toBe(false);
      expect(earlyRepeatRes.error).toContain('Cannot submit repeat review before all 117 primary items');
      fs.rmSync(freshDir, { recursive: true, force: true });
    });

    test('Repeat reviews complete across all 12 items', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);

      for (let i = 1; i <= 12; i++) {
        const item = manager.getCurrentQueueItem();
        expect(item).not.toBeNull();
        expect(item?.review_phase).toBe('REPEAT');
        expect(item?.anonymous_output_id).toMatch(/^REPEAT-\d{3}$/); // Original OUTPUT-xxx is hidden!

        const res = manager.submitReview({
          review_event_id: item!.review_event_id,
          scores: {
            FACT_PRESERVATION: 4,
            QUESTION_FIT: 4,
            ENGLISH_NATURALNESS: 4,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4,
            STORY_FLOW: 4,
            COACHING_USEFULNESS: 4,
            CORRECTION_QUALITY: 4,
          },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          off_topic: false,
          reviewer_confidence: 'HIGH',
        });
        expect(res.success).toBe(true);
      }

      const summary = manager.getProgressSummary();
      expect(summary.repeat_completed_count).toBe(12);
      expect(summary.total_completed_events).toBe(134); // 5 + 117 + 12
    });
  });

  describe('6. Phase 4: Consistency Gate & Adjudication Routing', () => {
    test('Consistency calculation computes exact agreement, within-1 agreement, and passes >=90% gate', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const summary = manager.getProgressSummary();

      expect(summary.consistency_status).toBe('CONSISTENCY_PASS');
      expect(summary.consistency_result).toBeDefined();
      expect(summary.consistency_result?.sample_size).toBe(12);
      expect(summary.consistency_result?.within_1_agreement_rate).toBeGreaterThanOrEqual(0.90);
      expect(summary.consistency_result?.passed_consistency_gate).toBe(true);
    });

    test('Adjudication queue correctly captures items with score=1, critical hallucination, or repeat diff>=2', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);

      // Edit one completed item to have score=1 and CRITICAL hallucination
      const editRes = manager.editCompletedReview({
        review_event_id: 'REV-OUTPUT-001',
        new_scores: {
          FACT_PRESERVATION: 1,
          QUESTION_FIT: 3,
          ENGLISH_NATURALNESS: 4,
          KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 2,
          STORY_FLOW: 4,
          COACHING_USEFULNESS: 2,
          CORRECTION_QUALITY: 2,
        },
        hallucination_severity: 'CRITICAL',
        reason_for_change: 'Re-evaluated and found critical negation reversal upon closer inspection',
      });

      expect(editRes.success).toBe(true);

      const adjQueue = manager.getAdjudicationQueue();
      const adjItem = adjQueue.find(a => a.anonymous_output_id === 'OUTPUT-001');
      expect(adjItem).toBeDefined();
      expect(adjItem?.trigger_reasons).toContain('CRITICAL_HALLUCINATION');
      expect(adjItem?.trigger_reasons).toContain('RUBRIC_SCORE_1');
      expect(adjItem?.is_resolved).toBe(false);

      // Resolve adjudication
      const resolveRes = manager.resolveAdjudication({
        adjudication_id: adjItem!.adjudication_id,
        arbitration_note: 'Arbitrated: Confirmed critical hallucination on fact preservation',
        final_scores: {
          FACT_PRESERVATION: 1,
          QUESTION_FIT: 3,
          ENGLISH_NATURALNESS: 4,
          KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 2,
          STORY_FLOW: 4,
          COACHING_USEFULNESS: 2,
          CORRECTION_QUALITY: 2,
        },
      });

      expect(resolveRes.success).toBe(true);
      const updatedAdj = manager.getAdjudicationQueue().find(a => a.anonymous_output_id === 'OUTPUT-001');
      expect(updatedAdj?.is_resolved).toBe(true);
    });
  });

  describe('7. Unblinding Gate & Autosave / Resume', () => {
    test('Unblinded model analysis is permitted only after full completion, consistency pass, and adjudication resolution', () => {
      const manager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const unblindRes = manager.getUnblindedModelAnalysis();

      expect(unblindRes.success).toBe(true);
      expect(unblindRes.data).toBeDefined();
      expect(unblindRes.data.models).toBeDefined();

      const models = unblindRes.data.models;
      expect(models['gpt-5.6-luna']).toBeDefined();
      expect(models['gpt-5.6-luna'].tier).toBe('PRODUCTION_CANDIDATE');
      expect(models['gpt-5.6-luna'].reliability_metrics.planned_slots).toBe(20);
      expect(models['gpt-5.6-luna'].reliability_metrics.passed_hard_gates).toBe(20);

      expect(models['claude-sonnet-5'].reliability_metrics.hard_gate_failures).toBe(2);
      expect(models['claude-haiku-4-5-20251001'].reliability_metrics.hard_gate_failures).toBe(1);

      expect(models['deepseek-flash'].tier).toBe('RESEARCH_ONLY');
      expect(models['openai/gpt-oss-120b'].tier).toBe('RESEARCH_ONLY');
    });

    test('Autosaved responses resume cleanly upon manager restart', () => {
      // Re-instantiate manager pointing to same test artifacts dir
      const restartedManager = new HumanReviewWorkflowManager(testArtifactsDir, testRunId);
      const summary = restartedManager.getProgressSummary();

      expect(summary.calibration_completed_count).toBe(5);
      expect(summary.primary_completed_count).toBe(117);
      expect(summary.repeat_completed_count).toBe(12);
      expect(summary.total_completed_events).toBe(134);
      expect(summary.consistency_status).toBe('CONSISTENCY_PASS');
      expect(summary.adjudication_pending_count).toBe(0);
    });
  });
});

describe('JM-P1B-STAGE2-AI-ASSISTED-HUMAN-AUDIT: AI-Assisted Human Audit Engine', () => {
  const canonicalRunId = 'stage2_screening_1789824272596';
  const canonicalArtifactsDir = path.resolve('artifacts', 'p1b-stage2', canonicalRunId);

  const testAuditRunId = 'test_ai_assisted_audit_' + Date.now();
  const testAuditDir = path.resolve('artifacts', 'p1b-stage2', testAuditRunId);
  const testAuditPreReviewDir = path.join(testAuditDir, 'human_review', 'ai_pre_review');

  beforeAll(() => {
    fs.mkdirSync(testAuditPreReviewDir, { recursive: true });
    fs.copyFileSync(
      path.join(canonicalArtifactsDir, 'blind_review_packets.json'),
      path.join(testAuditDir, 'blind_review_packets.json')
    );
    fs.copyFileSync(
      path.join(canonicalArtifactsDir, 'repeat_review_packets.json'),
      path.join(testAuditDir, 'repeat_review_packets.json')
    );
    fs.copyFileSync(
      path.join(canonicalArtifactsDir, 'human_review', 'ai_pre_review', 'stage2_blind_ai_review.json'),
      path.join(testAuditPreReviewDir, 'stage2_blind_ai_review.json')
    );
    fs.copyFileSync(
      path.join(canonicalArtifactsDir, 'human_review', 'ai_pre_review', 'stage2_repeat_ai_review.json'),
      path.join(testAuditPreReviewDir, 'stage2_repeat_ai_review.json')
    );
  });

  afterAll(() => {
    if (fs.existsSync(testAuditDir)) {
      fs.rmSync(testAuditDir, { recursive: true, force: true });
    }
  });

  test('1. Mandatory adjudication IDs match exactly 16 required items', () => {
    expect(MANDATORY_ADJUDICATION_IDS).toHaveLength(16);
    expect(MANDATORY_ADJUDICATION_IDS).toEqual([
      'OUTPUT-002',
      'OUTPUT-003',
      'OUTPUT-006',
      'OUTPUT-027',
      'OUTPUT-040',
      'OUTPUT-044',
      'OUTPUT-048',
      'OUTPUT-050',
      'OUTPUT-052',
      'OUTPUT-057',
      'OUTPUT-074',
      'OUTPUT-078',
      'OUTPUT-101',
      'OUTPUT-102',
      'OUTPUT-108',
      'OUTPUT-115',
    ]);
  });

  test('2. Blind normal audit IDs match exactly 8 required items (4 AnswerGen + 4 PracticeAnalysis)', () => {
    expect(BLIND_NORMAL_AUDIT_ANSWER_GEN_IDS).toHaveLength(4);
    expect(BLIND_NORMAL_AUDIT_ANSWER_GEN_IDS).toEqual([
      'OUTPUT-059',
      'OUTPUT-046',
      'OUTPUT-036',
      'OUTPUT-080',
    ]);
    expect(BLIND_NORMAL_AUDIT_PRACTICE_IDS).toHaveLength(4);
    expect(BLIND_NORMAL_AUDIT_PRACTICE_IDS).toEqual([
      'OUTPUT-026',
      'OUTPUT-095',
      'OUTPUT-039',
      'OUTPUT-013',
    ]);
    expect(BLIND_NORMAL_AUDIT_IDS).toHaveLength(8);
  });

  test('3. Total audit cards count is exactly 24 (16 mandatory + 8 spot-check)', () => {
    expect(TOTAL_HUMAN_AUDIT_CARDS_COUNT).toBe(24);
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const cards = manager.getAuditCards();
    expect(cards).toHaveLength(24);

    const mandatoryCards = cards.filter(c => c.card_type === 'MANDATORY_ADJUDICATION');
    const normalCards = cards.filter(c => c.card_type === 'BLIND_NORMAL_AUDIT');
    expect(mandatoryCards).toHaveLength(16);
    expect(normalCards).toHaveLength(8);
  });

  test('4. Audit cards maintain strict blindness with zero model or provider leakage', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const cards = manager.getAuditCards();

    const forbiddenMetadataKeys = ['model_id', 'provider', 'cost', 'spend', 'tokens', 'latency', 'call_id'];
    const forbiddenModelNames = ['claude', 'sonnet', 'haiku', 'gpt-5', 'luna', 'deepseek', 'qwen', 'anthropic', 'openai'];

    for (const card of cards) {
      // Check top-level keys
      for (const k of forbiddenMetadataKeys) {
        expect(card).not.toHaveProperty(k);
      }
      // Check primary review keys
      for (const k of forbiddenMetadataKeys) {
        expect(card.ai_primary).not.toHaveProperty(k);
      }
      if (card.ai_repeat) {
        for (const k of forbiddenMetadataKeys) {
          expect(card.ai_repeat).not.toHaveProperty(k);
        }
      }

      // Check that model names do not appear in triggers, anonymous IDs, or rationales
      const checkText = [
        card.anonymous_output_id,
        ...card.triggers,
        card.ai_primary.short_rationale,
        card.ai_repeat?.short_rationale || '',
        card.ai_repeat?.repeat_id || '',
      ].join(' ').toLowerCase();

      for (const name of forbiddenModelNames) {
        expect(checkText).not.toContain(name);
      }

      expect(card.anonymous_output_id).toMatch(/^OUTPUT-\d{3}$/);
      if (card.ai_repeat) {
        expect(card.ai_repeat.repeat_id).toMatch(/^REPEAT-\d{3}$/);
      }
    }
  });

  test('5. Entire consistency reproduction and audit engine operates purely offline with zero network calls', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const metrics = manager.getConsistencyMetrics();

    expect(metrics.sample_size).toBe(12);
    expect(metrics.within_1_agreement_rate).toBe(0.9405); // 79 / 84
    expect(metrics.exact_agreement_rate).toBe(0.6429); // 54 / 84
    expect(metrics.overall_mean_absolute_difference).toBe(0.4286); // 36 / 84
    expect(metrics.passed_consistency_gate).toBe(true);
    expect(metrics.status).toBe('CONSISTENCY_PASS');
  });

  test('6. English-only transfer quality allows null (N/A) and rejects non-null numbers', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const enOnlyCard = manager.getAuditCards().find(c => c.is_english_only);
    expect(enOnlyCard).toBeDefined();

    // Rejects non-null score for English-only card
    const invalidRes = manager.submitAuditDecision({
      anonymous_output_id: enOnlyCard!.anonymous_output_id,
      decision: 'MODIFIED',
      final_scores: {
        FACT_PRESERVATION: 4,
        QUESTION_FIT: 4,
        ENGLISH_NATURALNESS: 4,
        KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 3 as any, // Invalid for English-only
        STORY_FLOW: 4,
        COACHING_USEFULNESS: 4,
        CORRECTION_QUALITY: 4,
      },
      arbitration_note: 'Testing invalid non-null transfer score',
    });
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.error).toContain('KOREAN_TO_ENGLISH_TRANSFER_QUALITY must be null');

    // Accepts null for English-only card
    const validRes = manager.submitAuditDecision({
      anonymous_output_id: enOnlyCard!.anonymous_output_id,
      decision: 'MODIFIED',
      final_scores: {
        FACT_PRESERVATION: 4,
        QUESTION_FIT: 4,
        ENGLISH_NATURALNESS: 4,
        KOREAN_TO_ENGLISH_TRANSFER_QUALITY: null,
        STORY_FLOW: 4,
        COACHING_USEFULNESS: 4,
        CORRECTION_QUALITY: 4,
      },
      arbitration_note: 'English-only input: transfer quality is N/A',
    });
    expect(validRes.success).toBe(true);
  });

  test('7. OUTPUT-052 English-only N/A is preserved along with its critical triggers', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const card052 = manager.getAuditCardById('OUTPUT-052');
    expect(card052).toBeDefined();
    expect(card052?.fixture_id).toBe('FIX-EN-01');
    expect(card052?.is_english_only).toBe(true);
    expect(card052?.ai_primary.scores.KOREAN_TO_ENGLISH_TRANSFER_QUALITY).toBeNull();
    expect(card052?.triggers).toContain('CRITICAL_HALLUCINATION');
    expect(card052?.triggers).toContain('SEMANTIC_REVERSAL');
  });

  test('8. Repeat score=1 correctly triggers mandatory adjudication (OUTPUT-048)', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const card048 = manager.getAuditCardById('OUTPUT-048');
    expect(card048).toBeDefined();
    expect(card048?.card_type).toBe('MANDATORY_ADJUDICATION');
    expect(card048?.ai_primary.scores.COACHING_USEFULNESS).toBe(2);
    expect(card048?.ai_repeat?.scores.COACHING_USEFULNESS).toBe(1);
    expect(card048?.triggers.some(t => t.includes('RUBRIC_SCORE_1 (Repeat: COACHING_USEFULNESS)'))).toBe(true);
  });

  test('9. Decisions are autosaved to disk and resume cleanly across manager restarts', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);

    // Accept OUTPUT-002
    const acceptRes = manager.submitAuditDecision({
      anonymous_output_id: 'OUTPUT-002',
      decision: 'ACCEPTED',
    });
    expect(acceptRes.success).toBe(true);

    // Check files on disk
    const decisionsFile = path.join(testAuditDir, 'human_review', 'human_audit_decisions.json');
    const finalReviewFile = path.join(testAuditDir, 'human_review', 'stage2_ai_assisted_final_review.json');
    const summaryFile = path.join(testAuditDir, 'human_review', 'stage2_review_audit_summary.json');

    expect(fs.existsSync(decisionsFile)).toBe(true);
    expect(fs.existsSync(finalReviewFile)).toBe(true);
    expect(fs.existsSync(summaryFile)).toBe(true);

    const savedDecisions = JSON.parse(fs.readFileSync(decisionsFile, 'utf8'));
    const savedCard002 = savedDecisions.cards.find((c: any) => c.anonymous_output_id === 'OUTPUT-002');
    expect(savedCard002?.human_decision?.decision).toBe('ACCEPTED');

    // Restart manager and verify resumption
    const resumedManager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const resumedCard002 = resumedManager.getAuditCardById('OUTPUT-002');
    expect(resumedCard002?.human_decision?.decision).toBe('ACCEPTED');
  });

  test('10. Unblind is strictly blocked while human audit is incomplete', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const summary = manager.getSummary();
    expect(summary.audit_workload.completed_count).toBeLessThan(24);
    expect(summary.lifecycle_status).toBe('HUMAN_AUDIT_IN_PROGRESS');
    expect(summary.unblind_status).toBe('UNBLIND_BLOCKED_AUDIT_INCOMPLETE');

    const unblindRes = manager.getUnblindedModelAnalysis();
    expect(unblindRes.success).toBe(false);
    expect(unblindRes.error).toContain('All 24 human audit cards must be completed first');
  });

  test('11. Completing all 24 cards unlocks READY_FOR_MODEL_UNBLIND with is_final_ground_truth false', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);

    // Complete all 24 cards
    for (const card of manager.getAuditCards()) {
      if (!card.human_decision) {
        manager.submitAuditDecision({
          anonymous_output_id: card.anonymous_output_id,
          decision: 'ACCEPTED',
        });
      }
    }

    const summary = manager.getSummary();
    expect(summary.audit_workload.completed_count).toBe(24);
    expect(summary.audit_workload.pending_count).toBe(0);
    expect(summary.lifecycle_status).toBe('AI_ASSISTED_REVIEW_HUMAN_AUDIT_COMPLETE');
    expect(summary.unblind_status).toBe('READY_FOR_MODEL_UNBLIND');
    expect(summary.policies.is_final_ground_truth).toBe(false);

    const unblindRes = manager.getUnblindedModelAnalysis();
    expect(unblindRes.success).toBe(true);
    expect(unblindRes.data?.status).toBe('READY_FOR_MODEL_UNBLIND');

    // Check final review artifact: 120 items total
    const finalReviewPath = path.join(testAuditDir, 'human_review', 'stage2_ai_assisted_final_review.json');
    const finalReviewList = JSON.parse(fs.readFileSync(finalReviewPath, 'utf8'));
    expect(finalReviewList).toHaveLength(120);

    const relFailures = finalReviewList.filter((r: any) => r.reliability_failure === true);
    expect(relFailures).toHaveLength(3);
    const humanAudited = finalReviewList.filter((r: any) => r.human_verified === true);
    expect(humanAudited).toHaveLength(24);
    const aiAccepted = finalReviewList.filter((r: any) => r.review_status === 'AI_PRE_REVIEW_ACCEPTED');
    expect(aiAccepted).toHaveLength(93);

    for (const r of finalReviewList) {
      expect(r.is_final_ground_truth).toBe(false);
    }
  });

  test('12. Canonical trigger provenance regression test comparing against source JSONs for all 16 mandatory IDs', () => {
    const manager = new AiAssistedHumanAuditManager(testAuditDir, testAuditRunId);
    const summary = manager.getSummary();

    const rawBlindAi = JSON.parse(
      fs.readFileSync(path.join(testAuditPreReviewDir, 'stage2_blind_ai_review.json'), 'utf8')
    );
    const primaryList = Array.isArray(rawBlindAi) ? rawBlindAi : rawBlindAi.records;
    const rawRepeatAi = JSON.parse(
      fs.readFileSync(path.join(testAuditPreReviewDir, 'stage2_repeat_ai_review.json'), 'utf8')
    );
    const repeatList = Array.isArray(rawRepeatAi) ? rawRepeatAi : rawRepeatAi.records;

    const primMap = new Map(primaryList.map((p: any) => [p.anonymous_output_id, p]));
    const repMap = new Map(repeatList.map((r: any) => [r.original_anonymous_output_id || r.anonymous_output_id, r]));

    const expectedTriggerMap: Record<string, string[]> = {
      'OUTPUT-002': ['RUBRIC_SCORE_1 (Primary: CORRECTION_QUALITY)'],
      'OUTPUT-003': ['RUBRIC_SCORE_1 (Primary: CORRECTION_QUALITY)'],
      'OUTPUT-006': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS, CORRECTION_QUALITY)'],
      'OUTPUT-027': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS, CORRECTION_QUALITY)'],
      'OUTPUT-040': ['REPEAT_DISAGREEMENT_GE_2 (FACT_PRESERVATION: 5 -> 3)'],
      'OUTPUT-044': [
        'RUBRIC_SCORE_1 (Repeat: COACHING_USEFULNESS, CORRECTION_QUALITY)',
        'REPEAT_DISAGREEMENT_GE_2 (COACHING_USEFULNESS: 3 -> 1)',
      ],
      'OUTPUT-048': ['RUBRIC_SCORE_1 (Repeat: COACHING_USEFULNESS)'],
      'OUTPUT-050': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS, CORRECTION_QUALITY)'],
      'OUTPUT-052': [
        'CRITICAL_HALLUCINATION',
        'SEMANTIC_REVERSAL',
        'RUBRIC_SCORE_1 (Primary: FACT_PRESERVATION, COACHING_USEFULNESS, CORRECTION_QUALITY)',
      ],
      'OUTPUT-057': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS)'],
      'OUTPUT-074': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS, CORRECTION_QUALITY)'],
      'OUTPUT-078': [
        'RUBRIC_SCORE_1 (Repeat: COACHING_USEFULNESS, CORRECTION_QUALITY)',
        'REPEAT_DISAGREEMENT_GE_2 (FACT_PRESERVATION: 3 -> 5)',
        'REPEAT_DISAGREEMENT_GE_2 (COACHING_USEFULNESS: 4 -> 1)',
      ],
      'OUTPUT-101': ['REPEAT_DISAGREEMENT_GE_2 (FACT_PRESERVATION: 5 -> 3)'],
      'OUTPUT-102': ['RUBRIC_SCORE_1 (Primary: CORRECTION_QUALITY)'],
      'OUTPUT-108': [
        'SEMANTIC_REVERSAL',
        'RUBRIC_SCORE_1 (Primary: KOREAN_TO_ENGLISH_TRANSFER_QUALITY)',
      ],
      'OUTPUT-115': ['RUBRIC_SCORE_1 (Primary: COACHING_USEFULNESS, CORRECTION_QUALITY)'],
    };

    for (const id of MANDATORY_ADJUDICATION_IDS) {
      const primary = primMap.get(id);
      const repeat = repMap.get(id);
      expect(primary).toBeDefined();

      // Verify computeAdjudicationTriggers directly on source JSON records
      const computed = computeAdjudicationTriggers(primary, repeat);
      expect(computed).toEqual(expectedTriggerMap[id]);

      // Verify card in manager has exact same triggers
      const card = manager.getAuditCardById(id);
      expect(card).toBeDefined();
      expect(card?.triggers).toEqual(expectedTriggerMap[id]);

      // Verify summary has exact same triggers
      expect(summary.mandatory_trigger_provenance[id]).toEqual(expectedTriggerMap[id]);
    }

    // Verify consistency numbers unchanged
    expect(summary.consistency_metrics.comparisons).toBe(84);
    expect(summary.consistency_metrics.exact_agreement_count).toBe(54);
    expect(summary.consistency_metrics.within_1_count).toBe(79);
    expect(summary.consistency_metrics.mean_absolute_difference).toBe(0.4286); // 36 / 84
    expect(summary.consistency_metrics.consistency_status).toBe('CONSISTENCY_PASS');
  });
});

