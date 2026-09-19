/**
 * stage2Design.test.ts
 * 
 * Unit tests verifying P1B Stage 1 Closeout and Stage 2 Screening Design.
 * 
 * Verification checklist:
 * 1. Stage 2 GEN models are exactly 6
 * 2. 4 production/quality + 2 research-only
 * 3. Mistral and Qwen are excluded from screening but preserved as reserve
 * 4. Groq 20B is not in screening (reserved)
 * 5. DeepSeek V4 Pro is not in screening (reserved)
 * 6. GEN Stage 2 calls == 240
 * 7. ASR Stage 2 calls == 40
 * 8. Total external calls == 280
 * 9. Research-only models cannot receive audio, PII, or production traffic
 * 10. Current AnswerGeneration V2 (Evidence Reference) required
 * 11. Stage 1 remaining-48 metric deprecated
 * 12. Stage 2 approval defaults to false
 * 13. Jev cannot auto-run before Stage 2 labels
 * 
 * Zero external inference calls ($0.00 cost).
 */

import {
  STAGE1_CLOSEOUT_STATUS,
  STAGE1_CLOSEOUT_AUDIT,
  STAGE1_OBSOLETE_REMAINING_48_CALLS_STATUS,
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_PRODUCTION_QUALITY_GEN_MODELS,
  STAGE2_RESEARCH_ONLY_GEN_MODELS,
  STAGE2_ASR_SCREENING_MODELS,
  STAGE2_RESERVE_MODELS,
  STAGE2_GEN_ANSWER_CALLS,
  STAGE2_GEN_PRACTICE_CALLS,
  STAGE2_GEN_TOTAL_CALLS,
  STAGE2_ASR_TOTAL_CALLS,
  STAGE2_TOTAL_EXTERNAL_CALLS,
  getStage2MatrixBreakdown,
  calculateStage2GenExpectedCostUsd,
  calculateStage2AsrExpectedCostUsd,
  calculateStage2TotalExpectedCostUsd,
  getStage2CostEnvelopeEstimate,
  PROPOSED_STAGE2_BUDGET_CAP_USD,
  STAGE2_DEFAULT_APPROVAL_GATE,
  validateStage2DataBoundary,
  canRunJevBenchmark,
} from '../../src/ai/benchmark/stage2Design.v1';
import {
  STAGE1_REMAINING_CALLS_METRIC_STATUS,
} from '../../src/ai/benchmark/stage1Runner.v1';
import {
  buildCanonicalModelEvidenceLedger,
} from '../../src/ai/benchmark/modelEvidenceLedger.v1';

