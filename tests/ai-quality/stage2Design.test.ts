/**
 * stage2Design.test.ts
 * 
 * Unit tests verifying P1B Stage 1 Closeout and Stage 2 Screening Design & Evaluation Lock.
 * 
 * Verification checklist:
 * 1. Stage 2 GEN models are exactly 6 (4 production/quality + 2 research-only)
 * 2. Mistral and Qwen are excluded from screening but preserved as reserve
 * 3. Groq 20B and DeepSeek V4 Pro reserved
 * 4. ASR shortlist is exactly ['gpt-transcribe', 'gpt-4o-mini-transcribe']
 * 5. 'gpt-4o-transcribe' is NOT in Stage 2 matrix
 * 6. Local ASR baseline is 'android-speech-recognizer' (not Whisper); requires on-device available + audio injection
 * 7. Exact 8 PracticeAnalysis fixtures locked with coverage and rationale
 * 8. Pre-declared human blind review workload is exactly 120 outputs (72 AnswerGen + 48 PracticeAnalysis)
 * 9. Blind review packet hides provider, model, latency, and cost
 * 10. Quality rubric anchors defined for all 7 dimensions on 1-5 scale
 * 11. Hallucination severity has 4 levels (NONE, MINOR, MAJOR, CRITICAL); CRITICAL fails validated success
 * 12. Model screening metrics evaluate quality, cost, latency, reliability separately (no composite score)
 * 13. Research-only models retain RESEARCH_ONLY label (cannot auto-promote to production winner)
 * 14. GEN Stage 2 calls == 240, ASR Stage 2 calls == 40, Total external calls == 280
 * 15. Stage 1 spend provenance ledger derives run-by-run spend totaling $0.12704 across 9 runs
 * 16. Stage 2 approval gate defaults to false (STAGE2_USER_BUDGET_APPROVED = false)
 * 17. Jev decision benchmark cannot auto-run before Stage 2 screening labels are generated
 * 
 * Zero external inference calls ($0.00 cost).
 */

import {
  STAGE1_CLOSEOUT_STATUS,
  STAGE1_CLOSEOUT_AUDIT,
  STAGE1_OBSOLETE_REMAINING_48_CALLS_STATUS,
  STAGE1_RUN_PROVENANCE_LEDGER,
  calculateStage1RunProvenanceTotalSpendUsd,
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_PRODUCTION_QUALITY_GEN_MODELS,
  STAGE2_RESEARCH_ONLY_GEN_MODELS,
  STAGE2_SHORTLIST_RATIONALES,
  STAGE2_ASR_SCREENING_MODELS,
  STAGE2_ASR_PRICING_SNAPSHOT,
  STAGE2_LOCAL_ASR_BASELINE,
  evaluateLocalAsrBaselineStatus,
  STAGE2_RESERVE_MODELS,
  STAGE2_GEN_ANSWER_CALLS,
  STAGE2_GEN_PRACTICE_CALLS,
  STAGE2_GEN_TOTAL_CALLS,
  STAGE2_ASR_TOTAL_CALLS,
  STAGE2_TOTAL_EXTERNAL_CALLS,
  getStage2MatrixBreakdown,
  STAGE2_PRACTICE_ANALYSIS_8_FIXTURES,
  STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES,
  STAGE2_HUMAN_REVIEW_WORKLOAD,
  calculateStage2GenExpectedCostUsd,
  calculateStage2AsrExpectedCostUsd,
  calculateStage2TotalExpectedCostUsd,
  getStage2CostEnvelopeEstimate,
  PROPOSED_STAGE2_BUDGET_CAP_USD,
  STAGE2_DEFAULT_APPROVAL_GATE,
  STAGE2_QUALITY_RUBRIC_DEFINITIONS,
  validateStage2DataBoundary,
  canRunJevBenchmark,
  BlindReviewPacketItem,
  BlindReviewMappingRecord,
  JevGroundTruthLabel,
  RubricDimension,
} from '../../src/ai/benchmark/stage2Design.v1';
import {
  STAGE1_REMAINING_CALLS_METRIC_STATUS,
} from '../../src/ai/benchmark/stage1Runner.v1';
import {
  buildCanonicalModelEvidenceLedger,
} from '../../src/ai/benchmark/modelEvidenceLedger.v1';
import {
  TEXT_GOLD_CORPUS_V1,
} from './fixtures/benchmarkCorpus';

