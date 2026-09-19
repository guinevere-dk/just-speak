/**
 * stage2Design.v1.ts
 * 
 * P1B Stage 1 Closeout & Stage 2 Screening Protocol & Call Matrix Design
 * 
 * Architecture & Constraints:
 * 1. Stage 1 Smoke/Canary Phase is officially closed as PASS_WITH_EVOLVED_PROTOCOL.
 * 2. Obsolete "remaining 48 calls" metric is retired (deprecated).
 * 3. Stage 2 GEN screening shortlist is frozen to exactly 6 models (4 production/quality + 2 research-only).
 * 4. 4 reserve models are preserved with explicit rationale (not permanently rejected).
 * 5. Stage 2 call matrix: 240 GEN calls (192 AnswerGen + 48 PracticeAnalysis) + 40 cloud ASR calls = 280 external inference calls.
 * 6. Research-only data boundaries: non-identifying benchmark text only, 0 audio, 0 PII, 0 production traffic.
 * 7. Expected cost derived from observed canary tokens + pricing: $1.21201 USD (GEN $1.17901 + ASR $0.03300).
 * 8. Conservative cost envelope: ~$1.94 USD. Proposed budget cap: $2.50 USD (approval defaults to false).
 * 9. Stage 1 unused budget ($1.87296 USD) does NOT auto-rollover to Stage 2.
 * 10. Jev decision model benchmark is sequenced strictly AFTER Stage 2 screening generates quality/error labels.
 */

import {
  BENCHMARK_MODEL_REGISTRY_V1,
  CandidateModelInfo,
} from './modelRegistry.v1';

// =========================================================================
// 1. Stage 1 Closeout Status & Obsolete Metric Deprecation
// =========================================================================

export type Stage1CloseoutVerdict =
  | 'PASS_WITH_EVOLVED_PROTOCOL'
  | 'STAGE1_INCOMPLETE'
  | 'STAGE1_FAILED';

export const STAGE1_CLOSEOUT_STATUS: Stage1CloseoutVerdict = 'PASS_WITH_EVOLVED_PROTOCOL';

/**
 * @deprecated The initial Stage 1 plan called for 58 uniform calls under Contract V1 (quote-copy).
 * The experiment evolved to Contract V2 (Evidence Reference), provider-specific wire adapters,
 * and multi-provider challenger canaries. The mechanical remainder of 48 calls is retired.
 */
export const STAGE1_OBSOLETE_REMAINING_48_CALLS_STATUS = 'DEPRECATED_OBSOLETE_TOPOLOGY' as const;

export interface Stage1CloseoutAudit {
  readonly verdict: Stage1CloseoutVerdict;
  readonly cumulative_observed_spend_usd: number;
  readonly approved_cap_usd: number;
  readonly remaining_unused_budget_usd: number;
  readonly auto_rollover_to_stage2_allowed: false;
  readonly full_benchmark_completed: false;
  readonly stage2_started: false;
  readonly reason_remaining_48_retired: string;
}

export const STAGE1_CLOSEOUT_AUDIT: Stage1CloseoutAudit = {
  verdict: STAGE1_CLOSEOUT_STATUS,
  cumulative_observed_spend_usd: 0.12704,
  approved_cap_usd: 2.00,
  remaining_unused_budget_usd: 1.87296,
  auto_rollover_to_stage2_allowed: false,
  full_benchmark_completed: false,
  stage2_started: false,
  reason_remaining_48_retired:
    'Initial 58-call smoke assumed quote-copy V1 contract and 4 uniform models. The protocol evolved to Evidence Reference V2, provider wire normalizers, and multi-provider canaries. The 48-call remainder belongs to obsolete topology and is superseded by canonical canary evidence.',
};

// =========================================================================
// 2. Stage 2 GEN Screening Shortlist (Frozen: Exactly 6 Models)
// =========================================================================

export const STAGE2_PRODUCTION_QUALITY_GEN_MODELS = [
  'gpt-5.6-luna',
  'gpt-5.6-sol',
  'claude-haiku-4-5-20251001',
  'claude-sonnet-5',
] as const;

export const STAGE2_RESEARCH_ONLY_GEN_MODELS = [
  'deepseek-flash',
  'openai/gpt-oss-120b',
] as const;

