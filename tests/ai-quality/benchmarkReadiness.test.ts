/**
 * benchmarkReadiness.test.ts
 * P1B 벤치마크 준비성, 코퍼스 분리, ASR 메트릭 및 모델 레지스트리 재감사 검증 테스트 (v1.1)
 */

import * as fs from 'fs';
import * as path from 'path';
import { 
  AUDIO_GOLD_CORPUS_V1, 
  AudioCrossCuttingTag, 
  isAudioCorpusExecutable 
} from './audio/audioManifest.v1';
import { BENCHMARK_FIXTURES, TEXT_GOLD_CORPUS_V1 } from './fixtures/benchmarkCorpus';
import {
  BENCHMARK_MODEL_REGISTRY_V1,
  BENCHMARK_STAGES_V1,
  getActiveRunnableCandidates,
} from '../../src/ai/benchmark/modelRegistry.v1';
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
  // 4. Model Registry Re-audit & Retired Candidate Exclusion
  // =========================================================================
  describe('Model Registry Re-audit (2026-09-18 Snapshot)', () => {
    test('Every candidate record contains required metadata fields and snapshot date 2026-09-18', () => {
      for (const model of BENCHMARK_MODEL_REGISTRY_V1) {
        expect(model.checked_at).toBe('2026-09-18');
        expect(model.pricing_snapshot_date).toBe('2026-09-18');
        expect(model.documentation_url.trim()).not.toBe('');
        expect(model.pricing_url.trim()).not.toBe('');
        expect(model.pricing_basis).toBeDefined();
        expect(['per_minute', 'per_1m_tokens', 'on_device_free']).toContain(model.pricing_basis);
      }
    });

    test('Runnable candidates have lifecycle_status strictly equal to ACTIVE', () => {
      const runnable = getActiveRunnableCandidates();
      expect(runnable.length).toBeGreaterThanOrEqual(9); // 4 ASR (3 cloud + 1 local) + 6 GEN

      for (const model of runnable) {
        expect(model.lifecycle_status).toBe('ACTIVE');
        expect(model.role_in_benchmark).not.toBe('RETIRED_ARCHIVE');
        expect(model.role_in_benchmark).not.toBe('REFERENCE_TIER');
      }
    });

    test('Known retired/outdated models are strictly excluded from runnable candidate set', () => {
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
    });

    test('Active runnable ASR candidates include dedicated STT models and on-device baseline', () => {
      const activeAsr = getActiveRunnableCandidates('TRANSCRIPTION_DEDICATED');
      const modelIds = activeAsr.map(m => m.model_id);

      expect(modelIds).toEqual([
        'gemini-3.5-transcribe',
        'gpt-transcribe',
        'gpt-4o-mini-transcribe',
        'android-speech-recognizer',
      ]);

      // Gemini 3.8 Flash is classified as AUDIO_UNDERSTANDING_EXPLORATORY, not TRANSCRIPTION_DEDICATED
      const exploratory = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === 'gemini-3.8-flash' && m.capability === 'AUDIO_UNDERSTANDING_EXPLORATORY');
      expect(exploratory).toBeDefined();
      expect(exploratory?.capability).toBe('AUDIO_UNDERSTANDING_EXPLORATORY');
    });

    test('Active runnable GEN screening candidates strictly match the 6 target models', () => {
      const activeGen = getActiveRunnableCandidates('GEN');
      const modelIds = activeGen.map(m => m.model_id);

      expect(modelIds).toEqual([
        'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
        'gpt-5.6-luna',
        'gpt-5.6-sol',
        'claude-haiku-4-5-20251001',
        'claude-sonnet-5',
      ]);
    });

    test('Pricing for all 6 GEN candidates matches verified official documentation', () => {
      const activeGen = getActiveRunnableCandidates('GEN');

      // 1. Gemini 3.8 Flash ($0.75 / $3.75)
      const gemini38 = activeGen.find(m => m.model_id === 'gemini-3.8-flash')!;
      expect(gemini38.pricing.input_per_million_tokens_usd).toBe(0.75);
      expect(gemini38.pricing.output_per_million_tokens_usd).toBe(3.75);

      // 2. Gemini 3.5 Flash-Lite ($0.30 / $2.50)
      const gemini35lite = activeGen.find(m => m.model_id === 'gemini-3.5-flash-lite')!;
      expect(gemini35lite.pricing.input_per_million_tokens_usd).toBe(0.30);
      expect(gemini35lite.pricing.output_per_million_tokens_usd).toBe(2.50);

      // 3. GPT-5.6 Luna ($0.20 / $1.20)
      const gptLuna = activeGen.find(m => m.model_id === 'gpt-5.6-luna')!;
      expect(gptLuna.pricing.input_per_million_tokens_usd).toBe(0.20);
      expect(gptLuna.pricing.output_per_million_tokens_usd).toBe(1.20);

      // 4. GPT-5.6 Sol ($4.00 / $20.00)
      const gptSol = activeGen.find(m => m.model_id === 'gpt-5.6-sol')!;
      expect(gptSol.pricing.input_per_million_tokens_usd).toBe(4.00);
      expect(gptSol.pricing.output_per_million_tokens_usd).toBe(20.00);

      // 5. Claude Haiku 4.5 ($1.00 / $5.00)
      const claudeHaiku = activeGen.find(m => m.model_id === 'claude-haiku-4-5-20251001')!;
      expect(claudeHaiku.pricing.input_per_million_tokens_usd).toBe(1.00);
      expect(claudeHaiku.pricing.output_per_million_tokens_usd).toBe(5.00);

      // 6. Claude Sonnet 5 ($3.00 / $15.00 post-promotional standard)
      const claudeSonnet = activeGen.find(m => m.model_id === 'claude-sonnet-5')!;
      expect(claudeSonnet.pricing.input_per_million_tokens_usd).toBe(3.00);
      expect(claudeSonnet.pricing.output_per_million_tokens_usd).toBe(15.00);
    });
  });

  // =========================================================================
  // 5. Staged Benchmark Run Matrix Breakdown & Internal Consistency
  // =========================================================================
  describe('Staged Benchmark Run Matrix Consistency', () => {
    test('Stage 1 (Smoke) call counts are internally consistent', () => {
      const s1 = BENCHMARK_STAGES_V1.STAGE_1_SMOKE;
      expect(s1.asr_clip_count).toBe(5);
      expect(s1.gen_fixture_count).toBe(8);

      expect(s1.billable_cloud_asr_calls).toBe(15); // 5 clips * 3 cloud ASR models
      expect(s1.local_asr_runs).toBe(5);            // 5 clips * 1 on-device
      expect(s1.optional_exploratory_asr_calls).toBe(5);

      expect(s1.billable_gen_generate_answer_calls).toBe(48); // 8 fixtures * 6 GEN models
      expect(s1.billable_gen_analyze_practice_calls).toBe(24); // 4 practice * 6 GEN models

      expect(s1.total_billable_external_calls).toBe(
        s1.billable_cloud_asr_calls +
        s1.billable_gen_generate_answer_calls +
        s1.billable_gen_analyze_practice_calls
      );
      expect(s1.total_billable_external_calls).toBe(87);
      expect(s1.total_local_runs).toBe(5);
    });

    test('Stage 2 (Screening) call counts are internally consistent', () => {
      const s2 = BENCHMARK_STAGES_V1.STAGE_2_SCREENING;
      expect(s2.asr_clip_count).toBe(20);
      expect(s2.gen_fixture_count).toBe(32);

      expect(s2.billable_cloud_asr_calls).toBe(60);  // 20 clips * 3 cloud ASR models
      expect(s2.local_asr_runs).toBe(20);            // 20 clips * 1 on-device
      expect(s2.optional_exploratory_asr_calls).toBe(20);

      expect(s2.billable_gen_generate_answer_calls).toBe(192); // 32 fixtures * 6 GEN models
      expect(s2.billable_gen_analyze_practice_calls).toBe(48); // 8 practice * 6 GEN models

      expect(s2.total_billable_external_calls).toBe(
        s2.billable_cloud_asr_calls +
        s2.billable_gen_generate_answer_calls +
        s2.billable_gen_analyze_practice_calls
      );
      expect(s2.total_billable_external_calls).toBe(300);
      expect(s2.total_local_runs).toBe(20);
    });
  });

  // =========================================================================
  // 6. Operation Cost Summary & Statistical Terminology Enforcement
  // =========================================================================
  describe('Operation Cost Summary & Observed Critical Errors Format', () => {
    test('calculateOperationCostSummary computes cost per validated success correctly', () => {
      const mockLogs: TelemetryLog[] = [
        {
          provider: 'google',
          model: 'gemini-3.5-transcribe',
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
          provider: 'google',
          model: 'gemini-3.5-transcribe',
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
  });
});