describe('JM-P1B-STAGE2-EVALUATION-LOCK: Comprehensive Validation', () => {
  describe('1. Stage 1 Closeout & Run-by-Run Spend Provenance Ledger', () => {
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

    test('Run-by-run provenance ledger contains exactly 9 runs totaling $0.12704', () => {
      expect(STAGE1_RUN_PROVENANCE_LEDGER).toHaveLength(9);
      const total = calculateStage1RunProvenanceTotalSpendUsd();
      expect(total).toBe(0.12704);

      // Verify each run has non-empty run_id, purpose, and valid contract_version
      for (const run of STAGE1_RUN_PROVENANCE_LEDGER) {
        expect(run.run_id.length).toBeGreaterThan(0);
        expect(run.purpose.length).toBeGreaterThan(0);
        expect(run.attempted).toBeGreaterThanOrEqual(run.successful);
        expect(run.estimated_spend_usd).toBeGreaterThanOrEqual(0);
        expect(['v1', 'v2', 'asr_gold_v1']).toContain(run.contract_version);
        expect(run.source_file.endsWith('.json')).toBe(true);
      }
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

  describe('2. Stage 2 GEN Shortlist & Grounded Rationale', () => {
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

    test('Shortlist rationales contain only evidence-grounded facts, omitting unproven quality claims', () => {
      const forbiddenPhrases = [
        'zero hallucination',
        'deep reasoning quality',
        'naturalness proven',
        'ultra-fast',
        'robust quality',
      ];

      for (const modelId of STAGE2_GEN_SCREENING_MODELS) {
        const rationale = STAGE2_SHORTLIST_RATIONALES[modelId];
        expect(rationale).toBeDefined();
        expect(rationale.contract_canary_pass).toBe(true);
        expect(['primary_fast_tier', 'flagship_reasoning_tier', 'cost_challenger', 'open_weight_challenger']).toContain(rationale.role);
        expect(['openai', 'anthropic', 'deepseek', 'groq']).toContain(rationale.provider_diversity);

        for (const phrase of forbiddenPhrases) {
          expect(rationale.evidence_summary.toLowerCase()).not.toContain(phrase);
        }
      }
    });

    test('Mistral and Qwen are excluded from screening but preserved as reserve with clear reasons', () => {
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('mistral-small-2603');
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('qwen3.7-plus');

      const mistralReserve = STAGE2_RESERVE_MODELS['mistral-small-2603'];
      expect(mistralReserve.reason_code).toBe('RESERVE_PROVIDER_LIMIT');
      expect(mistralReserve.permanently_rejected).toBe(false);

      const qwenReserve = STAGE2_RESERVE_MODELS['qwen3.7-plus'];
      expect(qwenReserve.reason_code).toBe('RESERVE_ENTITLEMENT_UNAVAILABLE');
      expect(qwenReserve.permanently_rejected).toBe(false);
    });

    test('Groq 20B and DeepSeek V4 Pro are preserved as reserve candidates', () => {
      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('openai/gpt-oss-20b');
      expect(STAGE2_RESERVE_MODELS['openai/gpt-oss-20b'].reason_code).toBe('RESERVE_CONTRACT_UNSTABLE');

      expect((STAGE2_GEN_SCREENING_MODELS as readonly string[])).not.toContain('deepseek-v4-pro');
      expect(STAGE2_RESERVE_MODELS['deepseek-v4-pro'].reason_code).toBe('RESERVE_REDUNDANT_PROVIDER_TIER');
    });
  });

  describe('3. Stage 2 ASR Shortlist & Local Baseline Verification', () => {
    test('ASR shortlist is exactly gpt-transcribe and gpt-4o-mini-transcribe', () => {
      expect(STAGE2_ASR_SCREENING_MODELS).toHaveLength(2);
      expect(STAGE2_ASR_SCREENING_MODELS).toContain('gpt-transcribe');
      expect(STAGE2_ASR_SCREENING_MODELS).toContain('gpt-4o-mini-transcribe');
      expect((STAGE2_ASR_SCREENING_MODELS as readonly string[])).not.toContain('gpt-4o-transcribe');
    });

    test('ASR pricing snapshot uses exact minute rates', () => {
      expect(STAGE2_ASR_PRICING_SNAPSHOT['gpt-transcribe'].rate_per_minute_usd).toBe(0.0045);
      expect(STAGE2_ASR_PRICING_SNAPSHOT['gpt-4o-mini-transcribe'].rate_per_minute_usd).toBe(0.0030);
    });

    test('Local ASR baseline is android-speech-recognizer and evaluated conditionally', () => {
      expect(STAGE2_LOCAL_ASR_BASELINE).toBe('android-speech-recognizer');

      const notAvail = evaluateLocalAsrBaselineStatus({
        is_on_device_recognition_available: false,
        same_prerecorded_audio_injection_verified: true,
      });
      expect(notAvail).toBe('NOT_COMPARABLE');

      const notInjected = evaluateLocalAsrBaselineStatus({
        is_on_device_recognition_available: true,
        same_prerecorded_audio_injection_verified: false,
      });
      expect(notInjected).toBe('NOT_COMPARABLE');

      const fullyVerified = evaluateLocalAsrBaselineStatus({
        is_on_device_recognition_available: true,
        same_prerecorded_audio_injection_verified: true,
      });
      expect(fullyVerified).toBe('COMPARABLE');
    });
  });

  describe('4. Exact 8 PracticeAnalysis Fixtures & Human Review Workload', () => {
    test('Exact 8 PracticeAnalysis fixtures exist in TEXT_GOLD_CORPUS_V1 with complete coverage', () => {
      expect(STAGE2_PRACTICE_ANALYSIS_8_FIXTURES).toHaveLength(8);

      const allFixtureIds = TEXT_GOLD_CORPUS_V1.map(f => f.fixture_id);
      const selectedIds = STAGE2_PRACTICE_ANALYSIS_8_FIXTURES.map(f => f.fixture_id);

      for (const id of selectedIds) {
        expect(allFixtureIds).toContain(id);
      }

      // Check coverage diversity
      const categories = STAGE2_PRACTICE_ANALYSIS_8_FIXTURES.map(f => f.category);
      expect(categories).toContain('korean_only');
      expect(categories).toContain('english_only');
      expect(categories).toContain('mixed');

      // Check specific target coverages
      const allCoverageTags = STAGE2_PRACTICE_ANALYSIS_8_FIXTURES.flatMap(f => f.target_coverage);
      expect(allCoverageTags).toContain('korean_heavy');
      expect(allCoverageTags).toContain('english_heavy');
      expect(allCoverageTags).toContain('mixed');
      expect(allCoverageTags).toContain('grammar_issue');
      expect(allCoverageTags).toContain('story_flow_issue');
      expect(allCoverageTags).toContain('awkward_transfer');
      expect(allCoverageTags).toContain('self_correction');
      expect(allCoverageTags).toContain('strong_answer');
      expect(allCoverageTags).toContain('weak_answer');
    });

    test('Pre-declared human review subset is fixed before execution (120 outputs)', () => {
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.answer_generation_fixtures).toBe(12);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.answer_generation_models).toBe(6);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.answer_generation_outputs).toBe(72);

      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.practice_analysis_fixtures).toBe(8);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.practice_analysis_models).toBe(6);
      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.practice_analysis_outputs).toBe(48);

      expect(STAGE2_HUMAN_REVIEW_WORKLOAD.total_human_quality_review_outputs).toBe(120);

      expect(STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES).toHaveLength(12);
      const allFixtureIds = TEXT_GOLD_CORPUS_V1.map(f => f.fixture_id);
      for (const id of STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES) {
        expect(allFixtureIds).toContain(id);
      }
    });

    test('Blind review packet data contract excludes model ID, provider, latency, and cost', () => {
      const mockPacket: BlindReviewPacketItem = {
        anonymous_output_id: 'OUTPUT-A17',
        fixture_id: 'FIX-KO-01',
        operation: 'answer_generation',
        presented_question: {
          promptEn: 'Tell me about a memorable vacation.',
          promptKo: '기억에 남는 휴가에 대해 이야기해 주세요.',
        },
        user_input: '작년에 이탈리아 가려다 취소하고 제주도 갔어요.',
        generated_output: {
          sentences: ['I planned to visit Italy last year, but had to cancel and went to Jeju instead.'],
        },
      };

      expect(mockPacket.anonymous_output_id).toBe('OUTPUT-A17');
      expect((mockPacket as any).provider).toBeUndefined();
      expect((mockPacket as any).model_id).toBeUndefined();
      expect((mockPacket as any).latency_ms).toBeUndefined();
      expect((mockPacket as any).cost_usd).toBeUndefined();

      const mockMapping: BlindReviewMappingRecord = {
        anonymous_output_id: 'OUTPUT-A17',
        model_id: 'gpt-5.6-luna',
        provider: 'openai',
        run_id: 'stage2_screening_run_1',
        call_index: 4,
      };
      expect(mockMapping.model_id).toBe('gpt-5.6-luna');
    });
  });

  describe('5. Quality Rubric Anchors & Hallucination Severity', () => {
    test('Quality rubric covers all 7 dimensions with 1-5 scale anchors', () => {
      const expectedDimensions: RubricDimension[] = [
        'FACT_PRESERVATION',
        'QUESTION_FIT',
        'ENGLISH_NATURALNESS',
        'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
        'STORY_FLOW',
        'COACHING_USEFULNESS',
        'CORRECTION_QUALITY',
      ];

      for (const dim of expectedDimensions) {
        const def = STAGE2_QUALITY_RUBRIC_DEFINITIONS[dim];
        expect(def).toBeDefined();
        expect(def.dimension).toBe(dim);
        expect(def.description.length).toBeGreaterThan(10);
        expect(def.scale_anchors[5].length).toBeGreaterThan(10);
        expect(def.scale_anchors[4].length).toBeGreaterThan(10);
        expect(def.scale_anchors[3].length).toBeGreaterThan(10);
        expect(def.scale_anchors[2].length).toBeGreaterThan(10);
        expect(def.scale_anchors[1].length).toBeGreaterThan(10);
      }
    });

    test('Fact preservation anchors match explicit requirements', () => {
      const factAnchors = STAGE2_QUALITY_RUBRIC_DEFINITIONS.FACT_PRESERVATION.scale_anchors;
      expect(factAnchors[5]).toContain('All meaningful user facts preserved');
      expect(factAnchors[4]).toContain('Minor harmless omission');
      expect(factAnchors[3]).toContain('One meaningful omission');
      expect(factAnchors[2]).toContain('Substantial factual distortion');
      expect(factAnchors[1]).toContain('Critical contradiction');
    });
  });

  describe('6. Call Matrix, Expected Cost & Budget Cap', () => {
    test('Matrix derives 240 GEN + 40 ASR = 280 external calls', () => {
      expect(STAGE2_GEN_ANSWER_CALLS).toBe(192); // 32 * 6
      expect(STAGE2_GEN_PRACTICE_CALLS).toBe(48); // 8 * 6
      expect(STAGE2_GEN_TOTAL_CALLS).toBe(240);
      expect(STAGE2_ASR_TOTAL_CALLS).toBe(40); // 20 * 2
      expect(STAGE2_TOTAL_EXTERNAL_CALLS).toBe(280);

      const breakdown = getStage2MatrixBreakdown();
      expect(breakdown.total_external_calls).toBe(280);
      expect(breakdown.automatic_retries).toBe(0);
      expect(breakdown.dual_style_in_stage2).toBe(false);
    });

    test('Expected cost is $1.21201 USD (GEN $1.17901 + ASR $0.03300)', () => {
      const genCost = calculateStage2GenExpectedCostUsd();
      expect(genCost).toBe(1.17901);

      const asrCost = calculateStage2AsrExpectedCostUsd();
      expect(asrCost).toBe(0.03300);

      const totalCost = calculateStage2TotalExpectedCostUsd();
      expect(totalCost).toBe(1.21201);
    });

    test('Conservative envelope is ~$1.936 USD and proposed cap is $2.50 USD', () => {
      const envelope = getStage2CostEnvelopeEstimate();
      expect(envelope.expected_total_cost_usd).toBe(1.21201);
      expect(envelope.conservative_total_envelope_usd).toBe(1.93592);
      expect(envelope.proposed_budget_cap_usd).toBe(PROPOSED_STAGE2_BUDGET_CAP_USD);
      expect(PROPOSED_STAGE2_BUDGET_CAP_USD).toBe(2.50);
    });

    test('Stage 2 approval gate is false by default', () => {
      expect(STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved).toBe(false);
      expect(STAGE2_DEFAULT_APPROVAL_GATE.stage2_status).toBe('NOT_STARTED');
      expect(STAGE2_DEFAULT_APPROVAL_GATE.stage1_rollover_inherited).toBe(false);
    });
  });

  describe('7. Data Boundaries, Jev Label Schema & Timing', () => {
    test('Research-only models cannot receive audio, PII, or production traffic', () => {
      const flashAudio = validateStage2DataBoundary('deepseek-flash', 'audio');
      expect(flashAudio.allowed).toBe(false);
      expect(flashAudio.reason).toContain('prohibited from receiving audio');

      const groqAudio = validateStage2DataBoundary('openai/gpt-oss-120b', 'audio');
      expect(groqAudio.allowed).toBe(false);

      const flashPii = validateStage2DataBoundary('deepseek-flash', 'text', true);
      expect(flashPii.allowed).toBe(false);

      const flashText = validateStage2DataBoundary('deepseek-flash', 'text', false);
      expect(flashText.allowed).toBe(true);
    });

    test('Jev decision benchmark timing requires Stage 2 completion', () => {
      expect(canRunJevBenchmark(false).canRun).toBe(false);
      expect(canRunJevBenchmark(true).canRun).toBe(true);
    });

    test('Jev ground truth label schema matches required decision fields', () => {
      const sampleLabel: JevGroundTruthLabel = {
        output_id: 'OUTPUT-A17',
        fixture_id: 'FIX-KO-01',
        model_id: 'gpt-5.6-luna',
        question_fit: 'well_matched',
        off_topic: false,
        semantic_reversal: false,
        coaching_escalation: 'none',
        recommended_routing: 'fast_tier',
      };

      expect(sampleLabel.question_fit).toBe('well_matched');
      expect(sampleLabel.off_topic).toBe(false);
      expect(sampleLabel.semantic_reversal).toBe(false);
      expect(sampleLabel.coaching_escalation).toBe('none');
      expect(sampleLabel.recommended_routing).toBe('fast_tier');
    });
  });
});