export const STAGE2_GEN_SCREENING_MODELS = [
  ...STAGE2_PRODUCTION_QUALITY_GEN_MODELS,
  ...STAGE2_RESEARCH_ONLY_GEN_MODELS,
] as const;

export type Stage2GenScreeningModelId = (typeof STAGE2_GEN_SCREENING_MODELS)[number];

// =========================================================================
// 3. Stage 2 ASR Screening Candidates
// =========================================================================

export const STAGE2_ASR_SCREENING_MODELS = [
  'gpt-4o-mini-transcribe',
  'gpt-transcribe',
] as const;

export type Stage2AsrScreeningModelId = (typeof STAGE2_ASR_SCREENING_MODELS)[number];

export const STAGE2_LOCAL_ASR_BASELINE = 'android-speech-recognizer' as const;

// =========================================================================
// 4. Reserve / Excluded Candidates (Preserved with Explicit Rationale)
// =========================================================================

export type ReserveModelReasonCode =
  | 'RESERVE_REDUNDANT_PROVIDER_TIER'
  | 'RESERVE_CONTRACT_UNSTABLE'
  | 'RESERVE_PROVIDER_LIMIT'
  | 'RESERVE_ENTITLEMENT_UNAVAILABLE';

export interface ReserveModelInfo {
  readonly model_id: string;
  readonly provider: string;
  readonly reason_code: ReserveModelReasonCode;
  readonly explanation: string;
  readonly permanently_rejected: false;
  readonly is_bad_model: false;
}

export const STAGE2_RESERVE_MODELS: Record<string, ReserveModelInfo> = {
  'deepseek-v4-pro': {
    model_id: 'deepseek-v4-pro',
    provider: 'deepseek',
    reason_code: 'RESERVE_REDUNDANT_PROVIDER_TIER',
    explanation:
      'Both Flash and V4 Pro passed canary (2/2); Flash serves as primary cost challenger representative. V4 Pro is reserved for Stage 3 confirmation or deep quality investigations.',
    permanently_rejected: false,
    is_bad_model: false,
  },
  'openai/gpt-oss-20b': {
    model_id: 'openai/gpt-oss-20b',
    provider: 'groq',
    reason_code: 'RESERVE_CONTRACT_UNSTABLE',
    explanation:
      'Passed practice analysis ($0.00022) but failed Answer Generation strict wire schema (HTTP 400). Groq 120B passed both operations at low cost ($0.00061), making 20B operational risk unjustified for Stage 2.',
    permanently_rejected: false,
    is_bad_model: false,
  },
  'mistral-small-2603': {
    model_id: 'mistral-small-2603',
    provider: 'mistral',
    reason_code: 'RESERVE_PROVIDER_LIMIT',
    explanation:
      'Free tier request pacing and rate limits (HTTP 429) prevent automated multi-step benchmark execution. Model quality inconclusive; reserved for future testing when quota/tier permits.',
    permanently_rejected: false,
    is_bad_model: false,
  },
  'qwen3.7-plus': {
    model_id: 'qwen3.7-plus',
    provider: 'alibaba',
    reason_code: 'RESERVE_ENTITLEMENT_UNAVAILABLE',
    explanation:
      'Workspace Models API verified (HTTP 200), but Chat Completions returns HTTP 403 AccessDenied.Unpurchased. Model entitlement is unavailable on the current Singapore workspace.',
    permanently_rejected: false,
    is_bad_model: false,
  },
};

// =========================================================================
// 5. Stage 2 Call Matrix Derivations (Code-Derived Totals)
// =========================================================================

export const STAGE2_TEXT_GOLD_CORPUS_FIXTURE_COUNT = 32 as const;
export const STAGE2_PRACTICE_REPRESENTATIVE_FIXTURE_COUNT = 8 as const;
export const STAGE2_AUDIO_GOLD_CORPUS_CLIP_COUNT = 20 as const;

export const STAGE2_GEN_MODEL_COUNT = STAGE2_GEN_SCREENING_MODELS.length; // 6
export const STAGE2_ASR_MODEL_COUNT = STAGE2_ASR_SCREENING_MODELS.length; // 2

/**
 * Stage 2 GEN Answer Generation calls: 32 fixtures * 6 models = 192 calls
 */
