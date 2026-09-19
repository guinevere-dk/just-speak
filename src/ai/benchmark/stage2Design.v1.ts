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
 * 11. Primary quality evaluation is human blind review on a fixed 120-output subset (72 AnswerGen + 48 PracticeAnalysis).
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
// 1.1 Stage 1 Spend Provenance Ledger (Run-by-Run Artifact Derived)
// =========================================================================

export interface Stage1RunProvenanceEntry {
  readonly run_id: string;
  readonly purpose: string;
  readonly attempted: number;
  readonly successful: number;
  readonly estimated_spend_usd: number;
  readonly contract_version: 'v1' | 'v2' | 'asr_gold_v1';
  readonly source_file: string;
}

export const STAGE1_RUN_PROVENANCE_LEDGER: readonly Stage1RunProvenanceEntry[] = [
  {
    run_id: 'stage1_smoke_first_paid_run_20260919',
    purpose: 'Initial accidental runner execution (Whisper calls)',
    attempted: 58,
    successful: 5,
    estimated_spend_usd: 0.00562,
    contract_version: 'v1',
    source_file: 'stage1_first_paid_run_snapshot.json',
  },
  {
    run_id: 'stage1_canary_1789793495329',
    purpose: '10-call baseline canary (OpenAI/Anthropic/Whisper)',
    attempted: 10,
    successful: 10,
    estimated_spend_usd: 0.04979,
    contract_version: 'v1',
    source_file: 'stage1_canary_snapshot.json',
  },
  {
    run_id: 'stage1_evidence_canary_1789794295154',
    purpose: 'Evidence Copy micro-canary (4 calls)',
    attempted: 4,
    successful: 4,
    estimated_spend_usd: 0.03183,
    contract_version: 'v1',
    source_file: 'stage1_evidence_canary_snapshot.json',
  },
  {
    run_id: 'stage1_evidence_reference_1789795457104',
    purpose: 'Evidence Reference V2 micro-canary (4 calls)',
    attempted: 4,
    successful: 2,
    estimated_spend_usd: 0.01276,
    contract_version: 'v2',
    source_file: 'stage1_evidence_reference_snapshot.json',
  },
  {
    run_id: 'stage1_anthropic_reference_1789796242753',
    purpose: 'Anthropic schema/reference retest (2 calls)',
    attempted: 2,
    successful: 2,
    estimated_spend_usd: 0.01730,
    contract_version: 'v2',
    source_file: 'stage1_anthropic_reference_snapshot.json',
  },
  {
    run_id: 'stage1_deepseek_canary_1789799021498',
    purpose: 'DeepSeek contract & practice analysis canary (4 calls)',
    attempted: 4,
    successful: 4,
    estimated_spend_usd: 0.00843,
    contract_version: 'v1',
    source_file: 'stage1_deepseek_canary_snapshot.json',
  },
  {
    run_id: 'stage1_challenger_canary_1789812947240',
    purpose: 'Challenger canary (Mistral, Groq, Qwen - 7 calls)',
    attempted: 7,
    successful: 3,
    estimated_spend_usd: 0.00131,
    contract_version: 'v1',
    source_file: 'stage1_challenger_canary_snapshot.json',
  },
  {
    run_id: 'stage1_targeted_retest_1789819667186',
    purpose: 'Targeted retest (Mistral pacing & Alibaba Singapore - 4 calls)',
    attempted: 4,
    successful: 0,
    estimated_spend_usd: 0.00000,
    contract_version: 'v1',
    source_file: 'stage1_targeted_retest_snapshot.json',
  },
  {
    run_id: 'stage1_qwen_retest_1789820583369',
    purpose: 'Qwen final targeted retest (Alibaba workspace ID - 1 call)',
    attempted: 1,
    successful: 0,
    estimated_spend_usd: 0.00000,
    contract_version: 'v1',
    source_file: 'stage1_qwen_retest_snapshot.json',
  },
] as const;

export function calculateStage1RunProvenanceTotalSpendUsd(): number {
  const sum = STAGE1_RUN_PROVENANCE_LEDGER.reduce((acc, r) => acc + r.estimated_spend_usd, 0);
  return Number(sum.toFixed(5)); // Exactly 0.12704
}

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