describe('JM-P1B-STAGE1-CLOSEOUT-STAGE2-DESIGN: Validation & Guardrails', () => {
  describe('1. Stage 1 Closeout & Obsolete Remaining 48 Metric', () => {
    test('Stage 1 closeout status is PASS_WITH_EVOLVED_PROTOCOL', () => {
      expect(STAGE1_CLOSEOUT_STATUS).toBe('PASS_WITH_EVOLVED_PROTOCOL');
      expect(STAGE1_CLOSEOUT_AUDIT.verdict).toBe('PASS_WITH_EVOLVED_PROTOCOL');
      expect(STAGE1_CLOSEOUT_AUDIT.cumulative_observed_spend_usd).toBe(0.12704);
      expect(STAGE1_CLOSEOUT_AUDIT.approved_cap_usd).toBe(2.00);
      expect(STAGE1_CLOSEOUT_AUDIT.remaining_unused_budget_usd).toBe(1.87296);
      expect(STAGE1_CLOSEOUT_AUDIT.auto_rollover_to_stage2_allowed).toBe(false);
      expect(STAGE1_CLOSEOUT_AUDIT.full_benchmark_completed).toBe(false);
      expect(STAGE1_CLOSEOUT_AUDIT.stage2_started).toBe(false);
    });

    test('Old remaining 48 calls metric is marked as deprecated obsolete topology', () => {
      expect(STAGE1_OBSOLETE_REMAINING_48_CALLS_STATUS).toBe('DEPRECATED_OBSOLETE_TOPOLOGY');
      expect(STAGE1_REMAINING_CALLS_METRIC_STATUS).toBe('DEPRECATED_OBSOLETE_TOPOLOGY');
      expect(STAGE1_CLOSEOUT_AUDIT.reason_remaining_48_retired).toContain('obsolete topology');
    });

    test('Canonical ledger confirms all 6 screening models have PASS on both operations', () => {
      const ledger = buildCanonicalModelEvidenceLedger();
      expect(ledger.cumulative_observed_spend_usd).toBe(0.12704);

      for (const modelId of STAGE2_GEN_SCREENING_MODELS) {
        const summary = ledger.candidate_summary_v2[modelId];
        expect(summary).toBeDefined();
        expect(summary.contract_v2_answer_generation.tested).toBe(true);
        expect(summary.contract_v2_answer_generation.last_status).toBe('PASS');
        expect(summary.practice_analysis.tested).toBe(true);
        expect(summary.practice_analysis.last_status).toBe('PASS');
      }
    });
  });

  describe('2. Stage 2 GEN Models Shortlist & Reserve Allocation', () => {
    test('Stage 2 GEN screening models are exactly 6', () => {
      expect(STAGE2_GEN_SCREENING_MODELS).toHaveLength(6);
    });

    test('Stage 2 GEN models split into 4 production/quality + 2 research-only', () => {
      expect(STAGE2_PRODUCTION_QUALITY_GEN_MODELS).toHaveLength(4);
      expect(STAGE2_PRODUCTION_QUALITY_GEN_MODELS).toContain('gpt-5.6-luna');
      expect(STAGE2_PRODUCTION_QUALITY_GEN_MODELS).toContain('gpt-5.6-sol');
      expect(STAGE2_PRODUCTION_QUALITY_GEN_MODELS).toContain('claude-haiku-4-5-20251001');
      expect(STAGE2_PRODUCTION_QUALITY_GEN_MODELS).toContain('claude-sonnet-5');

      expect(STAGE2_RESEARCH_ONLY_GEN_MODELS).toHaveLength(2);
      expect(STAGE2_RESEARCH_ONLY_GEN_MODELS).toContain('deepseek-flash');
      expect(STAGE2_RESEARCH_ONLY_GEN_MODELS).toContain('openai/gpt-oss-120b');
    });

    test('Mistral and Qwen are excluded from screening but preserved as reserve with clear reasons', () => {
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('mistral-small-2603');
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('qwen3.7-plus');

      const mistralReserve = STAGE2_RESERVE_MODELS['mistral-small-2603'];
      expect(mistralReserve).toBeDefined();
      expect(mistralReserve.reason_code).toBe('RESERVE_PROVIDER_LIMIT');
      expect(mistralReserve.permanently_rejected).toBe(false);
      expect(mistralReserve.is_bad_model).toBe(false);

      const qwenReserve = STAGE2_RESERVE_MODELS['qwen3.7-plus'];
      expect(qwenReserve).toBeDefined();
      expect(qwenReserve.reason_code).toBe('RESERVE_ENTITLEMENT_UNAVAILABLE');
      expect(qwenReserve.permanently_rejected).toBe(false);
      expect(qwenReserve.is_bad_model).toBe(false);
    });

    test('Groq 20B is not in screening (reserved as contract unstable)', () => {
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('openai/gpt-oss-20b');

      const groq20bReserve = STAGE2_RESERVE_MODELS['openai/gpt-oss-20b'];
      expect(groq20bReserve).toBeDefined();
      expect(groq20bReserve.reason_code).toBe('RESERVE_CONTRACT_UNSTABLE');
      expect(groq20bReserve.permanently_rejected).toBe(false);
    });

    test('DeepSeek V4 Pro is not in screening (reserved as redundant provider tier)', () => {
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('deepseek-v4-pro');

      const v4ProReserve = STAGE2_RESERVE_MODELS['deepseek-v4-pro'];
      expect(v4ProReserve).toBeDefined();
      expect(v4ProReserve.reason_code).toBe('RESERVE_REDUNDANT_PROVIDER_TIER');
      expect(v4ProReserve.permanently_rejected).toBe(false);
    });
  });

  describe('3. Stage 2 Call Matrix & Code-Derived Totals', () => {
    test('GEN Answer Generation calls == 192 (32 fixtures * 6 models)', () => {
      expect(STAGE2_GEN_ANSWER_CALLS).toBe(192);
    });

    test('GEN Practice Analysis calls == 48 (8 fixtures * 6 models)', () => {
      expect(STAGE2_GEN_PRACTICE_CALLS).toBe(48);
    });

    test('GEN Stage 2 calls == 240', () => {
      expect(STAGE2_GEN_TOTAL_CALLS).toBe(240);
    });

    test('ASR Stage 2 calls == 40 (20 clips * 2 models)', () => {
      expect(STAGE2_ASR_TOTAL_CALLS).toBe(40);
      expect(STAGE2_ASR_SCREENING_MODELS).toHaveLength(2);
      expect(STAGE2_ASR_SCREENING_MODELS).toContain('gpt-4o-mini-transcribe');
      expect(STAGE2_ASR_SCREENING_MODELS).toContain('gpt-transcribe');
    });

    test('Total Stage 2 external calls == 280 (derived by code)', () => {
      expect(STAGE2_TOTAL_EXTERNAL_CALLS).toBe(280);
      const breakdown = getStage2MatrixBreakdown();
      expect(breakdown.total_external_calls).toBe(280);
      expect(breakdown.gen_total_calls).toBe(240);
      expect(breakdown.asr_cloud_calls).toBe(40);
      expect(breakdown.automatic_retries).toBe(0);
      expect(breakdown.dual_style_in_stage2).toBe(false);
    });
  });

  describe('4. Research-Only Data Boundaries', () => {
    test('Research-only models cannot receive audio data', () => {
      const flashAudio = validateStage2DataBoundary('deepseek-flash', 'audio');
      expect(flashAudio.allowed).toBe(false);
      expect(flashAudio.reason).toContain('prohibited from receiving audio');

      const groqAudio = validateStage2DataBoundary('openai/gpt-oss-120b', 'audio');
      expect(groqAudio.allowed).toBe(false);
      expect(groqAudio.reason).toContain('prohibited from receiving audio');
    });

    test('Research-only models cannot receive PII or production traffic', () => {
      const flashPii = validateStage2DataBoundary('deepseek-flash', 'text', true);
      expect(flashPii.allowed).toBe(false);
      expect(flashPii.reason).toContain('cannot receive PII or real production traffic');

      const groqPii = validateStage2DataBoundary('openai/gpt-oss-120b', 'text', true);
      expect(groqPii.allowed).toBe(false);
      expect(groqPii.reason).toContain('cannot receive PII or real production traffic');
    });

    test('Research-only models can receive non-identifying benchmark text', () => {
      const flashText = validateStage2DataBoundary('deepseek-flash', 'text', false);
      expect(flashText.allowed).toBe(true);

      const groqText = validateStage2DataBoundary('openai/gpt-oss-120b', 'text', false);
      expect(groqText.allowed).toBe(true);
    });
  });

  describe('5. Cost Estimation & Budget Proposal', () => {
    test('Expected cost is derived from observed canary baseline telemetry', () => {
      const genCost = calculateStage2GenExpectedCostUsd();
      expect(genCost).toBeGreaterThan(1.00);
      expect(genCost).toBeLessThan(1.50);

      const asrCost = calculateStage2AsrExpectedCostUsd();
      expect(asrCost).toBe(0.033);

      const totalExpected = calculateStage2TotalExpectedCostUsd();
      expect(totalExpected).toBe(Number((genCost + asrCost).toFixed(5)));
      expect(totalExpected).toBeCloseTo(1.21, 1);
    });

    test('Conservative envelope incorporates token variance safety buffer', () => {
      const envelope = getStage2CostEnvelopeEstimate();
      expect(envelope.conservative_total_envelope_usd).toBeGreaterThan(envelope.expected_total_cost_usd);
      expect(envelope.conservative_total_envelope_usd).toBeLessThan(PROPOSED_STAGE2_BUDGET_CAP_USD);
      expect(PROPOSED_STAGE2_BUDGET_CAP_USD).toBe(2.50);
    });

    test('Stage 2 approval gate defaults to false and does not inherit Stage 1 approval', () => {
      expect(STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.stage2_status).toBe('NOT_STARTED');
      expect(STAGE2_DEFAULT_APPROVAL_GATE.stage1_rollover_inherited).toBe(false);
    });
  });

  describe('6. Jev Decision Model Benchmark Timing', () => {
    test('Jev decision benchmark cannot auto-run before Stage 2 generates labels', () => {
      const checkBefore = canRunJevBenchmark(false);
      expect(checkBefore.canRun).toBe(false);
      expect(checkBefore.reason.toLowerCase()).toContain('cannot run prior to stage 2 completion');

      const checkAfter = canRunJevBenchmark(true);
      expect(checkAfter.canRun).toBe(true);
    });
  });
});