export const STAGE2_GEN_ANSWER_CALLS =
  STAGE2_TEXT_GOLD_CORPUS_FIXTURE_COUNT * STAGE2_GEN_MODEL_COUNT; // 192

/**
 * Stage 2 GEN Practice Analysis calls: 8 representative fixtures * 6 models = 48 calls
 */
export const STAGE2_GEN_PRACTICE_CALLS =
  STAGE2_PRACTICE_REPRESENTATIVE_FIXTURE_COUNT * STAGE2_GEN_MODEL_COUNT; // 48

/**
 * Total GEN Stage 2 external calls = 192 + 48 = 240 calls
 */
export const STAGE2_GEN_TOTAL_CALLS =
  STAGE2_GEN_ANSWER_CALLS + STAGE2_GEN_PRACTICE_CALLS; // 240

/**
 * Total ASR Stage 2 cloud calls = 20 audio clips * 2 models = 40 calls
 */
export const STAGE2_ASR_TOTAL_CALLS =
  STAGE2_AUDIO_GOLD_CORPUS_CLIP_COUNT * STAGE2_ASR_MODEL_COUNT; // 40

/**
 * Total Stage 2 External Inference Calls = 240 GEN + 40 ASR = 280 calls
 */
export const STAGE2_TOTAL_EXTERNAL_CALLS =
  STAGE2_GEN_TOTAL_CALLS + STAGE2_ASR_TOTAL_CALLS; // 280

export interface Stage2MatrixBreakdown {
  readonly text_fixtures: number;
  readonly practice_fixtures: number;
  readonly audio_clips: number;
  readonly gen_models: number;
  readonly asr_models: number;
  readonly gen_answer_calls: number;
  readonly gen_practice_calls: number;
  readonly gen_total_calls: number;
  readonly asr_cloud_calls: number;
  readonly total_external_calls: number;
  readonly automatic_retries: 0;
  readonly dual_style_in_stage2: false;
}

export function getStage2MatrixBreakdown(): Stage2MatrixBreakdown {
  return {
    text_fixtures: STAGE2_TEXT_GOLD_CORPUS_FIXTURE_COUNT,
    practice_fixtures: STAGE2_PRACTICE_REPRESENTATIVE_FIXTURE_COUNT,
    audio_clips: STAGE2_AUDIO_GOLD_CORPUS_CLIP_COUNT,
    gen_models: STAGE2_GEN_MODEL_COUNT,
    asr_models: STAGE2_ASR_MODEL_COUNT,
    gen_answer_calls: STAGE2_GEN_ANSWER_CALLS,
    gen_practice_calls: STAGE2_GEN_PRACTICE_CALLS,
    gen_total_calls: STAGE2_GEN_TOTAL_CALLS,
    asr_cloud_calls: STAGE2_ASR_TOTAL_CALLS,
    total_external_calls: STAGE2_TOTAL_EXTERNAL_CALLS,
    automatic_retries: 0,
    dual_style_in_stage2: false,
  };
}

// =========================================================================
// 6. Cost Derivation & Conservative Envelope
// =========================================================================

export interface ModelObservedCanaryCost {
  readonly model_id: Stage2GenScreeningModelId;
  readonly provider: string;
  readonly answer_gen_observed_cost_usd: number;
  readonly practice_analysis_observed_cost_usd: number;
  readonly stage2_gen_answer_total_usd: number;
  readonly stage2_gen_practice_total_usd: number;
  readonly stage2_model_subtotal_usd: number;
}

/**
 * Exact canary-observed baseline telemetry (per single call):
 * Luna: Gen $0.00066, Analyze $0.00067
 * Sol: Gen $0.012096, Analyze $0.00694
 * Haiku: Gen $0.004729, Analyze $0.00322
 * Sonnet: Gen $0.012572, Analyze $0.00785
 * DeepSeek Flash: Gen $0.001159, Analyze $0.000917
 * Groq 120B: Gen $0.000609, Analyze $0.000479
 */