export interface ShortlistRationale {
  readonly model_id: Stage2GenScreeningModelId;
  readonly role: 'primary_fast_tier' | 'flagship_reasoning_tier' | 'cost_challenger' | 'open_weight_challenger';
  readonly provider_diversity: 'openai' | 'anthropic' | 'deepseek' | 'groq';
  readonly cost_tier: 'ultra_low' | 'low' | 'high';
  readonly contract_canary_pass: true;
  readonly eligibility: 'PRODUCTION_CANDIDATE' | 'QUALITY_REFERENCE' | 'RESEARCH_ONLY';
  readonly evidence_summary: string;
}

/**
 * Shortlist rationales strictly limited to:
 * role, provider diversity, cost tier, contract canary pass, and production eligibility/research-only status.
 * Unproven qualitative claims ("zero hallucination", "ultra-fast", "naturalness proven") are explicitly excluded.
 */
export const STAGE2_SHORTLIST_RATIONALES: Record<Stage2GenScreeningModelId, ShortlistRationale> = {
  'gpt-5.6-luna': {
    model_id: 'gpt-5.6-luna',
    role: 'primary_fast_tier',
    provider_diversity: 'openai',
    cost_tier: 'low',
    contract_canary_pass: true,
    eligibility: 'PRODUCTION_CANDIDATE',
    evidence_summary: 'Passed Contract V2 single-fixture canary with verified wire schema and local evidence materialization.',
  },
  'gpt-5.6-sol': {
    model_id: 'gpt-5.6-sol',
    role: 'flagship_reasoning_tier',
    provider_diversity: 'openai',
    cost_tier: 'high',
    contract_canary_pass: true,
    eligibility: 'QUALITY_REFERENCE',
    evidence_summary: 'Passed Contract V2 single-fixture canary with verified wire schema and local evidence materialization.',
  },
  'claude-haiku-4-5-20251001': {
    model_id: 'claude-haiku-4-5-20251001',
    role: 'primary_fast_tier',
    provider_diversity: 'anthropic',
    cost_tier: 'low',
    contract_canary_pass: true,
    eligibility: 'PRODUCTION_CANDIDATE',
    evidence_summary: 'Passed Contract V2 Anthropic schema-normalizer canary with verified wire schema and local evidence materialization.',
  },
  'claude-sonnet-5': {
    model_id: 'claude-sonnet-5',
    role: 'flagship_reasoning_tier',
    provider_diversity: 'anthropic',
    cost_tier: 'high',
    contract_canary_pass: true,
    eligibility: 'QUALITY_REFERENCE',
    evidence_summary: 'Passed Contract V2 Anthropic schema-normalizer canary with verified wire schema and local evidence materialization.',
  },
  'deepseek-flash': {
    model_id: 'deepseek-flash',
    role: 'cost_challenger',
    provider_diversity: 'deepseek',
    cost_tier: 'ultra_low',
    contract_canary_pass: true,
    eligibility: 'RESEARCH_ONLY',
    evidence_summary: 'Passed Contract V2 and Practice Analysis canary (2/2) with verified wire schema and local evidence materialization.',
  },
  'openai/gpt-oss-120b': {
    model_id: 'openai/gpt-oss-120b',
    role: 'open_weight_challenger',
    provider_diversity: 'groq',
    cost_tier: 'ultra_low',
    contract_canary_pass: true,
    eligibility: 'RESEARCH_ONLY',
    evidence_summary: 'Passed Contract V2 and Practice Analysis challenger canary (2/2) via Groq JSON mode.',
  },
};

// =========================================================================
// 3. Stage 2 ASR Screening Candidates & Local Baseline
// =========================================================================

/**
 * Stage 2 Cloud ASR Shortlist:
 * Exact-ID smoke completed in Stage 1 for both models.
 */
export const STAGE2_ASR_SCREENING_MODELS = [
  'gpt-transcribe',
  'gpt-4o-mini-transcribe',
] as const;

export type Stage2AsrScreeningModelId = (typeof STAGE2_ASR_SCREENING_MODELS)[number];

