/**
 * targetedRetestPrep.test.ts
 * Unit tests verifying Mistral pacing, Alibaba Singapore workspace endpoint resolution,
 * and guarded targeted 4-call retest matrix preparation (v1.0)
 * 
 * Strict constraints:
 * - ZERO live inference calls during tests ($0.00 cost)
 * - Automatic retries = 0
 * - Non-identifying benchmark text only
 */

import {
  TARGETED_RETEST_PLANNED_MATRIX,
  TargetedRetestPlannedCall,
  BENCHMARK_MODEL_REGISTRY_V1,
} from '../../src/ai/benchmark/modelRegistry.v1';
import {
  TARGETED_RETEST_CALL_COUNT,
  TARGETED_RETEST_BUDGET_CAP_USD,
  TARGETED_RETEST_HISTORIC_SPEND_USD,
  MISTRAL_PACING_DELAY_MS,
  getStage1TargetedRetestMatrixBreakdown,
  buildStage1TargetedRetestMatrix,
  resolveAlibabaEndpoint,
  buildQwenChatPayload,
  buildMistralChatPayload,
  runStage1TargetedRetestPreflightBenchmark,
  checkStage1RunnerPreflight,
} from '../../src/ai/benchmark/stage1Runner.v1';
import { validateTelemetryLog, TelemetryLog } from '../../src/ai/contracts/telemetry.v1';
import { BENCHMARK_FIXTURES } from './fixtures/benchmarkCorpus';
import { createStage1TestCorpus } from '../helpers/stage1Corpus';

jest.mock('../../src/ai/benchmark/benchmarkEnv', () => ({ loadBenchmarkEnv: jest.fn() }));