export const STAGE2_OBSERVED_GEN_COST_TABLE: readonly ModelObservedCanaryCost[] = [
  {
    model_id: 'gpt-5.6-luna',
    provider: 'openai',
    answer_gen_observed_cost_usd: 0.00066,
    practice_analysis_observed_cost_usd: 0.00067,
    stage2_gen_answer_total_usd: Number((32 * 0.00066).toFixed(6)), // 0.02112
    stage2_gen_practice_total_usd: Number((8 * 0.00067).toFixed(6)), // 0.00536
    stage2_model_subtotal_usd: Number((32 * 0.00066 + 8 * 0.00067).toFixed(6)), // 0.02648
  },
  {
    model_id: 'gpt-5.6-sol',
    provider: 'openai',
    answer_gen_observed_cost_usd: 0.012096,
    practice_analysis_observed_cost_usd: 0.00694,
    stage2_gen_answer_total_usd: Number((32 * 0.012096).toFixed(6)), // 0.387072
    stage2_gen_practice_total_usd: Number((8 * 0.00694).toFixed(6)), // 0.05552
    stage2_model_subtotal_usd: Number((32 * 0.012096 + 8 * 0.00694).toFixed(6)), // 0.442592
  },
  {
    model_id: 'claude-haiku-4-5-20251001',
    provider: 'anthropic',
    answer_gen_observed_cost_usd: 0.004729,
    practice_analysis_observed_cost_usd: 0.00322,
    stage2_gen_answer_total_usd: Number((32 * 0.004729).toFixed(6)), // 0.151328
    stage2_gen_practice_total_usd: Number((8 * 0.00322).toFixed(6)), // 0.02576
    stage2_model_subtotal_usd: Number((32 * 0.004729 + 8 * 0.00322).toFixed(6)), // 0.177088
  },
  {
    model_id: 'claude-sonnet-5',
    provider: 'anthropic',
    answer_gen_observed_cost_usd: 0.012572,
    practice_analysis_observed_cost_usd: 0.00785,
    stage2_gen_answer_total_usd: Number((32 * 0.012572).toFixed(6)), // 0.402304
    stage2_gen_practice_total_usd: Number((8 * 0.00785).toFixed(6)), // 0.0628
    stage2_model_subtotal_usd: Number((32 * 0.012572 + 8 * 0.00785).toFixed(6)), // 0.465104
  },
  {
    model_id: 'deepseek-flash',
    provider: 'deepseek',
    answer_gen_observed_cost_usd: 0.001159,
    practice_analysis_observed_cost_usd: 0.000917,
    stage2_gen_answer_total_usd: Number((32 * 0.001159).toFixed(6)), // 0.037088
    stage2_gen_practice_total_usd: Number((8 * 0.000917).toFixed(6)), // 0.007336
    stage2_model_subtotal_usd: Number((32 * 0.001159 + 8 * 0.000917).toFixed(6)), // 0.044424
  },
  {
    model_id: 'openai/gpt-oss-120b',
    provider: 'groq',
    answer_gen_observed_cost_usd: 0.000609,
    practice_analysis_observed_cost_usd: 0.000479,
    stage2_gen_answer_total_usd: Number((32 * 0.000609).toFixed(6)), // 0.019488
    stage2_gen_practice_total_usd: Number((8 * 0.000479).toFixed(6)), // 0.003832
    stage2_model_subtotal_usd: Number((32 * 0.000609 + 8 * 0.000479).toFixed(6)), // 0.02332
  },
] as const;

export function calculateStage2GenExpectedCostUsd(): number {
  const sum = STAGE2_OBSERVED_GEN_COST_TABLE.reduce(
    (acc, m) => acc + m.stage2_model_subtotal_usd,
    0
  );
  return Number(sum.toFixed(5)); // 1.17901 USD
}

export function calculateStage2AsrExpectedCostUsd(): number {
  // 20 clips * 4.4 min total:
  // gpt-4o-mini-transcribe: 4.4 * 0.0030 = $0.0132
  // gpt-transcribe: 4.4 * 0.0045 = $0.0198
  // Total = $0.03300 USD
  const miniTotal = 20 * 0.00070; // 0.014
  const standardTotal = 20 * 0.00105; // 0.021
  // Use exact duration rate
  const durationMin = 4.4;
  const costMini = durationMin * 0.0030; // 0.0132
  const costStd = durationMin * 0.0045; // 0.0198
  return Number((costMini + costStd).toFixed(5)); // 0.03300 USD
}

export function calculateStage2TotalExpectedCostUsd(): number {
  return Number(
    (calculateStage2GenExpectedCostUsd() + calculateStage2AsrExpectedCostUsd()).toFixed(5)
  ); // 1.21201 USD
}