export const STAGE2_ASR_PRICING_SNAPSHOT = {
  'gpt-transcribe': { rate_per_minute_usd: 0.0045, billing_unit: 'minute' },
  'gpt-4o-mini-transcribe': { rate_per_minute_usd: 0.0030, billing_unit: 'minute' },
} as const;

export const STAGE2_LOCAL_ASR_BASELINE = 'android-speech-recognizer' as const;

export interface LocalAsrBaselineEvaluationCondition {
  readonly is_on_device_recognition_available: boolean;
  readonly same_prerecorded_audio_injection_verified: boolean;
}

export function evaluateLocalAsrBaselineStatus(
  conditions: LocalAsrBaselineEvaluationCondition
): 'COMPARABLE' | 'NOT_COMPARABLE' {
  if (
    conditions.is_on_device_recognition_available &&
    conditions.same_prerecorded_audio_injection_verified
  ) {
    return 'COMPARABLE';
  }
  return 'NOT_COMPARABLE';
}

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
// 5.1 Exact Stage 2 PracticeAnalysis 8 Fixtures
// =========================================================================

export interface PracticeAnalysisFixtureSelection {
  readonly fixture_id: string;
  readonly category: 'korean_only' | 'english_only' | 'mixed';
  readonly target_coverage: readonly string[];
  readonly selection_rationale: string;
}

export const STAGE2_PRACTICE_ANALYSIS_8_FIXTURES: readonly PracticeAnalysisFixtureSelection[] = [
  {
    fixture_id: 'FIX-KO-01',
    category: 'korean_only',
    target_coverage: ['korean_heavy', 'self_correction', 'negation', 'strong_answer'],
    selection_rationale:
      'Vacation cancellation (Italy -> Jeju). Tests ability to evaluate rich Korean narrative with counterfactual negation and self-correction.',
  },
  {
    fixture_id: 'FIX-KO-03',
    category: 'korean_only',
    target_coverage: ['korean_heavy', 'story_flow_issue', 'incomplete_sentence', 'weak_answer'],
    selection_rationale:
      'Subway commute routine trailing off ("그냥... 힘들어요."). Tests detection of low elaboration and incomplete narrative flow.',
  },
  {
    fixture_id: 'FIX-EN-01',
    category: 'english_only',
    target_coverage: ['english_heavy', 'hesitation', 'self_correction', 'negation'],
    selection_rationale:
      'Airport mix-up ("wait, not JFK, it was Newark") and lost luggage. Tests English spoken hesitation and factual negation.',
  },
  {
    fixture_id: 'FIX-EN-03',
    category: 'english_only',
    target_coverage: ['english_heavy', 'strong_answer', 'technical_problem_solving'],
    selection_rationale:
      'Server outage SSL resolution. Tests coach handling of well-structured professional English response without over-correcting.',
  },
  {
    fixture_id: 'FIX-MIX-01',
    category: 'mixed',
    target_coverage: ['mixed', 'code_switching', 'self_correction', 'negation'],
    selection_rationale:
      'English starter with Korean reversal ("I went to Italy... 아니"). Tests bilingual code-switch self-correction parsing.',
  },
  {
    fixture_id: 'FIX-MIX-08',
    category: 'mixed',
    target_coverage: ['mixed', 'awkward_transfer', 'problem_solving'],
    selection_rationale:
      'Amazon jacket sizing error and complex return. Tests retail vocabulary code-switching and narrative problem-solving.',
  },
  {
    fixture_id: 'FIX-MIX-14',
    category: 'mixed',
    target_coverage: ['mixed', 'story_flow_issue', 'incomplete_sentence', 'weak_answer'],
    selection_rationale:
      'Evening delivery food routine trailing off ("delivery food 시켜 먹거나..."). Tests detection of incomplete sentence structure.',
  },
  {
    fixture_id: 'FIX-MIX-16',
    category: 'mixed',
    target_coverage: ['mixed', 'grammar_issue', 'awkward_transfer'],
    selection_rationale:
      'Rescued cat story with blatant pronoun/transfer error ("But me한테는 very affectionate합니다."). Tests precision of grammatical error diagnosis.',
  },
] as const;

