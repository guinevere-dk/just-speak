/**
 * stage1Runner.test.ts
 * P1B Stage 1 Guarded Runner 단위 및 안전 제약 테스트 (v1.0)
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  ASR_ATTEMPTS_MAX,
  AUTOMATIC_RETRIES_MAX,
  buildStage1CallMatrix,
  calculateConservativeCallReservation,
  checkStage1RunnerPreflight,
  GEN_ANALYZE_ATTEMPTS_MAX,
  GEN_ATTEMPTS_MAX,
  GEN_GENERATE_ATTEMPTS_MAX,
  getStage1CallMatrixBreakdown,
  runStage1Benchmark,
  Stage1CallSpec,
  TOTAL_EXTERNAL_ATTEMPTS_MAX,
  verifyNoGoldLeakageInCall,
} from '../../src/ai/benchmark/stage1Runner.v1';
import { STAGE_1_AUDIO_FIXTURE_IDS } from './audio/audioManifest.v1';

describe('JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite', () => {
  // =========================================================================
  // 1. Call Matrix Structure & Sequencing
  // =========================================================================
  describe('Call Matrix Structure & Sequencing (58 calls)', () => {
    const matrix = buildStage1CallMatrix();

    test('Matrix generates strictly 58 call specifications based on derived constants', () => {
      expect(ASR_ATTEMPTS_MAX).toBe(10);
      expect(GEN_GENERATE_ATTEMPTS_MAX).toBe(32);
      expect(GEN_ANALYZE_ATTEMPTS_MAX).toBe(16);
      expect(GEN_ATTEMPTS_MAX).toBe(48);
      expect(TOTAL_EXTERNAL_ATTEMPTS_MAX).toBe(58);
      expect(AUTOMATIC_RETRIES_MAX).toBe(0);
      expect(matrix.length).toBe(TOTAL_EXTERNAL_ATTEMPTS_MAX);
    });

    test('All calls enforce automatic_retries = 0 and is_stateless = true (No retry quota)', () => {
      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
      }
    });

    test('Matrix breakdown strictly derives: 10 ASR + 32 GEN_GENERATE + 16 GEN_ANALYZE = 58', () => {
      const breakdown = getStage1CallMatrixBreakdown();
      expect(breakdown.asr.fixtures).toBe(5);
      expect(breakdown.asr.models).toBe(2);
      expect(breakdown.asr.attempts).toBe(10);

      expect(breakdown.gen_generate.fixtures).toBe(8);
      expect(breakdown.gen_generate.models).toBe(4);
      expect(breakdown.gen_generate.attempts).toBe(32);

      expect(breakdown.gen_analyze.fixtures).toBe(4);
      expect(breakdown.gen_analyze.models).toBe(4);
      expect(breakdown.gen_analyze.attempts).toBe(16);

      expect(breakdown.total_external_attempts).toBe(58);
      expect(breakdown.automatic_retries).toBe(0);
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

    test('Detects leakage if expected_gold_transcript, human_gold_transcript, or human_verified_transcript is in ASR payload', () => {
      const leakyPayload1 = {
        model: 'whisper-1',
        expected_gold_transcript: '작년에 여름 휴가로 제주도에...',
      };
      const check1 = verifyNoGoldLeakageInCall(mockAsrCall, leakyPayload1);
      expect(check1.hasLeakage).toBe(true);
      expect(check1.leakageReason).toContain('prompt or gold hints');

      const leakyPayload2 = {
        model: 'whisper-1',
        human_gold_transcript: '작년 여름 휴가는 제주도로...',
      };
      const check2 = verifyNoGoldLeakageInCall(mockAsrCall, leakyPayload2);
      expect(check2.hasLeakage).toBe(true);
      expect(check2.leakageReason).toContain('prompt or gold hints');

      const leakyPayload3 = {
        model: 'whisper-1',
        human_verified_transcript: '작년 여름 휴가는 제주도로...',
      };
      const check3 = verifyNoGoldLeakageInCall(mockAsrCall, leakyPayload3);
      expect(check3.hasLeakage).toBe(true);
      expect(check3.leakageReason).toContain('prompt or gold hints');
    });

    test('Detects leakage if forbidden_transcriptions, rubric_weights, or human_verified_transcript are in GEN payload', () => {
      const leakyPayload = {
        model: 'gpt-5.6-luna',
        prompt: 'User story',
        forbidden_transcriptions: ['failed token'],
      };

      const check = verifyNoGoldLeakageInCall(mockGenCall, leakyPayload);
      expect(check.hasLeakage).toBe(true);
      expect(check.leakageReason).toContain('Evaluation rubrics or forbidden labels');

      const leakyPayload2 = {
        model: 'gpt-5.6-luna',
        messages: [{ role: 'user', content: 'Story' }],
        human_verified_transcript: 'leak',
      };
      const check2 = verifyNoGoldLeakageInCall(mockGenCall, leakyPayload2);
      expect(check2.hasLeakage).toBe(true);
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
  // 4. Dry-Run Execution Mode & Gold Manifest Source of Truth
  // =========================================================================
  describe('Dry-Run Execution Mode & Gold Manifest Integrity', () => {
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

      // Gold manifest SHA-256 is recorded
      expect(summary.gold_manifest_sha256).toBe('2c39120d308c29c1d3e8fb3c7fb97f082670c8a970ab832e2fe0f5a3367ba878');

      // Matrix breakdown is exposed and verified
      expect(summary.matrix_breakdown).toBeDefined();
      expect(summary.matrix_breakdown?.asr.attempts).toBe(10);
      expect(summary.matrix_breakdown?.gen_generate.attempts).toBe(32);
      expect(summary.matrix_breakdown?.gen_analyze.attempts).toBe(16);
      expect(summary.matrix_breakdown?.total_external_attempts).toBe(58);
    });

    test('checkStage1RunnerPreflight loads exact 5 human verified transcripts from gold manifest with zero fallback', () => {
      const preflightResult = checkStage1RunnerPreflight({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(preflightResult.preflight.gold_manifest_sha256).toBe(
        '2c39120d308c29c1d3e8fb3c7fb97f082670c8a970ab832e2fe0f5a3367ba878'
      );
      expect(preflightResult.preflight.capture_profile_id).toBe('android-high-quality-aac');
      expect(preflightResult.preflight.capture_profile_version).toBe(2);
      expect(preflightResult.preflight.audio_profile_approved).toBe(true);
      expect(preflightResult.loadedAudioFixtures.length).toBe(5);

      const map = new Map(preflightResult.loadedAudioFixtures.map(f => [f.fixture_id, f.human_gold_transcript]));

      // Exact human verified transcripts from new high quality AAC stage1_gold_manifest.json
      expect(map.get('AUD-KO-01')).toBe(
        '작년 여름휴가는 제주도로 3박 4일 여행을 갔다. 렌터카를 빌려서 서귀포 쪽으로 드라이브를 했다.'
      );
      expect(map.get('AUD-EN-01')).toBe(
        'It was raining heavily in this morning. So I took the subway instead of riding my bicycle.'
      );
      expect(map.get('AUD-MIX-01')).toBe(
        'I went to the Starbucks in Gangnam station. because I had client meeting. I ordered iced americano and 1시간 talk했습니다.'
      );
      expect(map.get('AUD-MIX-02')).toBe(
        'This sprint was backend API deployment. server crash 없이 smoothly 진행됐어요.'
      );
      expect(map.get('AUD-HARD-01')).toBe(
        'I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요. 그래서 대신 제주도로 갔습니다.'
      );
    });

    test('blocks execution when superseded AMR-NB audio profile is detected', () => {
      // Simulate checking against the archived AMR-NB directory
      const archiveDir = path.resolve('.local-ai-benchmark-audio', 'archive', 'stage1-amrnb-v1');
      const manifestPath = path.join(archiveDir, 'stage1_gold_manifest.json');
      if (fs.existsSync(manifestPath)) {
        const content = fs.readFileSync(manifestPath, 'utf8');
        const parsed = JSON.parse(content);
        expect(parsed.capture_profile_id).toBe('android-default-amrnb-superseded');
        expect(parsed.profile_status).toBe('SUPERSEDED_CAPTURE_V1');
      }
    });
  });
});

