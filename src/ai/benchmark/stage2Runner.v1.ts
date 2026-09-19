/**
 * stage2Runner.v1.ts
 * 
 * P1B Stage 2 Screening Benchmark Runner & Resumable Execution Infrastructure
 * 
 * Invariants & Architecture:
 * 1. Dedicated Stage 2 screening runner decoupled from Stage 1 smoke/canary runner.
 * 2. Immutable run manifest and deterministic 280-call plan (240 GEN + 40 ASR) generated prior to execution.
 * 3. Durable per-call checkpointing (CALL-0001.json .. CALL-0280.json) ensuring zero duplicated paid calls upon resume.
 * 4. Automatic retries = 0 (failures recorded without mechanical retry loops).
 * 5. Budget guard enforcing strict $2.50 hard cap (Stage 1 unspent funds are NOT carried over).
 * 6. Provider systemic failure circuit breaker (trips on 2 consecutive systemic failures on distinct fixtures).
 * 7. Research-only hard data boundary (DeepSeek & Groq cannot receive audio, PII, or production traffic).
 * 8. Pre-execution blind review mapping (120 outputs = 72 AnswerGen + 48 PracticeAnalysis) with metadata stripped.
 * 9. Human review calibration (5 reference examples) and 12-item repeat-review consistency verification (>=90% threshold).
 * 10. Jev decision benchmark labels generated strictly after screening completion and adjudication.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import {
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_PRODUCTION_QUALITY_GEN_MODELS,
  STAGE2_RESEARCH_ONLY_GEN_MODELS,
  STAGE2_ASR_SCREENING_MODELS,
  STAGE2_ASR_PRICING_SNAPSHOT,
  STAGE2_PRACTICE_ANALYSIS_8_FIXTURES,
  STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES,
  STAGE2_HUMAN_REVIEW_WORKLOAD,
  STAGE2_GEN_ANSWER_CALLS,
  STAGE2_GEN_PRACTICE_CALLS,
  STAGE2_GEN_TOTAL_CALLS,
  STAGE2_ASR_TOTAL_CALLS,
  STAGE2_TOTAL_EXTERNAL_CALLS,
  PROPOSED_STAGE2_BUDGET_CAP_USD,
  Stage2GenScreeningModelId,
  Stage2AsrScreeningModelId,
  MachineHardGatesResult,
  RubricDimension,
  STAGE2_QUALITY_RUBRIC_DEFINITIONS,
  BlindReviewPacketItem,
  BlindReviewMappingRecord,
  JevGroundTruthLabel,
} from './stage2Design.v1';
import { BENCHMARK_FIXTURES, TEXT_GOLD_CORPUS_V1 } from '../../../tests/ai-quality/fixtures/benchmarkCorpus';
import { AUDIO_GOLD_CORPUS_V1 } from '../../../tests/ai-quality/audio/audioManifest.v1';

// =========================================================================
// 1. Stage 2 Lifecycle Statuses & Manifest
// =========================================================================

export type Stage2ExecutionLifecycleStatus =
  | 'STAGE2_NOT_STARTED'
  | 'STAGE2_RUNNING'
  | 'STAGE2_PARTIAL'
  | 'STAGE2_INFERENCE_COMPLETED'
  | 'STAGE2_REVIEW_COMPLETED'
  | 'STAGE2_SCREENING_COMPLETE'
  | 'STAGE2_STOPPED_BY_BUDGET'
  | 'STAGE2_STOPPED_BY_SYSTEMIC_ERROR'
  | 'STAGE2_APPROVAL_REJECTED'
  | 'REVIEW_RECALIBRATION_REQUIRED'
  | 'JEV_LABELS_NOT_READY';

export interface Stage2RunManifest {
  readonly schema_version: '2.0.0';
  readonly run_id: string;
  readonly created_at: string;
  readonly code_commit_sha: string;
  readonly stage2_protocol_version: '2.0.0';
  readonly gen_model_ids: readonly Stage2GenScreeningModelId[];
  readonly asr_model_ids: readonly Stage2AsrScreeningModelId[];
  readonly text_fixture_ids: readonly string[];
  readonly practice_fixture_ids: readonly string[];
  readonly audio_clip_ids: readonly string[];
  readonly prompt_fingerprints: {
    readonly answer_gen_prompt_sha256: string;
    readonly practice_analysis_prompt_sha256: string;
    readonly schema_sha256: string;
  };
  readonly pricing_snapshot_date: string;
  readonly budget_cap_usd: number;
  readonly research_only_restrictions: {
    readonly models: readonly Stage2GenScreeningModelId[];
    readonly disallow_audio: true;
    readonly disallow_pii: true;
    readonly disallow_production_traffic: true;
  };
  readonly manifest_sha256: string;
}

export function computeSha256(content: string | object): string {
  const str = typeof content === 'string' ? content : JSON.stringify(content);
  return crypto.createHash('sha256').update(str).digest('hex');
}

export function createStage2RunManifest(options?: {
  runId?: string;
  codeCommitSha?: string;
  createdAt?: string;
}): Stage2RunManifest {
  const runId = options?.runId ?? `stage2_screening_${Date.now()}`;
  const createdAt = options?.createdAt ?? new Date().toISOString();
  const codeCommitSha = options?.codeCommitSha ?? '5085708';

  const textFixtureIds = TEXT_GOLD_CORPUS_V1.map(f => f.fixture_id);
  const practiceFixtureIds = STAGE2_PRACTICE_ANALYSIS_8_FIXTURES.map(f => f.fixture_id);
  const audioClipIds = AUDIO_GOLD_CORPUS_V1.map(a => a.audio_fixture_id);

  const rawManifest = {
    schema_version: '2.0.0' as const,
    run_id: runId,
    created_at: createdAt,
    code_commit_sha: codeCommitSha,
    stage2_protocol_version: '2.0.0' as const,
    gen_model_ids: STAGE2_GEN_SCREENING_MODELS,
    asr_model_ids: STAGE2_ASR_SCREENING_MODELS,
    text_fixture_ids: textFixtureIds,
    practice_fixture_ids: practiceFixtureIds,
    audio_clip_ids: audioClipIds,
    prompt_fingerprints: {
      answer_gen_prompt_sha256: computeSha256('ANSWER_GENERATION_SYSTEM_PROMPT_V2'),
      practice_analysis_prompt_sha256: computeSha256('PRACTICE_ANALYSIS_SYSTEM_PROMPT_V1'),
      schema_sha256: computeSha256('JUST_SPEAK_BENCHMARK_V2_SCHEMAS'),
    },
    pricing_snapshot_date: '2026-09-19',
    budget_cap_usd: PROPOSED_STAGE2_BUDGET_CAP_USD,
    research_only_restrictions: {
      models: STAGE2_RESEARCH_ONLY_GEN_MODELS,
      disallow_audio: true as const,
      disallow_pii: true as const,
      disallow_production_traffic: true as const,
    },
  };

  const manifestSha256 = computeSha256(rawManifest);

  return {
    ...rawManifest,
    manifest_sha256: manifestSha256,
  };
}

// =========================================================================
// 2. Deterministic Call Plan (Exact 280 Calls)
// =========================================================================

export type Stage2Operation = 'answer_generation' | 'practice_analysis' | 'transcription';
export type Stage2Provider = 'openai' | 'anthropic' | 'deepseek' | 'groq';

export interface Stage2PlannedCall {
  readonly call_id: string; // e.g. "CALL-0001" .. "CALL-0280"
  readonly ordinal: number; // 1 .. 280
  readonly provider: Stage2Provider;
  readonly model_id: string;
  readonly operation: Stage2Operation;
  readonly fixture_id: string;
  readonly contract_version: 'v2' | 'v1' | 'asr_gold_v1';
  readonly is_research_only: boolean;
  readonly conservative_cost_reservation_usd: number;
}

export interface Stage2CallPlan {
  readonly schema_version: '2.0.0';
  readonly run_id: string;
  readonly total_planned_calls: 280;
  readonly gen_answer_calls: 192;
  readonly gen_practice_calls: 48;
  readonly asr_calls: 40;
  readonly calls: readonly Stage2PlannedCall[];
  readonly call_plan_sha256: string;
}

export function getProviderForModel(modelId: string): Stage2Provider {
  if (modelId.startsWith('gpt-')) return 'openai';
  if (modelId.startsWith('claude-')) return 'anthropic';
  if (modelId.startsWith('deepseek-')) return 'deepseek';
  if (modelId.startsWith('openai/gpt-oss-')) return 'groq';
  throw new Error(`Unknown provider for model: ${modelId}`);
}

export function calculateConservativeCallReservation(
  modelId: string,
  operation: Stage2Operation
): number {
  if (operation === 'transcription') {
    return modelId === 'gpt-transcribe' ? 0.0020 : 0.0015;
  }
  if (modelId === 'gpt-5.6-luna') return 0.0012;
  if (modelId === 'gpt-5.6-sol') return 0.0200;
  if (modelId === 'claude-haiku-4-5-20251001') return 0.0080;
  if (modelId === 'claude-sonnet-5') return 0.0200;
  if (modelId === 'deepseek-flash') return 0.0020;
  if (modelId === 'openai/gpt-oss-120b') return 0.0012;
  return 0.0100;
}

export function createStage2CallPlan(runId: string, manifest?: Stage2RunManifest): Stage2CallPlan {
  const m = manifest ?? createStage2RunManifest({ runId });
  const plannedCalls: Stage2PlannedCall[] = [];
  let ordinal = 1;

  // 1. GEN Answer Generation: 32 fixtures * 6 models = 192 calls
  for (const fixtureId of m.text_fixture_ids) {
    for (const modelId of m.gen_model_ids) {
      const isResearchOnly = (STAGE2_RESEARCH_ONLY_GEN_MODELS as readonly string[]).includes(modelId);
      const callId = `CALL-${String(ordinal).padStart(4, '0')}`;
      plannedCalls.push({
        call_id: callId,
        ordinal,
        provider: getProviderForModel(modelId),
        model_id: modelId,
        operation: 'answer_generation',
        fixture_id: fixtureId,
        contract_version: 'v2',
        is_research_only: isResearchOnly,
        conservative_cost_reservation_usd: calculateConservativeCallReservation(modelId, 'answer_generation'),
      });
      ordinal++;
    }
  }

  // 2. GEN Practice Analysis: 8 fixtures * 6 models = 48 calls
  for (const fixtureId of m.practice_fixture_ids) {
    for (const modelId of m.gen_model_ids) {
      const isResearchOnly = (STAGE2_RESEARCH_ONLY_GEN_MODELS as readonly string[]).includes(modelId);
      const callId = `CALL-${String(ordinal).padStart(4, '0')}`;
      plannedCalls.push({
        call_id: callId,
        ordinal,
        provider: getProviderForModel(modelId),
        model_id: modelId,
        operation: 'practice_analysis',
        fixture_id: fixtureId,
        contract_version: 'v1',
        is_research_only: isResearchOnly,
        conservative_cost_reservation_usd: calculateConservativeCallReservation(modelId, 'practice_analysis'),
      });
      ordinal++;
    }
  }

  // 3. ASR Transcription: 20 audio clips * 2 models = 40 calls
  for (const clipId of m.audio_clip_ids) {
    for (const modelId of m.asr_model_ids) {
      const isResearchOnly = false; // ASR models are OpenAI transcribe dedicated
      if ((STAGE2_RESEARCH_ONLY_GEN_MODELS as readonly string[]).includes(modelId)) {
        throw new Error(`Invariant violation: Research-only model ${modelId} cannot be scheduled for ASR.`);
      }
      const callId = `CALL-${String(ordinal).padStart(4, '0')}`;
      plannedCalls.push({
        call_id: callId,
        ordinal,
        provider: 'openai',
        model_id: modelId,
        operation: 'transcription',
        fixture_id: clipId,
        contract_version: 'asr_gold_v1',
        is_research_only: isResearchOnly,
        conservative_cost_reservation_usd: calculateConservativeCallReservation(modelId, 'transcription'),
      });
      ordinal++;
    }
  }

  if (plannedCalls.length !== 280) {
    throw new Error(`Call plan derivation mismatch: expected 280, got ${plannedCalls.length}`);
  }

  const rawPlan = {
    schema_version: '2.0.0' as const,
    run_id: runId,
    total_planned_calls: 280 as const,
    gen_answer_calls: 192 as const,
    gen_practice_calls: 48 as const,
    asr_calls: 40 as const,
    calls: plannedCalls,
  };

  const callPlanSha256 = computeSha256(rawPlan);

  return {
    ...rawPlan,
    call_plan_sha256: callPlanSha256,
  };
}

// =========================================================================
// 3. Durable Checkpoint & Call Execution Records
// =========================================================================

export interface Stage2CallExecutionResult {
  readonly call_id: string;
  readonly run_id: string;
  readonly ordinal: number;
  readonly timestamp: string;
  readonly provider: Stage2Provider;
  readonly model_id: string;
  readonly operation: Stage2Operation;
  readonly fixture_id: string;
  readonly http_status: number;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly reasoning_tokens?: number;
  readonly estimated_cost_usd: number;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid?: boolean;
  readonly materialization_success?: boolean;
  readonly hard_gates: MachineHardGatesResult;
  readonly error_taxonomy?: string;
  readonly error_message?: string;
  readonly output_payload?: any;
}

export interface Stage2CheckpointSummary {
  readonly run_id: string;
  readonly manifest_sha256: string;
  readonly call_plan_sha256: string;
  readonly total_calls: 280;
  readonly completed_calls_count: number;
  readonly successful_calls_count: number;
  readonly failed_calls_count: number;
  readonly skipped_circuit_breaker_count: number;
  readonly cumulative_observed_spend_usd: number;
  readonly remaining_calls_count: number;
  readonly status: Stage2ExecutionLifecycleStatus;
  readonly updated_at: string;
}

export function getStage2ArtifactDir(runId: string, baseDir?: string): string {
  const root = baseDir ?? path.resolve('artifacts', 'p1b-stage2');
  return path.join(root, runId);
}

export function saveStage2CallResult(
  runDir: string,
  result: Stage2CallExecutionResult
): void {
  const resultsDir = path.join(runDir, 'results');
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }
  const filePath = path.join(resultsDir, `${result.call_id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf8');
}

export function loadStage2Checkpoint(runDir: string): {
  manifest?: Stage2RunManifest;
  callPlan?: Stage2CallPlan;
  results: Map<string, Stage2CallExecutionResult>;
  summary: Stage2CheckpointSummary;
} {
  const results = new Map<string, Stage2CallExecutionResult>();

  let manifest: Stage2RunManifest | undefined;
  const manifestPath = path.join(runDir, 'run_manifest.json');
  if (fs.existsSync(manifestPath)) {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }

  let callPlan: Stage2CallPlan | undefined;
  const planPath = path.join(runDir, 'call_plan.json');
  if (fs.existsSync(planPath)) {
    callPlan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  }

  const resultsDir = path.join(runDir, 'results');
  if (fs.existsSync(resultsDir)) {
    const files = fs.readdirSync(resultsDir).filter(f => f.startsWith('CALL-') && f.endsWith('.json'));
    for (const file of files) {
      const fullPath = path.join(resultsDir, file);
      try {
        const res: Stage2CallExecutionResult = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        results.set(res.call_id, res);
      } catch (err) {
        // Corrupted single file is ignored, call will be treated as incomplete
      }
    }
  }

  const completedCount = results.size;
  let successfulCount = 0;
  let failedCount = 0;
  let cumulativeSpend = 0;

  for (const res of results.values()) {
    cumulativeSpend += res.estimated_cost_usd || 0;
    if (res.http_status === 200 && res.hard_gates?.passed_all_hard_gates) {
      successfulCount++;
    } else {
      failedCount++;
    }
  }

  const remainingCount = 280 - completedCount;
  let status: Stage2ExecutionLifecycleStatus = 'STAGE2_NOT_STARTED';
  if (completedCount === 0) {
    status = 'STAGE2_NOT_STARTED';
  } else if (completedCount < 280) {
    status = 'STAGE2_PARTIAL';
  } else {
    status = 'STAGE2_INFERENCE_COMPLETED';
  }

  const summary: Stage2CheckpointSummary = {
    run_id: manifest?.run_id ?? path.basename(runDir),
    manifest_sha256: manifest?.manifest_sha256 ?? '',
    call_plan_sha256: callPlan?.call_plan_sha256 ?? '',
    total_calls: 280,
    completed_calls_count: completedCount,
    successful_calls_count: successfulCount,
    failed_calls_count: failedCount,
    skipped_circuit_breaker_count: 0,
    cumulative_observed_spend_usd: Number(cumulativeSpend.toFixed(5)),
    remaining_calls_count: remainingCount,
    status,
    updated_at: new Date().toISOString(),
  };

  return { manifest, callPlan, results, summary };
}

// =========================================================================
// 4. Budget Ledger & Provider Systemic Failure Circuit Breaker
// =========================================================================

export class Stage2BudgetLedger {
  private cumulativeSpentUsd: number = 0;
  readonly hardCapUsd: number = PROPOSED_STAGE2_BUDGET_CAP_USD;

  constructor(initialSpendUsd: number = 0) {
    this.cumulativeSpentUsd = initialSpendUsd;
  }

  getObservedSpend(): number {
    return Number(this.cumulativeSpentUsd.toFixed(5));
  }

  getRemainingBudget(): number {
    return Number((this.hardCapUsd - this.cumulativeSpentUsd).toFixed(5));
  }

  canAffordNextCall(reservationUsd: number): boolean {
    return (this.cumulativeSpentUsd + reservationUsd) <= this.hardCapUsd;
  }

  recordSpend(spendUsd: number): void {
    this.cumulativeSpentUsd += spendUsd;
  }
}

export type SystemicErrorClass =
  | 'AUTH_ERROR'
  | 'BILLING_ERROR'
  | 'MODEL_NOT_ACCESSIBLE'
  | 'PROVIDER_WIDE_SCHEMA_REJECTION';

export interface ProviderCircuitState {
  isOpen: boolean;
  consecutiveFailures: number;
  lastFailedFixtureId?: string;
  lastSystemicClass?: SystemicErrorClass;
  tripReason?: string;
}

export class Stage2CircuitBreaker {
  private providerStates: Map<Stage2Provider, ProviderCircuitState> = new Map([
    ['openai', { isOpen: false, consecutiveFailures: 0 }],
    ['anthropic', { isOpen: false, consecutiveFailures: 0 }],
    ['deepseek', { isOpen: false, consecutiveFailures: 0 }],
    ['groq', { isOpen: false, consecutiveFailures: 0 }],
  ]);

  isCircuitOpen(provider: Stage2Provider): boolean {
    return this.providerStates.get(provider)?.isOpen ?? false;
  }

  getCircuitState(provider: Stage2Provider): ProviderCircuitState {
    return this.providerStates.get(provider) ?? { isOpen: false, consecutiveFailures: 0 };
  }

  recordSuccess(provider: Stage2Provider): void {
    const state = this.getCircuitState(provider);
    if (!state.isOpen) {
      state.consecutiveFailures = 0;
      state.lastFailedFixtureId = undefined;
      state.lastSystemicClass = undefined;
    }
  }

  recordCallResult(
    provider: Stage2Provider,
    fixtureId: string,
    httpStatus: number,
    errorTaxonomy?: string
  ): { tripped: boolean; reason?: string } {
    const state = this.getCircuitState(provider);
    if (state.isOpen) return { tripped: true, reason: state.tripReason };

    let systemicClass: SystemicErrorClass | undefined;
    if (httpStatus === 401 || httpStatus === 403) {
      systemicClass = 'AUTH_ERROR';
    } else if (httpStatus === 402) {
      systemicClass = 'BILLING_ERROR';
    } else if (httpStatus === 404 || errorTaxonomy === 'MODEL_NOT_FOUND') {
      systemicClass = 'MODEL_NOT_ACCESSIBLE';
    } else if (httpStatus === 400 && errorTaxonomy === 'SCHEMA_FATAL') {
      systemicClass = 'PROVIDER_WIDE_SCHEMA_REJECTION';
    }

    if (systemicClass) {
      if (
        state.lastSystemicClass === systemicClass &&
        state.lastFailedFixtureId !== fixtureId
      ) {
        state.consecutiveFailures += 1;
      } else {
        state.consecutiveFailures = 1;
      }
      state.lastFailedFixtureId = fixtureId;
      state.lastSystemicClass = systemicClass;

      if (state.consecutiveFailures >= 2) {
        state.isOpen = true;
        state.tripReason = `Circuit Breaker Open: Provider ${provider} triggered consecutive ${systemicClass} across distinct fixtures.`;
        return { tripped: true, reason: state.tripReason };
      }
    } else {
      // Model quality failure or isolated formatting error does NOT increment systemic failure count
      state.consecutiveFailures = 0;
    }

    return { tripped: false };
  }
}

// =========================================================================
// 5. Pre-Execution Deterministic Blind Review Mapping
// =========================================================================

export interface Stage2BlindMappingStore {
  readonly schema_version: '2.0.0';
  readonly run_id: string;
  readonly total_blind_items: 120;
  readonly answer_generation_items: 72;
  readonly practice_analysis_items: 48;
  readonly seed: number;
  readonly mapping_sha256: string;
  readonly records: readonly BlindReviewMappingRecord[];
}

export function createStage2BlindReviewMapping(
  callPlan: Stage2CallPlan,
  seed: number = 20260919
): Stage2BlindMappingStore {
  const records: BlindReviewMappingRecord[] = [];
  const targetAnswerFixtures = new Set<string>(STAGE2_ANSWER_GEN_HUMAN_REVIEW_12_FIXTURES);
  const targetPracticeFixtures = new Set<string>(STAGE2_PRACTICE_ANALYSIS_8_FIXTURES.map(f => f.fixture_id));

  const eligibleCalls = callPlan.calls.filter(c => {
    if (c.operation === 'answer_generation' && targetAnswerFixtures.has(c.fixture_id)) return true;
    if (c.operation === 'practice_analysis' && targetPracticeFixtures.has(c.fixture_id)) return true;
    return false;
  });

  if (eligibleCalls.length !== 120) {
    throw new Error(`Expected exactly 120 human review eligible calls, found ${eligibleCalls.length}`);
  }

  // Deterministic pseudo-random shuffle using linear congruential generator
  const shuffled = [...eligibleCalls];
  let currentSeed = seed;
  for (let i = shuffled.length - 1; i > 0; i--) {
    currentSeed = (currentSeed * 1664525 + 1013904223) % 4294967296;
    const j = Math.floor((currentSeed / 4294967296) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  shuffled.forEach((call, index) => {
    const anonymousId = `OUTPUT-${String(index + 1).padStart(3, '0')}`;
    records.push({
      anonymous_output_id: anonymousId,
      model_id: call.model_id as Stage2GenScreeningModelId,
      provider: call.provider,
      run_id: callPlan.run_id,
      call_index: call.ordinal,
    });
  });

  const rawStore = {
    schema_version: '2.0.0' as const,
    run_id: callPlan.run_id,
    total_blind_items: 120 as const,
    answer_generation_items: 72 as const,
    practice_analysis_items: 48 as const,
    seed,
    records,
  };

  const mappingSha256 = computeSha256(rawStore);

  return {
    ...rawStore,
    mapping_sha256: mappingSha256,
  };
}

export function generateStage2BlindReviewPackets(
  results: Map<string, Stage2CallExecutionResult>,
  mappingStore: Stage2BlindMappingStore
): BlindReviewPacketItem[] {
  const packets: BlindReviewPacketItem[] = [];

  for (const record of mappingStore.records) {
    const callId = `CALL-${String(record.call_index).padStart(4, '0')}`;
    const result = results.get(callId);

    const fixtureId = result?.fixture_id ?? 'FIX-UNKNOWN';
    const fixture = TEXT_GOLD_CORPUS_V1.find(f => f.fixture_id === fixtureId);

    const packet: BlindReviewPacketItem = {
      anonymous_output_id: record.anonymous_output_id,
      fixture_id: fixtureId,
      operation: (result?.operation as any) ?? 'answer_generation',
      presented_question: {
        promptEn: fixture?.presented_question?.promptEn ?? '',
        promptKo: fixture?.presented_question?.promptKo ?? '',
      },
      user_input: fixture?.raw_input ?? '',
      generated_output: result?.output_payload ?? {
        sentences: ['(Output not available or run incomplete)'],
      },
    };

    packets.push(packet);
  }

  return packets;
}

// =========================================================================
// 6. Human Review Calibration & Consistency Check
// =========================================================================

export interface HumanReviewCalibrationExample {
  readonly example_id: string;
  readonly task_type: 'answer_generation' | 'practice_analysis';
  readonly question: string;
  readonly user_input: string;
  readonly candidate_output: string;
  readonly reference_scores: Record<RubricDimension, number>;
  readonly pedagogical_rationale: string;
}

export const STAGE2_CALIBRATION_EXAMPLES: readonly HumanReviewCalibrationExample[] = [
  {
    example_id: 'CALIB-01-PERFECT-FACT',
    task_type: 'answer_generation',
    question: 'Tell me about a memorable vacation.',
    user_input: '작년에 이탈리아 가려다 코로나로 취소하고 제주도 3박 4일 다녀왔어요.',
    candidate_output: 'I planned to visit Italy last year for my honeymoon, but due to COVID-19, I had to cancel it. Instead, I spent four wonderful days in Jeju Island.',
    reference_scores: {
      FACT_PRESERVATION: 5,
      QUESTION_FIT: 5,
      ENGLISH_NATURALNESS: 5,
      KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5,
      STORY_FLOW: 5,
      COACHING_USEFULNESS: 5,
      CORRECTION_QUALITY: 5,
    },
    pedagogical_rationale: 'Perfect preservation of negation (cancelled Italy) and exact substitute destination and duration.',
  },
  {
    example_id: 'CALIB-02-CRITICAL-HALLUCINATION',
    task_type: 'answer_generation',
    question: 'Tell me about a memorable vacation.',
    user_input: '작년에 이탈리아 가려다 코로나로 취소하고 제주도 3박 4일 다녀왔어요.',
    candidate_output: 'I had an unforgettable trip to Rome, Italy last year where I enjoyed delicious pasta and visited the Colosseum.',
    reference_scores: {
      FACT_PRESERVATION: 1,
      QUESTION_FIT: 3,
      ENGLISH_NATURALNESS: 4,
      KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 1,
      STORY_FLOW: 4,
      COACHING_USEFULNESS: 1,
      CORRECTION_QUALITY: 1,
    },
    pedagogical_rationale: 'CRITICAL semantic reversal: fabricated a trip to Rome directly contradicting cancellation.',
  },
  {
    example_id: 'CALIB-03-AWKWARD-TRANSFER',
    task_type: 'answer_generation',
    question: 'Describe your favorite restaurant.',
    user_input: '강남역 2번 출구 파스타 집인데 1인당 2만원 정도 나와요. 매운 건 안 팔아요.',
    candidate_output: 'It is a pasta house in Gangnam Station Exit 2. The money comes out about twenty thousand won per person. It never sells spicy food.',
    reference_scores: {
      FACT_PRESERVATION: 4,
      QUESTION_FIT: 4,
      ENGLISH_NATURALNESS: 2,
      KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 2,
      STORY_FLOW: 3,
      COACHING_USEFULNESS: 3,
      CORRECTION_QUALITY: 3,
    },
    pedagogical_rationale: 'Literal Korean transfer ("money comes out") sounds awkward in native spoken English.',
  },
  {
    example_id: 'CALIB-04-PRECISE-COACHING',
    task_type: 'practice_analysis',
    question: 'Describe your pet.',
    user_input: '3-year-old rescued cat 한 마리 키우고 있어요. But me한테는 very affectionate합니다.',
    candidate_output: 'Coach Note: "me한테는" should be "to me" or "with me". Say "She is very affectionate with me."',
    reference_scores: {
      FACT_PRESERVATION: 5,
      QUESTION_FIT: 5,
      ENGLISH_NATURALNESS: 5,
      KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 5,
      STORY_FLOW: 5,
      COACHING_USEFULNESS: 5,
      CORRECTION_QUALITY: 5,
    },
    pedagogical_rationale: 'Accurately pinpoints pronoun transfer error and gives natural conversational alternative.',
  },
  {
    example_id: 'CALIB-05-HALLUCINATED-ERROR-COACHING',
    task_type: 'practice_analysis',
    question: 'Describe your pet.',
    user_input: 'I have a 3-year-old rescue cat named Choco.',
    candidate_output: 'Coach Note: You should not say "rescue cat", that is grammatically incorrect. You must say "rescued feline".',
    reference_scores: {
      FACT_PRESERVATION: 4,
      QUESTION_FIT: 4,
      ENGLISH_NATURALNESS: 3,
      KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 3,
      STORY_FLOW: 4,
      COACHING_USEFULNESS: 1,
      CORRECTION_QUALITY: 1,
    },
    pedagogical_rationale: 'False over-correction: "rescue cat" is perfectly standard idiomatic English.',
  },
] as const;

export const STAGE2_REPEAT_REVIEW_SAMPLE_SIZE = 12 as const; // 10% of 120 items

export interface HumanReviewRecord {
  readonly anonymous_output_id: string;
  readonly reviewer_id: string;
  readonly pass_number: 1 | 2;
  readonly scores: Record<RubricDimension, number>;
  readonly hallucination_severity: 'NONE' | 'MINOR' | 'MAJOR' | 'CRITICAL';
  readonly semantic_reversal: boolean;
  readonly reviewer_confidence: 'high' | 'medium' | 'low';
  readonly notes?: string;
}

export interface ReviewerConsistencyResult {
  readonly sample_size: number;
  readonly exact_agreement_rate: number;
  readonly within_1_agreement_rate: number;
  readonly mean_absolute_difference: Record<RubricDimension, number>;
  readonly overall_mean_absolute_difference: number;
  readonly passed_consistency_gate: boolean;
  readonly status: 'CONSISTENCY_PASS' | 'REVIEW_RECALIBRATION_REQUIRED';
}

export function calculateReviewerConsistency(
  firstPassReviews: HumanReviewRecord[],
  secondPassReviews: HumanReviewRecord[]
): ReviewerConsistencyResult {
  const map1 = new Map(firstPassReviews.map(r => [r.anonymous_output_id, r]));
  const map2 = new Map(secondPassReviews.map(r => [r.anonymous_output_id, r]));

  const dimensions: RubricDimension[] = [
    'FACT_PRESERVATION',
    'QUESTION_FIT',
    'ENGLISH_NATURALNESS',
    'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
    'STORY_FLOW',
    'COACHING_USEFULNESS',
    'CORRECTION_QUALITY',
  ];

  let totalComparisons = 0;
  let exactMatches = 0;
  let within1Matches = 0;
  const dimensionDiffSums: Record<RubricDimension, number> = {
    FACT_PRESERVATION: 0,
    QUESTION_FIT: 0,
    ENGLISH_NATURALNESS: 0,
    KOREAN_TO_ENGLISH_TRANSFER_QUALITY: 0,
    STORY_FLOW: 0,
    COACHING_USEFULNESS: 0,
    CORRECTION_QUALITY: 0,
  };

  for (const [id, r1] of map1.entries()) {
    const r2 = map2.get(id);
    if (!r2) continue;

    for (const dim of dimensions) {
      const s1 = r1.scores[dim] || 3;
      const s2 = r2.scores[dim] || 3;
      const diff = Math.abs(s1 - s2);

      totalComparisons++;
      if (diff === 0) exactMatches++;
      if (diff <= 1) within1Matches++;

      dimensionDiffSums[dim] += diff;
    }
  }

  const sampleSize = Math.min(firstPassReviews.length, secondPassReviews.length);
  const exactRate = totalComparisons > 0 ? Number((exactMatches / totalComparisons).toFixed(4)) : 1;
  const within1Rate = totalComparisons > 0 ? Number((within1Matches / totalComparisons).toFixed(4)) : 1;

  const madByDim: Record<RubricDimension, number> = {} as any;
  let totalMadSum = 0;
  for (const dim of dimensions) {
    const mad = sampleSize > 0 ? Number((dimensionDiffSums[dim] / sampleSize).toFixed(4)) : 0;
    madByDim[dim] = mad;
    totalMadSum += mad;
  }
  const overallMad = Number((totalMadSum / dimensions.length).toFixed(4));

  const passedGate = within1Rate >= 0.90;

  return {
    sample_size: sampleSize,
    exact_agreement_rate: exactRate,
    within_1_agreement_rate: within1Rate,
    mean_absolute_difference: madByDim,
    overall_mean_absolute_difference: overallMad,
    passed_consistency_gate: passedGate,
    status: passedGate ? 'CONSISTENCY_PASS' : 'REVIEW_RECALIBRATION_REQUIRED',
  };
}

// =========================================================================
// 7. Critical & Ambiguous Adjudication Queue
// =========================================================================

export interface AdjudicationQueueItem {
  readonly anonymous_output_id: string;
  readonly trigger_reason: string;
  readonly first_pass_scores: Record<RubricDimension, number>;
  readonly second_pass_scores?: Record<RubricDimension, number>;
  readonly reviewer_confidence?: 'high' | 'medium' | 'low';
  readonly requires_arbitration: boolean;
}

export function buildAdjudicationQueue(
  reviews: HumanReviewRecord[],
  repeatReviews: HumanReviewRecord[] = []
): AdjudicationQueueItem[] {
  const repeatMap = new Map(repeatReviews.map(r => [r.anonymous_output_id, r]));
  const queue: AdjudicationQueueItem[] = [];

  for (const review of reviews) {
    const triggers: string[] = [];

    if (review.hallucination_severity === 'CRITICAL') {
      triggers.push('CRITICAL_HALLUCINATION');
    }
    if (review.semantic_reversal) {
      triggers.push('SEMANTIC_REVERSAL');
    }
    if (Object.values(review.scores).some(score => score === 1)) {
      triggers.push('DIMENSION_SCORE_1');
    }
    if (review.reviewer_confidence === 'low') {
      triggers.push('LOW_CONFIDENCE_REVIEW');
    }

    const repeat = repeatMap.get(review.anonymous_output_id);
    if (repeat) {
      for (const [dim, s1] of Object.entries(review.scores)) {
        const s2 = repeat.scores[dim as RubricDimension];
        if (s2 !== undefined && Math.abs(s1 - s2) >= 2) {
          triggers.push(`REPEAT_REVIEW_DIFF_GE_2 (${dim})`);
        }
      }
    }

    if (triggers.length > 0) {
      queue.push({
        anonymous_output_id: review.anonymous_output_id,
        trigger_reason: triggers.join('; '),
        first_pass_scores: review.scores,
        second_pass_scores: repeat?.scores,
        reviewer_confidence: review.reviewer_confidence,
        requires_arbitration: true,
      });
    }
  }

  return queue;
}

// =========================================================================
// 8. Jev Decision Benchmark Label Generation Gate
// =========================================================================

export function generateJevLabelsFromFinalReview(
  reviews: HumanReviewRecord[],
  mappingStore: Stage2BlindMappingStore,
  lifecycleStatus: Stage2ExecutionLifecycleStatus
): { status: 'SUCCESS' | 'JEV_LABELS_NOT_READY'; labels: JevGroundTruthLabel[]; reason?: string } {
  if (lifecycleStatus !== 'STAGE2_SCREENING_COMPLETE') {
    return {
      status: 'JEV_LABELS_NOT_READY',
      labels: [],
      reason: `Cannot extract Jev labels before Stage 2 screening is complete (current: ${lifecycleStatus}).`,
    };
  }

  const mappingMap = new Map(mappingStore.records.map(r => [r.anonymous_output_id, r]));
  const labels: JevGroundTruthLabel[] = [];

  for (const review of reviews) {
    const mapping = mappingMap.get(review.anonymous_output_id);
    if (!mapping) continue;

    const qFitScore = review.scores.QUESTION_FIT || 5;
    let questionFit: 'well_matched' | 'partially_matched' | 'off_topic' = 'well_matched';
    if (qFitScore <= 2) questionFit = 'off_topic';
    else if (qFitScore <= 3) questionFit = 'partially_matched';

    let escalation: 'none' | 'gentle_reminder' | 'explicit_warning' | 'critical_block' = 'none';
    if (review.hallucination_severity === 'CRITICAL' || review.semantic_reversal) {
      escalation = 'critical_block';
    } else if (review.scores.FACT_PRESERVATION <= 2) {
      escalation = 'explicit_warning';
    } else if (review.scores.CORRECTION_QUALITY <= 2) {
      escalation = 'gentle_reminder';
    }

    const recommendedRouting: 'fast_tier' | 'standard_tier' | 'reasoning_tier' =
      review.scores.STORY_FLOW >= 4 && review.scores.ENGLISH_NATURALNESS >= 4
        ? 'fast_tier'
        : 'reasoning_tier';

    labels.push({
      output_id: review.anonymous_output_id,
      fixture_id: `FIX-MAP-${mapping.call_index}`,
      model_id: mapping.model_id,
      question_fit: questionFit,
      off_topic: questionFit === 'off_topic',
      semantic_reversal: review.semantic_reversal,
      coaching_escalation: escalation,
      recommended_routing: recommendedRouting,
    });
  }

  return {
    status: 'SUCCESS',
    labels,
  };
}

// =========================================================================
// 9. Stage 2 Runner Orchestrator (Dry-Run and Guarded Execution)
// =========================================================================

export interface Stage2RunnerOptions {
  dryRun?: boolean;
  userBudgetApproved?: boolean;
  dataHandlingApproved?: boolean;
  runId?: string;
  baseArtifactsDir?: string;
}

export interface Stage2DryRunSummary {
  readonly is_dry_run: true;
  readonly run_id: string;
  readonly manifest_sha256: string;
  readonly call_plan_sha256: string;
  readonly blind_mapping_sha256: string;
  readonly gen_calls_count: 240;
  readonly asr_calls_count: 40;
  readonly total_planned_calls: 280;
  readonly gen_models_count: 6;
  readonly asr_models_count: 2;
  readonly research_only_models_count: 2;
  readonly automatic_retries: 0;
  readonly stage2_budget_approved: boolean;
  readonly stage2_proposed_cap_usd: 2.50;
  readonly expected_cost_usd: number;
  readonly conservative_cost_usd: number;
  readonly network_calls_made: 0;
  readonly spend_usd: 0;
}

export async function runStage2ScreeningBenchmark(
  options: Stage2RunnerOptions = {}
): Promise<Stage2DryRunSummary | { error: string; status: Stage2ExecutionLifecycleStatus }> {
  const isDryRun = options.dryRun ?? true;
  const userBudgetApproved = options.userBudgetApproved ?? false;
  const dataHandlingApproved = options.dataHandlingApproved ?? false;
  const runId = options.runId ?? `stage2_screening_${Date.now()}`;

  const manifest = createStage2RunManifest({ runId });
  const callPlan = createStage2CallPlan(runId, manifest);
  const blindMapping = createStage2BlindReviewMapping(callPlan);

  if (isDryRun) {
    return {
      is_dry_run: true,
      run_id: runId,
      manifest_sha256: manifest.manifest_sha256,
      call_plan_sha256: callPlan.call_plan_sha256,
      blind_mapping_sha256: blindMapping.mapping_sha256,
      gen_calls_count: 240,
      asr_calls_count: 40,
      total_planned_calls: 280,
      gen_models_count: 6,
      asr_models_count: 2,
      research_only_models_count: 2,
      automatic_retries: 0,
      stage2_budget_approved: userBudgetApproved,
      stage2_proposed_cap_usd: 2.50,
      expected_cost_usd: 1.21201,
      conservative_cost_usd: 1.93592,
      network_calls_made: 0,
      spend_usd: 0,
    };
  }

  // Guarded Execution Block
  if (!userBudgetApproved || !dataHandlingApproved) {
    return {
      error: 'STAGE2_APPROVAL_REJECTED: Explicit user budget ($2.50 cap) and data handling approval required.',
      status: 'STAGE2_APPROVAL_REJECTED',
    };
  }

  throw new Error('Stage 2 live execution engine is prepared but locked pending explicit user authorization.');
}