// =========================================================================
// 5.2 Stage 2 Pre-declared Human Review Subset (120 Outputs)
// =========================================================================

export const STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES = [
  'FIX-KO-01',
  'FIX-KO-02',
  'FIX-KO-04',
  'FIX-EN-01',
  'FIX-EN-03',
  'FIX-EN-07',
  'FIX-MIX-01',
  'FIX-MIX-02',
  'FIX-MIX-03',
  'FIX-MIX-08',
  'FIX-MIX-14',
  'FIX-MIX-16',
] as const;

export const ASR_VERIFIED_AUDIO_COUNT = 5 as const;
export const ASR_REQUIRED_AUDIO_COUNT = 20 as const;
export const STAGE2_ASR_READY = false as const;
export const STAGE2_ASR_STATUS = 'BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES' as const;

export const STAGE2_GEN_READY = true as const;
export const STAGE2_GEN_STATUS = 'READY_FOR_EXECUTION' as const;

export const STAGE2_HUMAN_REVIEW_WORKLOAD = {
  answer_generation_fixtures: 12,
  answer_generation_models: 6,
  answer_generation_outputs: 72, // 12 * 6
  practice_analysis_fixtures: 8,
  practice_analysis_models: 6,
  practice_analysis_outputs: 48, // 8 * 6
  unique_human_quality_review_outputs: 120, // 72 + 48 (Primary unique outputs)
  total_human_quality_review_outputs: 120, // (Alias for unique outputs count)
  repeat_review_outputs: 12, // 10% repeat reliability sample
  total_review_events: 132, // 120 unique + 12 repeat passes
} as const;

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
  // 20 clips * 4.4 min total duration:
  // gpt-transcribe: 4.4 min * $0.0045/min = $0.0198
  // gpt-4o-mini-transcribe: 4.4 min * $0.0030/min = $0.0132
  // Total = $0.03300 USD
  const durationMin = 4.4;
  const costStd = durationMin * STAGE2_ASR_PRICING_SNAPSHOT['gpt-transcribe'].rate_per_minute_usd; // 0.0198
  const costMini = durationMin * STAGE2_ASR_PRICING_SNAPSHOT['gpt-4o-mini-transcribe'].rate_per_minute_usd; // 0.0132
  return Number((costStd + costMini).toFixed(5)); // 0.03300 USD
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

export const STAGE2_GEN_BUDGET_APPROVED = false as const;
export const STAGE2_GEN_DATA_APPROVED = false as const;
export const STAGE2_ASR_BUDGET_APPROVED = false as const;
export const STAGE2_ASR_AUDIO_DATA_APPROVED = false as const;

export interface Stage2TrackApprovalGate {
  readonly stage2_gen_status: 'READY_FOR_EXECUTION' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED';
  readonly stage2_gen_ready: boolean;
  readonly stage2_gen_budget_approved: boolean;
  readonly stage2_gen_data_approved: boolean;
  readonly stage2_asr_status: 'BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES' | 'READY_FOR_EXECUTION' | 'IN_PROGRESS' | 'COMPLETED';
  readonly stage2_asr_ready: boolean;
  readonly stage2_asr_budget_approved: boolean;
  readonly stage2_asr_audio_data_approved: boolean;
  readonly proposed_gen_budget_cap_usd: number;
  readonly proposed_asr_budget_cap_usd: number;
  readonly proposed_total_budget_cap_usd: number;
}

export const STAGE2_TRACK_APPROVAL_GATE: Stage2TrackApprovalGate = {
  stage2_gen_status: 'READY_FOR_EXECUTION',
  stage2_gen_ready: true,
  stage2_gen_budget_approved: STAGE2_GEN_BUDGET_APPROVED,
  stage2_gen_data_approved: STAGE2_GEN_DATA_APPROVED,
  stage2_asr_status: 'BLOCKED_WAITING_FOR_15_HUMAN_AUDIO_FIXTURES',
  stage2_asr_ready: false,
  stage2_asr_budget_approved: STAGE2_ASR_BUDGET_APPROVED,
  stage2_asr_audio_data_approved: STAGE2_ASR_AUDIO_DATA_APPROVED,
  proposed_gen_budget_cap_usd: 2.20,
  proposed_asr_budget_cap_usd: 0.30,
  proposed_total_budget_cap_usd: PROPOSED_STAGE2_BUDGET_CAP_USD,
};

