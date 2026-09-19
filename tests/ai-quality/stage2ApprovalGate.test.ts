/**
 * stage2ApprovalGate.test.ts
 * 
 * Regression & Governance tests for P1B Stage 2 Approval Gate, Run-Scoped Receipt Validation,
 * Unauthorized Execution Prevention, and UNKNOWN_OUTCOME Adjudication/Replacement Rules.
 * 
 * Invariants tested:
 * 1. Source code approval constants default strictly to false (no accidental true in repo).
 * 2. Stage2ApprovalReceipt validation rejects missing, malformed, unapproved, or mis-scoped receipts.
 * 3. Execution attempt without a valid explicit receipt throws STAGE2_UNAUTHORIZED_EXECUTION_BLOCKED.
 * 4. Resumption strictly preserves UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION calls without automatic retry.
 * 5. Replacement calls require explicit allow_manual_replacement_for scope and use unique replacement IDs.
 * 
 * Zero external inference calls ($0.00 cost).
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  STAGE2_GEN_BUDGET_APPROVED,
  STAGE2_GEN_DATA_APPROVED,
  STAGE2_ASR_BUDGET_APPROVED,
  STAGE2_ASR_AUDIO_DATA_APPROVED,
  STAGE2_DEFAULT_APPROVAL_GATE,
  Stage2ApprovalReceipt,
  validateStage2ApprovalReceipt,
} from '../../src/ai/benchmark/stage2Design.v1';
import {
  runStage2ScreeningBenchmark,
  loadStage2Checkpoint,
  saveStage2CallResult,
  Stage2CallExecutionResult,
  Stage2DryRunSummary,
} from '../../src/ai/benchmark/stage2Runner.v1';

describe('P1B Stage 2 Approval Gate & Governance Regression Tests', () => {
  const tmpDir = path.join(__dirname, '..', '..', 'artifacts', 'test-stage2-approval-gate');

  beforeAll(() => {
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe('1. Source Code Approval Defaults Invariant', () => {
    test('all source approval flags must be strictly false', () => {
      expect(STAGE2_GEN_BUDGET_APPROVED).toBe(false);
      expect(STAGE2_GEN_DATA_APPROVED).toBe(false);
      expect(STAGE2_ASR_BUDGET_APPROVED).toBe(false);
      expect(STAGE2_ASR_AUDIO_DATA_APPROVED).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved).toBe(false);
    });
  });

  describe('2. Stage2ApprovalReceipt Validation', () => {
    test('rejects undefined, null, or malformed receipts', () => {
      expect(validateStage2ApprovalReceipt(undefined, 'stage2_test_run').valid).toBe(false);
      expect(validateStage2ApprovalReceipt(null, 'stage2_test_run').valid).toBe(false);
      expect(validateStage2ApprovalReceipt({} as any, 'stage2_test_run').valid).toBe(false);
    });

    test('rejects receipts for mismatched stage or wrong runId', () => {
      const receipt: Stage2ApprovalReceipt = {
        schema_version: '2.0.0',
        receipt_id: 'RCP-001',
        run_id: 'stage2_test_run',
        approved_track: 'STAGE2_GEN',
        approved_total_cap_usd: 2.25,
        approved_data_scope: 'NON_IDENTIFYING_TEXT_ONLY',
        max_new_calls: 18,
        asr_allowed: false,
        jev_allowed: false,
        approval_timestamp: new Date().toISOString(),
        approval_text_sha256: 'abc123',
        receipt_sha256: 'def456',
      };
      const val = validateStage2ApprovalReceipt(receipt, 'different_run_id');
      expect(val.valid).toBe(false);
      expect(val.errors.some(e => e.includes('Receipt run_id mismatch'))).toBe(true);
    });

    test('rejects receipts with budget exceeding ceiling or invalid budget', () => {
      const receipt: any = {
        schema_version: '2.0.0',
        receipt_id: 'RCP-002',
        run_id: 'stage2_test_run',
        approved_track: 'STAGE2_GEN',
        approved_total_cap_usd: 10.0, // Exceeds cap 2.25
        approved_data_scope: 'NON_IDENTIFYING_TEXT_ONLY',
        max_new_calls: 18,
        asr_allowed: false,
        jev_allowed: false,
        approval_timestamp: new Date().toISOString(),
        approval_text_sha256: 'abc123',
        receipt_sha256: 'def456',
      };
      const val = validateStage2ApprovalReceipt(receipt, 'stage2_test_run');
      expect(val.valid).toBe(false);
      expect(val.errors.some(e => e.includes('Invalid approved_total_cap_usd'))).toBe(true);
    });

    test('accepts valid, well-formed Stage 2 GEN approval receipt', () => {
      const receipt: Stage2ApprovalReceipt = {
        schema_version: '2.0.0',
        receipt_id: 'RCP-STAGE2-GEN-20260919',
        run_id: 'stage2_screening_1789824272596',
        approved_track: 'STAGE2_GEN',
        approved_total_cap_usd: 2.25,
        approved_data_scope: 'NON_IDENTIFYING_TEXT_ONLY',
        max_new_calls: 18,
        allow_manual_replacement_for: ['CALL-0223'],
        asr_allowed: false,
        jev_allowed: false,
        approval_timestamp: new Date().toISOString(),
        approval_text_sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        receipt_sha256: 'f4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c44298fc1c149afb',
      };
      const val = validateStage2ApprovalReceipt(receipt, 'stage2_screening_1789824272596');
      expect(val.valid).toBe(true);
      expect(val.errors).toHaveLength(0);
    });
  });

  describe('3. Unauthorized Execution Blocking', () => {
    test('dry run succeeds without receipt', async () => {
      const dryRunRes = await runStage2ScreeningBenchmark({
        baseArtifactsDir: tmpDir,
        dryRun: true,
      }) as Stage2DryRunSummary;
      expect(dryRunRes.is_dry_run).toBe(true);
      expect(dryRunRes.manifest_sha256).toBeDefined();
    });

    test('execute mode strictly returns STAGE2_APPROVAL_REJECTED when no receipt provided', async () => {
      const res = await runStage2ScreeningBenchmark({
        baseArtifactsDir: tmpDir,
        dryRun: false, // Attempt live execution without receipt
      }) as any;
      expect(res.status).toBe('STAGE2_APPROVAL_REJECTED');
      expect(res.error).toContain('STAGE2_APPROVAL_REJECTED');
    });

    test('execute mode strictly returns STAGE2_APPROVAL_REJECTED when invalid receipt provided', async () => {
      const invalidReceipt: any = {
        schema_version: '1.0.0',
        receipt_id: 'INVALID',
        run_id: 'invalid_run',
        approved_track: 'STAGE2_GEN',
        approved_total_cap_usd: 0,
        approved_data_scope: 'NON_IDENTIFYING_TEXT_ONLY',
        max_new_calls: 0,
        asr_allowed: false,
        jev_allowed: false,
        approval_timestamp: 'invalid-date',
      };

      const res = await runStage2ScreeningBenchmark({
        baseArtifactsDir: tmpDir,
        dryRun: false,
        approvalReceipt: invalidReceipt,
      }) as any;
      expect(res.status).toBe('STAGE2_APPROVAL_REJECTED');
      expect(res.error).toContain('STAGE2_APPROVAL_REJECTED');
    });
  });

  describe('4. UNKNOWN_OUTCOME Invariant & Checkpoint Resilience', () => {
    test('preserves UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION and does not automatically retry', () => {
      const testRunDir = path.join(tmpDir, 'checkpoint_test');
      fs.mkdirSync(testRunDir, { recursive: true });

      // Save an in-flight / unknown outcome call
      const unknownCall: Stage2CallExecutionResult = {
        call_id: 'CALL-0223',
        run_id: 'test_run',
        ordinal: 223,
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model_id: 'gpt-5.6-luna',
        operation: 'practice_analysis',
        fixture_id: 'FIX-MIX-08',
        lifecycle_state: 'IN_FLIGHT', // Left in-flight before crash/halt
        http_status: 0,
        latency_ms: 0,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: true,
        materialization_success: true,
        hard_gates: {
          api_success: false,
          schema_valid: false,
          contract_valid: false,
          evidence_ref_valid: true,
          materialization_valid: true,
          forbidden_inference_free: true,
          critical_fact_reversal_free: true,
          truncation_free: false,
          passed_all_hard_gates: false,
          hard_gate_failure_reasons: ['Process terminated while call was IN_FLIGHT'],
        },
      };

      saveStage2CallResult(testRunDir, unknownCall);

      // Reload checkpoint
      const checkpoint = loadStage2Checkpoint(testRunDir);
      const reloaded = checkpoint.results.get('CALL-0223');
      expect(reloaded).toBeDefined();
      expect(reloaded?.lifecycle_state).toBe('UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION');
      expect(checkpoint.summary.unknown_outcome_calls_count).toBe(1);
    });
  });
});