describe('JM-P1B-MISTRAL-QWEN-TARGETED-RETEST-PREP: Guardrails & Configuration', () => {
  const originalEnv = { ...process.env };
  let corpus: ReturnType<typeof createStage1TestCorpus>;
  beforeAll(() => { corpus = createStage1TestCorpus(); });
  afterAll(() => { corpus.dispose(); });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('1. Exact 4-Call Planned Matrix Specification', () => {
    test('Planned matrix has exactly 4 calls with expected ordering and fixtures', () => {
      expect(TARGETED_RETEST_CALL_COUNT).toBe(4);
      expect(TARGETED_RETEST_PLANNED_MATRIX).toHaveLength(4);

      // Call 1: Mistral Answer Gen (FIX-KO-01)
      expect(TARGETED_RETEST_PLANNED_MATRIX[0]).toEqual({
        call_index: 1,
        provider: 'mistral',
        model_id: 'mistral-small-2603',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        min_pacing_delay_ms: 1500,
        notes: expect.stringContaining('Mistral Small Answer Gen'),
      });

      // Call 2: Mistral Practice Analyze (FIX-KO-02)
      expect(TARGETED_RETEST_PLANNED_MATRIX[1]).toEqual({
        call_index: 2,
        provider: 'mistral',
        model_id: 'mistral-small-2603',
        operation: 'practice_analysis',
        fixture_id: 'FIX-KO-02',
        min_pacing_delay_ms: 1500,
        notes: expect.stringContaining('Mistral Small Practice Analyze'),
      });

      // Call 3: Alibaba Qwen Answer Gen (FIX-KO-01)
      expect(TARGETED_RETEST_PLANNED_MATRIX[2]).toEqual({
        call_index: 3,
        provider: 'alibaba',
        model_id: 'qwen3.7-plus',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        notes: expect.stringContaining('Qwen 3.7 Plus Answer Gen'),
      });

      // Call 4: Alibaba Qwen Practice Analyze (FIX-KO-02)
      expect(TARGETED_RETEST_PLANNED_MATRIX[3]).toEqual({
        call_index: 4,
        provider: 'alibaba',
        model_id: 'qwen3.7-plus',
        operation: 'practice_analysis',
        fixture_id: 'FIX-KO-02',
        notes: expect.stringContaining('Qwen 3.7 Plus Practice Analyze'),
      });
    });

    test('All targeted retest calls specify automatic_retries = 0 and is_stateless = true', () => {
      const calls = buildStage1TargetedRetestMatrix();
      expect(calls).toHaveLength(4);

      for (const call of calls) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
        expect(call.max_output_tokens).toBe(1200);
        expect(call.conservative_cost_reservation_usd).toBeGreaterThan(0);
      }
    });

    test('Matrix breakdown reports 0 ASR, 2 GEN-generate, 2 GEN-analyze, 0 retries', () => {
      const breakdown = getStage1TargetedRetestMatrixBreakdown();
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_generate.attempts).toBe(2);
      expect(breakdown.gen_analyze.attempts).toBe(2);
      expect(breakdown.total_external_attempts).toBe(4);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('Models in targeted retest are marked RESEARCH_ONLY in registry', () => {
      const mistralSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'mistral-small-2603');
      const qwenSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'qwen3.7-plus');

      expect(mistralSpec).toBeDefined();
      expect(mistralSpec?.product_eligibility).toBe('RESEARCH_ONLY');

      expect(qwenSpec).toBeDefined();
      expect(qwenSpec?.product_eligibility).toBe('RESEARCH_ONLY');
    });
  });

  describe('2. Mistral Pacing & Telemetry Verification', () => {
    test('Mistral pacing delay constant is >= 1500ms', () => {
      expect(MISTRAL_PACING_DELAY_MS).toBeGreaterThanOrEqual(1500);
    });

    test('Mistral payload sets reasoning_effort: none and valid schema format', () => {
      const fixKo01 = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const spec = buildStage1TargetedRetestMatrix()[0];
      const { payload, endpoint } = buildMistralChatPayload(spec, fixKo01);

      expect(endpoint).toBe('https://api.mistral.ai/v1/chat/completions');
      expect(payload.model).toBe('mistral-small-2603');
      expect(payload.reasoning_effort).toBe('none');
      expect(payload.response_format.type).toBe('json_schema');
      expect(payload.response_format.json_schema.name).toBe('answer_generation_v2');
      expect(payload.response_format.json_schema.strict).toBe(true);
    });

    test('TelemetryLog accepts provider_pacing_delay_ms without validation errors', () => {
      const sampleLog: TelemetryLog = {
        provider: 'mistral',
        model: 'mistral-small-2603',
        operation: 'answer_generation',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: 850,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
        actual_input_tokens: 280,
        actual_output_tokens: 320,
        actual_provider_cost: 0.0003,
        provider_pacing_delay_ms: 1500,
      };

      const val = validateTelemetryLog(sampleLog);
      expect(val.valid).toBe(true);
      expect(sampleLog.provider_pacing_delay_ms).toBe(1500);
    });
  });

  describe('3. Alibaba Singapore Workspace Endpoint Resolution', () => {
    test('When ALIBABA_WORKSPACE_ID is provided, resolves to Singapore workspace endpoint', () => {
      const endpoint = resolveAlibabaEndpoint('ws-just-speak-123');
      expect(endpoint.isWorkspaceSpecific).toBe(true);
      expect(endpoint.baseUrl).toBe('https://ws-just-speak-123.ap-southeast-1.maas.aliyuncs.com');
      expect(endpoint.chatEndpoint).toBe('https://ws-just-speak-123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(endpoint.modelsEndpoint).toBe('https://ws-just-speak-123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models');
      expect(endpoint.chatEndpoint).not.toContain('dashscope-intl.aliyuncs.com');
    });

    test('When ALIBABA_WORKSPACE_ID environment variable is set, resolves to Singapore workspace endpoint', () => {
      process.env.ALIBABA_WORKSPACE_ID = 'just-speak-prod-ws';
      const endpoint = resolveAlibabaEndpoint();
      expect(endpoint.isWorkspaceSpecific).toBe(true);
      expect(endpoint.chatEndpoint).toBe('https://just-speak-prod-ws.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
    });

    test('When no workspace ID is present, falls back to default international endpoint', () => {
      delete process.env.ALIBABA_WORKSPACE_ID;
      delete process.env.DASHSCOPE_WORKSPACE_ID;
      delete process.env.ALIBABA_BASE_URL;
      delete process.env.DASHSCOPE_BASE_URL;

      const endpoint = resolveAlibabaEndpoint(undefined);
      expect(endpoint.isWorkspaceSpecific).toBe(false);
      expect(endpoint.baseUrl).toBe('https://dashscope-intl.aliyuncs.com');
      expect(endpoint.chatEndpoint).toBe('https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions');
    });

    test('Qwen chat payload sets enable_thinking: false and uses workspace endpoint when configured', () => {
      process.env.ALIBABA_WORKSPACE_ID = 'just-speak-ws';
      const fixKo01 = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const spec = buildStage1TargetedRetestMatrix()[2];
      const { payload, endpoint } = buildQwenChatPayload(spec, fixKo01, 'just-speak-ws');

      expect(endpoint).toBe('https://just-speak-ws.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(payload.model).toBe('qwen3.7-plus');
      expect(payload.enable_thinking).toBe(false);
      expect(payload.response_format.type).toBe('json_schema');
      expect(payload.response_format.json_schema.name).toBe('answer_generation_v2');
      expect(payload.response_format.json_schema.strict).toBe(true);
    });
  });

  describe('4. Preflight & Budget Safeguards', () => {
    test('Preflight succeeds in dry-run mode and returns TARGETED_RETEST_DRY_RUN_READY', async () => {
      const summary = await runStage1TargetedRetestPreflightBenchmark({
        audioDir: corpus.audioDir,
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(summary.is_targeted_retest).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('TARGETED_RETEST_DRY_RUN_READY');
      expect(summary.total_planned_calls).toBe(4);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.canary_subcap_usd).toBe(TARGETED_RETEST_BUDGET_CAP_USD);
      expect(summary.stage1_total_cap_usd).toBe(2.00);
      expect(summary.historic_stage1_spend_usd).toBe(TARGETED_RETEST_HISTORIC_SPEND_USD);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.calls).toHaveLength(0);
    });

    test('Preflight blocks execution when user budget is not approved', async () => {
      const summary = await runStage1TargetedRetestPreflightBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.attempted_calls).toBe(0);
    });

    test('Preflight blocks execution when data handling is not approved', async () => {
      const summary = await runStage1TargetedRetestPreflightBenchmark({
        dryRun: false,
        userBudgetApproved: true,
        dataHandlingApproved: false,
      });

      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.preflight_status).toBe('BLOCKED_DATA_HANDLING_NOT_APPROVED');
      expect(summary.attempted_calls).toBe(0);
    });
  });
});