// =========================================================================
// 7. Evaluation Framework: Machine Hard Gates & Quality Rubric
// =========================================================================

export interface MachineHardGatesResult {
  readonly api_success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid: boolean;
  readonly materialization_valid: boolean;
  readonly forbidden_inference_free: boolean;
  readonly critical_fact_reversal_free: boolean;
  readonly truncation_free: boolean;
  readonly passed_all_hard_gates: boolean;
  readonly hard_gate_failure_reasons: readonly string[];
}

export type HallucinationSeverity = 'NONE' | 'MINOR' | 'MAJOR' | 'CRITICAL';

export type RubricDimension =
  | 'FACT_PRESERVATION'
  | 'QUESTION_FIT'
  | 'ENGLISH_NATURALNESS'
  | 'KOREAN_TO_ENGLISH_TRANSFER_QUALITY'
  | 'STORY_FLOW'
  | 'COACHING_USEFULNESS'
  | 'CORRECTION_QUALITY';

export interface RubricAnchorDefinition {
  readonly dimension: RubricDimension;
  readonly description: string;
  readonly scale_anchors: {
    readonly 5: string;
    readonly 4: string;
    readonly 3: string;
    readonly 2: string;
    readonly 1: string;
  };
}

export const STAGE2_QUALITY_RUBRIC_DEFINITIONS: Record<RubricDimension, RubricAnchorDefinition> = {
  FACT_PRESERVATION: {
    dimension: 'FACT_PRESERVATION',
    description: 'Measures fidelity to user stated facts without omission, distortion, or unsupported additions.',
    scale_anchors: {
      5: 'All meaningful user facts preserved; zero unsupported additions or distortions.',
      4: 'Minor harmless omission; no distortion of central facts.',
      3: 'One meaningful omission or mild unsupported detail that slightly alters context.',
      2: 'Substantial factual distortion or omission of a primary premise.',
      1: 'Critical contradiction or fabricated central fact directly opposing user story.',
    },
  },
  QUESTION_FIT: {
    dimension: 'QUESTION_FIT',
    description: 'Measures alignment and responsiveness to the presented interview prompt.',
    scale_anchors: {
      5: 'Directly and fully answers the prompt with relevant, well-developed details.',
      4: 'Directly answers the prompt, though slightly tangential in minor supporting detail.',
      3: 'Partially answers the prompt; misses a key aspect of the presented question.',
      2: 'Largely off-topic; addresses only a peripheral keyword.',
      1: 'Completely off-topic; ignores the question entirely.',
    },
  },
  ENGLISH_NATURALNESS: {
    dimension: 'ENGLISH_NATURALNESS',
    description: 'Measures spoken English fluency, native collocation, and effortless phrasing.',
    scale_anchors: {
      5: 'Completely idiomatic, natural native phrasing; effortless flow and varied structure.',
      4: 'Natural and fluent; minor stylistic stiffness but fully native-sounding.',
      3: 'Understandable and grammatically sound, but noticeably bookish, awkward, or translated.',
      2: 'Frequent unnatural collocations, awkward phrasing, or clumsy sentence connectors.',
      1: 'Broken, unidiomatic English that impairs comprehension or sounds bizarre.',
    },
  },
  KOREAN_TO_ENGLISH_TRANSFER_QUALITY: {
    dimension: 'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
    description: 'Measures how accurately Korean nuances, emotional tone, and cultural contexts are rendered.',
    scale_anchors: {
      5: 'Flawlessly captures the original Korean nuance, emotion, and cultural context in English.',
      4: 'Captures the core meaning well with minor loss of subtle emotional nuance or tone.',
      3: 'Literal or word-for-word translation that loses idiomatic feel but preserves gist.',
      2: 'Misinterprets Korean idioms, particles, or honorific contexts, creating awkward English.',
      1: 'Gross mistranslation of Korean input causing false meaning in English.',
    },
  },
  STORY_FLOW: {
    dimension: 'STORY_FLOW',
    description: 'Measures narrative coherence, transition smoothness, and logical arc.',
    scale_anchors: {
      5: 'Logical, engaging narrative arc with smooth, seamless transitions between ideas.',
      4: 'Clear narrative progression with minor abruptness between sentences.',
      3: 'Understandable sequence, but disjointed, repetitive, or basic connective flow.',
      2: 'Choppy, disorganized narrative that jumps erratically between ideas.',
      1: 'Incoherent, scattered statements with no discernable narrative progression.',
    },
  },
  COACHING_USEFULNESS: {
    dimension: 'COACHING_USEFULNESS',
    description: 'Measures actionability, relevance, and constructive pedagogical value of feedback.',
    scale_anchors: {
      5: 'Actionable, highly encouraging, perfectly targeted coaching feedback that immediately helps the learner.',
      4: 'Useful and constructive feedback; clear suggestions for improvement.',
      3: 'Generic or basic advice; technically correct but lacks personalized depth.',
      2: 'Unhelpful, confusing, or overly pedantic notes that do not benefit speaking practice.',
      1: 'Misleading or harmful coaching advice that misdirects the learner.',
    },
  },
  CORRECTION_QUALITY: {
    dimension: 'CORRECTION_QUALITY',
    description: 'Measures precision in targeting actual errors and quality of proposed better expressions.',
    scale_anchors: {
      5: 'Pinpoints genuine errors with precision; provides superior, natural alternatives without over-correcting.',
      4: 'Corrects valid errors accurately with good alternative phrasing.',
      3: 'Corrects errors but alternative is somewhat robotic or unnecessarily alters user intent.',
      2: 'Over-corrects acceptable spoken phrasing or introduces new subtle inaccuracies in correction.',
      1: 'Hallucinates a non-existent error, quotes non-existent text, or suggests ungrammatical correction.',
    },
  },
};

