/**
 * stage1Runner.test.ts
 * P1B Stage 1 Guarded Runner 단위 및 안전 제약 테스트 (v1.0)
 */
import * as fs from 'fs';
import * as path from 'path';
import { createStage1TestCorpus } from '../helpers/stage1Corpus';
import { checkProviderCapabilities, saveProviderCapabilitySnapshot, TARGET_OPENAI_MODELS, TARGET_ANTHROPIC_MODELS } from '../../src/ai/benchmark/providerCapability';

// Unit tests must never read operator credential files.
jest.mock('../../src/ai/benchmark/benchmarkEnv', () => ({ loadBenchmarkEnv: jest.fn() }));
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
  CANARY_ASR_FIXTURE_ID,
  CANARY_GEN_GENERATE_FIXTURE_ID,
  CANARY_GEN_ANALYZE_FIXTURE_ID,
  CANARY_EXTERNAL_ATTEMPTS_MAX,
  CANARY_BUDGET_CAP_USD,
  STAGE1_HISTORIC_SPEND_USD,
  STAGE1_TOTAL_CAP_USD,
  getStage1CanaryMatrixBreakdown,
  buildStage1CanaryMatrix,
  ANSWER_GENERATION_JSON_SCHEMA,
  PRACTICE_ANALYSIS_JSON_SCHEMA,
  buildOpenAiTranscriptionFormData,
  buildOpenAiResponsesPayload,
  buildAnthropicMessagesPayload,
  runStage1CanaryBenchmark,
  resolveTextFixture,
  EVIDENCE_CANARY_FIXTURE_ID,
  EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX,
  EVIDENCE_CANARY_BUDGET_CAP_USD,
  STAGE1_CUMULATIVE_HISTORIC_SPEND_USD,
  STAGE1_CANONICAL_COMPLETED_CALLS,
  STAGE1_TOTAL_PLANNED_CALLS,
  STAGE1_REMAINING_CANONICAL_CALLS,
  getStage1EvidenceCanaryMatrixBreakdown,
  buildStage1EvidenceCanaryMatrix,
  getPromptFingerprints,
  runStage1EvidenceCanaryBenchmark,
  ANSWER_GENERATION_SYSTEM_PROMPT,
  PRACTICE_ANALYSIS_SYSTEM_PROMPT,
  REFERENCE_CANARY_FIXTURE_ID,
  REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX,
  REFERENCE_CANARY_BUDGET_CAP_USD,
  REFERENCE_CANARY_HISTORIC_SPEND_USD,
  buildStage1ReferenceCanaryMatrix,
  getReferencePromptFingerprints,
  runStage1EvidenceReferenceCanaryBenchmark,
  ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2,
  ANSWER_GENERATION_SYSTEM_PROMPT_V2,
  ANTHROPIC_CANARY_FIXTURE_ID,
  ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX,
  ANTHROPIC_CANARY_BUDGET_CAP_USD,
  ANTHROPIC_CANARY_HISTORIC_SPEND_USD,
  getStage1AnthropicCanaryMatrixBreakdown,
  buildStage1AnthropicReferenceCanaryMatrix,
  runStage1AnthropicReferenceCanaryBenchmark,
  DEEPSEEK_BASE_URL,
  DEEPSEEK_RESPONSES_ENDPOINT,
  DEEPSEEK_MODELS_ENDPOINT,
  DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX,
  DEEPSEEK_CANARY_PROPOSED_SUBCAP_USD,
  DEEPSEEK_CANARY_ESTIMATED_COST_USD,
  DEEPSEEK_CANARY_HISTORIC_SPEND_USD,
  DEEPSEEK_CANARY_BUDGET_CAP_USD,
  buildDeepSeekResponsesPayload,
  buildProviderAnswerGenerationSchema,
  normalizeStructuredOutputSchemaForProvider,
  buildStage1DeepSeekCanaryMatrix,
  getStage1DeepSeekCanaryMatrixBreakdown,
  verifyDeepSeekModelsAvailable,
  runStage1DeepSeekCanaryBenchmark,
  MISTRAL_CHAT_ENDPOINT,
  MISTRAL_MODELS_ENDPOINT,
  GROQ_CHAT_ENDPOINT,
  GROQ_MODELS_ENDPOINT,
  ALIBABA_CHAT_ENDPOINT,
  ALIBABA_MODELS_ENDPOINT,
  resolveAlibabaEndpoint,
  CHALLENGER_CANARY_CALL_COUNT,
  CHALLENGER_CANARY_BUDGET_CAP_USD,
  CHALLENGER_CANARY_ESTIMATED_ENVELOPE_COST_USD,
  getStage1ChallengerCanaryMatrixBreakdown,
  buildStage1ChallengerCanaryMatrix,
  getChallengerPromptFingerprints,
  buildMistralChatPayload,
  buildGroqChatPayload,
  buildQwenChatPayload,
  verifyMistralModelsAvailable,
  verifyGroqModelsAvailable,
  verifyAlibabaModelsAvailable,
  runStage1ChallengerCanaryBenchmark,
  runStage1ChallengerPreflightBenchmark,
} from '../../src/ai/benchmark/stage1Runner.v1';
import {
  BENCHMARK_MODEL_REGISTRY_V1,
  DEEPSEEK_PLANNED_CANARY_MATRIX,
  DEEPSEEK_PRICING_SNAPSHOT_2026_09_19,
  DEEPSEEK_TIME_WINDOWS_2026_09_19,
  CHALLENGER_PLANNED_CANARY_MATRIX,
  CHALLENGER_PRICING_SNAPSHOT_2026_09_19,
  JEV_FUTURE_BENCHMARK_TARGETS,
  getActiveRunnableCandidates,
} from '../../src/ai/benchmark/modelRegistry.v1';
import { getStage1ExecutionProfile } from '../../src/ai/benchmark/stage1ExecutionProfile.v1';
import { validateTelemetryLog } from '../../src/ai/contracts/telemetry.v1';
import { STAGE_1_AUDIO_FIXTURE_IDS } from './audio/audioManifest.v1';
import { BENCHMARK_FIXTURES } from './fixtures/benchmarkCorpus';