export interface Stage2CostEnvelopeEstimate {
  readonly expected_gen_cost_usd: number;
  readonly expected_asr_cost_usd: number;
  readonly expected_total_cost_usd: number;
  readonly conservative_gen_envelope_usd: number;
  readonly conservative_asr_envelope_usd: number;
  readonly conservative_total_envelope_usd: number;
  readonly proposed_budget_cap_usd: number;
}

export function getStage2CostEnvelopeEstimate(): Stage2CostEnvelopeEstimate {
  const expectedGen = calculateStage2GenExpectedCostUsd(); // 1.17901
  const expectedAsr = calculateStage2AsrExpectedCostUsd(); // 0.03300
  const expectedTotal = calculateStage2TotalExpectedCostUsd(); // 1.21201

  // Conservative envelope: 1.6x buffer for token length & peak pricing variation on GEN, 1.5x on ASR
  const conservativeGen = Number((expectedGen * 1.6).toFixed(5)); // 1.88642
  const conservativeAsr = Number((expectedAsr * 1.5).toFixed(5)); // 0.04950
  const conservativeTotal = Number((conservativeGen + conservativeAsr).toFixed(5)); // 1.93592

  return {
    expected_gen_cost_usd: expectedGen,
    expected_asr_cost_usd: expectedAsr,
    expected_total_cost_usd: expectedTotal,
    conservative_gen_envelope_usd: conservativeGen,
    conservative_asr_envelope_usd: conservativeAsr,
    conservative_total_envelope_usd: conservativeTotal,
    proposed_budget_cap_usd: PROPOSED_STAGE2_BUDGET_CAP_USD,
  };
}

export const PROPOSED_STAGE2_BUDGET_CAP_USD = 2.50 as const;

export interface Stage2ApprovalGate {
  readonly stage2_status: 'NOT_STARTED' | 'READY_FOR_EXECUTION' | 'IN_PROGRESS' | 'COMPLETED';
  readonly user_budget_approved: boolean;
  readonly data_handling_approved: boolean;
  readonly proposed_budget_cap_usd: number;
  readonly stage1_rollover_inherited: false;
}

export const STAGE2_DEFAULT_APPROVAL_GATE: Stage2ApprovalGate = {
  stage2_status: 'NOT_STARTED',
  user_budget_approved: false, // DEFAULTS TO FALSE!
  data_handling_approved: false,
  proposed_budget_cap_usd: PROPOSED_STAGE2_BUDGET_CAP_USD,
  stage1_rollover_inherited: false,
};

// =========================================================================
// 7. Research-Only Data Boundaries
// =========================================================================

export function validateStage2DataBoundary(
  modelId: string,
  payloadType: 'text' | 'audio',
  isPiiOrProductionTraffic = false
): { allowed: boolean; reason?: string } {
  const isResearchOnly = (STAGE2_RESEARCH_ONLY_GEN_MODELS as readonly string[]).includes(modelId);

  if (isResearchOnly) {
    if (payloadType === 'audio') {
      return {
        allowed: false,
        reason: `Research-only model (${modelId}) is strictly prohibited from receiving audio recordings.`,
      };
    }
    if (isPiiOrProductionTraffic) {
      return {
        allowed: false,
        reason: `Research-only model (${modelId}) cannot receive PII or real production traffic. Only non-identifying benchmark text permitted.`,
      };
    }
  }

  return { allowed: true };
}

// =========================================================================
// 8. Jev Decision Model Benchmark Timing & Dependency
// =========================================================================

export const JEV_EXECUTION_TIMING = 'POST_STAGE2_SCREENING' as const;

export function canRunJevBenchmark(isStage2Completed: boolean): {
  canRun: boolean;
  reason: string;
} {
  if (!isStage2Completed) {
    return {
      canRun: false,
      reason:
        'Jev decision benchmark evaluates QUESTION_FIT, OFF_TOPIC, SEMANTIC_REVERSAL, COACHING_ESCALATION, and MODEL_ROUTING over Stage 2 screening outputs. It cannot run prior to Stage 2 completion.',
    };
  }
  return {
    canRun: true,
    reason: 'Stage 2 screening outputs available for Jev decision evaluation.',
  };
}