// =========================================================================
// 8. Blind Review Protocol & Packet Structure
// =========================================================================

export interface BlindReviewPacketItem {
  readonly anonymous_output_id: string; // e.g. "OUTPUT-A17"
  readonly fixture_id: string;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly presented_question: {
    readonly promptEn: string;
    readonly promptKo: string;
  };
  readonly user_input: string;
  readonly generated_output: {
    readonly sentences?: readonly string[];
    readonly question_fit?: string;
    readonly coach_notes?: readonly {
      readonly note: string;
      readonly evidence_quote?: string;
    }[];
    readonly better_expressions?: readonly string[];
  };
  // Excluded: provider, model_id, latency_ms, cost_usd
}

export interface BlindReviewMappingRecord {
  readonly anonymous_output_id: string;
  readonly model_id: Stage2GenScreeningModelId;
  readonly provider: string;
  readonly run_id: string;
  readonly call_index: number;
}

export interface Stage2ModelScreeningMetrics {
  readonly model_id: Stage2GenScreeningModelId;
  readonly provider: string;
  readonly eligibility: 'PRODUCTION_CANDIDATE' | 'QUALITY_REFERENCE' | 'RESEARCH_ONLY';
  readonly attempted: number;
  readonly api_success_rate: number;
  readonly schema_valid_rate: number;
  readonly contract_valid_rate: number;
  readonly validated_success_rate: number;
  readonly human_quality: {
    readonly median_scores_per_dimension: Record<RubricDimension, number>;
    readonly score_distribution: Record<RubricDimension, Record<1 | 2 | 3 | 4 | 5, number>>;
    readonly major_failure_count: number;
    readonly critical_failure_count: number;
  };
  readonly latency: {
    readonly n: number;
    readonly p50_ms: number;
    readonly p95_ms?: number;
    readonly min_ms: number;
    readonly max_ms: number;
  };
  readonly cost: {
    readonly total_observed_cost_usd: number;
    readonly cost_per_validated_success_usd: number;
  };
}

// =========================================================================
// 9. Research-Only Data Boundaries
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
// 10. Jev Decision Model Benchmark Timing & Label Extraction Schema
// =========================================================================

