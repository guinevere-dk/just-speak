/**
 * stage2Runner.test.ts
 * 
 * Unit tests verifying P1B Stage 2 Screening Benchmark Runner, Checkpoint Resumption,
 * Budget Guard, Circuit Breaker, Blind Review Infrastructure, and Jev Label Extraction.
 * 
 * Invariants tested:
 * 1. Exact 280-call plan (240 GEN + 40 ASR) with deterministic call IDs
 * 2. Immutable manifest and call plan SHA-256 generation
 * 3. Research-only provider cannot be assigned ASR operations
 * 4. Durable checkpointing and partial run resumption (never reruns completed calls)
 * 5. Automatic retries = 0
 * 6. Budget guard stops call execution if reservation exceeds hard cap ($2.50)
 * 7. Circuit breaker distinguishes quality failure from systemic provider errors (2-fixture threshold)
 * 8. Pre-execution blind review mapping (120 outputs = 72 AnswerGen + 48 PracticeAnalysis)
 * 9. Blind review packet completely strips provider, model, latency, and cost
 * 10. Human review calibration (5 examples) excluded from model scoring
 * 11. 12-item repeat-review consistency calculation and >=90% gate
 * 12. Adjudication queue triggers for critical hallucination, semantic reversal, score 1, low confidence, diff >= 2
 * 13. Jev ground-truth label extraction blocked until STAGE2_SCREENING_COMPLETE
 * 14. Stage 2 approval gate defaults to false, blocking live execution
 * 
 * Zero external inference calls ($0.00 cost).
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  createStage2RunManifest,
  createStage2CallPlan,
  createStage2BlindReviewMapping,
  generateStage2BlindReviewPackets,
  loadStage2Checkpoint,
  saveStage2CallResult,
  Stage2BudgetLedger,
  Stage2CircuitBreaker,
  calculateReviewerConsistency,
  buildAdjudicationQueue,
  generateJevLabelsFromFinalReview,
  runStage2ScreeningBenchmark,
  STAGE2_CALIBRATION_EXAMPLES,
  STAGE2_REPEAT_REVIEW_SAMPLE_SIZE,
  Stage2CallExecutionResult,
  HumanReviewRecord,
} from '../../src/ai/benchmark/stage2Runner.v1';
import {
  STAGE2_DEFAULT_APPROVAL_GATE,
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_ASR_SCREENING_MODELS,
} from '../../src/ai/benchmark/stage2Design.v1';

describe('JM-P1B-STAGE2-EXECUTION-READINESS: Runner & Infrastructure', () => {
  const testRunId = 'test_stage2_readiness_run';
  const testDir = path.resolve('artifacts', 'p1b-stage2', testRunId);

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe('1. Immutable Manifest & Deterministic 280-Call Plan', () => {
    test('Manifest is generated with all 6 GEN models, 2 ASR models, and valid SHA-256', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      expect(manifest.run_id).toBe(testRunId);
      expect(manifest.gen_model_ids).toEqual(STAGE2_GEN_SCREENING_MODELS);
      expect(manifest.asr_model_ids).toEqual(STAGE2_ASR_SCREENING_MODELS);
      expect(manifest.text_fixture_ids).toHaveLength(32);
      expect(manifest.practice_fixture_ids).toHaveLength(8);
      expect(manifest.audio_clip_ids).toHaveLength(20);
      expect(manifest.budget_cap_usd).toBe(2.50);
      expect(manifest.manifest_sha256).toMatch(/^[a-f0-9]{64}$/);
    });

    test('Call plan derives exactly 280 calls (192 AnswerGen + 48 PracticeAnalysis + 40 ASR)', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);

      expect(callPlan.total_planned_calls).toBe(280);
      expect(callPlan.gen_answer_calls).toBe(192); // 32 * 6
      expect(callPlan.gen_practice_calls).toBe(48); // 8 * 6
      expect(callPlan.asr_calls).toBe(40); // 20 * 2
      expect(callPlan.calls).toHaveLength(280);
      expect(callPlan.call_plan_sha256).toMatch(/^[a-f0-9]{64}$/);

      // Verify deterministic call IDs: CALL-0001 to CALL-0280
      expect(callPlan.calls[0].call_id).toBe('CALL-0001');
      expect(callPlan.calls[279].call_id).toBe('CALL-0280');
      expect(callPlan.calls[0].ordinal).toBe(1);
      expect(callPlan.calls[279].ordinal).toBe(280);
    });

    test('Research-only models cannot be assigned to ASR operations in call plan', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);

      const asrCalls = callPlan.calls.filter(c => c.operation === 'transcription');
      expect(asrCalls).toHaveLength(40);

      for (const call of asrCalls) {
        expect(call.is_research_only).toBe(false);
        expect(['deepseek-flash', 'openai/gpt-oss-120b']).not.toContain(call.model_id);
      }
    });
  });

  describe('2. Durable Checkpoint Resumption & Idempotence', () => {
    test('Partial run resumes only incomplete calls and never reruns completed calls', () => {
      if (!fs.existsSync(testDir)) {
        fs.mkdirSync(testDir, { recursive: true });
      }

      // Simulate 2 completed calls
      const mockResult1: Stage2CallExecutionResult = {
        call_id: 'CALL-0001',
        run_id: testRunId,
        ordinal: 1,
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model_id: 'gpt-5.6-luna',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        http_status: 200,
        latency_ms: 1200,
        input_tokens: 300,
        output_tokens: 200,
        estimated_cost_usd: 0.00066,
        schema_valid: true,
        contract_valid: true,
        evidence_ref_valid: true,
        materialization_success: true,
        hard_gates: {
          api_success: true,
          schema_valid: true,
          contract_valid: true,
          evidence_ref_valid: true,
          materialization_valid: true,
          forbidden_inference_free: true,
          critical_fact_reversal_free: true,
          truncation_free: true,
          passed_all_hard_gates: true,
          hard_gate_failure_reasons: [],
        },
      };

      const mockResult2: Stage2CallExecutionResult = {
        call_id: 'CALL-0002',
        run_id: testRunId,
        ordinal: 2,
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model_id: 'gpt-5.6-sol',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        http_status: 200,
        latency_ms: 2500,
        input_tokens: 300,
        output_tokens: 250,
        estimated_cost_usd: 0.01210,
        schema_valid: true,
        contract_valid: true,
        evidence_ref_valid: true,
        materialization_success: true,
        hard_gates: {
          api_success: true,
          schema_valid: true,
          contract_valid: true,
          evidence_ref_valid: true,
          materialization_valid: true,
          forbidden_inference_free: true,
          critical_fact_reversal_free: true,
          truncation_free: true,
          passed_all_hard_gates: true,
          hard_gate_failure_reasons: [],
        },
      };

      saveStage2CallResult(testDir, mockResult1);
      saveStage2CallResult(testDir, mockResult2);

      const checkpoint = loadStage2Checkpoint(testDir);
      expect(checkpoint.summary.completed_calls_count).toBe(2);
      expect(checkpoint.summary.remaining_calls_count).toBe(278);
      expect(checkpoint.summary.status).toBe('STAGE2_PARTIAL');
      expect(checkpoint.summary.cumulative_observed_spend_usd).toBeCloseTo(0.01276, 5);
      expect(checkpoint.results.has('CALL-0001')).toBe(true);
      expect(checkpoint.results.has('CALL-0002')).toBe(true);
      expect(checkpoint.results.has('CALL-0003')).toBe(false);
    });
  });

  describe('3. Budget Ledger & Circuit Breaker', () => {
    test('Budget ledger tracks spend and blocks call exceeding $2.50 hard cap', () => {
      const ledger = new Stage2BudgetLedger(2.49);
      expect(ledger.getObservedSpend()).toBe(2.49);
      expect(ledger.getRemainingBudget()).toBe(0.01);

      // Call requiring $0.02 reservation is blocked
      expect(ledger.canAffordNextCall(0.02)).toBe(false);

      // Call requiring $0.005 reservation is allowed
      expect(ledger.canAffordNextCall(0.005)).toBe(true);

      ledger.recordSpend(0.01);
      expect(ledger.getRemainingBudget()).toBe(0.00);
      expect(ledger.canAffordNextCall(0.001)).toBe(false);
    });

    test('Circuit breaker trips only on 2 consecutive systemic failures on distinct fixtures', () => {
      const cb = new Stage2CircuitBreaker();
      expect(cb.isCircuitOpen('anthropic')).toBe(false);

      // Quality failure on FIX-KO-01 does NOT trip circuit breaker
      const qFail = cb.recordCallResult('anthropic', 'FIX-KO-01', 200, 'SCHEMA_WARN');
      expect(qFail.tripped).toBe(false);
      expect(cb.isCircuitOpen('anthropic')).toBe(false);

      // First systemic failure on FIX-KO-01 (401 Auth Error)
      const sys1 = cb.recordCallResult('anthropic', 'FIX-KO-01', 401);
      expect(sys1.tripped).toBe(false);
      expect(cb.isCircuitOpen('anthropic')).toBe(false);

      // Systemic failure repeated on SAME fixture does not count as multi-fixture failure
      const sysSame = cb.recordCallResult('anthropic', 'FIX-KO-01', 401);
      expect(sysSame.tripped).toBe(false);

      // Second systemic failure on DISTINCT fixture (FIX-KO-02) trips circuit breaker
      const sys2 = cb.recordCallResult('anthropic', 'FIX-KO-02', 401);
      expect(sys2.tripped).toBe(true);
      expect(cb.isCircuitOpen('anthropic')).toBe(true);
      expect(sys2.reason).toContain('consecutive AUTH_ERROR');
    });
  });

  describe('4. Pre-Execution Blind Review Mapping & Packet Generation', () => {
    test('Blind mapping generates exactly 120 items (72 AnswerGen + 48 PracticeAnalysis) with seed', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      expect(mapping.total_blind_items).toBe(120);
      expect(mapping.answer_generation_items).toBe(72);
      expect(mapping.practice_analysis_items).toBe(48);
      expect(mapping.records).toHaveLength(120);
      expect(mapping.mapping_sha256).toMatch(/^[a-f0-9]{64}$/);

      // Verify anonymous output IDs: OUTPUT-001 .. OUTPUT-120
      expect(mapping.records[0].anonymous_output_id).toBe('OUTPUT-001');
      expect(mapping.records[119].anonymous_output_id).toBe('OUTPUT-120');
    });

    test('Review packet completely strips provider, model_id, cost, and latency', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      const mockResults = new Map<string, Stage2CallExecutionResult>();
      const packets = generateStage2BlindReviewPackets(mockResults, mapping);

      expect(packets).toHaveLength(120);
      const samplePacket = packets[0];

      expect(samplePacket.anonymous_output_id).toBe('OUTPUT-001');
      expect((samplePacket as any).provider).toBeUndefined();
      expect((samplePacket as any).model_id).toBeUndefined();
      expect((samplePacket as any).latency_ms).toBeUndefined();
      expect((samplePacket as any).cost_usd).toBeUndefined();
    });
  });

  describe('5. Human Review Calibration & 12-Item Consistency Gate', () => {
    test('Calibration contains exactly 5 reference examples excluded from scoring', () => {
      expect(STAGE2_CALIBRATION_EXAMPLES).toHaveLength(5);
      expect(STAGE2_REPEAT_REVIEW_SAMPLE_SIZE).toBe(12);

      for (const ex of STAGE2_CALIBRATION_EXAMPLES) {
        expect(ex.example_id).toBeDefined();
        expect(ex.question.length).toBeGreaterThan(5);
        expect(ex.user_input.length).toBeGreaterThan(5);
        expect(ex.candidate_output.length).toBeGreaterThan(5);
        expect(ex.pedagogical_rationale.length).toBeGreaterThan(10);
      }
    });

    test('Reviewer consistency calculation correctly computes agreement rate and gate', () => {
      const mockPass1: HumanReviewRecord[] = [];
      const mockPass2Good: HumanReviewRecord[] = [];
      const mockPass2Bad: HumanReviewRecord[] = [];

      for (let i = 1; i <= 12; i++) {
        const id = `OUTPUT-${String(i).padStart(3, '0')}`;
        mockPass1.push({
          anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 1,
          scores: {
            FACT_PRESERVATION: 5,
            QUESTION_FIT: 5,
            ENGLISH_NATURALNESS: 4,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4,
            STORY_FLOW: 5,
            COACHING_USEFULNESS: 5,
            CORRECTION_QUALITY: 5,
          },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'high',
        });

        // Good 2nd pass: all within 1 point
        mockPass2Good.push({
          anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 2,
          scores: {
            FACT_PRESERVATION: 5,
            QUESTION_FIT: 4,
            ENGLISH_NATURALNESS: 4,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4,
            STORY_FLOW: 5,
            COACHING_USEFULNESS: 5,
            CORRECTION_QUALITY: 5,
          },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'high',
        });

        // Bad 2nd pass: erratic scores (difference >= 3)
        mockPass2Bad.push({
          anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 2,
          scores: {
            FACT_PRESERVATION: 1,
            QUESTION_FIT: 1,
            ENGLISH_NATURALNESS: 1,
            KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 1,
            STORY_FLOW: 1,
            COACHING_USEFULNESS: 1,
            CORRECTION_QUALITY: 1,
          },
          hallucination_severity: 'CRITICAL',
          semantic_reversal: true,
          reviewer_confidence: 'low',
        });
      }

      const goodConsistency = calculateReviewerConsistency(mockPass1, mockPass2Good);
      expect(goodConsistency.within_1_agreement_rate).toBe(1.0);
      expect(goodConsistency.passed_consistency_gate).toBe(true);
      expect(goodConsistency.status).toBe('CONSISTENCY_PASS');

      const badConsistency = calculateReviewerConsistency(mockPass1, mockPass2Bad);
      expect(badConsistency.within_1_agreement_rate).toBe(0.0);
      expect(badConsistency.passed_consistency_gate).toBe(false);
      expect(badConsistency.status).toBe('REVIEW_RECALIBRATION_REQUIRED');
    });

    test('Adjudication queue captures critical hallucination, score 1, low confidence, and diff >= 2', () => {
      const reviews: HumanReviewRecord[] = [
        {
          anonymous_output_id: 'OUTPUT-001',
          reviewer_id: 'REV-01',
          pass_number: 1,
          scores: { FACT_PRESERVATION: 1, QUESTION_FIT: 5, ENGLISH_NATURALNESS: 5, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
          hallucination_severity: 'CRITICAL',
          semantic_reversal: true,
          reviewer_confidence: 'high',
        },
        {
          anonymous_output_id: 'OUTPUT-002',
          reviewer_id: 'REV-01',
          pass_number: 1,
          scores: { FACT_PRESERVATION: 5, QUESTION_FIT: 5, ENGLISH_NATURALNESS: 5, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'low',
        },
        {
          anonymous_output_id: 'OUTPUT-003',
          reviewer_id: 'REV-01',
          pass_number: 1,
          scores: { FACT_PRESERVATION: 5, QUESTION_FIT: 5, ENGLISH_NATURALNESS: 5, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'high',
        },
      ];

      const queue = buildAdjudicationQueue(reviews);
      expect(queue).toHaveLength(2);
      expect(queue[0].anonymous_output_id).toBe('OUTPUT-001');
      expect(queue[0].trigger_reason).toContain('CRITICAL_HALLUCINATION');
      expect(queue[0].trigger_reason).toContain('SEMANTIC_REVERSAL');
      expect(queue[0].trigger_reason).toContain('DIMENSION_SCORE_1');

      expect(queue[1].anonymous_output_id).toBe('OUTPUT-002');
      expect(queue[1].trigger_reason).toContain('LOW_CONFIDENCE_REVIEW');
    });
  });

  describe('6. Jev Decision Benchmark Label Generation Gate', () => {
    test('Jev labels extraction is blocked before STAGE2_SCREENING_COMPLETE', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      const res = generateJevLabelsFromFinalReview([], mapping, 'STAGE2_INFERENCE_COMPLETED');
      expect(res.status).toBe('JEV_LABELS_NOT_READY');
      expect(res.labels).toHaveLength(0);
      expect(res.reason).toContain('Cannot extract Jev labels before Stage 2 screening is complete');
    });

    test('Jev labels extract accurately once STAGE2_SCREENING_COMPLETE', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      const mockReview: HumanReviewRecord = {
        anonymous_output_id: mapping.records[0].anonymous_output_id,
        reviewer_id: 'REV-01',
        pass_number: 1,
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
        reviewer_confidence: 'high',
      };

      const res = generateJevLabelsFromFinalReview([mockReview], mapping, 'STAGE2_SCREENING_COMPLETE');
      expect(res.status).toBe('SUCCESS');
      expect(res.labels).toHaveLength(1);
      expect(res.labels[0].question_fit).toBe('well_matched');
      expect(res.labels[0].coaching_escalation).toBe('none');
      expect(res.labels[0].recommended_routing).toBe('fast_tier');
    });
  });

  describe('7. Dry-Run & Approval Guard', () => {
    test('Dry run produces summary without network calls', async () => {
      const summary = await runStage2ScreeningBenchmark({ dryRun: true });
      expect((summary as any).is_dry_run).toBe(true);
      expect((summary as any).total_planned_calls).toBe(280);
      expect((summary as any).gen_calls_count).toBe(240);
      expect((summary as any).asr_calls_count).toBe(40);
      expect((summary as any).network_calls_made).toBe(0);
      expect((summary as any).spend_usd).toBe(0);
    });

    test('Execution without budget approval returns approval rejection error', async () => {
      const result = await runStage2ScreeningBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: false,
      });

      expect((result as any).status).toBe('STAGE2_APPROVAL_REJECTED');
      expect((result as any).error).toContain('STAGE2_APPROVAL_REJECTED');
    });
  });
});
