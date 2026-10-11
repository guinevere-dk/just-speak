/**
 * qwenRetest.test.ts
 * 
 * Unit tests verifying Alibaba Qwen 2-call final targeted retest matrix,
 * immutable workspace ID resolution, thinking disabled, and preflight dry-run.
 * 
 * Strict constraints:
 * - ZERO live inference calls during tests ($0.00 cost)
 * - Automatic retries = 0
 * - Non-identifying benchmark text only
 */

import {
  QWEN_PLANNED_RETEST_MATRIX,
  QwenPlannedRetestCall,
  BENCHMARK_MODEL_REGISTRY_V1,
} from '../../src/ai/benchmark/modelRegistry.v1';
import {
  QWEN_RETEST_CALL_COUNT,
  QWEN_RETEST_BUDGET_CAP_USD,
  QWEN_RETEST_HISTORIC_SPEND_USD,
  getStage1QwenRetestMatrixBreakdown,
  buildStage1QwenRetestMatrix,
  resolveAlibabaEndpoint,
  buildQwenChatPayload,
  runStage1QwenRetestPreflightBenchmark,
} from '../../src/ai/benchmark/stage1Runner.v1';
import { BENCHMARK_FIXTURES } from './fixtures/benchmarkCorpus';
import { createStage1TestCorpus } from '../helpers/stage1Corpus';

jest.mock('../../src/ai/benchmark/benchmarkEnv', () => ({ loadBenchmarkEnv: jest.fn() }));

describe('JM-P1B-QWEN-FINAL-RETEST: Guardrails & Matrix Specification', () => {
  const originalEnv = { ...process.env };
  let corpus: ReturnType<typeof createStage1TestCorpus>;
  beforeAll(() => { corpus = createStage1TestCorpus(); });
  afterAll(() => { corpus.dispose(); });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('1. Exact 2-Call Planned Matrix Specification', () => {
    test('Planned matrix has exactly 2 calls for qwen3.7-plus (Generate FIX-KO-01, Analyze FIX-KO-02)', () => {
      expect(QWEN_RETEST_CALL_COUNT).toBe(2);
      expect(QWEN_PLANNED_RETEST_MATRIX).toHaveLength(2);

      // Call 1: Qwen Answer Gen (FIX-KO-01)
      expect(QWEN_PLANNED_RETEST_MATRIX[0]).toEqual({
        call_index: 1,
        provider: 'alibaba',
        model_id: 'qwen3.7-plus',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        notes: expect.stringContaining('Qwen 3.7 Plus Answer Gen'),
      });

      // Call 2: Qwen Practice Analyze (FIX-KO-02)
      expect(QWEN_PLANNED_RETEST_MATRIX[1]).toEqual({
        call_index: 2,
        provider: 'alibaba',
        model_id: 'qwen3.7-plus',
        operation: 'practice_analysis',
        fixture_id: 'FIX-KO-02',
        notes: expect.stringContaining('Qwen 3.7 Plus Practice Analyze'),
      });
    });

    test('All Qwen retest calls specify automatic_retries = 0 and is_stateless = true', () => {
      const calls = buildStage1QwenRetestMatrix();
      expect(calls).toHaveLength(2);

      for (const call of calls) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
        expect(call.max_output_tokens).toBe(1200);
        expect(call.conservative_cost_reservation_usd).toBeGreaterThan(0);
      }
    });

    test('Matrix breakdown reports 0 ASR, 1 GEN-generate, 1 GEN-analyze, 0 retries', () => {
      const breakdown = getStage1QwenRetestMatrixBreakdown();
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_generate.attempts).toBe(1);
      expect(breakdown.gen_analyze.attempts).toBe(1);
      expect(breakdown.total_external_attempts).toBe(2);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('qwen3.7-plus is marked RESEARCH_ONLY in registry', () => {
      const qwenSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'qwen3.7-plus');
      expect(qwenSpec).toBeDefined();
      expect(qwenSpec?.product_eligibility).toBe('RESEARCH_ONLY');
    });
  });

  describe('2. Alibaba Immutable Workspace & Payload Configuration', () => {
    test('When immutable ALIBABA_WORKSPACE_ID is provided, resolves to Singapore workspace endpoint', () => {
      const endpoint = resolveAlibabaEndpoint('llm-x8s9d7f6g5h4j3k2');
      expect(endpoint.isWorkspaceSpecific).toBe(true);
      expect(endpoint.baseUrl).toBe('https://llm-x8s9d7f6g5h4j3k2.ap-southeast-1.maas.aliyuncs.com');
      expect(endpoint.chatEndpoint).toBe('https://llm-x8s9d7f6g5h4j3k2.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(endpoint.modelsEndpoint).toBe('https://llm-x8s9d7f6g5h4j3k2.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models');
    });

    test('Qwen chat payload sets enable_thinking: false and uses strict json_schema', () => {
      const fixKo01 = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const spec = buildStage1QwenRetestMatrix()[0];
      const { payload, endpoint } = buildQwenChatPayload(spec, fixKo01, 'llm-x8s9d7f6g5h4j3k2');

      expect(endpoint).toBe('https://llm-x8s9d7f6g5h4j3k2.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(payload.model).toBe('qwen3.7-plus');
      expect(payload.enable_thinking).toBe(false);
      expect(payload.response_format.type).toBe('json_schema');
      expect(payload.response_format.json_schema.name).toBe('answer_generation_v2');
      expect(payload.response_format.json_schema.strict).toBe(true);
    });
  });

  describe('3. Preflight & Budget Safeguards', () => {
    test('Preflight succeeds in dry-run mode and returns QWEN_RETEST_DRY_RUN_READY', async () => {
      const summary = await runStage1QwenRetestPreflightBenchmark({
        audioDir: corpus.audioDir,
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(summary.is_qwen_retest).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('QWEN_RETEST_DRY_RUN_READY');
      expect(summary.total_planned_calls).toBe(2);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.canary_subcap_usd).toBe(QWEN_RETEST_BUDGET_CAP_USD);
      expect(summary.stage1_total_cap_usd).toBe(2.00);
      expect(summary.historic_stage1_spend_usd).toBe(QWEN_RETEST_HISTORIC_SPEND_USD);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.calls).toHaveLength(0);
    });

    test('Preflight blocks execution when user budget is not approved', async () => {
      const summary = await runStage1QwenRetestPreflightBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.attempted_calls).toBe(0);
    });
  });
});
