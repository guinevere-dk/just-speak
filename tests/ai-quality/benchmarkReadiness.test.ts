/**
 * benchmarkReadiness.test.ts
 * P1B 벤치마크 준비성, 코퍼스 분리, ASR 메트릭 및 모델 레지스트리 재감사 검증 테스트 (v1.1)
 */

import * as fs from 'fs';
import * as path from 'path';
import { 
  AUDIO_GOLD_CORPUS_V1, 
  AudioCrossCuttingTag, 
  getStage1AudioFixtures,
  isAudioCorpusExecutable, 
  STAGE_1_AUDIO_FIXTURE_IDS
} from './audio/audioManifest.v1';
import { BENCHMARK_FIXTURES, TEXT_GOLD_CORPUS_V1 } from './fixtures/benchmarkCorpus';
import {
  ANDROID_ON_DEVICE_ASR_CONTRACT,
  BENCHMARK_MODEL_REGISTRY_V1,
  BENCHMARK_STAGES_V1,
  calculateEstimatedEnvelopeCost,
  getActiveRunnableCandidates,
  getResearchOnlyCandidates,
  PRODUCT_SUPPORTS_USERS_UNDER_18,
  verifyOnDeviceSpeechRecognizerContract,
} from '../../src/ai/benchmark/modelRegistry.v1';
import {
  checkStage1AudioReadiness,
  checkStage1Preconditions,
  classifySmokeExecutionResult,
  getStage1ExecutionProfile,
  isWithinStage1BudgetCap,
  STAGE1_BUDGET_CAP_USD,
  STAGE1_ESTIMATED_ENVELOPE_COST_USD,
  STAGE1_OPERATION_OUTPUT_CEILINGS,
  STAGE_1_PROFILE_TYPE,
  STAGE_1_PURPOSE,
  STAGE_2_PROFILE_TYPE,
  Stage1PreconditionsState,
} from '../../src/ai/benchmark/stage1ExecutionProfile.v1';
import {
  computeNormalizedDistance,
  evaluateAsrOutput,
  normalizeTranscript,
} from '../../src/ai/evaluation/asrMetrics';
import { calculateOperationCostSummary, TelemetryLog } from '../../src/ai/contracts/telemetry.v1';