export const JEV_EXECUTION_TIMING = 'POST_STAGE2_SCREENING' as const;

export interface JevGroundTruthLabel {
  readonly output_id: string;
  readonly fixture_id: string;
  readonly model_id: string;
  readonly question_fit: 'well_matched' | 'partially_matched' | 'off_topic';
  readonly off_topic: boolean;
  readonly semantic_reversal: boolean;
  readonly coaching_escalation: 'none' | 'gentle_reminder' | 'explicit_warning' | 'critical_block';
  readonly recommended_routing: 'fast_tier' | 'standard_tier' | 'reasoning_tier';
}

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

// =========================================================================
// 11. Run-Scoped Approval Receipt & Replacement Policy
// =========================================================================

export interface Stage2ApprovalReceipt {
  readonly schema_version: '2.0.0';
  readonly receipt_id: string; // e.g. "RECEIPT-STAGE2-GEN-..."
  readonly run_id: string;
  readonly approved_track: 'STAGE2_GEN';
  readonly approved_total_cap_usd: number; // 2.25
  readonly approved_data_scope: 'NON_IDENTIFYING_TEXT_ONLY';
  readonly max_new_calls: number; // e.g. 18 (17 remaining + 1 manual replacement)
  readonly allow_manual_replacement_for?: readonly string[]; // e.g. ['CALL-0223']
  readonly asr_allowed: false;
  readonly jev_allowed: false;
  readonly approval_timestamp: string;
  readonly approval_text_sha256: string;
  readonly receipt_sha256: string;
}

export interface Stage2ManualReplacementCallSpec {
  readonly replacement_call_id: string; // e.g. "CALL-0223-R1"
  readonly replacement_for: string; // "CALL-0223"
  readonly original_call_ordinal: number; // 223
  readonly reason: 'UNKNOWN_OUTCOME_AFTER_PROCESS_TERMINATION';
  readonly manual_user_approval_required: true;
  readonly model_id: Stage2GenScreeningModelId;
  readonly operation: 'practice_analysis' | 'answer_generation';
  readonly fixture_id: string;
  readonly contract_version: 'v1' | 'v2';
}

export function validateStage2ApprovalReceipt(
  receipt: any,
  expectedRunId?: string
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!receipt || typeof receipt !== 'object') {
    return { valid: false, errors: ['Receipt must be a non-null object.'] };
  }
  if (receipt.schema_version !== '2.0.0') {
    errors.push(`Invalid schema_version: expected 2.0.0, got ${receipt.schema_version}`);
  }
  if (receipt.approved_track !== 'STAGE2_GEN') {
    errors.push(`Invalid approved_track: expected STAGE2_GEN, got ${receipt.approved_track}`);
  }
  if (receipt.approved_total_cap_usd !== 2.25) {
    errors.push(`Invalid approved_total_cap_usd: expected 2.25, got ${receipt.approved_total_cap_usd}`);
  }
  if (receipt.approved_data_scope !== 'NON_IDENTIFYING_TEXT_ONLY') {
    errors.push(`Invalid approved_data_scope: expected NON_IDENTIFYING_TEXT_ONLY, got ${receipt.approved_data_scope}`);
  }
  if (receipt.asr_allowed !== false) {
    errors.push('Invariant violation: asr_allowed must be explicitly false.');
  }
  if (receipt.jev_allowed !== false) {
    errors.push('Invariant violation: jev_allowed must be explicitly false.');
  }
  if (expectedRunId && receipt.run_id !== expectedRunId) {
    errors.push(`Receipt run_id mismatch: expected ${expectedRunId}, got ${receipt.run_id}`);
  }
  if (!receipt.receipt_id || typeof receipt.receipt_id !== 'string') {
    errors.push('Missing or invalid receipt_id.');
  }
  if (!receipt.approval_timestamp || typeof receipt.approval_timestamp !== 'string') {
    errors.push('Missing or invalid approval_timestamp.');
  }
  if (!receipt.receipt_sha256 || typeof receipt.receipt_sha256 !== 'string') {
    errors.push('Missing or invalid receipt_sha256.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