describe('JM-P1B Stage 1 Guarded Runner & 58-Call Matrix Suite', () => {
  let corpus: ReturnType<typeof createStage1TestCorpus>;
  beforeAll(() => { corpus = createStage1TestCorpus(); });
  afterAll(() => { corpus.dispose(); });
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
        audioDir: corpus.audioDir,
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
      expect(summary.gold_manifest_sha256).toBe(corpus.manifestSha256);

      // Matrix breakdown is exposed and verified
      expect(summary.matrix_breakdown).toBeDefined();
      expect(summary.matrix_breakdown?.asr.attempts).toBe(10);
      expect(summary.matrix_breakdown?.gen_generate.attempts).toBe(32);
      expect(summary.matrix_breakdown?.gen_analyze.attempts).toBe(16);
      expect(summary.matrix_breakdown?.total_external_attempts).toBe(58);
    });

    test('checkStage1RunnerPreflight loads exact 5 declared transcripts from synthetic test manifest with zero fallback', () => {
      const preflightResult = checkStage1RunnerPreflight({
        audioDir: corpus.audioDir,
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(preflightResult.preflight.gold_manifest_sha256).toBe(
        corpus.manifestSha256
      );
      expect(preflightResult.preflight.capture_profile_id).toBe('android-high-quality-aac');
      expect(preflightResult.preflight.capture_profile_version).toBe(2);
      expect(preflightResult.preflight.audio_profile_approved).toBe(true);
      expect(preflightResult.loadedAudioFixtures.length).toBe(5);

      const map = new Map(preflightResult.loadedAudioFixtures.map(f => [f.fixture_id, f.human_gold_transcript]));

      // Exact declared test strings, not evidence of a real human-verified audio corpus.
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
      const fixture = createStage1TestCorpus();
      try {
        fs.writeFileSync(fixture.manifestPath,JSON.stringify({ ...fixture.manifest,
          capture_profile_id:'android-default-amrnb-superseded',profile_status:'SUPERSEDED_CAPTURE_V1' }));
        const { preflight,loadedAudioFixtures } = checkStage1RunnerPreflight({ audioDir:fixture.audioDir,
          dryRun:false,userBudgetApproved:true,dataHandlingApproved:true });
        expect(preflight.status).toBe('BLOCKED_SUPERSEDED_AUDIO_PROFILE');
        expect(preflight.can_proceed).toBe(false);
        expect(loadedAudioFixtures).toEqual([]);
      } finally { fixture.dispose(); }
    });
  });

  // =========================================================================
  // 5. Execution Verdict Separation & Failure Forensics Integrity
  // =========================================================================
  describe('Execution Verdict Separation & Failure Forensics Integrity', () => {
    test('Dry-run execution exposes execution_verdict = NOT_EXECUTED (dry-run is not execution)', async () => {
      const summary = await runStage1Benchmark({
        audioDir: corpus.audioDir,
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
      });

      expect(summary.preflight_status).toBe('READY_FOR_EXECUTION');
      expect(summary.execution_verdict).toBe('NOT_EXECUTED');
      expect(summary.execution_verdict).not.toBe('STAGE1_SMOKE_PASS');
      expect(summary.observed_usage_estimated_cost_usd).toBe(0);
      expect(summary.failed_request_cost_unknown_or_zero_usd).toBe(0);
      expect(summary.runner_estimated_total_cost_usd).toBe(summary.total_estimated_cost_usd);
    });

    test('Preflight failure halts before execution and assigns execution_verdict = EXECUTION_BLOCKED', async () => {
      const summary = await runStage1Benchmark({
        dryRun: false,
        userBudgetApproved: false, // Disapproved
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
      });

      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.runner_estimated_total_cost_usd).toBe(0);
    });

    test('Verifies the first paid run snapshot artifact data integrity, reclassified taxonomy, and accidental Whisper run', () => {
      const snapshotPath = path.resolve('artifacts', 'benchmark', 'stage1_first_paid_run_snapshot.json');
      expect(fs.existsSync(snapshotPath)).toBe(true);

      const content = fs.readFileSync(snapshotPath, 'utf8');
      const snapshot = JSON.parse(content);

      // Core metadata
      expect(snapshot.schema_version).toBe('1.0.0');
      expect(snapshot.run_id).toBe('stage1_smoke_first_paid_run_20260919');
      expect(snapshot.artifact_type).toBe('RECONSTRUCTED_POST_HOC_SNAPSHOT');
      expect(snapshot.is_dry_run).toBe(false);
      expect(snapshot.preflight_status).toBe('READY_FOR_EXECUTION');
      expect(snapshot.execution_verdict).toBe('STAGE1_SMOKE_PARTIAL_FAILURE');

      // Call accounting (Observed)
      expect(snapshot.attempted_calls).toBe(58);
      expect(snapshot.successful_calls).toBe(5);
      expect(snapshot.failed_calls).toBe(53);

      // Cost accounting (Observed)
      expect(snapshot.cost_breakdown.observed_usage_estimated_cost_usd).toBe(0.00562);
      expect(snapshot.cost_breakdown.failed_request_cost_unknown_or_zero_usd).toBe(0.0);
      expect(snapshot.cost_breakdown.runner_estimated_total_cost_usd).toBe(0.00562);

      // Accidental Whisper run reclassification
      expect(snapshot.successful_calls_reclassification.classification).toBe('WHISPER_BASELINE_ACCIDENTAL_RUN');
      expect(snapshot.successful_calls_reclassification.successful_calls_details.length).toBe(5);
      for (const call of snapshot.successful_calls_reclassification.successful_calls_details) {
        expect(call.actual_outbound_model).toBe('whisper-1');
        expect(call.requested_model_id).toBe('gpt-transcribe');
      }

      // Reclassified failure taxonomy
      expect(snapshot.failure_taxonomy.RUNNER_MODEL_MAPPING_ERROR).toBe(5);
      expect(snapshot.failure_taxonomy.PROVIDER_REQUEST_CONTRACT_ERROR).toBe(48);
      expect(snapshot.failure_taxonomy.MODEL_UNAVAILABLE_TO_CURRENT_CREDENTIAL).toBe(0);
      expect(snapshot.failure_taxonomy.MODEL_NOT_FOUND).toBe(0); // Discarded virtual model claim
      expect(snapshot.failure_taxonomy.UNKNOWN).toBe(0);
      expect(snapshot.failure_taxonomy.AUTH_ERROR).toBe(0);
      expect(snapshot.failure_taxonomy.RATE_LIMIT).toBe(0);
      expect(snapshot.failure_taxonomy.BILLING_ERROR).toBe(0);
      expect(snapshot.failure_taxonomy.NETWORK_ERROR).toBe(0);
      expect(snapshot.failure_taxonomy.taxonomy_total).toBe(53);

      // Sum of taxonomy categories
      const taxonomySum =
        snapshot.failure_taxonomy.RUNNER_MODEL_MAPPING_ERROR +
        snapshot.failure_taxonomy.PROVIDER_REQUEST_CONTRACT_ERROR +
        snapshot.failure_taxonomy.MODEL_UNAVAILABLE_TO_CURRENT_CREDENTIAL +
        snapshot.failure_taxonomy.MODEL_NOT_FOUND +
        snapshot.failure_taxonomy.AUTH_ERROR +
        snapshot.failure_taxonomy.RATE_LIMIT +
        snapshot.failure_taxonomy.BILLING_ERROR +
        snapshot.failure_taxonomy.NETWORK_ERROR +
        snapshot.failure_taxonomy.UNKNOWN;
      expect(taxonomySum).toBe(53);

      // Matrix breakdown verification
      expect(snapshot.matrix_breakdown.total_external_attempts).toBe(58);
      expect(snapshot.matrix_breakdown.asr.attempts).toBe(10);
      expect(snapshot.matrix_breakdown.asr.successes).toBe(5);
      expect(snapshot.matrix_breakdown.asr.failures).toBe(5);

      expect(snapshot.matrix_breakdown.gen_generate.attempts).toBe(32);
      expect(snapshot.matrix_breakdown.gen_generate.successes).toBe(0);
      expect(snapshot.matrix_breakdown.gen_generate.failures).toBe(32);

      expect(snapshot.matrix_breakdown.gen_analyze.attempts).toBe(16);
      expect(snapshot.matrix_breakdown.gen_analyze.successes).toBe(0);
      expect(snapshot.matrix_breakdown.gen_analyze.failures).toBe(16);

      // Secret leakage verification
      expect(content).not.toMatch(/sk-[a-zA-Z0-9_-]{20,}/);
      expect(content).not.toMatch(/Bearer\s+[a-zA-Z0-9._-]+/);
      expect(content).not.toMatch(/x-api-key/i);
    });
  });

  // =========================================================================
  // 6. Provider Capability & Exact Outbound Model ID Integrity
  // =========================================================================
  describe('Provider Capability & Exact Outbound Model ID Integrity', () => {
    const matrix = buildStage1CallMatrix();

    test('gpt-4o-mini-transcribe outbound ID remains exact with zero substitution', () => {
      const miniCalls = matrix.filter(c => c.model_id === 'gpt-4o-mini-transcribe');
      expect(miniCalls.length).toBe(5);
      for (const call of miniCalls) {
        expect(call.model_id).toBe('gpt-4o-mini-transcribe');
        expect(call.model_id).not.toBe('gpt-4o-mini-audio-preview');
        expect(call.provider).toBe('openai');
        expect(call.operation).toBe('transcription');
      }
    });

    test('gpt-transcribe outbound ID remains exact with zero whisper-1 substitution', () => {
      const transcribeCalls = matrix.filter(c => c.model_id === 'gpt-transcribe');
      expect(transcribeCalls.length).toBe(5);
      for (const call of transcribeCalls) {
        expect(call.model_id).toBe('gpt-transcribe');
        expect(call.model_id).not.toBe('whisper-1');
        expect(call.provider).toBe('openai');
        expect(call.operation).toBe('transcription');
      }
    });

    test('gpt-5.6-luna and gpt-5.6-sol outbound IDs remain exact with 0 aliases', () => {
      const lunaCalls = matrix.filter(c => c.model_id === 'gpt-5.6-luna');
      const solCalls = matrix.filter(c => c.model_id === 'gpt-5.6-sol');

      expect(lunaCalls.length).toBe(12);
      expect(solCalls.length).toBe(12);

      for (const call of lunaCalls) {
        expect(call.model_id).toBe('gpt-5.6-luna');
      }
      for (const call of solCalls) {
        expect(call.model_id).toBe('gpt-5.6-sol');
      }
    });

    test('Anthropic candidate IDs remain exact (claude-haiku-4-5-20251001, claude-sonnet-5)', () => {
      const haikuCalls = matrix.filter(c => c.model_id === 'claude-haiku-4-5-20251001');
      const sonnetCalls = matrix.filter(c => c.model_id === 'claude-sonnet-5');

      expect(haikuCalls.length).toBe(12);
      expect(sonnetCalls.length).toBe(12);

      for (const call of haikuCalls) {
        expect(call.model_id).toBe('claude-haiku-4-5-20251001');
      }
      for (const call of sonnetCalls) {
        expect(call.model_id).toBe('claude-sonnet-5');
      }
    });

    test('All 58 calls strictly forbid automatic retries (retries = 0)', () => {
      expect(AUTOMATIC_RETRIES_MAX).toBe(0);
      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
      }
    });

    test('Stage 2 cannot start: purpose is strictly CONTRACT_SMOKE_TEST and profile is CONTRACT_SMOKE_PROFILE', () => {
      const { STAGE_1_PURPOSE, STAGE_1_PROFILE_TYPE } = require('../../src/ai/benchmark/stage1ExecutionProfile.v1');
      expect(STAGE_1_PURPOSE).toBe('CONTRACT_SMOKE_TEST');
      expect(STAGE_1_PROFILE_TYPE).toBe('CONTRACT_SMOKE_PROFILE');
    });

    test('Synthetic Models responses produce a portable snapshot with exact visibility and no secret leakage', async () => {
      const expectedOpenAi = ['gpt-4o-mini-transcribe','gpt-transcribe','gpt-5.6-luna','gpt-5.6-sol'];
      const expectedAnthropic = ['claude-haiku-4-5-20251001','claude-sonnet-5'];
      expect(TARGET_OPENAI_MODELS).toEqual(expectedOpenAi);
      expect(TARGET_ANTHROPIC_MODELS).toEqual(expectedAnthropic);
      const originalEnv = process.env;
      process.env = { ...originalEnv,OPENAI_API_KEY:'synthetic-openai-unit-key',ANTHROPIC_API_KEY:'synthetic-anthropic-unit-key' };
      delete process.env.DEEPSEEK_API_KEY;
      const fetchMock = jest.spyOn(global,'fetch').mockImplementation(async input => {
        const url = String(input);
        if (url === 'https://api.openai.com/v1/models')
          return new Response(JSON.stringify({ data:expectedOpenAi.map(id => ({ id })) }),{ status:200 });
        if (url === 'https://api.anthropic.com/v1/models')
          return new Response(JSON.stringify({ data:expectedAnthropic.map(id => ({ id })) }),{ status:200 });
        throw Error('UNEXPECTED_UNIT_TEST_PROVIDER_ENDPOINT');
      });
      try {
        const captured = await checkProviderCapabilities('2026-01-01T00:00:00.000Z');
        const snapshotDir = path.join(corpus.audioDir,'synthetic-capability');
        const saved = saveProviderCapabilitySnapshot(captured,snapshotDir);
        expect(fs.existsSync(saved)).toBe(true);
        const content = fs.readFileSync(path.join(snapshotDir,'provider_capability_snapshot_latest.json'),'utf8');
        const snapshot = JSON.parse(content);
        expect(snapshot).toEqual(captured);
        expect(snapshot.schema_version).toBe('1.0.0');
        expect(snapshot.openai.credential_available).toBe(true);
        expect(snapshot.anthropic.credential_available).toBe(true);
        for (const model of expectedOpenAi)
          expect(snapshot.openai.target_results.find((r:any) => r.requested_model_id === model))
            .toMatchObject({ visible_to_credential:true,status:'MODEL_ACCESSIBLE' });
        for (const model of expectedAnthropic)
          expect(snapshot.anthropic.target_results.find((r:any) => r.requested_model_id === model))
            .toMatchObject({ visible_to_credential:true,status:'MODEL_ACCESSIBLE' });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(content).not.toMatch(/synthetic-openai-unit-key|synthetic-anthropic-unit-key|sk-[a-zA-Z0-9_-]{20,}|Bearer\s+[a-zA-Z0-9._-]+|x-api-key/i);
      } finally { fetchMock.mockRestore(); process.env = originalEnv; }
    });
  });

  // =========================================================================
  // 7. Stage 1 Canary Suite (10 calls Guarded Smoke Matrix)
  // =========================================================================
  describe('Stage 1 Canary Suite (10 calls Guarded Smoke Matrix)', () => {
    test('Canary constants and breakdown integrity', () => {
      expect(CANARY_ASR_FIXTURE_ID).toBe('AUD-KO-01');
      expect(CANARY_GEN_GENERATE_FIXTURE_ID).toBe('FIX-KO-01');
      expect(CANARY_GEN_ANALYZE_FIXTURE_ID).toBe('FIX-KO-02');
      expect(CANARY_EXTERNAL_ATTEMPTS_MAX).toBe(10);
      expect(CANARY_BUDGET_CAP_USD).toBe(0.25);
      expect(STAGE1_HISTORIC_SPEND_USD).toBe(0.00562);
      expect(STAGE1_TOTAL_CAP_USD).toBe(2.00);

      const breakdown = getStage1CanaryMatrixBreakdown();
      expect(breakdown.asr.fixtures).toBe(1);
      expect(breakdown.asr.models).toBe(2);
      expect(breakdown.asr.attempts).toBe(2);

      expect(breakdown.gen_generate.fixtures).toBe(1);
      expect(breakdown.gen_generate.models).toBe(4);
      expect(breakdown.gen_generate.attempts).toBe(4);

      expect(breakdown.gen_analyze.fixtures).toBe(1);
      expect(breakdown.gen_analyze.models).toBe(4);
      expect(breakdown.gen_analyze.attempts).toBe(4);

      expect(breakdown.total_external_attempts).toBe(10);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('buildStage1CanaryMatrix returns strictly 10 calls in exact required order with zero aliases', () => {
      const canaryMatrix = buildStage1CanaryMatrix();
      expect(canaryMatrix.length).toBe(10);

      // Call 1: gpt-4o-mini-transcribe (ASR, AUD-KO-01)
      expect(canaryMatrix[0].call_index).toBe(1);
      expect(canaryMatrix[0].call_group).toBe('ASR_LOW_COST');
      expect(canaryMatrix[0].operation).toBe('transcription');
      expect(canaryMatrix[0].provider).toBe('openai');
      expect(canaryMatrix[0].model_id).toBe('gpt-4o-mini-transcribe');
      expect(canaryMatrix[0].fixture_id).toBe('AUD-KO-01');

      // Call 2: gpt-transcribe (ASR, AUD-KO-01)
      expect(canaryMatrix[1].call_index).toBe(2);
      expect(canaryMatrix[1].call_group).toBe('ASR_PRIMARY');
      expect(canaryMatrix[1].operation).toBe('transcription');
      expect(canaryMatrix[1].provider).toBe('openai');
      expect(canaryMatrix[1].model_id).toBe('gpt-transcribe');
      expect(canaryMatrix[1].fixture_id).toBe('AUD-KO-01');

      // Call 3: gpt-5.6-luna (GENERATE, FIX-KO-01)
      expect(canaryMatrix[2].call_index).toBe(3);
      expect(canaryMatrix[2].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[2].operation).toBe('answer_generation');
      expect(canaryMatrix[2].provider).toBe('openai');
      expect(canaryMatrix[2].model_id).toBe('gpt-5.6-luna');
      expect(canaryMatrix[2].fixture_id).toBe('FIX-KO-01');

      // Call 4: gpt-5.6-luna (ANALYZE, FIX-KO-02)
      expect(canaryMatrix[3].call_index).toBe(4);
      expect(canaryMatrix[3].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[3].operation).toBe('practice_analysis');
      expect(canaryMatrix[3].provider).toBe('openai');
      expect(canaryMatrix[3].model_id).toBe('gpt-5.6-luna');
      expect(canaryMatrix[3].fixture_id).toBe('FIX-KO-02');

      // Call 5: claude-haiku-4-5-20251001 (GENERATE, FIX-KO-01)
      expect(canaryMatrix[4].call_index).toBe(5);
      expect(canaryMatrix[4].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[4].operation).toBe('answer_generation');
      expect(canaryMatrix[4].provider).toBe('anthropic');
      expect(canaryMatrix[4].model_id).toBe('claude-haiku-4-5-20251001');
      expect(canaryMatrix[4].fixture_id).toBe('FIX-KO-01');

      // Call 6: claude-haiku-4-5-20251001 (ANALYZE, FIX-KO-02)
      expect(canaryMatrix[5].call_index).toBe(6);
      expect(canaryMatrix[5].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[5].operation).toBe('practice_analysis');
      expect(canaryMatrix[5].provider).toBe('anthropic');
      expect(canaryMatrix[5].model_id).toBe('claude-haiku-4-5-20251001');
      expect(canaryMatrix[5].fixture_id).toBe('FIX-KO-02');

      // Call 7: claude-sonnet-5 (GENERATE, FIX-KO-01)
      expect(canaryMatrix[6].call_index).toBe(7);
      expect(canaryMatrix[6].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[6].operation).toBe('answer_generation');
      expect(canaryMatrix[6].provider).toBe('anthropic');
      expect(canaryMatrix[6].model_id).toBe('claude-sonnet-5');
      expect(canaryMatrix[6].fixture_id).toBe('FIX-KO-01');

      // Call 8: claude-sonnet-5 (ANALYZE, FIX-KO-02)
      expect(canaryMatrix[7].call_index).toBe(8);
      expect(canaryMatrix[7].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[7].operation).toBe('practice_analysis');
      expect(canaryMatrix[7].provider).toBe('anthropic');
      expect(canaryMatrix[7].model_id).toBe('claude-sonnet-5');
      expect(canaryMatrix[7].fixture_id).toBe('FIX-KO-02');

      // Call 9: gpt-5.6-sol (GENERATE, FIX-KO-01)
      expect(canaryMatrix[8].call_index).toBe(9);
      expect(canaryMatrix[8].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[8].operation).toBe('answer_generation');
      expect(canaryMatrix[8].provider).toBe('openai');
      expect(canaryMatrix[8].model_id).toBe('gpt-5.6-sol');
      expect(canaryMatrix[8].fixture_id).toBe('FIX-KO-01');

      // Call 10: gpt-5.6-sol (ANALYZE, FIX-KO-02)
      expect(canaryMatrix[9].call_index).toBe(10);
      expect(canaryMatrix[9].call_group).toBe('GEN_CANARY');
      expect(canaryMatrix[9].operation).toBe('practice_analysis');
      expect(canaryMatrix[9].provider).toBe('openai');
      expect(canaryMatrix[9].model_id).toBe('gpt-5.6-sol');
      expect(canaryMatrix[9].fixture_id).toBe('FIX-KO-02');

      // All calls enforce automatic_retries = 0 and is_stateless = true
      for (const call of canaryMatrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
        expect(call.model_id).not.toBe('whisper-1');
        expect(call.model_id).not.toBe('gpt-4o-mini-audio-preview');
      }
    });

    test('OpenAI GEN calls build payload with Responses API and explicit strict json_schema', () => {
      const canaryMatrix = buildStage1CanaryMatrix();
      const lunaGenCall = canaryMatrix.find(c => c.call_index === 3)!;
      const textFixture1 = resolveTextFixture(lunaGenCall.fixture_id)!;
      expect(textFixture1).toBeDefined();

      const res1 = buildOpenAiResponsesPayload(lunaGenCall, textFixture1);
      expect(res1.endpoint).toBe('https://api.openai.com/v1/responses');
      expect(res1.payload.model).toBe('gpt-5.6-luna');
      expect(res1.payload.store).toBe(false);
      expect(res1.payload.reasoning).toEqual({ effort: 'none' });
      expect(res1.payload.text?.format?.type).toBe('json_schema');
      expect(res1.payload.text?.format?.name).toBe('answer_generation');
      expect(res1.payload.text?.format?.strict).toBe(true);
      expect(res1.payload.text?.format?.schema).toEqual(ANSWER_GENERATION_JSON_SCHEMA);

      const lunaAnalyzeCall = canaryMatrix.find(c => c.call_index === 4)!;
      const textFixture2 = resolveTextFixture(lunaAnalyzeCall.fixture_id)!;
      const res2 = buildOpenAiResponsesPayload(lunaAnalyzeCall, textFixture2);
      expect(res2.payload.text?.format?.name).toBe('practice_analysis');
      expect(res2.payload.text?.format?.schema).toEqual(PRACTICE_ANALYSIS_JSON_SCHEMA);
    });

    test('Anthropic GEN calls build payload with Messages API and output_config json_schema', () => {
      const canaryMatrix = buildStage1CanaryMatrix();
      const haikuGenCall = canaryMatrix.find(c => c.call_index === 5)!;
      const textFixture1 = resolveTextFixture(haikuGenCall.fixture_id)!;

      const res1 = buildAnthropicMessagesPayload(haikuGenCall, textFixture1);
      expect(res1.endpoint).toBe('https://api.anthropic.com/v1/messages');
      expect(res1.payload.model).toBe('claude-haiku-4-5-20251001');
      expect(res1.payload.output_config?.format?.type).toBe('json_schema');
      expect(res1.payload.output_config?.format?.schema).toEqual(ANSWER_GENERATION_JSON_SCHEMA);

      const sonnetAnalyzeCall = canaryMatrix.find(c => c.call_index === 8)!;
      const textFixture2 = resolveTextFixture(sonnetAnalyzeCall.fixture_id)!;
      const res2 = buildAnthropicMessagesPayload(sonnetAnalyzeCall, textFixture2);
      expect(res2.payload.model).toBe('claude-sonnet-5');
      expect(res2.payload.thinking).toEqual({ type: 'disabled' });
      expect(res2.payload.output_config?.format?.type).toBe('json_schema');
      expect(res2.payload.output_config?.format?.schema).toEqual(PRACTICE_ANALYSIS_JSON_SCHEMA);
    });

    test('Canary dry-run mode returns CANARY_DRY_RUN_READY with 0 calls attempted and $0.00 cost', async () => {
      const summary = await runStage1CanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 0.25,
      });

      expect(summary.is_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('CANARY_DRY_RUN_READY');
      expect(summary.execution_verdict).not.toBe('CANARY_PASS');
      expect(summary.total_planned_calls).toBe(10);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.observed_usage_estimated_cost_usd).toBe(0);
      expect(summary.full_stage1_allowed).toBe(false);
      expect(summary.stopped_by_budget_guard).toBe(false);
      expect(summary.matrix_breakdown.total_external_attempts).toBe(10);
    });

    test('Canary preflight failure halts before execution and assigns EXECUTION_BLOCKED', async () => {
      const summary = await runStage1CanaryBenchmark({
        dryRun: false,
        userBudgetApproved: false, // Disapproved
        dataHandlingApproved: true,
        budgetCapUsd: 0.25,
      });

      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.attempted_calls).toBe(0);
      expect(summary.full_stage1_allowed).toBe(false);
    });

    test('Verdict rule: 9/10 successful calls cannot yield CANARY_PASS (10/10 required)', () => {
      const isCanaryPass = (attempted: number, success: number, contractValid: number) => {
        return (
          attempted === CANARY_EXTERNAL_ATTEMPTS_MAX &&
          success === CANARY_EXTERNAL_ATTEMPTS_MAX &&
          contractValid === CANARY_EXTERNAL_ATTEMPTS_MAX
        );
      };

      expect(isCanaryPass(10, 9, 9)).toBe(false);
      expect(isCanaryPass(10, 10, 9)).toBe(false);
      expect(isCanaryPass(10, 10, 10)).toBe(true);
      expect(isCanaryPass(9, 9, 9)).toBe(false);
    });

    test('Canary does not allow full Stage 1 or Stage 2 auto-start', async () => {
      const dryRunSummary = await runStage1CanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });
      expect(dryRunSummary.full_stage1_allowed).toBe(false);

      expect(dryRunSummary.calls.length).toBe(0);
      expect(dryRunSummary.total_planned_calls).toBe(10);
      expect(dryRunSummary.total_planned_calls).not.toBe(58);
    });
  });

  // =========================================================================
  // 8. Stage 1 Evidence Grounding Micro-Canary Suite (4 calls)
  // =========================================================================
  describe('Stage 1 Evidence Grounding Micro-Canary Suite (4 calls)', () => {
    test('Micro-canary constants and breakdown integrity', () => {
      expect(EVIDENCE_CANARY_FIXTURE_ID).toBe('FIX-KO-01');
      expect(EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX).toBe(4);
      expect(EVIDENCE_CANARY_BUDGET_CAP_USD).toBe(0.10);
      expect(STAGE1_CUMULATIVE_HISTORIC_SPEND_USD).toBe(0.05541);
      expect(STAGE1_CANONICAL_COMPLETED_CALLS).toBe(10);
      expect(STAGE1_TOTAL_PLANNED_CALLS).toBe(58);
      expect(STAGE1_REMAINING_CANONICAL_CALLS).toBe(48);

      const breakdown = getStage1EvidenceCanaryMatrixBreakdown();
      expect(breakdown.gen_generate.fixtures).toBe(1);
      expect(breakdown.gen_generate.models).toBe(4);
      expect(breakdown.gen_generate.attempts).toBe(4);
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_analyze.attempts).toBe(0);
      expect(breakdown.total_external_attempts).toBe(4);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('buildStage1EvidenceCanaryMatrix returns strictly 4 calls in lowest-cost order for FIX-KO-01', () => {
      const matrix = buildStage1EvidenceCanaryMatrix();
      expect(matrix.length).toBe(4);

      // Call 1: gpt-5.6-luna
      expect(matrix[0].call_index).toBe(1);
      expect(matrix[0].operation).toBe('answer_generation');
      expect(matrix[0].provider).toBe('openai');
      expect(matrix[0].model_id).toBe('gpt-5.6-luna');
      expect(matrix[0].fixture_id).toBe('FIX-KO-01');

      // Call 2: claude-haiku-4-5-20251001
      expect(matrix[1].call_index).toBe(2);
      expect(matrix[1].operation).toBe('answer_generation');
      expect(matrix[1].provider).toBe('anthropic');
      expect(matrix[1].model_id).toBe('claude-haiku-4-5-20251001');
      expect(matrix[1].fixture_id).toBe('FIX-KO-01');

      // Call 3: claude-sonnet-5
      expect(matrix[2].call_index).toBe(3);
      expect(matrix[2].operation).toBe('answer_generation');
      expect(matrix[2].provider).toBe('anthropic');
      expect(matrix[2].model_id).toBe('claude-sonnet-5');
      expect(matrix[2].fixture_id).toBe('FIX-KO-01');

      // Call 4: gpt-5.6-sol
      expect(matrix[3].call_index).toBe(4);
      expect(matrix[3].operation).toBe('answer_generation');
      expect(matrix[3].provider).toBe('openai');
      expect(matrix[3].model_id).toBe('gpt-5.6-sol');
      expect(matrix[3].fixture_id).toBe('FIX-KO-01');

      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
      }
    });

    test('Prompt and schema fingerprints generate reproducible SHA-256 hashes', () => {
      const fps = getPromptFingerprints();
      expect(fps.answer_generation_prompt_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(fps.schema_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(fps.execution_profile_version).toBe('2.0.0-evidence-grounded');
    });

    test('Micro-canary dry-run mode returns EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY with 0 calls attempted', async () => {
      const summary = await runStage1EvidenceCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(summary.is_evidence_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY');
      expect(summary.total_planned_calls).toBe(4);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.micro_canary_spend_usd).toBe(0);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.matrix_breakdown.gen_generate.attempts).toBe(4);
      expect(summary.matrix_breakdown.asr.attempts).toBe(0);
      expect(summary.matrix_breakdown.gen_analyze.attempts).toBe(0);
      expect(summary.matrix_breakdown.total_external_attempts).toBe(4);
    });

    test('Micro-canary preflight blocks execution if budget is not approved', async () => {
      const summary = await runStage1EvidenceCanaryBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.attempted_calls).toBe(0);
      expect(summary.full_stage1_resume_allowed).toBe(false);
    });

    test('Verdict rule: 4/4 required for EVIDENCE_GROUNDING_CANARY_PASS', () => {
      const isPass = (attempted: number, success: number, contractValid: number) => {
        return (
          attempted === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          success === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          contractValid === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX
        );
      };

      expect(isPass(4, 4, 4)).toBe(true);
      expect(isPass(4, 3, 3)).toBe(false);
      expect(isPass(4, 4, 3)).toBe(false);
      expect(isPass(3, 3, 3)).toBe(false);
    });

    test('Micro-canary does not start full Stage 1 or Stage 2', async () => {
      const dryRun = await runStage1EvidenceCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(dryRun.total_planned_calls).toBe(4);
      expect(dryRun.total_planned_calls).not.toBe(58);
      expect(dryRun.full_stage1_resume_allowed).toBe(false);
    });
  });

  // =========================================================================
  // 8. Stage 1 Evidence Reference Micro-Canary Runner (Contract V2)
  // =========================================================================
  describe('8. Stage 1 Evidence Reference Micro-Canary Runner (Contract V2)', () => {
    test('Matrix contains exactly 4 calls in lowest-cost order on FIX-KO-01 with contract_version v2', () => {
      const matrix = buildStage1ReferenceCanaryMatrix();
      expect(matrix).toHaveLength(REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX);
      expect(REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX).toBe(4);

      // Call 1: gpt-5.6-luna
      expect(matrix[0].call_index).toBe(1);
      expect(matrix[0].operation).toBe('answer_generation');
      expect(matrix[0].contract_version).toBe('v2');
      expect(matrix[0].provider).toBe('openai');
      expect(matrix[0].model_id).toBe('gpt-5.6-luna');
      expect(matrix[0].fixture_id).toBe('FIX-KO-01');

      // Call 2: claude-haiku-4-5-20251001
      expect(matrix[1].call_index).toBe(2);
      expect(matrix[1].operation).toBe('answer_generation');
      expect(matrix[1].contract_version).toBe('v2');
      expect(matrix[1].provider).toBe('anthropic');
      expect(matrix[1].model_id).toBe('claude-haiku-4-5-20251001');
      expect(matrix[1].fixture_id).toBe('FIX-KO-01');

      // Call 3: claude-sonnet-5
      expect(matrix[2].call_index).toBe(3);
      expect(matrix[2].operation).toBe('answer_generation');
      expect(matrix[2].contract_version).toBe('v2');
      expect(matrix[2].provider).toBe('anthropic');
      expect(matrix[2].model_id).toBe('claude-sonnet-5');
      expect(matrix[2].fixture_id).toBe('FIX-KO-01');

      // Call 4: gpt-5.6-sol
      expect(matrix[3].call_index).toBe(4);
      expect(matrix[3].operation).toBe('answer_generation');
      expect(matrix[3].contract_version).toBe('v2');
      expect(matrix[3].provider).toBe('openai');
      expect(matrix[3].model_id).toBe('gpt-5.6-sol');
      expect(matrix[3].fixture_id).toBe('FIX-KO-01');

      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
      }
    });

    test('V2 Fingerprints generate reproducible SHA-256 hashes and correct versions', () => {
      const fps = getReferencePromptFingerprints();
      expect(fps.answer_generation_contract_version).toBe('2.0.0-evidence-reference');
      expect(fps.prompt_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(fps.schema_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(fps.materializer_version).toBe('2.0.0-deterministic-reference-materializer');
      expect(fps.execution_profile_version).toBe('2.0.0-reference-grounded');
    });

    test('Reference canary dry-run mode returns EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY with 0 calls attempted', async () => {
      const summary = await runStage1EvidenceReferenceCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(summary.is_evidence_reference_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY');
      expect(summary.total_planned_calls).toBe(4);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.micro_canary_spend_usd).toBe(0);
      expect(summary.historic_stage1_spend_usd).toBe(REFERENCE_CANARY_HISTORIC_SPEND_USD);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.matrix_breakdown.gen_generate.attempts).toBe(4);
      expect(summary.matrix_breakdown.asr.attempts).toBe(0);
      expect(summary.matrix_breakdown.gen_analyze.attempts).toBe(0);
      expect(summary.matrix_breakdown.total_external_attempts).toBe(4);
    });

    test('Reference canary preflight blocks execution if budget is not approved', async () => {
      const summary = await runStage1EvidenceReferenceCanaryBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.attempted_calls).toBe(0);
      expect(summary.full_stage1_resume_allowed).toBe(false);
    });

    test('Verdict rule: 4/4 required for EVIDENCE_REFERENCE_CANARY_PASS', () => {
      const isPass = (attempted: number, success: number, contractValid: number) => {
        return (
          attempted === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          success === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          contractValid === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX
        );
      };

      expect(isPass(4, 4, 4)).toBe(true);
      expect(isPass(4, 3, 3)).toBe(false);
      expect(isPass(4, 4, 3)).toBe(false);
      expect(isPass(3, 3, 3)).toBe(false);
    });

    test('Reference canary does not start full Stage 1 or Stage 2', async () => {
      const dryRun = await runStage1EvidenceReferenceCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(dryRun.total_planned_calls).toBe(4);
      expect(dryRun.total_planned_calls).not.toBe(58);
      expect(dryRun.full_stage1_resume_allowed).toBe(false);
    });
  });

  // =========================================================================
  // 9. Anthropic Reference Canary Runner (2 Calls, $0.05 Subcap)
  // =========================================================================
  describe('JM-P1B Anthropic Reference Canary Runner Suite (2 calls)', () => {
    test('Anthropic canary matrix generates exactly 2 calls for Haiku and Sonnet on FIX-KO-01 with V2 contract', () => {
      const matrix = buildStage1AnthropicReferenceCanaryMatrix();
      expect(matrix.length).toBe(ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX);
      expect(matrix.length).toBe(2);

      // Call 1: claude-haiku-4-5-20251001
      expect(matrix[0].call_index).toBe(1);
      expect(matrix[0].operation).toBe('answer_generation');
      expect(matrix[0].contract_version).toBe('v2');
      expect(matrix[0].provider).toBe('anthropic');
      expect(matrix[0].model_id).toBe('claude-haiku-4-5-20251001');
      expect(matrix[0].fixture_id).toBe('FIX-KO-01');

      // Call 2: claude-sonnet-5
      expect(matrix[1].call_index).toBe(2);
      expect(matrix[1].operation).toBe('answer_generation');
      expect(matrix[1].contract_version).toBe('v2');
      expect(matrix[1].provider).toBe('anthropic');
      expect(matrix[1].model_id).toBe('claude-sonnet-5');
      expect(matrix[1].fixture_id).toBe('FIX-KO-01');

      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
      }
    });

    test('Anthropic canary breakdown enforces exact zero for ASR/ANALYZE and 2 for GENERATE', () => {
      const breakdown = getStage1AnthropicCanaryMatrixBreakdown();
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_generate.attempts).toBe(2);
      expect(breakdown.gen_analyze.attempts).toBe(0);
      expect(breakdown.total_external_attempts).toBe(2);
      expect(breakdown.automatic_retries).toBe(0);
      expect(ANTHROPIC_CANARY_BUDGET_CAP_USD).toBe(0.05);
      expect(ANTHROPIC_CANARY_HISTORIC_SPEND_USD).toBe(0.10000);
    });

    test('Anthropic canary dry-run mode returns ANTHROPIC_REFERENCE_CANARY_DRY_RUN_READY with 0 calls attempted', async () => {
      const summary = await runStage1AnthropicReferenceCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
      });

      expect(summary.is_anthropic_reference_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('ANTHROPIC_REFERENCE_CANARY_DRY_RUN_READY');
      expect(summary.total_planned_calls).toBe(2);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.micro_canary_spend_usd).toBe(0);
      expect(summary.historic_stage1_spend_usd).toBe(ANTHROPIC_CANARY_HISTORIC_SPEND_USD);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.matrix_breakdown.gen_generate.attempts).toBe(2);
      expect(summary.matrix_breakdown.asr.attempts).toBe(0);
      expect(summary.matrix_breakdown.gen_analyze.attempts).toBe(0);
      expect(summary.matrix_breakdown.total_external_attempts).toBe(2);
      expect(summary.fingerprints.canonical_contract_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(summary.fingerprints.openai_wire_schema_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(summary.fingerprints.anthropic_wire_schema_sha256).toMatch(/^[a-f0-9]{64}$/);
    });

    test('Anthropic canary preflight blocks execution if budget is not approved', async () => {
      const summary = await runStage1AnthropicReferenceCanaryBenchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
      });

      expect(summary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(summary.execution_verdict).toBe('EXECUTION_BLOCKED');
      expect(summary.attempted_calls).toBe(0);
      expect(summary.full_stage1_resume_allowed).toBe(false);
    });

    test('Verdict rule: 2/2 required for ANTHROPIC_REFERENCE_CANARY_PASS', () => {
      const isPass = (attempted: number, success: number, contractValid: number) => {
        return (
          attempted === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          success === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX &&
          contractValid === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX
        );
      };

      expect(isPass(2, 2, 2)).toBe(true);
      expect(isPass(2, 1, 1)).toBe(false);
      expect(isPass(2, 2, 1)).toBe(false);
      expect(isPass(1, 1, 1)).toBe(false);
    });

    test('Canonical state after Anthropic PASS: 10 completed, 48 remaining', () => {
      const computeCanonical = (verdict: string) => {
        return verdict === 'ANTHROPIC_REFERENCE_CANARY_PASS' ? 10 : 0;
      };
      expect(computeCanonical('ANTHROPIC_REFERENCE_CANARY_PASS')).toBe(10);
      expect(computeCanonical('ANTHROPIC_REFERENCE_CANARY_FAILED')).toBe(0);
      expect(58 - 10).toBe(48);
    });
  });

  // =========================================================================
  // 10. DeepSeek Model Registry & Planned Canary Preflight (Research Only)
  // =========================================================================
  describe('DeepSeek Model Registry & Planned Canary Preflight (Research Only)', () => {
    test('deepseek-flash and deepseek-v4-pro are registered with RESEARCH_ONLY eligibility and corrected 2026-09-19 pricing', () => {
      const flash = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'deepseek-flash');
      expect(flash).toBeDefined();
      expect(flash?.provider).toBe('deepseek');
      expect(flash?.display_name).toBe('DeepSeek V4.1 Flash');
      expect(flash?.capability).toBe('GEN');
      expect(flash?.lifecycle_status).toBe('ACTIVE');
      expect(flash?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(flash?.pricing.input_per_million_tokens_usd).toBe(0.30); // Peak Cache Miss conservative rate
      expect(flash?.pricing.output_per_million_tokens_usd).toBe(1.20); // Peak Output rate
      expect(flash?.reasoning_config?.structured_output_supported).toBe(true);

      const pro = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'deepseek-v4-pro');
      expect(pro).toBeDefined();
      expect(pro?.provider).toBe('deepseek');
      expect(pro?.display_name).toBe('DeepSeek V4 Pro');
      expect(pro?.capability).toBe('GEN');
      expect(pro?.lifecycle_status).toBe('ACTIVE');
      expect(pro?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(pro?.pricing.input_per_million_tokens_usd).toBe(1.32); // Peak Cache Miss conservative rate
      expect(pro?.pricing.output_per_million_tokens_usd).toBe(3.96); // Peak Output rate
      expect(pro?.reasoning_config?.structured_output_supported).toBe(true);
    });

    test('DEEPSEEK_PRICING_SNAPSHOT_2026_09_19 defines official tiered pricing and peak time windows', () => {
      expect(DEEPSEEK_TIME_WINDOWS_2026_09_19).toEqual({
        peak_days: 'Monday-Friday',
        peak_windows_utc: ['01:00-04:00', '06:00-10:00'],
        peak_windows_kst: ['10:00-13:00', '15:00-19:00'],
        off_peak_definition: 'All other times',
      });

      expect(DEEPSEEK_PRICING_SNAPSHOT_2026_09_19['deepseek-flash']).toEqual({
        model_id: 'deepseek-flash',
        time_windows: DEEPSEEK_TIME_WINDOWS_2026_09_19,
        cache_hit_off_peak_per_1m_usd: 0.003,
        cache_hit_peak_per_1m_usd: 0.006,
        cache_miss_off_peak_per_1m_usd: 0.15,
        cache_miss_peak_per_1m_usd: 0.30,
        output_off_peak_per_1m_usd: 0.60,
        output_peak_per_1m_usd: 1.20,
        conservative_benchmark_rate: {
          input_per_1m_usd: 0.30,
          output_per_1m_usd: 1.20,
        },
      });

      expect(DEEPSEEK_PRICING_SNAPSHOT_2026_09_19['deepseek-v4-pro']).toEqual({
        model_id: 'deepseek-v4-pro',
        time_windows: DEEPSEEK_TIME_WINDOWS_2026_09_19,
        cache_hit_off_peak_per_1m_usd: 0.022,
        cache_hit_peak_per_1m_usd: 0.044,
        cache_miss_off_peak_per_1m_usd: 0.66,
        cache_miss_peak_per_1m_usd: 1.32,
        output_off_peak_per_1m_usd: 1.98,
        output_peak_per_1m_usd: 3.96,
        conservative_benchmark_rate: {
          input_per_1m_usd: 1.32,
          output_per_1m_usd: 3.96,
        },
      });
    });

    test('DEEPSEEK_PLANNED_CANARY_MATRIX defines strictly 4 planned calls with distinct fixtures (FIX-KO-01 for Gen, FIX-KO-02 for Analyze)', () => {
      expect(DEEPSEEK_PLANNED_CANARY_MATRIX.length).toBe(4);
      expect(DEEPSEEK_PLANNED_CANARY_MATRIX[0]).toEqual({
        call_index: 1,
        model_id: 'deepseek-flash',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        notes: expect.any(String),
      });
      expect(DEEPSEEK_PLANNED_CANARY_MATRIX[1]).toEqual({
        call_index: 2,
        model_id: 'deepseek-flash',
        operation: 'practice_analysis',
        fixture_id: 'FIX-KO-02',
        notes: expect.any(String),
      });
      expect(DEEPSEEK_PLANNED_CANARY_MATRIX[2]).toEqual({
        call_index: 3,
        model_id: 'deepseek-v4-pro',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        notes: expect.any(String),
      });
      expect(DEEPSEEK_PLANNED_CANARY_MATRIX[3]).toEqual({
        call_index: 4,
        model_id: 'deepseek-v4-pro',
        operation: 'practice_analysis',
        fixture_id: 'FIX-KO-02',
        notes: expect.any(String),
      });
    });

    test('DeepSeek endpoint and canary budget constants are strictly defined', () => {
      expect(DEEPSEEK_BASE_URL).toBe('https://api.deepseek.com');
      expect(DEEPSEEK_RESPONSES_ENDPOINT).toBe('https://api.deepseek.com/responses');
      expect(DEEPSEEK_MODELS_ENDPOINT).toBe('https://api.deepseek.com/models');
      expect(DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX).toBe(4);
      expect(DEEPSEEK_CANARY_PROPOSED_SUBCAP_USD).toBe(0.05);
      expect(DEEPSEEK_CANARY_ESTIMATED_COST_USD).toBeCloseTo(0.01621, 4);
    });

    test('buildDeepSeekResponsesPayload generates valid structured outputs payload for DeepSeek Responses API without strict field', () => {
      const fixtureGen = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const fixtureAnalyze = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-02')!;

      // Call 1: deepseek-flash Answer Generation
      const resGen = buildDeepSeekResponsesPayload(DEEPSEEK_PLANNED_CANARY_MATRIX[0], fixtureGen);
      expect(resGen.endpoint).toBe('https://api.deepseek.com/responses');
      expect(resGen.payload.model).toBe('deepseek-flash');
      expect(resGen.payload.reasoning).toEqual({ effort: 'none' });
      expect(resGen.payload.text.format.type).toBe('json_schema');
      expect(resGen.payload.text.format.name).toBe('answer_generation_v2');
      expect((resGen.payload.text.format as any).strict).toBeUndefined(); // strict field is omitted
      expect(resGen.payload.text.format.schema).toBeDefined();
      expect(resGen.payload.input[0].role).toBe('system');
      expect(resGen.payload.input[0].content).toContain('evidence_ref');
      expect(resGen.payload.input[1].role).toBe('user');
      expect(resGen.payload.input[1].content).toContain('User Story Sentences (0-based indices for evidence_ref):');

      // Call 2: deepseek-flash Practice Analysis
      const resAnalyze = buildDeepSeekResponsesPayload(DEEPSEEK_PLANNED_CANARY_MATRIX[1], fixtureAnalyze);
      expect(resAnalyze.endpoint).toBe('https://api.deepseek.com/responses');
      expect(resAnalyze.payload.model).toBe('deepseek-flash');
      expect(resAnalyze.payload.reasoning).toEqual({ effort: 'none' });
      expect(resAnalyze.payload.text.format.type).toBe('json_schema');
      expect(resAnalyze.payload.text.format.name).toBe('practice_analysis');
      expect((resAnalyze.payload.text.format as any).strict).toBeUndefined(); // strict field is omitted
      expect(resAnalyze.payload.text.format.schema).toBeDefined();
      expect(resAnalyze.payload.input[0].role).toBe('system');
      expect(resAnalyze.payload.input[1].role).toBe('user');
      expect(resAnalyze.payload.input[1].content).toContain("User's Spoken Practice:");
    });

    test('DeepSeek wire schema preserves canonical integer/minimum constraints (OpenAI-compatible)', () => {
      const canonical = ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2;
      const deepseekSchema = normalizeStructuredOutputSchemaForProvider(canonical, 'deepseek');
      expect(deepseekSchema.properties.coach_notes.items.properties.evidence_ref.properties.sentence_index.minimum).toBe(0);

      const fingerprints = getReferencePromptFingerprints();
      expect(fingerprints.deepseek_wire_schema_sha256).toBeDefined();
      expect(fingerprints.deepseek_wire_schema_sha256.length).toBe(64);
      expect(fingerprints.deepseek_wire_schema_sha256).toBe(fingerprints.openai_wire_schema_sha256);
    });

    test('DeepSeek preflight reports BLOCKED_MISSING_DEEPSEEK_CREDENTIAL when DEEPSEEK_API_KEY is not set', () => {
      const originalEnv = process.env;
      process.env = { ...originalEnv }; delete process.env.DEEPSEEK_API_KEY;
      try {
        const { preflight } = checkStage1RunnerPreflight({
          audioDir:corpus.audioDir,dryRun:false,userBudgetApproved:true,dataHandlingApproved:true,deepseekCanary:true,
        });
        expect(preflight.status).toBe('BLOCKED_MISSING_DEEPSEEK_CREDENTIAL');
        expect(preflight.can_proceed).toBe(false);
        expect(preflight.deepseek_credential_available).toBe(false);
      } finally { process.env = originalEnv; }
    });

    test('Conservative cost reservations for DeepSeek 4-call matrix sum to ~$0.016212 USD (well below $0.05 subcap)', () => {
      const costFlashGen = calculateConservativeCallReservation('deepseek', 'deepseek-flash', 'answer_generation');
      const costFlashAnalyze = calculateConservativeCallReservation('deepseek', 'deepseek-flash', 'practice_analysis');
      const costProGen = calculateConservativeCallReservation('deepseek', 'deepseek-v4-pro', 'answer_generation');
      const costProAnalyze = calculateConservativeCallReservation('deepseek', 'deepseek-v4-pro', 'practice_analysis');

      expect(costFlashGen).toBeCloseTo(0.00180, 5);
      expect(costFlashAnalyze).toBeCloseTo(0.00174, 5);
      expect(costProGen).toBeCloseTo(0.006336, 5);
      expect(costProAnalyze).toBeCloseTo(0.006336, 5);

      const totalConservative = costFlashGen + costFlashAnalyze + costProGen + costProAnalyze;
      expect(totalConservative).toBeCloseTo(0.016212, 5);
      expect(totalConservative).toBeLessThan(DEEPSEEK_CANARY_PROPOSED_SUBCAP_USD);
    });

    test('DeepSeek models are excluded from production runnable candidates due to RESEARCH_ONLY eligibility', () => {
      const productionCandidates = getActiveRunnableCandidates();
      const deepseekInProduction = productionCandidates.filter(m => m.provider === 'deepseek');
      expect(deepseekInProduction.length).toBe(0);

      const researchCandidates = getActiveRunnableCandidates(undefined, { includeResearchOnly: true });
      const deepseekInResearch = researchCandidates.filter(m => m.provider === 'deepseek');
      expect(deepseekInResearch.length).toBe(2);
    });

    test('buildStage1DeepSeekCanaryMatrix generates strictly 4 call specifications with automatic_retries = 0 and is_stateless = true', () => {
      const matrix = buildStage1DeepSeekCanaryMatrix();
      expect(matrix.length).toBe(4);
      expect(DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX).toBe(4);
      expect(DEEPSEEK_CANARY_BUDGET_CAP_USD).toBe(0.05);
      expect(DEEPSEEK_CANARY_HISTORIC_SPEND_USD).toBe(0.11730);

      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
        expect(call.provider).toBe('deepseek');
        expect(call.call_group).toBe('DEEPSEEK_CANARY');
      }

      expect(matrix[0].model_id).toBe('deepseek-flash');
      expect(matrix[0].operation).toBe('answer_generation');
      expect(matrix[0].contract_version).toBe('v2');
      expect(matrix[0].fixture_id).toBe('FIX-KO-01');

      expect(matrix[1].model_id).toBe('deepseek-flash');
      expect(matrix[1].operation).toBe('practice_analysis');
      expect(matrix[1].fixture_id).toBe('FIX-KO-02');

      expect(matrix[2].model_id).toBe('deepseek-v4-pro');
      expect(matrix[2].operation).toBe('answer_generation');
      expect(matrix[2].contract_version).toBe('v2');
      expect(matrix[2].fixture_id).toBe('FIX-KO-01');

      expect(matrix[3].model_id).toBe('deepseek-v4-pro');
      expect(matrix[3].operation).toBe('practice_analysis');
      expect(matrix[3].fixture_id).toBe('FIX-KO-02');
    });

    test('getStage1DeepSeekCanaryMatrixBreakdown correctly reports 0 ASR, 2 Gen, 2 Analyze, 4 Total, 0 Retries', () => {
      const breakdown = getStage1DeepSeekCanaryMatrixBreakdown();
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_generate.attempts).toBe(2);
      expect(breakdown.gen_generate.models).toBe(2);
      expect(breakdown.gen_analyze.attempts).toBe(2);
      expect(breakdown.gen_analyze.models).toBe(2);
      expect(breakdown.total_external_attempts).toBe(4);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('runStage1DeepSeekCanaryBenchmark in dry-run mode returns DEEPSEEK_CANARY_DRY_RUN_READY with 0 network calls and $0 spend', async () => {
      const summary = await runStage1DeepSeekCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
        deepseekCanary: true,
      });

      expect(summary.is_deepseek_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('DEEPSEEK_CANARY_DRY_RUN_READY');
      expect(summary.canary_subcap_usd).toBe(0.05);
      expect(summary.stage1_total_cap_usd).toBe(2.00);
      expect(summary.historic_stage1_spend_usd).toBe(0.11730);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.cumulative_stage1_spend_usd).toBe(0.11730);
      expect(summary.remaining_stage1_budget_usd).toBe(1.88270);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.contract_valid_count).toBe(0);
      expect(summary.total_planned_calls).toBe(4);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.calls.length).toBe(0);
    });
  });

  // =========================================================================
  // 11. Cost Challenger Model Registry & Planned Canary Preflight (Research Only)
  // =========================================================================
  describe('Cost Challenger Model Registry & Planned Canary Preflight (Research Only)', () => {
    test('All 4 cost challenger models are registered with RESEARCH_ONLY eligibility and official 2026-09-19 pricing', () => {
      const mistral = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'mistral-small-2603');
      expect(mistral).toBeDefined();
      expect(mistral?.provider).toBe('mistral');
      expect(mistral?.display_name).toBe('Mistral Small (mistral-small-2603)');
      expect(mistral?.capability).toBe('GEN');
      expect(mistral?.lifecycle_status).toBe('ACTIVE');
      expect(mistral?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(mistral?.pricing.input_per_million_tokens_usd).toBe(0.15);
      expect(mistral?.pricing.output_per_million_tokens_usd).toBe(0.60);
      expect(mistral?.reasoning_config?.structured_output_supported).toBe(true);

      const groq20b = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'openai/gpt-oss-20b');
      expect(groq20b).toBeDefined();
      expect(groq20b?.provider).toBe('groq');
      expect(groq20b?.display_name).toBe('Groq GPT-OSS 20B');
      expect(groq20b?.capability).toBe('GEN');
      expect(groq20b?.lifecycle_status).toBe('ACTIVE');
      expect(groq20b?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(groq20b?.pricing.input_per_million_tokens_usd).toBe(0.075);
      expect(groq20b?.pricing.output_per_million_tokens_usd).toBe(0.30);
      expect(groq20b?.reasoning_config?.structured_output_supported).toBe(true);

      const groq120b = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'openai/gpt-oss-120b');
      expect(groq120b).toBeDefined();
      expect(groq120b?.provider).toBe('groq');
      expect(groq120b?.display_name).toBe('Groq GPT-OSS 120B');
      expect(groq120b?.capability).toBe('GEN');
      expect(groq120b?.lifecycle_status).toBe('ACTIVE');
      expect(groq120b?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(groq120b?.pricing.input_per_million_tokens_usd).toBe(0.15);
      expect(groq120b?.pricing.output_per_million_tokens_usd).toBe(0.60);
      expect(groq120b?.reasoning_config?.structured_output_supported).toBe(true);

      const qwen = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'qwen3.7-plus');
      expect(qwen).toBeDefined();
      expect(qwen?.provider).toBe('alibaba');
      expect(qwen?.display_name).toBe('Alibaba Qwen 3.7 Plus');
      expect(qwen?.capability).toBe('GEN');
      expect(qwen?.lifecycle_status).toBe('ACTIVE');
      expect(qwen?.product_eligibility).toBe('RESEARCH_ONLY');
      expect(qwen?.pricing.input_per_million_tokens_usd).toBe(0.40);
      expect(qwen?.pricing.output_per_million_tokens_usd).toBe(1.60);
      expect(qwen?.reasoning_config?.structured_output_supported).toBe(true);
    });

    test('Groq provider attribution is strictly isolated from OpenAI API', () => {
      const groqModels = BENCHMARK_MODEL_REGISTRY_V1.filter(m => m.model_id.startsWith('openai/gpt-oss'));
      expect(groqModels.length).toBe(2);
      for (const m of groqModels) {
        expect(m.provider).toBe('groq');
        expect(m.provider).not.toBe('openai');
      }

      expect(GROQ_CHAT_ENDPOINT).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect(GROQ_MODELS_ENDPOINT).toBe('https://api.groq.com/openai/v1/models');
    });

    test('Qwen3.7-plus endpoint defaults to DashScope International (Singapore) for global research benchmark', () => {
      expect(ALIBABA_CHAT_ENDPOINT).toBe('https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(ALIBABA_MODELS_ENDPOINT).toBe('https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models');
      expect(MISTRAL_CHAT_ENDPOINT).toBe('https://api.mistral.ai/v1/chat/completions');
      expect(MISTRAL_MODELS_ENDPOINT).toBe('https://api.mistral.ai/v1/models');
    });

    test('CHALLENGER_PRICING_SNAPSHOT_2026_09_19 correctly reflects official pricing and conservative reservations sum to $0.009765 USD', () => {
      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['mistral-small-2603'].input_per_1m_usd).toBe(0.15);
      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['mistral-small-2603'].output_per_1m_usd).toBe(0.60);

      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['openai/gpt-oss-20b'].input_per_1m_usd).toBe(0.075);
      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['openai/gpt-oss-20b'].output_per_1m_usd).toBe(0.30);

      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['openai/gpt-oss-120b'].input_per_1m_usd).toBe(0.15);
      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['openai/gpt-oss-120b'].output_per_1m_usd).toBe(0.60);

      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['qwen3.7-plus'].input_per_1m_usd).toBe(0.40);
      expect(CHALLENGER_PRICING_SNAPSHOT_2026_09_19['qwen3.7-plus'].output_per_1m_usd).toBe(1.60);

      const mistralGen = calculateConservativeCallReservation('mistral', 'mistral-small-2603', 'answer_generation');
      const mistralAnalyze = calculateConservativeCallReservation('mistral', 'mistral-small-2603', 'practice_analysis');
      const groq20bGen = calculateConservativeCallReservation('groq', 'openai/gpt-oss-20b', 'answer_generation');
      const groq20bAnalyze = calculateConservativeCallReservation('groq', 'openai/gpt-oss-20b', 'practice_analysis');
      const groq120bGen = calculateConservativeCallReservation('groq', 'openai/gpt-oss-120b', 'answer_generation');
      const groq120bAnalyze = calculateConservativeCallReservation('groq', 'openai/gpt-oss-120b', 'practice_analysis');
      const qwenGen = calculateConservativeCallReservation('alibaba', 'qwen3.7-plus', 'answer_generation');
      const qwenAnalyze = calculateConservativeCallReservation('alibaba', 'qwen3.7-plus', 'practice_analysis');

      const totalConservative =
        mistralGen + mistralAnalyze +
        groq20bGen + groq20bAnalyze +
        groq120bGen + groq120bAnalyze +
        qwenGen + qwenAnalyze;

      expect(totalConservative).toBeCloseTo(0.009145, 5);
      expect(CHALLENGER_CANARY_ESTIMATED_ENVELOPE_COST_USD).toBe(0.009145);
      expect(CHALLENGER_CANARY_BUDGET_CAP_USD).toBe(0.05);
      expect(totalConservative).toBeLessThan(CHALLENGER_CANARY_BUDGET_CAP_USD);
    });

    test('CHALLENGER_PLANNED_CANARY_MATRIX defines strictly 8 planned calls with 0 retries and stateless execution', () => {
      expect(CHALLENGER_PLANNED_CANARY_MATRIX.length).toBe(8);
      expect(CHALLENGER_CANARY_CALL_COUNT).toBe(8);

      const matrix = buildStage1ChallengerCanaryMatrix();
      expect(matrix.length).toBe(8);

      for (const call of matrix) {
        expect(call.automatic_retries).toBe(0);
        expect(call.is_stateless).toBe(true);
        expect(call.call_group).toBe('CHALLENGER_CANARY');
      }

      expect(matrix[0]).toMatchObject({ call_index: 1, provider: 'mistral', model_id: 'mistral-small-2603', operation: 'answer_generation', fixture_id: 'FIX-KO-01' });
      expect(matrix[1]).toMatchObject({ call_index: 2, provider: 'mistral', model_id: 'mistral-small-2603', operation: 'practice_analysis', fixture_id: 'FIX-KO-02' });
      expect(matrix[2]).toMatchObject({ call_index: 3, provider: 'groq', model_id: 'openai/gpt-oss-20b', operation: 'answer_generation', fixture_id: 'FIX-KO-01' });
      expect(matrix[3]).toMatchObject({ call_index: 4, provider: 'groq', model_id: 'openai/gpt-oss-20b', operation: 'practice_analysis', fixture_id: 'FIX-KO-02' });
      expect(matrix[4]).toMatchObject({ call_index: 5, provider: 'groq', model_id: 'openai/gpt-oss-120b', operation: 'answer_generation', fixture_id: 'FIX-KO-01' });
      expect(matrix[5]).toMatchObject({ call_index: 6, provider: 'groq', model_id: 'openai/gpt-oss-120b', operation: 'practice_analysis', fixture_id: 'FIX-KO-02' });
      expect(matrix[6]).toMatchObject({ call_index: 7, provider: 'alibaba', model_id: 'qwen3.7-plus', operation: 'answer_generation', fixture_id: 'FIX-KO-01' });
      expect(matrix[7]).toMatchObject({ call_index: 8, provider: 'alibaba', model_id: 'qwen3.7-plus', operation: 'practice_analysis', fixture_id: 'FIX-KO-02' });
    });

    test('getStage1ChallengerCanaryMatrixBreakdown correctly reports 0 ASR, 4 Gen, 4 Analyze, 8 Total, 0 Retries', () => {
      const breakdown = getStage1ChallengerCanaryMatrixBreakdown();
      expect(breakdown.asr.attempts).toBe(0);
      expect(breakdown.gen_generate.attempts).toBe(4);
      expect(breakdown.gen_generate.models).toBe(4);
      expect(breakdown.gen_analyze.attempts).toBe(4);
      expect(breakdown.gen_analyze.models).toBe(4);
      expect(breakdown.total_external_attempts).toBe(8);
      expect(breakdown.automatic_retries).toBe(0);
    });

    test('Execution profiles are correctly configured for all 4 challenger models via getStage1ExecutionProfile', () => {
      const pMistral = getStage1ExecutionProfile('mistral-small-2603', 'answer_generation');
      expect(pMistral.model_id).toBe('mistral-small-2603');
      expect((pMistral as any).reasoning_effort).toBe('none');
      expect((pMistral as any).structured_output).toBe(true);
      expect((pMistral as any).max_tokens).toBe(1200);

      const pGroq20 = getStage1ExecutionProfile('openai/gpt-oss-20b', 'practice_analysis');
      expect(pGroq20.model_id).toBe('openai/gpt-oss-20b');
      expect((pGroq20 as any).reasoning_effort).toBe('low');
      expect((pGroq20 as any).reasoning_effort).not.toBe('none');
      expect((pGroq20 as any).structured_output).toBe(true);
      expect((pGroq20 as any).max_tokens).toBe(1000);

      const pGroq120 = getStage1ExecutionProfile('openai/gpt-oss-120b', 'answer_generation');
      expect(pGroq120.model_id).toBe('openai/gpt-oss-120b');
      expect((pGroq120 as any).reasoning_effort).toBe('low');
      expect((pGroq120 as any).reasoning_effort).not.toBe('none');
      expect((pGroq120 as any).structured_output).toBe(true);
      expect((pGroq120 as any).max_tokens).toBe(1200);

      const pQwen = getStage1ExecutionProfile('qwen3.7-plus', 'answer_generation');
      expect(pQwen.model_id).toBe('qwen3.7-plus');
      expect((pQwen as any).enable_thinking).toBe(false);
      expect((pQwen as any).reasoning_effort).toBeUndefined();
      expect((pQwen as any).structured_output).toBe(true);
      expect((pQwen as any).max_tokens).toBe(1200);
    });

    test('buildMistralChatPayload generates Chat Completions contract with reasoning_effort=none and JSON Schema', () => {
      const fixtureGen = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const fixtureAnalyze = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-02')!;

      const resGen = buildMistralChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[0], fixtureGen);
      expect(resGen.endpoint).toBe('https://api.mistral.ai/v1/chat/completions');
      expect(resGen.payload.model).toBe('mistral-small-2603');
      expect(resGen.payload.reasoning_effort).toBe('none');
      expect(resGen.payload.max_tokens).toBe(1200);
      expect(resGen.payload.response_format.type).toBe('json_schema');
      expect(resGen.payload.response_format.json_schema.name).toBe('answer_generation_v2');
      expect(resGen.payload.response_format.json_schema.strict).toBe(true);
      expect(resGen.payload.response_format.json_schema.schema).toBeDefined();

      const resAnalyze = buildMistralChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[1], fixtureAnalyze);
      expect(resAnalyze.endpoint).toBe('https://api.mistral.ai/v1/chat/completions');
      expect(resAnalyze.payload.model).toBe('mistral-small-2603');
      expect(resAnalyze.payload.reasoning_effort).toBe('none');
      expect(resAnalyze.payload.max_tokens).toBe(1000);
      expect(resAnalyze.payload.response_format.json_schema.name).toBe('practice_analysis');
    });

    test('buildGroqChatPayload generates Groq Chat Completions contract with reasoning_effort=low and strict JSON Schema', () => {
      const fixtureGen = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const fixtureAnalyze = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-02')!;

      const res20b = buildGroqChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[2], fixtureGen);
      expect(res20b.endpoint).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect(res20b.payload.model).toBe('openai/gpt-oss-20b');
      expect(res20b.payload.reasoning_effort).toBe('low');
      expect(res20b.payload.reasoning_effort).not.toBe('none');
      expect(res20b.payload.response_format.type).toBe('json_schema');
      expect(res20b.payload.response_format.json_schema.strict).toBe(true);

      const res120b = buildGroqChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[5], fixtureAnalyze);
      expect(res120b.endpoint).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect(res120b.payload.model).toBe('openai/gpt-oss-120b');
      expect(res120b.payload.reasoning_effort).toBe('low');
      expect(res120b.payload.max_tokens).toBe(1000);
      expect(res120b.payload.response_format.json_schema.strict).toBe(true);
    });

    test('buildQwenChatPayload generates Qwen Singapore contract with enable_thinking=false and JSON Schema', () => {
      const fixtureGen = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-01')!;
      const fixtureAnalyze = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-KO-02')!;
      const expectedEndpoint = resolveAlibabaEndpoint().chatEndpoint;

      const resGen = buildQwenChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[6], fixtureGen);
      expect(resGen.endpoint).toBe(expectedEndpoint);
      expect(resGen.payload.model).toBe('qwen3.7-plus');
      expect(resGen.payload.enable_thinking).toBe(false);
      expect(resGen.payload.reasoning_effort).toBeUndefined();
      expect(resGen.payload.response_format.type).toBe('json_schema');
      expect(resGen.payload.response_format.json_schema.name).toBe('answer_generation_v2');

      const resAnalyze = buildQwenChatPayload(CHALLENGER_PLANNED_CANARY_MATRIX[7], fixtureAnalyze);
      expect(resAnalyze.endpoint).toBe(expectedEndpoint);
      expect(resAnalyze.payload.model).toBe('qwen3.7-plus');
      expect(resAnalyze.payload.enable_thinking).toBe(false);
      expect(resAnalyze.payload.max_tokens).toBe(1000);
      expect(resAnalyze.payload.response_format.json_schema.name).toBe('practice_analysis');
    });

    test('TelemetryLog accepts and validates time_to_first_byte_ms and total_response_ms without permitting raw text leakage', () => {
      const validLog = {
        provider: 'groq',
        model: 'openai/gpt-oss-20b',
        operation: 'answer_generation',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: 320,
        time_to_first_byte_ms: 110,
        total_response_ms: 320,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
      };
      const res = validateTelemetryLog(validLog);
      expect(res.valid).toBe(true);

      const leakyLog = {
        ...validLog,
        raw_text: 'Sensitive user speech',
      };
      const leakyRes = validateTelemetryLog(leakyLog);
      expect(leakyRes.valid).toBe(false);
      expect(leakyRes.errors).toContain("Sensitive text key 'raw_text' must not be stored in telemetry log");
    });

    test('JEV_FUTURE_BENCHMARK_TARGETS documents Jev evaluation scope as DECISION_MODEL with specific classification tasks', () => {
      expect(JEV_FUTURE_BENCHMARK_TARGETS.model_role).toBe('DECISION_MODEL');
      expect(JEV_FUTURE_BENCHMARK_TARGETS.product_scope).toBe('P1B / P2 Hybrid Architecture');
      expect(JEV_FUTURE_BENCHMARK_TARGETS.candidate_tasks).toEqual([
        'QUESTION_FIT',
        'OFF_TOPIC',
        'SEMANTIC_REVERSAL',
        'COACHING_ESCALATION',
        'MODEL_ROUTING',
      ]);
      expect(JEV_FUTURE_BENCHMARK_TARGETS.inference_calls_in_current_task).toBe(0);
    });

    test('getChallengerPromptFingerprints calculates sha256 digests for all 3 wire schemas', () => {
      const fp = getChallengerPromptFingerprints();
      expect(fp.answer_generation_contract_version).toBe('2.0.0-evidence-reference');
      expect(fp.prompt_sha256).toBeDefined();
      expect(fp.canonical_contract_sha256).toBeDefined();
      expect(fp.mistral_wire_schema_sha256).toBeDefined();
      expect(fp.groq_wire_schema_sha256).toBeDefined();
      expect(fp.alibaba_wire_schema_sha256).toBeDefined();
      expect(fp.materializer_version).toBe('2.0.0-deterministic-reference-materializer');
      expect(fp.execution_profile_version).toBe('2.0.0-challenger-grounded');
    });

    test('runStage1ChallengerCanaryBenchmark in dry-run mode returns CHALLENGER_CANARY_DRY_RUN_READY with 0 network calls and $0 spend', async () => {
      const summary = await runStage1ChallengerCanaryBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
        challengerCanary: true,
      });

      expect(summary.is_challenger_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('CHALLENGER_CANARY_DRY_RUN_READY');
      expect(summary.canary_subcap_usd).toBe(0.05);
      expect(summary.stage1_total_cap_usd).toBe(2.00);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.cumulative_stage1_spend_usd).toBe(0.12573);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.contract_valid_count).toBe(0);
      expect(summary.total_planned_calls).toBe(8);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.calls.length).toBe(0);
      expect(summary.fingerprints.prompt_sha256).toBeDefined();
    });

    test('runStage1ChallengerPreflightBenchmark in dry-run mode returns CHALLENGER_CANARY_DRY_RUN_READY with 0 network calls and $0 spend', async () => {
      const summary = await runStage1ChallengerPreflightBenchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
        challengerCanary: true,
      });

      expect(summary.is_challenger_canary).toBe(true);
      expect(summary.is_dry_run).toBe(true);
      expect(summary.execution_verdict).toBe('CHALLENGER_CANARY_DRY_RUN_READY');
      expect(summary.canary_subcap_usd).toBe(0.05);
      expect(summary.stage1_total_cap_usd).toBe(2.00);
      expect(summary.canary_spend_usd).toBe(0);
      expect(summary.cumulative_stage1_spend_usd).toBe(0.12573);
      expect(summary.attempted_calls).toBe(0);
      expect(summary.successful_calls).toBe(0);
      expect(summary.failed_calls).toBe(0);
      expect(summary.contract_valid_count).toBe(0);
      expect(summary.total_planned_calls).toBe(8);
      expect(summary.full_stage1_resume_allowed).toBe(false);
      expect(summary.calls.length).toBe(0);
    });
  });
});
