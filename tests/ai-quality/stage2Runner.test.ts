/**
 * stage2Runner.test.ts
 * 
 * Unit tests verifying P1B Stage 2 Screening Benchmark Runner, Checkpoint Resumption,
 * Scoped Circuit Breakers, Two-Track Decoupled Readiness, 120 Unique + 12 Repeat Review
 * Protocol, Authoritative 7-Dimension Rubric, and Jev Label Extraction Gates.
 * 
 * Invariants tested:
 * 1. Exact 280-call plan (240 GEN + 40 ASR) using actual TEXT_GOLD_CORPUS_V1 fixture IDs
 * 2. PracticeAnalysis exact 8-ID locked set (set equality verification)
 * 3. Two-track decoupled readiness: STAGE2_GEN ready, STAGE2_ASR blocked at 5/20 verified human audio
 * 4. ASR rejects scratch/synthetic/TTS audio sources
 * 5. Durable call lifecycle: PLANNED -> PREPARED -> IN_FLIGHT -> RECEIVED -> COMMITTED
 * 6. Crash recovery: IN_FLIGHT/PREPARED calls are marked UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION and not auto-rerun
 * 7. Scoped circuit breaker (Provider, Model, Operation level scoping)
 * 8. Pre-execution blind review mapping: exactly 120 unique outputs (72 AnswerGen + 48 PracticeAnalysis)
 * 9. Repeat review second pass (12 items = 10%) yielding 132 total review events
 * 10. Authoritative 7-dimension rubric preserved (no arbitrary 3-sentence constraints)
 * 11. Reviewer consistency >=90% within-1 gate
 * 12. Adjudication queue routing & Jev label extraction gate
 * 13. Track-separated approval gates default to false
 * 
 * Zero external inference calls ($0.00 cost).
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  createStage2RunManifest,
  createStage2CallPlan,
  createStage2BlindReviewMapping,
  createStage2RepeatReviewMapping,
  generateStage2BlindReviewPackets,
  loadStage2Checkpoint,
  saveStage2CallResult,
  validateAsrAudioSource,
  getStage2TrackReadiness,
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
  STAGE2_TRACK_APPROVAL_GATE,
  STAGE2_GEN_BUDGET_APPROVED,
  STAGE2_GEN_DATA_APPROVED,
  STAGE2_ASR_BUDGET_APPROVED,
  STAGE2_ASR_AUDIO_DATA_APPROVED,
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_ASR_SCREENING_MODELS,
  STAGE2_PRACTICE_ANALYSIS_8_FIXTURES,
  STAGE2_QUALITY_RUBRIC_DEFINITIONS,
  ASR_VERIFIED_AUDIO_COUNT,
  ASR_REQUIRED_AUDIO_COUNT,
  STAGE2_ASR_READY,
  STAGE2_ASR_STATUS,
  STAGE2_GEN_READY,
  STAGE2_GEN_STATUS,
  STAGE2_HUMAN_REVIEW_WORKLOAD,
} from '../../src/ai/benchmark/stage2Design.v1';
import { TEXT_GOLD_CORPUS_V1 } from './fixtures/benchmarkCorpus';

describe('JM-P1B-STAGE2-READINESS-CORRECTION: Runner & Infrastructure', () => {
  const testRunId = 'test_stage2_readiness_correction_run';
  const testDir = path.resolve('artifacts', 'p1b-stage2', testRunId);

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe('1. Immutable Manifest & Source Fingerprints', () => {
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

    test('Manifest includes comprehensive source fingerprints and verified audio count', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      expect(manifest.source_fingerprints.text_corpus_fixture_ids_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(manifest.source_fingerprints.practice_analysis_8_set_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(manifest.source_fingerprints.audio_manifest_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(manifest.source_fingerprints.verified_human_audio_count).toBe(5);
      expect(manifest.source_fingerprints.required_human_audio_count).toBe(20);
      expect(manifest.source_fingerprints.review_rubric_version).toBe('v1.0.0-7dim');
      expect(manifest.source_fingerprints.review_rubric_hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe('2. Exact Fixture IDs & Call Plan Derivation', () => {
    test('AnswerGeneration plan uses exact 32 TEXT_GOLD_CORPUS_V1 fixture IDs (no synthetic FIX-KO-01..32 generation)', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);

      const genCalls = callPlan.calls.filter(c => c.operation === 'answer_generation');
      expect(genCalls).toHaveLength(192); // 32 * 6

      const usedFixtureIds = new Set(genCalls.map(c => c.fixture_id));
      const expectedCorpusIds = new Set(TEXT_GOLD_CORPUS_V1.map(f => f.fixture_id));

      expect(usedFixtureIds.size).toBe(32);
      expect(usedFixtureIds).toEqual(expectedCorpusIds);

      // Verify KO, EN, MIX partitions are all preserved
      expect(Array.from(usedFixtureIds).filter(id => id.startsWith('FIX-KO-'))).toHaveLength(7);
      expect(Array.from(usedFixtureIds).filter(id => id.startsWith('FIX-EN-'))).toHaveLength(7);
      expect(Array.from(usedFixtureIds).filter(id => id.startsWith('FIX-MIX-'))).toHaveLength(18);
    });

    test('PracticeAnalysis plan uses exact locked 8 fixture IDs verified by set equality', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);

      const practiceCalls = callPlan.calls.filter(c => c.operation === 'practice_analysis');
      expect(practiceCalls).toHaveLength(48); // 8 * 6

      const usedPracticeIds = new Set(practiceCalls.map(c => c.fixture_id));
      const expectedLocked8 = new Set([
        'FIX-KO-01',
        'FIX-KO-03',
        'FIX-EN-01',
        'FIX-EN-03',
        'FIX-MIX-01',
        'FIX-MIX-08',
        'FIX-MIX-14',
        'FIX-MIX-16',
      ]);

      expect(usedPracticeIds).toEqual(expectedLocked8);
    });

    test('Call plan derives total 280 calls with deterministic call IDs', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);

      expect(callPlan.total_planned_calls).toBe(280);
      expect(callPlan.gen_answer_calls).toBe(192);
      expect(callPlan.gen_practice_calls).toBe(48);
      expect(callPlan.asr_calls).toBe(40);
      expect(callPlan.calls[0].call_id).toBe('CALL-0001');
      expect(callPlan.calls[279].call_id).toBe('CALL-0280');
    });
  });

  describe('3. Two-Track Decoupled Readiness & ASR Human Audio Boundaries', () => {
    test('Track readiness shows GEN ready=true, ASR blocked at 5/20 verified audio', () => {
      const readiness = getStage2TrackReadiness();

      expect(readiness.gen_track.ready).toBe(true);
      expect(readiness.gen_track.status).toBe('READY_FOR_EXECUTION');
      expect(readiness.gen_track.calls_count).toBe(240);
      expect(readiness.gen_track.text_fixtures_count).toBe(32);
      expect(readiness.gen_track.practice_fixtures_count).toBe(8);

      expect(readiness.asr_track.ready).toBe(false);
      expect(readiness.asr_track.status).toBe('BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES');
      expect(readiness.asr_track.calls_count).toBe(40);
      expect(readiness.asr_track.verified_human_audio_count).toBe(5);
      expect(readiness.asr_track.required_human_audio_count).toBe(20);
      expect(readiness.asr_track.missing_audio_count).toBe(15);
    });

    test('validateAsrAudioSource accepts verified human audio and strictly rejects scratch/synthetic/TTS paths', () => {
      // 5 verified human recordings are accepted
      expect(validateAsrAudioSource('AUD-KO-01').allowed).toBe(true);
      expect(validateAsrAudioSource('AUD-KO-01').is_human_verified).toBe(true);
      expect(validateAsrAudioSource('AUD-HARD-01').is_human_verified).toBe(true);

      // Unverified audio in corpus is flagged
      const unverified = validateAsrAudioSource('AUD-KO-02');
      expect(unverified.allowed).toBe(true);
      expect(unverified.is_human_verified).toBe(false);
      expect(unverified.reason).toContain('awaiting human verification');

      // Scratch / synthetic / TTS paths are rejected
      const scratchRes = validateAsrAudioSource('AUD-KO-01', 'scratch/test-export-source/AUD-KO-01.m4a');
      expect(scratchRes.allowed).toBe(false);
      expect(scratchRes.reason).toContain('strictly forbids scratch/synthetic/TTS audio');

      const ttsRes = validateAsrAudioSource('AUD-KO-01', 'audio/synthetic_tts/AUD-KO-01.m4a');
      expect(ttsRes.allowed).toBe(false);
    });
  });

  describe('4. Durable Checkpoint Lifecycle & Crash Recovery', () => {
    test('Checkpoint loader resumes committed calls, skips completed, and flags in-flight as unknown outcome', () => {
      if (!fs.existsSync(testDir)) {
        fs.mkdirSync(testDir, { recursive: true });
      }

      // 1. Committed call
      const committedCall: Stage2CallExecutionResult = {
        call_id: 'CALL-0001',
        run_id: testRunId,
        ordinal: 1,
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model_id: 'gpt-5.6-luna',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        lifecycle_state: 'COMMITTED',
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

      // 2. In-flight call (simulating process crash during request)
      const inFlightCall: Stage2CallExecutionResult = {
        call_id: 'CALL-0002',
        run_id: testRunId,
        ordinal: 2,
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model_id: 'gpt-5.6-sol',
        operation: 'answer_generation',
        fixture_id: 'FIX-KO-01',
        lifecycle_state: 'IN_FLIGHT',
        http_status: 0,
        latency_ms: 0,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
        schema_valid: false,
        contract_valid: false,
        hard_gates: {
          api_success: false,
          schema_valid: false,
          contract_valid: false,
          evidence_ref_valid: false,
          materialization_valid: false,
          forbidden_inference_free: false,
          critical_fact_reversal_free: false,
          truncation_free: false,
          passed_all_hard_gates: false,
          hard_gate_failure_reasons: ['CRASH_IN_FLIGHT'],
        },
      };

      saveStage2CallResult(testDir, committedCall);
      saveStage2CallResult(testDir, inFlightCall);

      const checkpoint = loadStage2Checkpoint(testDir);
      expect(checkpoint.summary.completed_calls_count).toBe(2);
      expect(checkpoint.summary.successful_calls_count).toBe(1);
      expect(checkpoint.summary.unknown_outcome_calls_count).toBe(1);

      // In-flight call must be marked UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION and not auto-rerun
      const restoredCall2 = checkpoint.results.get('CALL-0002')!;
      expect(restoredCall2.lifecycle_state).toBe('UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION');
      expect(restoredCall2.error_taxonomy).toBe('UNKNOWN_OUTCOME_REQUIRES_ADJUDICATION');
      expect(restoredCall2.error_message).toContain('Automatic re-execution prohibited');
    });
  });

  describe('5. Scoped Circuit Breaker', () => {
    test('Provider scope: 2 consecutive AUTH_ERROR across distinct fixtures trips entire provider', () => {
      const cb = new Stage2CircuitBreaker();
      expect(cb.isProviderCircuitOpen('anthropic')).toBe(false);

      cb.recordCallResult('anthropic', 'claude-haiku-4-5-20251001', 'answer_generation', 'FIX-KO-01', 401, 'AUTH_ERROR');
      expect(cb.isProviderCircuitOpen('anthropic')).toBe(false);

      const trip = cb.recordCallResult('anthropic', 'claude-haiku-4-5-20251001', 'answer_generation', 'FIX-KO-02', 401, 'AUTH_ERROR');
      expect(trip.tripped).toBe(true);
      expect(trip.scope).toBe('PROVIDER');
      expect(cb.isProviderCircuitOpen('anthropic')).toBe(true);
    });

    test('Model scope: 2 consecutive MODEL_NOT_ACCESSIBLE trips only that model, not the provider', () => {
      const cb = new Stage2CircuitBreaker();
      expect(cb.isModelCircuitOpen('deepseek-flash')).toBe(false);
      expect(cb.isProviderCircuitOpen('deepseek')).toBe(false);

      cb.recordCallResult('deepseek', 'deepseek-flash', 'answer_generation', 'FIX-KO-01', 404, 'MODEL_NOT_FOUND');
      const trip = cb.recordCallResult('deepseek', 'deepseek-flash', 'answer_generation', 'FIX-KO-02', 404, 'MODEL_NOT_FOUND');

      expect(trip.tripped).toBe(true);
      expect(trip.scope).toBe('MODEL');
      expect(cb.isModelCircuitOpen('deepseek-flash')).toBe(true);
      expect(cb.isProviderCircuitOpen('deepseek')).toBe(false); // Other deepseek models are not blocked!
    });

    test('Operation scope: 2 consecutive SCHEMA_REJECTION trips only that model+operation', () => {
      const cb = new Stage2CircuitBreaker();
      expect(cb.isOperationCircuitOpen('openai/gpt-oss-120b', 'answer_generation')).toBe(false);

      cb.recordCallResult('groq', 'openai/gpt-oss-120b', 'answer_generation', 'FIX-KO-01', 400, 'SCHEMA_FATAL');
      const trip = cb.recordCallResult('groq', 'openai/gpt-oss-120b', 'answer_generation', 'FIX-KO-02', 400, 'SCHEMA_FATAL');

      expect(trip.tripped).toBe(true);
      expect(trip.scope).toBe('OPERATION');
      expect(cb.isOperationCircuitOpen('openai/gpt-oss-120b', 'answer_generation')).toBe(true);
      expect(cb.isOperationCircuitOpen('openai/gpt-oss-120b', 'practice_analysis')).toBe(false); // practice analysis still allowed
      expect(cb.isProviderCircuitOpen('groq')).toBe(false);
    });
  });

  describe('6. 120 Unique Outputs Blind Review & 12 Repeat Second Pass (132 Total Events)', () => {
    test('Primary mapping generates exactly 120 UNIQUE outputs (72 AnswerGen + 48 PracticeAnalysis)', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      expect(mapping.total_blind_items).toBe(120);
      expect(mapping.answer_generation_items).toBe(72);
      expect(mapping.practice_analysis_items).toBe(48);
      expect(mapping.records).toHaveLength(120);

      // Verify all 120 anonymous IDs are unique
      const ids = new Set(mapping.records.map(r => r.anonymous_output_id));
      expect(ids.size).toBe(120);
    });

    test('Repeat review generates 12 additional pass 2 items yielding 132 total review events', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);
      const repeatMapping = createStage2RepeatReviewMapping(mapping, 12, 20260920);

      expect(repeatMapping.total_repeat_items).toBe(12);
      expect(repeatMapping.records).toHaveLength(12);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.unique_human_quality_review_outputs).toBe(120);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.repeat_review_outputs).toBe(12);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.total_review_events).toBe(132);

      // Repeat items link back to valid original anonymous output IDs
      for (const rep of repeatMapping.records) {
        expect(rep.repeat_id).toMatch(/^REPEAT-\d{3}$/);
        expect(rep.original_anonymous_output_id).toMatch(/^OUTPUT-\d{3}$/);
        expect(rep.pass_number).toBe(2);
      }
    });

    test('Review packets strip provider, model, latency, and cost metadata', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      const packets = generateStage2BlindReviewPackets(new Map(), mapping);
      expect(packets).toHaveLength(120);

      const p = packets[0];
      expect((p as any).provider).toBeUndefined();
      expect((p as any).model_id).toBeUndefined();
      expect((p as any).latency_ms).toBeUndefined();
      expect((p as any).estimated_cost_usd).toBeUndefined();
    });
  });

  describe('7. Authoritative 7-Dimension Rubric & Reliability Gate (>=90%)', () => {
    test('Rubric strictly defines all 7 authoritative dimensions with 1-5 anchors (no 3-sentence constraint)', () => {
      const dimensions = Object.keys(STAGE2_QUALITY_RUBRIC_DEFINITIONS);
      expect(dimensions).toEqual([
        'FACT_PRESERVATION',
        'QUESTION_FIT',
        'ENGLISH_NATURALNESS',
        'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
        'STORY_FLOW',
        'COACHING_USEFULNESS',
        'CORRECTION_QUALITY',
      ]);

      for (const def of Object.values(STAGE2_QUALITY_RUBRIC_DEFINITIONS)) {
        expect(def.scale_anchors[5]).toBeDefined();
        expect(def.scale_anchors[1]).toBeDefined();
        // Ensure no 3-sentence constraint is in anchor text
        expect(JSON.stringify(def.scale_anchors)).not.toContain('3개 문장');
        expect(JSON.stringify(def.scale_anchors)).not.toContain('3-sentence');
      }
    });

    test('5 calibration examples use authoritative 7 dimensions without sentence count restrictions', () => {
      expect(STAGE2_CALIBRATION_EXAMPLES).toHaveLength(5);
      for (const calib of STAGE2_CALIBRATION_EXAMPLES) {
        expect(Object.keys(calib.reference_scores)).toHaveLength(7);
        expect(calib.pedagogical_rationale).not.toContain('3개 문장');
        expect(calib.pedagogical_rationale).not.toContain('3-sentence');
      }
    });

    test('Reviewer consistency calculation enforces within-1 agreement rate >= 90%', () => {
      const mockPass1: HumanReviewRecord[] = [];
      const mockPass2Good: HumanReviewRecord[] = [];
      const mockPass2Bad: HumanReviewRecord[] = [];

      for (let i = 1; i <= 12; i++) {
        const id = `OUTPUT-${String(i).padStart(3, '0')}`;
        const repId = `REPEAT-${String(i).padStart(3, '0')}`;

        mockPass1.push({
          anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 1,
          scores: { FACT_PRESERVATION: 5, QUESTION_FIT: 5, ENGLISH_NATURALNESS: 4, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'high',
        });

        // Good repeat: difference <= 1
        mockPass2Good.push({
          anonymous_output_id: id,
          repeat_id: repId,
          original_anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 2,
          scores: { FACT_PRESERVATION: 5, QUESTION_FIT: 4, ENGLISH_NATURALNESS: 4, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 4, STORY_FLOW: 5, COACHING_USEFULNESS: 5, CORRECTION_QUALITY: 5 },
          hallucination_severity: 'NONE',
          semantic_reversal: false,
          reviewer_confidence: 'high',
        });

        // Bad repeat: erratic differences
        mockPass2Bad.push({
          anonymous_output_id: id,
          repeat_id: repId,
          original_anonymous_output_id: id,
          reviewer_id: 'REV-01',
          pass_number: 2,
          scores: { FACT_PRESERVATION: 1, QUESTION_FIT: 1, ENGLISH_NATURALNESS: 1, KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 1, STORY_FLOW: 1, COACHING_USEFULNESS: 1, CORRECTION_QUALITY: 1 },
          hallucination_severity: 'CRITICAL',
          semantic_reversal: true,
          reviewer_confidence: 'low',
        });
      }

      const goodRes = calculateReviewerConsistency(mockPass1, mockPass2Good);
      expect(goodRes.within_1_agreement_rate).toBe(1.0);
      expect(goodRes.passed_consistency_gate).toBe(true);
      expect(goodRes.status).toBe('CONSISTENCY_PASS');

      const badRes = calculateReviewerConsistency(mockPass1, mockPass2Bad);
      expect(badRes.within_1_agreement_rate).toBe(0.0);
      expect(badRes.passed_consistency_gate).toBe(false);
      expect(badRes.status).toBe('REVIEW_RECALIBRATION_REQUIRED');
    });

    test('Jev label extraction is blocked if review consistency gate failed', () => {
      const manifest = createStage2RunManifest({ runId: testRunId });
      const callPlan = createStage2CallPlan(testRunId, manifest);
      const mapping = createStage2BlindReviewMapping(callPlan, 20260919);

      const failedConsistency: any = {
        sample_size: 12,
        exact_agreement_rate: 0.1,
        within_1_agreement_rate: 0.5,
        passed_consistency_gate: false,
        status: 'REVIEW_RECALIBRATION_REQUIRED',
      };

      const res = generateJevLabelsFromFinalReview([], mapping, 'STAGE2_SCREENING_COMPLETE', failedConsistency);
      expect(res.status).toBe('JEV_LABELS_NOT_READY');
      expect(res.reason).toContain('Reviewer consistency gate failed');
    });
  });

  describe('8. Track-Separated Approval Gates & Dry-Run Summary', () => {
    test('Track-separated approval gate flags default to false', () => {
      expect(STAGE2_GEN_BUDGET_APPROVED).toBe(false);
      expect(STAGE2_GEN_DATA_APPROVED).toBe(false);
      expect(STAGE2_ASR_BUDGET_APPROVED).toBe(false);
      expect(STAGE2_ASR_AUDIO_DATA_APPROVED).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved).toBe(false);
      expect(STAGE2_TRACK_APPROVAL_GATE.stage2_gen_budget_approved).toBe(false);
      expect(STAGE2_TRACK_APPROVAL_GATE.stage2_asr_budget_approved).toBe(false);
    });

    test('Dry run produces two-track summary with zero spend and zero network calls', async () => {
      const summary = await runStage2ScreeningBenchmark({ dryRun: true });
      expect((summary as any).is_dry_run).toBe(true);
      expect((summary as any).gen_calls_count).toBe(240);
      expect((summary as any).asr_calls_count).toBe(40);
      expect((summary as any).total_planned_calls).toBe(280);
      expect((summary as any).gen_track_ready).toBe(true);
      expect((summary as any).asr_track_ready).toBe(false);
      expect((summary as any).human_verified_audio_count).toBe(5);
      expect((summary as any).required_human_audio_count).toBe(20);
      expect((summary as any).network_calls_made).toBe(0);
      expect((summary as any).spend_usd).toBe(0);
    });
  });
});
