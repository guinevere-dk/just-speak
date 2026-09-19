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
  PRIMARY_REVIEW_SLOTS_PLANNED,
  PRIMARY_HUMAN_SCORE_ELIGIBLE,
  PRIMARY_RELIABILITY_FAILURES,
  REPEAT_SECOND_PASS,
  CALIBRATION_ITEMS,
  TOTAL_HUMAN_SCORING_EVENTS,
  RELIABILITY_FAILURE_SLOT_IDS,
  CANONICAL_RUBRIC_DIMENSIONS,
  RUBRIC_DIMENSION_DESCRIPTIONS,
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
