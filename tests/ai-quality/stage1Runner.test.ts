/**
 * stage1Runner.test.ts
 * P1B Stage 1 Guarded Runner 단위 및 안전 제약 테스트 (v1.0)
 */

import {
  buildStage1CallMatrix,
  calculateConservativeCallReservation,
  checkStage1RunnerPreflight,
  runStage1Benchmark,
  Stage1CallSpec,
  verifyNoGoldLeakageInCall,
} from '../../src/ai/benchmark/stage1Runner.v1';
import { STAGE_1_AUDIO_FIXTURE_IDS } from './audio/audioManifest.v1';

describe('JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite', () => {
  // =========================================================================
  // 1. Call Matrix Structure & Sequencing
  // =========================================================================
  describe('Call Matrix Structure & Sequencing (58 calls)', () => {
    const matrix = buildStage1CallMatrix();

    test('Matrix generates strictly 58 call specifications', () => {
      expect(matrix.length).toBe(58);
    });

    test('All calls enforce automatic_retries = 0 and is_stateless = true', () => {
      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
      }
    });

    test('Call indices are sequential from 1 to 58', () => {
      for (let i = 0; i < matrix.length; i++) {
        expect(matrix[i].call_index).toBe(i + 1);
      }
    });

    test('Group breakdown matches exact plan: 10 ASR + 2 Canary + 22 Cheap + 12 Sonnet + 12 Sol', () => {
      const asrLow = matrix.filter(c => c.call_group === 'ASR_LOW_COST');
      const asrPrimary = matrix.filter(c => c.call_group === 'ASR_PRIMARY');
      const canary = matrix.filter(c => c.call_group === 'GEN_CANARY');
      const cheap = matrix.filter(c => c.call_group === 'GEN_CHEAP');
      const sonnet = matrix.filter(c => c.call_group === 'GEN_SONNET');
      const sol = matrix.filter(c => c.call_group === 'GEN_SOL');

      expect(asrLow.length).toBe(5);
      expect(asrPrimary.length).toBe(5);
      expect(canary.length).toBe(2);
      expect(cheap.length).toBe(22); // 11 luna + 11 haiku
      expect(sonnet.length).toBe(12);
      expect(sol.length).toBe(12);

      expect(asrLow.length + asrPrimary.length + canary.length + cheap.length + sonnet.length + sol.length).toBe(58);
    });

    test('Sequential ordering puts low-cost ASR first, primary ASR second, canaries third, and Sol last', () => {
      // 1..5: gpt-4o-mini-transcribe
      for (let i = 0; i < 5; i++) {
        expect(matrix[i].model_id).toBe('gpt-4o-mini-transcribe');
      }

      // 6..10: gpt-transcribe
      for (let i = 5; i < 10; i++) {
        expect(matrix[i].model_id).toBe('gpt-transcribe');
      }

      // 11..12: Canary Luna & Canary Haiku
      expect(matrix[10].model_id).toBe('gpt-5.6-luna');
      expect(matrix[11].model_id).toBe('claude-haiku-4-5-20251001');

      // 46..57: Sol is strictly at the end
      for (let i = 46; i < 58; i++) {
        expect(matrix[i].model_id).toBe('gpt-5.6-sol');
      }
    });

    test('Output ceilings strictly respect 1,200 for answer generation and 1,000 for analysis', () => {
      for (const call of matrix) {
        if (call.operation === 'answer_generation') {
          expect(call.max_output_tokens).toBe(1200);
        } else if (call.operation === 'practice_analysis') {
          expect(call.max_output_tokens).toBe(1000);
        } else if (call.operation === 'transcription') {
          expect(call.max_output_tokens).toBe(0);
        }
      }
    });
  });

  // =========================================================================
  // 2. Preflight Approval Gates
  // =========================================================================
  describe('Preflight Approval Gates', () => {
    test('Halt with BLOCKED_BUDGET_NOT_APPROVED if userBudgetApproved is false', () => {
      const result = checkStage1RunnerPreflight({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(result.preflight.can_proceed).toBe(false);
      expect(result.preflight.status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
    });

    test('Halt with BLOCKED_DATA_HANDLING_NOT_APPROVED if dataHandlingApproved is false', () => {
      const result = checkStage1RunnerPreflight({
        dryRun: false,
        userBudgetApproved: true,
        dataHandlingApproved: false,
      });

      expect(result.preflight.can_proceed).toBe(false);
      expect(result.preflight.status).toBe('BLOCKED_DATA_HANDLING_NOT_APPROVED');
    });

    test('Halt with BLOCKED_AUDIO_NOT_ACCESSIBLE if audio files do not exist in execution mode', () => {
      const result = checkStage1RunnerPreflight({
        dryRun: false,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        audioDir: 'c:/non_existent_dir_12345',
      });

      expect(result.preflight.can_proceed).toBe(false);
      expect(result.preflight.status).toBe('BLOCKED_AUDIO_NOT_ACCESSIBLE');
    });
  });

  // =========================================================================
  // 3. Gold Leakage Prevention Guard
  // =========================================================================
  describe('Gold Leakage Prevention Guard', () => {
    const mockAsrCall: Stage1CallSpec = {
      call_index: 1,
      call_group: 'ASR_LOW_COST',
      operation: 'transcription',
      provider: 'openai',
      model_id: 'gpt-4o-mini-transcribe',
      fixture_id: 'AUD-KO-01',
      conservative_cost_reservation_usd: 0.001,
      max_output_tokens: 0,
      is_stateless: true,
      automatic_retries: 0,
    };

    const mockGenCall: Stage1CallSpec = {
      call_index: 11,
      call_group: 'GEN_CANARY',
      operation: 'answer_generation',
      provider: 'openai',
      model_id: 'gpt-5.6-luna',
      fixture_id: 'FIXTURE-INITIAL-01',
      conservative_cost_reservation_usd: 0.01,
      max_output_tokens: 1200,
      is_stateless: true,
      automatic_retries: 0,
    };

    test('Detects leakage if expected_gold_transcript is included in ASR payload', () => {
      const leakyPayload = {
        model: 'whisper-1',
        expected_gold_transcript: '작년에 여름 휴가로 제주도에...',
      };

      const check = verifyNoGoldLeakageInCall(mockAsrCall, leakyPayload);
      expect(check.hasLeakage).toBe(true);
      expect(check.leakageReason).toContain('prompt or gold hints');
    });

    test('Detects leakage if forbidden_transcriptions or rubric_weights are included in GEN payload', () => {
      const leakyPayload = {
        model: 'gpt-5.6-luna',
        prompt: 'User story',
        forbidden_transcriptions: ['failed token'],
      };

      const check = verifyNoGoldLeakageInCall(mockGenCall, leakyPayload);
      expect(check.hasLeakage).toBe(true);
      expect(check.leakageReason).toContain('Evaluation rubrics or forbidden labels');
    });

    test('Clean payload passes without leakage detected', () => {
      const cleanPayload = {
        model: 'gpt-5.6-luna',
        messages: [{ role: 'user', content: 'Story text' }],
      };

      const check = verifyNoGoldLeakageInCall(mockGenCall, cleanPayload);
      expect(check.hasLeakage).toBe(false);
    });
  });

  // =========================================================================
  // 4. Dry-Run Execution Mode
  // =========================================================================
  describe('Dry-Run Execution Mode (Zero External Calls, $0 Spend)', () => {
    test('runStage1Benchmark in dry-run mode completes with 0 attempted calls and estimated spend <= $2.00', async () => {
      const summary = await runStage1Benchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
      });

      expect(summary.is_dry_run).toBe(true);
      expect(summary.total_planned_calls).toBe(58);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.total_estimated_cost_usd).toBeLessThanOrEqual(2.00);
      expect(summary.total_estimated_cost_usd).toBeGreaterThan(0.20);
      expect(summary.remaining_budget_usd).toBeGreaterThan(0);
      expect(summary.stopped_by_budget_guard).toBe(false);
    });
  });
});