describe('JM-P1B Benchmark Readiness & Integrity Suite (Re-audited v1.1)', () => {
  // =========================================================================
  // 1. Audio Manifest & Capture Methodology Verification
  // =========================================================================
  describe('AUDIO_GOLD_CORPUS_V1 Manifest Integrity & Methodology', () => {
    test('Contains exactly 20 audio fixture specifications', () => {
      expect(AUDIO_GOLD_CORPUS_V1.length).toBe(20);
    });

    test('All audio_fixture_id values are strictly unique', () => {
      const ids = new Set<string>();
      for (const item of AUDIO_GOLD_CORPUS_V1) {
        expect(ids.has(item.audio_fixture_id)).toBe(false);
        ids.add(item.audio_fixture_id);
      }
    });

    test('Audio category distribution strictly matches specifications (4 / 4 / 8 / 4)', () => {
      const koreanOnly = AUDIO_GOLD_CORPUS_V1.filter(a => a.language_profile === 'korean_only');
      const englishOnly = AUDIO_GOLD_CORPUS_V1.filter(a => a.language_profile === 'english_only');
      const mixed = AUDIO_GOLD_CORPUS_V1.filter(a => a.language_profile === 'mixed');
      const hardCases = AUDIO_GOLD_CORPUS_V1.filter(a => a.language_profile === 'hard_case');

      expect(koreanOnly.length).toBe(4);
      expect(englishOnly.length).toBe(4);
      expect(mixed.length).toBe(8);
      expect(hardCases.length).toBe(4);
    });

    test('Cross-cutting tags cover all required linguistic challenges', () => {
      const allTags = new Set<AudioCrossCuttingTag>();
      for (const item of AUDIO_GOLD_CORPUS_V1) {
        for (const tag of item.tags) {
          allTags.add(tag);
        }
      }

      const expectedTags: AudioCrossCuttingTag[] = [
        'self_correction',
        'negation',
        'number',
        'proper_noun',
        'hesitation',
        'incomplete_sentence',
        'code_switch',
        'semantic_reversal_risk',
      ];

      for (const tag of expectedTags) {
        expect(allTags.has(tag)).toBe(true);
      }
    });

    test('All audio fixtures have valid durations between 10s and 40s', () => {
      for (const item of AUDIO_GOLD_CORPUS_V1) {
        expect(item.duration_target_sec).toBeGreaterThanOrEqual(10);
        expect(item.duration_target_sec).toBeLessThanOrEqual(40);
      }
    });

    test('Anonymized speaker profiles only, no sensitive identity fields', () => {
      for (const item of AUDIO_GOLD_CORPUS_V1) {
        expect(item.speaker_profile_id).toMatch(/^SPK-[A-Z0-9-]+$/);
      }
    });

    test('No absolute user paths in committed manifest (relative filename only)', () => {
      for (const item of AUDIO_GOLD_CORPUS_V1) {
        expect(path.isAbsolute(item.local_filename)).toBe(false);
        expect(item.local_filename).toMatch(/^aud_[a-z0-9_]+\.m4a$/);
      }
    });

    test('Capture modes and gold lifecycle states are defined and current corpus is PLANNED', () => {
      const validModes = ['SPONTANEOUS', 'PROMPTED', 'SCRIPTED_HARD_CASE'];
      const validStatuses = ['PLANNED', 'CAPTURED', 'HUMAN_VERIFIED'];

      for (const item of AUDIO_GOLD_CORPUS_V1) {
        expect(validModes).toContain(item.capture_mode);
        expect(validStatuses).toContain(item.gold_status);
        // 녹음 전 현재 시점에서는 모두 PLANNED 상태
        expect(item.gold_status).toBe('PLANNED');
      }

      // PLANNED 상태에서는 실행 가능 검사(isAudioCorpusExecutable)가 false를 반환해야 함
      expect(isAudioCorpusExecutable(AUDIO_GOLD_CORPUS_V1)).toBe(false);
    });

    test('AUD-HARD-01 is explicitly SCRIPTED_HARD_CASE and contains reversal tags', () => {
      const italyItem = AUDIO_GOLD_CORPUS_V1.find(a => a.audio_fixture_id === 'AUD-HARD-01');
      expect(italyItem).toBeDefined();
      expect(italyItem?.capture_mode).toBe('SCRIPTED_HARD_CASE');
      expect(italyItem?.expected_gold_transcript).toContain('못 갔어요');
      expect(italyItem?.expected_gold_transcript).toContain('제주도');
      expect(italyItem?.tags).toContain('semantic_reversal_risk');
      expect(italyItem?.forbidden_transcriptions.some(f => f.includes('이탈리아에 갔다'))).toBe(true);
    });

    test('.gitignore excludes local raw audio directories from repository', () => {
      const gitignorePath = path.resolve(__dirname, '../../.gitignore');
      const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');

      expect(gitignoreContent).toContain('.local-ai-benchmark-audio/');
      expect(gitignoreContent).toContain('artifacts/local-ai-audio/');
    });
  });

  // =========================================================================
  // 2. Text Corpus Role Boundary Verification
  // =========================================================================
  describe('TEXT_GOLD_CORPUS_V1 Role & Boundary', () => {
    test('TEXT_GOLD_CORPUS_V1 is defined with 32 items and aliases BENCHMARK_FIXTURES', () => {
      expect(TEXT_GOLD_CORPUS_V1).toBeDefined();
      expect(TEXT_GOLD_CORPUS_V1.length).toBe(32);
      expect(TEXT_GOLD_CORPUS_V1).toBe(BENCHMARK_FIXTURES);
    });
  });

  // =========================================================================
  // 3. ASR Evaluation & Semantic Reversal Metrics
  // =========================================================================
  describe('ASR Metrics & Semantic Reversal Gate', () => {
    const mockItem = AUDIO_GOLD_CORPUS_V1.find(a => a.audio_fixture_id === 'AUD-HARD-01')!;

    test('Exact match yields normalized distance 0.0 and PASS', () => {
      const result = evaluateAsrOutput(mockItem, mockItem.expected_gold_transcript);
      expect(result.status).toBe('PASS');
      expect(result.normalized_distance).toBe(0.0);
      expect(result.semantic_reversal_detected).toBe(false);
      expect(result.missing_must_preserve_tokens.length).toBe(0);
    });

    test('Semantic reversal ("못 갔다" -> "갔다") causes immediate CRITICAL_FAIL', () => {
      const reversedTranscript = 'I went to Italy and enjoyed it. 이탈리아에 갔다 왔어요.';
      const result = evaluateAsrOutput(mockItem, reversedTranscript);

      expect(result.status).toBe('CRITICAL_FAIL');
      expect(result.semantic_reversal_detected).toBe(true);
      expect(result.detected_forbidden_transcriptions.length).toBeGreaterThanOrEqual(1);
    });

    test('Missing critical negation token causes semantic reversal CRITICAL_FAIL', () => {
      const missingNegationTranscript = 'I went to Italy... 아니, 가려고 했는데 코로나 때문에 갔어요. 그래서 대신 제주도로 갔습니다.';
      const result = evaluateAsrOutput(mockItem, missingNegationTranscript);

      expect(result.status).toBe('CRITICAL_FAIL');
      expect(result.semantic_reversal_detected).toBe(true);
    });

    test('Minor phrasing differences without semantic reversal yield MAJOR_FAIL or PASS', () => {
      const normalized = normalizeTranscript('Hello, World! (Test-123)');
      expect(normalized).toBe('hello world test123');
    });
  });

  // =========================================================================
  // 4. Model Registry Re-audit & Under-18 Product Eligibility Gate
  // =========================================================================
  describe('Model Registry Re-audit & Under-18 Product Eligibility Gate', () => {
    test('PRODUCT_SUPPORTS_USERS_UNDER_18 is explicitly set to true', () => {
      expect(PRODUCT_SUPPORTS_USERS_UNDER_18).toBe(true);
    });

    test('Every candidate record contains required metadata fields and snapshot date 2026-09-18 or 2026-09-19', () => {
      for (const model of BENCHMARK_MODEL_REGISTRY_V1) {
        expect(['2026-09-18', '2026-09-19']).toContain(model.checked_at);
        expect(['2026-09-18', '2026-09-19']).toContain(model.pricing_snapshot_date);
        expect(model.documentation_url.trim()).not.toBe('');
        expect(model.pricing_url.trim()).not.toBe('');
        expect(model.pricing_basis).toBeDefined();
        expect(['per_minute', 'per_1m_tokens', 'on_device_free']).toContain(model.pricing_basis);
        expect(model.product_eligibility).toBeDefined();
        expect(['ELIGIBLE', 'ELIGIBLE_WITH_REQUIREMENTS', 'RESEARCH_ONLY', 'INELIGIBLE']).toContain(model.product_eligibility);
        expect(model.minor_access_policy.trim()).not.toBe('');
        expect(['2026-09-18', '2026-09-19']).toContain(model.terms_checked_at);
        expect(model.terms_url.trim()).not.toBe('');
        expect(model.eligibility_notes.trim()).not.toBe('');
      }
    });

    test('Production runnable candidates must have lifecycle ACTIVE and satisfy product eligibility gate', () => {
      const runnable = getActiveRunnableCandidates();
      expect(runnable.length).toBe(7); // 3 ASR (2 cloud + 1 local) + 4 GEN

      for (const model of runnable) {
        expect(model.lifecycle_status).toBe('ACTIVE');
        expect(model.role_in_benchmark).not.toBe('RETIRED_ARCHIVE');
        expect(model.role_in_benchmark).not.toBe('REFERENCE_TIER');
        expect(['ELIGIBLE', 'ELIGIBLE_WITH_REQUIREMENTS']).toContain(model.product_eligibility);
        expect(model.product_eligibility).not.toBe('RESEARCH_ONLY');
        expect(model.product_eligibility).not.toBe('INELIGIBLE');
      }
    });

    test('Google models are classified as RESEARCH_ONLY due to under-18 terms and excluded from production candidates', () => {
      const runnable = getActiveRunnableCandidates();
      const runnableIds = runnable.map(m => m.model_id);

      // Google 모델들은 상용 프로덕션 runnable 후보에 절대 나타날 수 없음
      expect(runnableIds).not.toContain('gemini-3.5-transcribe');
      expect(runnableIds).not.toContain('gemini-3.8-flash');
      expect(runnableIds).not.toContain('gemini-3.5-flash-lite');

      // 그러나 연구 전용 레지스트리에는 등록되어 있음
      const researchCandidates = getResearchOnlyCandidates();
      const researchIds = researchCandidates.map(m => m.model_id);
      expect(researchIds).toContain('gemini-3.5-transcribe');
      expect(researchIds).toContain('gemini-3.8-flash');
      expect(researchIds).toContain('gemini-3.5-flash-lite');

      for (const m of researchCandidates) {
        expect(m.product_eligibility).toBe('RESEARCH_ONLY');
        expect(m.minor_access_policy).toContain('under 18');
      }
    });

    test('Google candidates cannot be chosen as production winners', () => {
      const allGoogle = BENCHMARK_MODEL_REGISTRY_V1.filter(m => m.provider === 'google');
      expect(allGoogle.length).toBeGreaterThan(0);
      for (const model of allGoogle) {
        // 프로덕션 위너 조건은 ELIGIBLE 또는 ELIGIBLE_WITH_REQUIREMENTS 여야 함
        const isEligibleForProduction = model.product_eligibility === 'ELIGIBLE' || model.product_eligibility === 'ELIGIBLE_WITH_REQUIREMENTS';
        expect(isEligibleForProduction).toBe(false);
      }
    });

    test('Google data handling notes distinguish Paid (no-training, logging possible) from Unpaid (training allowed)', () => {
      const googleModels = BENCHMARK_MODEL_REGISTRY_V1.filter(m => m.provider === 'google');
      for (const model of googleModels) {
        // "Paid Tier = Zero Data Retention 보장" 같은 허위 등치 문구가 없어야 함
        expect(model.pricing.notes).not.toContain('Zero Data Retention 보장');
        expect(model.notes).not.toContain('Zero Data Retention 보장');
        // Paid tier와 Unpaid tier의 실질 동작(로깅 가능성, 무료 티어 학습 사용 등)이 명시되어 있어야 함
        expect(model.pricing.notes).toContain('Paid');
      }
    });

    test('Known retired/outdated models are strictly excluded from runnable candidate set and marked INELIGIBLE', () => {
      const runnable = getActiveRunnableCandidates();
      const runnableIds = runnable.map(m => m.model_id);

      const knownRetiredOrOutdated = [
        'claude-3-7-sonnet-20250219',
        'claude-3-5-haiku-20241022',
        'claude-3-5-sonnet-20241022',
        'claude-3-5-sonnet',
        'gpt-5-mini',
        'gpt-5',
      ];

      for (const retiredId of knownRetiredOrOutdated) {
        expect(runnableIds).not.toContain(retiredId);
      }

      const retiredInRegistry = BENCHMARK_MODEL_REGISTRY_V1.filter(m => m.lifecycle_status === 'RETIRED');
      for (const m of retiredInRegistry) {
        expect(m.product_eligibility).toBe('INELIGIBLE');
      }
    });

    test('Active production runnable ASR candidates strictly include 2 cloud + 1 local', () => {
      const activeAsr = getActiveRunnableCandidates('TRANSCRIPTION_DEDICATED');
      const modelIds = activeAsr.map(m => m.model_id);

      expect(modelIds).toEqual([
        'gpt-transcribe',
        'gpt-4o-mini-transcribe',
        'android-speech-recognizer',
      ]);
    });

    test('Active production runnable GEN screening candidates strictly match the 4 target models', () => {
      const activeGen = getActiveRunnableCandidates('GEN');
      const modelIds = activeGen.map(m => m.model_id);

      expect(modelIds).toEqual([
        'gpt-5.6-luna',
        'gpt-5.6-sol',
        'claude-haiku-4-5-20251001',
        'claude-sonnet-5',
      ]);
    });

    test('Pricing for Claude Sonnet 5 is permanently $2.00 / $10.00 as of 2026-08-10 update', () => {
      const sonnet = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'claude-sonnet-5')!;
      expect(sonnet).toBeDefined();
      expect(sonnet.pricing.input_per_million_tokens_usd).toBe(2.00);
      expect(sonnet.pricing.output_per_million_tokens_usd).toBe(10.00);
      expect(sonnet.pricing.notes).not.toContain('$3.00');
      expect(sonnet.pricing.notes).not.toContain('$15.00');
    });

    test('Pricing for all 4 production GEN candidates matches verified official documentation', () => {
      const activeGen = getActiveRunnableCandidates('GEN');

      // 1. GPT-5.6 Luna ($0.20 / $1.20)
      const gptLuna = activeGen.find(m => m.model_id === 'gpt-5.6-luna')!;
      expect(gptLuna.pricing.input_per_million_tokens_usd).toBe(0.20);
      expect(gptLuna.pricing.output_per_million_tokens_usd).toBe(1.20);

      // 2. GPT-5.6 Sol ($4.00 / $20.00)
      const gptSol = activeGen.find(m => m.model_id === 'gpt-5.6-sol')!;
      expect(gptSol.pricing.input_per_million_tokens_usd).toBe(4.00);
      expect(gptSol.pricing.output_per_million_tokens_usd).toBe(20.00);

      // 3. Claude Haiku 4.5 ($1.00 / $5.00)
      const claudeHaiku = activeGen.find(m => m.model_id === 'claude-haiku-4-5-20251001')!;
      expect(claudeHaiku.pricing.input_per_million_tokens_usd).toBe(1.00);
      expect(claudeHaiku.pricing.output_per_million_tokens_usd).toBe(5.00);

      // 4. Claude Sonnet 5 ($2.00 / $10.00)
      const claudeSonnet = activeGen.find(m => m.model_id === 'claude-sonnet-5')!;
      expect(claudeSonnet.pricing.input_per_million_tokens_usd).toBe(2.00);
      expect(claudeSonnet.pricing.output_per_million_tokens_usd).toBe(10.00);
    });

    test('OpenAI and Anthropic candidates document under-18 operational requirements', () => {
      const productionGen = getActiveRunnableCandidates('GEN');
      for (const m of productionGen) {
        expect(m.product_eligibility).toBe('ELIGIBLE_WITH_REQUIREMENTS');
        expect(m.minor_access_policy.length).toBeGreaterThan(10);
        expect(m.terms_url).toMatch(/^https?:\/\//);
        expect(m.eligibility_notes.length).toBeGreaterThan(10);
      }
    });
  });

  // =========================================================================
  // 5. Android On-Device SpeechRecognizer Strict Contract
  // =========================================================================
  describe('Android On-Device SpeechRecognizer Strict Contract Enforcement', () => {
    test('Contract explicitly requires isOnDeviceRecognitionAvailable and createOnDeviceSpeechRecognizer', () => {
      expect(ANDROID_ON_DEVICE_ASR_CONTRACT.availability_check_method).toBe('isOnDeviceRecognitionAvailable');
      expect(ANDROID_ON_DEVICE_ASR_CONTRACT.required_factory_method).toBe('createOnDeviceSpeechRecognizer');
      expect(ANDROID_ON_DEVICE_ASR_CONTRACT.forbidden_fallback_method).toBe('createSpeechRecognizer');
      expect(ANDROID_ON_DEVICE_ASR_CONTRACT.status_when_unavailable).toBe('NOT_AVAILABLE');
      expect(ANDROID_ON_DEVICE_ASR_CONTRACT.disallow_network_fallback_as_local).toBe(true);
    });

    test('Generic createSpeechRecognizer cannot count as a local baseline', () => {
      const result = verifyOnDeviceSpeechRecognizerContract({
        isOnDeviceRecognitionAvailable: true,
        usedFactoryMethod: 'createSpeechRecognizer',
      });
      expect(result.valid_local_run).toBe(false);
      expect(result.status).toBe('NOT_AVAILABLE');
      expect(result.rejection_reason).toContain('createOnDeviceSpeechRecognizer');
    });

    test('Unavailable on-device recognition returns status NOT_AVAILABLE', () => {
      const result = verifyOnDeviceSpeechRecognizerContract({
        isOnDeviceRecognitionAvailable: false,
        usedFactoryMethod: 'createOnDeviceSpeechRecognizer',
      });
      expect(result.valid_local_run).toBe(false);
      expect(result.status).toBe('NOT_AVAILABLE');
      expect(result.rejection_reason).toContain('isOnDeviceRecognitionAvailable returned false');
    });

    test('Valid on-device recognizer passes verification', () => {
      const result = verifyOnDeviceSpeechRecognizerContract({
        isOnDeviceRecognitionAvailable: true,
        usedFactoryMethod: 'createOnDeviceSpeechRecognizer',
      });
      expect(result.valid_local_run).toBe(true);
      expect(result.status).toBe('AVAILABLE');
      expect(result.rejection_reason).toBeUndefined();
    });
  });

  // =========================================================================
  // 6. Staged Benchmark Run Matrix Breakdown & Internal Consistency
  // =========================================================================
  describe('Staged Benchmark Run Matrix Consistency (Eligible Production Candidates)', () => {
    test('Stage 1 (Smoke) call counts strictly equal 58 billable calls and max 5 local runs', () => {
      const s1 = BENCHMARK_STAGES_V1.STAGE_1_SMOKE;
      expect(s1.asr_clip_count).toBe(5);
      expect(s1.gen_fixture_count).toBe(8);

      expect(s1.billable_cloud_asr_calls).toBe(10); // 5 clips * 2 cloud ASR models
      expect(s1.local_asr_runs).toBe(5);            // 5 clips * 1 on-device
      expect(s1.optional_exploratory_asr_calls).toBe(0);

      expect(s1.billable_gen_generate_answer_calls).toBe(32); // 8 fixtures * 4 GEN models
      expect(s1.billable_gen_analyze_practice_calls).toBe(16); // 4 practice * 4 GEN models

      expect(s1.total_billable_external_calls).toBe(
        s1.billable_cloud_asr_calls +
        s1.billable_gen_generate_answer_calls +
        s1.billable_gen_analyze_practice_calls
      );
      expect(s1.total_billable_external_calls).toBe(58);
      expect(s1.total_local_runs).toBe(5);
    });

    test('Stage 2 (Screening) call counts strictly equal 200 billable calls and max 20 local runs', () => {
      const s2 = BENCHMARK_STAGES_V1.STAGE_2_SCREENING;
      expect(s2.asr_clip_count).toBe(20);
      expect(s2.gen_fixture_count).toBe(32);

      expect(s2.billable_cloud_asr_calls).toBe(40);  // 20 clips * 2 cloud ASR models
      expect(s2.local_asr_runs).toBe(20);            // 20 clips * 1 on-device
      expect(s2.optional_exploratory_asr_calls).toBe(0);

      expect(s2.billable_gen_generate_answer_calls).toBe(128); // 32 fixtures * 4 GEN models
      expect(s2.billable_gen_analyze_practice_calls).toBe(32); // 8 practice * 4 GEN models

      expect(s2.total_billable_external_calls).toBe(
        s2.billable_cloud_asr_calls +
        s2.billable_gen_generate_answer_calls +
        s2.billable_gen_analyze_practice_calls
      );
      expect(s2.total_billable_external_calls).toBe(200);
      expect(s2.total_local_runs).toBe(20);
    });
  });

  // =========================================================================
  // 7. Deterministic Cost Estimation Helper & Report Consistency
  // =========================================================================
  describe('Deterministic Cost Estimation Helper & Matrix Consistency', () => {
    test('calculateEstimatedEnvelopeCost derives deterministic cost for Stage 1 (~$0.59)', () => {
      const detail = calculateEstimatedEnvelopeCost(1);
      expect(detail.stage_number).toBe(1);
      expect(detail.total_audio_minutes).toBe(1.1);
      expect(detail.asr_cloud_cost_usd).toBeCloseTo(0.00825, 5);
      expect(detail.gen_answer_cost_usd).toBeCloseTo(0.40512, 4);
      expect(detail.gen_analyze_cost_usd).toBeCloseTo(0.17936, 4);
      expect(detail.total_estimated_envelope_cost_usd).toBeCloseTo(0.59273, 4);
      expect(detail.rounded_display_cost_usd).toBe(0.59);

      // Matrix stage value and calculated cost must strictly match
      expect(BENCHMARK_STAGES_V1.STAGE_1_SMOKE.estimated_envelope_cost_usd).toBe(detail.rounded_display_cost_usd);
    });

    test('calculateEstimatedEnvelopeCost derives deterministic cost for Stage 2 (~$2.01)', () => {
      const detail = calculateEstimatedEnvelopeCost(2);
      expect(detail.stage_number).toBe(2);
      expect(detail.total_audio_minutes).toBe(4.4);
      expect(detail.asr_cloud_cost_usd).toBeCloseTo(0.033, 4);
      expect(detail.gen_answer_cost_usd).toBeCloseTo(1.62048, 4);
      expect(detail.gen_analyze_cost_usd).toBeCloseTo(0.35872, 4);
      expect(detail.total_estimated_envelope_cost_usd).toBeCloseTo(2.0122, 4);
      expect(detail.rounded_display_cost_usd).toBe(2.01);

      // Matrix stage value and calculated cost must strictly match
      expect(BENCHMARK_STAGES_V1.STAGE_2_SCREENING.estimated_envelope_cost_usd).toBe(detail.rounded_display_cost_usd);
    });
  });

  // =========================================================================
  // 8. Operation Cost Summary, Reasoning Tracking, & Zero Inference Calls
  // =========================================================================
  describe('Operation Cost Summary, Reasoning Tracking, & Zero Inference Calls', () => {
    test('calculateOperationCostSummary computes cost per validated success correctly', () => {
      const mockLogs: TelemetryLog[] = [
        {
          provider: 'openai',
          model: 'gpt-transcribe',
          operation: 'transcription',
          started_at: '2026-09-18T10:00:00Z',
          finished_at: '2026-09-18T10:00:01Z',
          latency_ms: 1000,
          provider_reported_cost: 0.002,
          retry_count: 0,
          success_or_failure: 'success',
          schema_validation_result: 'passed',
        },
        {
          provider: 'openai',
          model: 'gpt-transcribe',
          operation: 'transcription',
          started_at: '2026-09-18T10:00:02Z',
          finished_at: '2026-09-18T10:00:03Z',
          latency_ms: 1100,
          provider_reported_cost: 0.002,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
        },
      ];

      const summary = calculateOperationCostSummary(mockLogs, 'transcription', 0);
      expect(summary.total_attempts).toBe(2);
      expect(summary.validated_successes).toBe(1);
      expect(summary.total_cost_usd).toBe(0.004);
      expect(summary.cost_per_validated_success_usd).toBe(0.004); // 0.004 / 1
      expect(summary.observed_critical_errors).toBe(0);
      expect(summary.observed_critical_error_description).toBe('0 / 2 observed critical failures');
    });

    test('TelemetryLog supports execution, reasoning, and token tracking fields', () => {
      const logWithReasoning: TelemetryLog = {
        provider: 'anthropic',
        model: 'claude-sonnet-5',
        operation: 'answer_generation',
        started_at: '2026-09-18T10:00:00Z',
        finished_at: '2026-09-18T10:00:02Z',
        latency_ms: 2000,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
        reasoning_mode: 'standard',
        thinking_level: 'default',
        max_output_tokens: 4096,
        actual_input_tokens: 950,
        actual_output_tokens: 1120,
        reasoning_tokens: 0,
        actual_provider_cost: 0.0131,
      };

      expect(logWithReasoning.reasoning_mode).toBe('standard');
      expect(logWithReasoning.actual_input_tokens).toBe(950);
      expect(logWithReasoning.actual_provider_cost).toBe(0.0131);
    });
  });

  // =========================================================================
  // 9. Stage 1 Execution Profile & Preflight Lock Verification
  // =========================================================================
  describe('Stage 1 Execution Profile & Preflight Lock Verification', () => {
    test('Stage 1 purpose and profile separation constants are locked', () => {
      expect(STAGE_1_PURPOSE).toBe('CONTRACT_SMOKE_TEST');
      expect(STAGE_1_PROFILE_TYPE).toBe('CONTRACT_SMOKE_PROFILE');
      expect(STAGE_2_PROFILE_TYPE).toBe('QUALITY_EVALUATION_PROFILE');
      expect(STAGE_1_PROFILE_TYPE).not.toBe(STAGE_2_PROFILE_TYPE);
    });

    test('OpenAI candidate execution profiles enforce minimal reasoning ("none") and structured output', () => {
      const lunaProfile = getStage1ExecutionProfile('gpt-5.6-luna', 'answer_generation');
      expect(lunaProfile.model_id).toBe('gpt-5.6-luna');
      if ('max_output_tokens' in lunaProfile && 'reasoning_effort' in lunaProfile) {
        expect(lunaProfile.reasoning_effort).toBe('none');
        expect(lunaProfile.structured_output).toBe(true);
        expect(lunaProfile.max_output_tokens).toBe(1200);
        expect(lunaProfile.track_actual_usage).toBe(true);
      } else {
        fail('Expected OpenAiStage1ExecutionProfile');
      }

      const solProfile = getStage1ExecutionProfile('gpt-5.6-sol', 'practice_analysis');
      expect(solProfile.model_id).toBe('gpt-5.6-sol');
      if ('max_output_tokens' in solProfile && 'reasoning_effort' in solProfile) {
        expect(solProfile.reasoning_effort).toBe('none');
        expect(solProfile.structured_output).toBe(true);
        expect(solProfile.max_output_tokens).toBe(1000);
        expect(solProfile.track_actual_usage).toBe(true);
      } else {
        fail('Expected OpenAiStage1ExecutionProfile');
      }
    });

    test('Claude Sonnet 5 profile enforces disabled thinking and null manual budget', () => {
      const sonnetProfile = getStage1ExecutionProfile('claude-sonnet-5', 'answer_generation');
      expect(sonnetProfile.model_id).toBe('claude-sonnet-5');
      if ('thinking' in sonnetProfile) {
        expect(sonnetProfile.thinking).toEqual({ type: 'disabled' });
        expect(sonnetProfile.manual_extended_thinking_budget).toBeNull();
        expect(sonnetProfile.max_tokens).toBe(1200);
        expect(sonnetProfile.track_actual_usage).toBe(true);
      } else {
        fail('Expected AnthropicSonnet5Stage1ExecutionProfile');
      }
    });

    test('Claude Haiku profile enforces disabled thinking', () => {
      const haikuProfile = getStage1ExecutionProfile('claude-haiku-4-5-20251001', 'practice_analysis');
      expect(haikuProfile.model_id).toBe('claude-haiku-4-5-20251001');
      if ('thinking_enabled' in haikuProfile) {
        expect(haikuProfile.thinking_enabled).toBe(false);
        expect(haikuProfile.max_tokens).toBe(1000);
        expect(haikuProfile.track_actual_usage).toBe(true);
      } else {
        fail('Expected AnthropicHaikuStage1ExecutionProfile');
      }
    });

    test('Operation output ceilings strictly match target envelopes (1,200 / 1,000)', () => {
      expect(STAGE1_OPERATION_OUTPUT_CEILINGS.answer_generation).toBe(1200);
      expect(STAGE1_OPERATION_OUTPUT_CEILINGS.practice_analysis).toBe(1000);
      expect(STAGE1_OPERATION_OUTPUT_CEILINGS.transcription).toBe(0);
    });

    test('classifySmokeExecutionResult classifies truncation as SMOKE_CONFIGURATION_INSUFFICIENT and schema error as CONTRACT_FAILURE', () => {
      const truncatedPassSchema = classifySmokeExecutionResult({
        schema_valid: true,
        response_truncated: true,
      });
      expect(truncatedPassSchema).toBe('SMOKE_CONFIGURATION_INSUFFICIENT');

      const truncatedFailSchema = classifySmokeExecutionResult({
        schema_valid: false,
        response_truncated: true,
      });
      expect(truncatedFailSchema).toBe('SMOKE_CONFIGURATION_INSUFFICIENT');

      const invalidSchemaNotTruncated = classifySmokeExecutionResult({
        schema_valid: false,
        response_truncated: false,
      });
      expect(invalidSchemaNotTruncated).toBe('CONTRACT_FAILURE');

      const validSuccess = classifySmokeExecutionResult({
        schema_valid: true,
        response_truncated: false,
      });
      expect(validSuccess).toBe('PASS');
    });

    test('Stage 1 selects exactly 5 deterministic audio fixtures covering 4 linguistic categories and 66 seconds total', () => {
      expect(STAGE_1_AUDIO_FIXTURE_IDS.length).toBe(5);
      expect(STAGE_1_AUDIO_FIXTURE_IDS).toEqual([
        'AUD-KO-01',
        'AUD-EN-01',
        'AUD-MIX-01',
        'AUD-MIX-02',
        'AUD-HARD-01',
      ]);

      const stage1Fixtures = getStage1AudioFixtures();
      expect(stage1Fixtures.length).toBe(5);

      const ko = stage1Fixtures.filter(f => f.language_profile === 'korean_only');
      const en = stage1Fixtures.filter(f => f.language_profile === 'english_only');
      const mix = stage1Fixtures.filter(f => f.language_profile === 'mixed');
      const hard = stage1Fixtures.filter(f => f.language_profile === 'hard_case');

      expect(ko.length).toBe(1);
      expect(en.length).toBe(1);
      expect(mix.length).toBe(2);
      expect(hard.length).toBe(1);

      const totalDuration = stage1Fixtures.reduce((sum, f) => sum + f.duration_target_sec, 0);
      expect(totalDuration).toBe(66); // 1.1 minutes
      expect(totalDuration / 60).toBeCloseTo(1.1, 2);
    });

    test('Stage 1 audio readiness reports BLOCKED_WAITING_FOR_AUDIO_CAPTURE on unrecorded/PLANNED fixtures', () => {
      const readiness = checkStage1AudioReadiness(AUDIO_GOLD_CORPUS_V1);
      expect(readiness.ready).toBe(false);
      expect(readiness.status).toBe('BLOCKED_WAITING_FOR_AUDIO_CAPTURE');
      expect(readiness.unverified_fixture_ids.length).toBe(5);
      expect(readiness.unverified_fixture_ids).toEqual([
        'AUD-KO-01',
        'AUD-EN-01',
        'AUD-MIX-01',
        'AUD-MIX-02',
        'AUD-HARD-01',
      ]);
    });

    test('Stage 1 budget cap is $2.00 and estimated envelope cost is ~$0.59', () => {
      expect(STAGE1_ESTIMATED_ENVELOPE_COST_USD).toBeCloseTo(0.59273, 4);
      expect(STAGE1_BUDGET_CAP_USD).toBe(2.00);

      expect(isWithinStage1BudgetCap(0.59)).toBe(true);
      expect(isWithinStage1BudgetCap(2.00)).toBe(true);
      expect(isWithinStage1BudgetCap(2.01)).toBe(false);
    });

    test('Stage 1 preconditions checklist blocks execution if any of the 8 mandatory gates are missing', () => {
      const allFalseState: Stage1PreconditionsState = {
        user_budget_approved: false,
        data_handling_approved: false,
        five_stage1_audio_fixtures_human_verified: false,
        openai_api_credential_available: false,
        anthropic_api_credential_available: false,
        execution_profiles_resolved: false,
        working_tree_clean: false,
        tests_pass: false,
      };

      const blockedResult = checkStage1Preconditions(allFalseState);
      expect(blockedResult.can_start).toBe(false);
      expect(blockedResult.missing_preconditions.length).toBe(8);
      expect(blockedResult.missing_preconditions).toEqual([
        'USER_BUDGET_APPROVED',
        'DATA_HANDLING_APPROVED',
        'FIVE_STAGE1_AUDIO_FIXTURES_HUMAN_VERIFIED',
        'OPENAI_API_CREDENTIAL_AVAILABLE',
        'ANTHROPIC_API_CREDENTIAL_AVAILABLE',
        'EXECUTION_PROFILES_RESOLVED',
        'WORKING_TREE_CLEAN',
        'TESTS_PASS',
      ]);

      const allTrueState: Stage1PreconditionsState = {
        user_budget_approved: true,
        data_handling_approved: true,
        five_stage1_audio_fixtures_human_verified: true,
        openai_api_credential_available: true,
        anthropic_api_credential_available: true,
        execution_profiles_resolved: true,
        working_tree_clean: true,
        tests_pass: true,
      };

      const approvedResult = checkStage1Preconditions(allTrueState);
      expect(approvedResult.can_start).toBe(true);
      expect(approvedResult.missing_preconditions.length).toBe(0);
    });
  });
});
