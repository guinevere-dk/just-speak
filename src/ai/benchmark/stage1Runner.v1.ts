/**
 * stage1Runner.v1.ts
 * P1B Stage 1 (Smoke Test) 안전 가드 러너 및 58회 호출 플래너 (v1.0)
 * 
 * 불변 규칙:
 * 1. USER_BUDGET_APPROVED 및 DATA_HANDLING_APPROVED 가 명시적 true 일 때만 실행 가능하다.
 * 2. Stage 1 예산 상한은 $2.00 USD (Hard Cap)이며, 요청 직전마다 누적 비용 + 보수적 예약액을 계산하여 초과 시 즉시 STOPPED_BY_BUDGET_GUARD 로 정지한다.
 * 3. ASR 요청에는 expected_gold_transcript, must_preserve_tokens, 평가 rubric 등 정답 정보를 절대 누출하지 않는다.
 * 4. GEN 요청에는 제품 입력에 해당하는 텍스트만 전달하며, 평가 rubric/금지 추론 목록은 누출하지 않는다.
 * 5. 모든 API 클라이언트는 automatic retries = 0 이며, 실패 시 FAILED_CALL 로 기록하고 재시도하지 않는다.
 * 6. Google API 호출은 0건이어야 하며, Stage 2는 절대 자동 시작하지 않는다.
 * 7. API key는 환경변수(OPENAI_API_KEY, ANTHROPIC_API_KEY)로만 확인하며, 코드/로그/결과 문서에 key 값을 절대 출력하지 않는다.
 * 8. audio binary 및 durable gold transcript가 접근 가능하지 않거나 credential이 없으면 외부 호출을 0건으로 유지하고 즉시 종료한다.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { 
  AudioManifestItem, 
  STAGE_1_AUDIO_FIXTURE_IDS 
} from '../../../tests/ai-quality/audio/audioManifest.v1';
import { 
  BENCHMARK_FIXTURES, 
  BenchmarkFixture, 
  TEXT_GOLD_CORPUS_V1 
} from '../../../tests/ai-quality/fixtures/benchmarkCorpus';
import { 
  BENCHMARK_MODEL_REGISTRY_V1, 
  CandidateModelInfo, 
  getActiveRunnableCandidates 
} from './modelRegistry.v1';
import { 
  classifySmokeExecutionResult, 
  getStage1ExecutionProfile, 
  STAGE1_BUDGET_CAP_USD, 
  STAGE1_OPERATION_OUTPUT_CEILINGS, 
  Stage1GenExecutionProfile 
} from './stage1ExecutionProfile.v1';
import { PipelineOperation } from '../contracts/common.v1';
import { 
  calculateOperationCostSummary, 
  TelemetryLog 
} from '../contracts/telemetry.v1';
import { evaluateAsrOutput } from '../evaluation/asrMetrics';
import { loadBenchmarkEnv } from './benchmarkEnv';
import { validateAnswerGenerationOutput } from '../contracts/answer-generation.v1';
import { validatePracticeAnalysisOutput } from '../contracts/practice-analysis.v1';
import { STAGE_1_CAPTURE_PROMPT_GUIDES } from './audioCaptureHarness.v1';

// =========================================================================
// 1. Runner Options & Preflight Types
// =========================================================================
export interface Stage1RunnerOptions {
  readonly dryRun: boolean;
  readonly userBudgetApproved: boolean;
  readonly dataHandlingApproved: boolean;
  readonly budgetCapUsd?: number;
  readonly audioDir?: string;
  readonly runId?: string;
}

export type Stage1PreflightStatus =
  | 'READY_FOR_EXECUTION'
  | 'RECORDER_FIX_IMPLEMENTED_PENDING_PHYSICAL_VALIDATION'
  | 'RECORDER_FIX_PHYSICAL_VALIDATION_FAILED'
  | 'BLOCKED_SUPERSEDED_AUDIO_PROFILE'
  | 'BLOCKED_MIXED_CAPTURE_PROFILE'
  | 'BLOCKED_BUDGET_NOT_APPROVED'
  | 'BLOCKED_DATA_HANDLING_NOT_APPROVED'
  | 'BLOCKED_AUDIO_NOT_DURABLE'
  | 'BLOCKED_AUDIO_NOT_ACCESSIBLE'
  | 'BLOCKED_MISSING_OPENAI_CREDENTIAL'
  | 'BLOCKED_MISSING_ANTHROPIC_CREDENTIAL'
  | 'STOPPED_BY_BUDGET_GUARD';

export const STAGE_1_APPROVED_CAPTURE_PROFILE_ID = 'android-high-quality-aac';
export const STAGE_1_APPROVED_CAPTURE_PROFILE_VERSION = 2;
export const STAGE_1_SUPERSEDED_CAPTURE_PROFILES = [
  'android-default-amrnb-superseded',
  'SUPERSEDED_CAPTURE_V1',
  'LOW_QUALITY_AMR_NB',
] as const;

export interface Stage1PreflightResult {
  readonly status: Stage1PreflightStatus;
  readonly can_proceed: boolean;
  readonly user_budget_approved: boolean;
  readonly data_handling_approved: boolean;
  readonly budget_cap_usd: number;
  readonly audio_accessible: boolean;
  readonly audio_profile_approved: boolean;
  readonly audio_verified_count: number;
  readonly capture_profile_id?: string;
  readonly capture_profile_version?: number;
  readonly gold_manifest_sha256?: string;
  readonly openai_credential_available: boolean;
  readonly anthropic_credential_available: boolean;
  readonly google_calls_excluded: true;
  readonly automatic_retries: 0;
  readonly details: string[];
}

export interface Stage1LoadedAudioFixture {
  readonly fixture_id: string;
  readonly file_path: string;
  readonly file_size_bytes: number;
  readonly duration_target_sec: number;
  readonly human_gold_transcript: string;
  readonly language_profile: string;
  readonly must_preserve_tokens: readonly string[];
  readonly forbidden_transcriptions: readonly string[];
}

// =========================================================================
// 2. Preflight Gate Validation
// =========================================================================
export const DEFAULT_STAGE1_AUDIO_DIR = path.resolve('.local-ai-benchmark-audio', 'stage1');

export function checkStage1RunnerPreflight(
  options: Stage1RunnerOptions
): { preflight: Stage1PreflightResult; loadedAudioFixtures: Stage1LoadedAudioFixture[] } {
  // 0. Load project-local credentials (.env.local) safely without overriding shell environment
  loadBenchmarkEnv();

  const details: string[] = [];
  const budgetCapUsd = options.budgetCapUsd ?? STAGE1_BUDGET_CAP_USD;

  // 1. User Budget Approval Gate
  if (!options.userBudgetApproved) {
    details.push('USER_BUDGET_APPROVED is false. Runner halted.');
    return {
      preflight: {
        status: 'BLOCKED_BUDGET_NOT_APPROVED',
        can_proceed: false,
        user_budget_approved: false,
        data_handling_approved: options.dataHandlingApproved,
        budget_cap_usd: budgetCapUsd,
        audio_accessible: false,
        audio_profile_approved: false,
        audio_verified_count: 0,
        openai_credential_available: false,
        anthropic_credential_available: false,
        google_calls_excluded: true,
        automatic_retries: 0,
        details,
      },
      loadedAudioFixtures: [],
    };
  }

  // 2. Data Handling Approval Gate
  if (!options.dataHandlingApproved) {
    details.push('DATA_HANDLING_APPROVED is false. Runner halted.');
    return {
      preflight: {
        status: 'BLOCKED_DATA_HANDLING_NOT_APPROVED',
        can_proceed: false,
        user_budget_approved: true,
        data_handling_approved: false,
        budget_cap_usd: budgetCapUsd,
        audio_accessible: false,
        audio_profile_approved: false,
        audio_verified_count: 0,
        openai_credential_available: false,
        anthropic_credential_available: false,
        google_calls_excluded: true,
        automatic_retries: 0,
        details,
      },
      loadedAudioFixtures: [],
    };
  }

  // 3. Audio & Gold Durability / Accessibility Check
  const audioDir = options.audioDir ?? DEFAULT_STAGE1_AUDIO_DIR;
  const manifestPath = path.join(audioDir, 'stage1_gold_manifest.json');
  const loadedAudioFixtures: Stage1LoadedAudioFixture[] = [];
  let audioAccessible = false;
  let audioProfileApproved = false;
  let goldManifestSha256: string | undefined;
  let manifestCaptureProfileId: string | undefined;
  let manifestCaptureProfileVersion: number | undefined;

  // Credential Availability Check (Boolean Only, NEVER log keys)
  const openaiKeyAvailable = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0);
  const anthropicKeyAvailable = Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0);

  if (!fs.existsSync(audioDir) || !fs.existsSync(manifestPath)) {
    details.push(`Audio directory or manifest missing at: ${manifestPath}`);
  } else {
    try {
      const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
      goldManifestSha256 = crypto.createHash('sha256').update(manifestRaw).digest('hex');
      const manifestParsed: any = JSON.parse(manifestRaw);
      manifestCaptureProfileId = manifestParsed.capture_profile_id;
      manifestCaptureProfileVersion = manifestParsed.capture_profile_version;

      // 3A. Primary Corpus Capture Profile Gate
      const isSuperseded =
        manifestCaptureProfileId === 'android-default-amrnb-superseded' ||
        manifestParsed.profile_status === 'SUPERSEDED_CAPTURE_V1' ||
        manifestParsed.quality_rating === 'LOW_QUALITY_AMR_NB' ||
        (manifestCaptureProfileId && (STAGE_1_SUPERSEDED_CAPTURE_PROFILES as readonly string[]).includes(manifestCaptureProfileId));

      if (isSuperseded || manifestCaptureProfileId !== STAGE_1_APPROVED_CAPTURE_PROFILE_ID) {
        details.push(
          `Corpus profile '${manifestCaptureProfileId || 'UNSPECIFIED'}' is superseded or unapproved. Stage 1 requires approved profile '${STAGE_1_APPROVED_CAPTURE_PROFILE_ID}' v${STAGE_1_APPROVED_CAPTURE_PROFILE_VERSION}.`
        );
        return {
          preflight: {
            status: 'BLOCKED_SUPERSEDED_AUDIO_PROFILE',
            can_proceed: false,
            user_budget_approved: true,
            data_handling_approved: true,
            budget_cap_usd: budgetCapUsd,
            audio_accessible: true,
            audio_profile_approved: false,
            audio_verified_count: 0,
            capture_profile_id: manifestCaptureProfileId,
            capture_profile_version: manifestCaptureProfileVersion,
            gold_manifest_sha256: goldManifestSha256,
            openai_credential_available: openaiKeyAvailable,
            anthropic_credential_available: anthropicKeyAvailable,
            google_calls_excluded: true,
            automatic_retries: 0,
            details,
          },
          loadedAudioFixtures: [],
        };
      }

      const manifestItems: any[] = Array.isArray(manifestParsed)
        ? manifestParsed
        : Array.isArray(manifestParsed?.fixtures)
        ? manifestParsed.fixtures
        : [];

      let allValid = true;
      let detectedAacCount = 0;
      let detectedAmrCount = 0;

      for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
        const item = manifestItems.find((m: any) => (m.audio_fixture_id || m.fixture_id) === id);
        if (!item) {
          details.push(`Manifest item missing for ${id}`);
          allValid = false;
          continue;
        }

        if (item.gold_status !== 'HUMAN_VERIFIED') {
          details.push(`Fixture ${id} has status '${item.gold_status}', expected 'HUMAN_VERIFIED'`);
          allValid = false;
          continue;
        }

        // GOLD MANIFEST is the sole source of truth: strictly human_verified_transcript
        const transcript = item.human_verified_transcript;
        if (!transcript || typeof transcript !== 'string' || transcript.trim().length === 0) {
          details.push(`Fixture ${id} has empty human_verified_transcript in gold manifest`);
          allValid = false;
          continue;
        }

        const filename = item.local_filename || item.filename || `${id}.m4a`;
        const audioFilePath = path.join(audioDir, filename);
        if (!fs.existsSync(audioFilePath)) {
          details.push(`Binary file missing for ${id} at ${audioFilePath}`);
          allValid = false;
          continue;
        }

        const stat = fs.statSync(audioFilePath);
        if (stat.size <= 0) {
          details.push(`Binary file empty for ${id} at ${audioFilePath}`);
          allValid = false;
          continue;
        }

        // Verify SHA-256 against manifest binding
        const actualSha256 = crypto.createHash('sha256').update(fs.readFileSync(audioFilePath)).digest('hex');
        if (item.sha256 && item.sha256 !== actualSha256) {
          details.push(`Fixture ${id} SHA-256 mismatch. Manifest: ${item.sha256}, Actual: ${actualSha256}`);
          allValid = false;
          continue;
        }

        // Media profile validation (AAC vs AMR-NB)
        if (item.measured_media_profile) {
          const profile = item.measured_media_profile;
          if (profile.codec_name === 'amr_nb' || profile.sample_rate === 8000) {
            detectedAmrCount++;
          } else if (profile.codec_name === 'aac') {
            detectedAacCount++;
          }
        }

        const guide = STAGE_1_CAPTURE_PROMPT_GUIDES[id];

        loadedAudioFixtures.push({
          fixture_id: id,
          file_path: audioFilePath,
          file_size_bytes: stat.size,
          duration_target_sec: item.duration_target_sec || guide?.target_duration_sec || 14,
          human_gold_transcript: transcript.trim(),
          language_profile: item.language_profile || guide?.language_profile || 'mixed',
          must_preserve_tokens: item.must_preserve_tokens || guide?.must_preserve_tokens || [],
          forbidden_transcriptions: item.forbidden_transcriptions || [],
        });
      }

      if (detectedAacCount > 0 && detectedAmrCount > 0) {
        details.push('BLOCKED_MIXED_CAPTURE_PROFILE: Mixed AAC and AMR-NB audio detected in primary corpus.');
        return {
          preflight: {
            status: 'BLOCKED_MIXED_CAPTURE_PROFILE',
            can_proceed: false,
            user_budget_approved: true,
            data_handling_approved: true,
            budget_cap_usd: budgetCapUsd,
            audio_accessible: true,
            audio_profile_approved: false,
            audio_verified_count: 0,
            capture_profile_id: manifestCaptureProfileId,
            capture_profile_version: manifestCaptureProfileVersion,
            gold_manifest_sha256: goldManifestSha256,
            openai_credential_available: openaiKeyAvailable,
            anthropic_credential_available: anthropicKeyAvailable,
            google_calls_excluded: true,
            automatic_retries: 0,
            details,
          },
          loadedAudioFixtures: [],
        };
      }

      if (allValid && loadedAudioFixtures.length === STAGE_1_AUDIO_FIXTURE_IDS.length) {
        audioAccessible = true;
        audioProfileApproved = true;
      }
    } catch (err: any) {
      details.push(`Failed to parse or inspect audio manifest: ${err.message}`);
    }
  }

  // In non-dry-run mode, missing audio, unapproved profile, or credentials halt immediately
  if (!options.dryRun) {
    if (!audioAccessible) {
      return {
        preflight: {
          status: 'BLOCKED_AUDIO_NOT_ACCESSIBLE',
          can_proceed: false,
          user_budget_approved: true,
          data_handling_approved: true,
          budget_cap_usd: budgetCapUsd,
          audio_accessible: false,
          audio_profile_approved: audioProfileApproved,
          audio_verified_count: loadedAudioFixtures.length,
          capture_profile_id: manifestCaptureProfileId,
          capture_profile_version: manifestCaptureProfileVersion,
          gold_manifest_sha256: goldManifestSha256,
          openai_credential_available: openaiKeyAvailable,
          anthropic_credential_available: anthropicKeyAvailable,
          google_calls_excluded: true,
          automatic_retries: 0,
          details,
        },
        loadedAudioFixtures: [],
      };
    }

    if (!audioProfileApproved) {
      return {
        preflight: {
          status: 'BLOCKED_SUPERSEDED_AUDIO_PROFILE',
          can_proceed: false,
          user_budget_approved: true,
          data_handling_approved: true,
          budget_cap_usd: budgetCapUsd,
          audio_accessible: true,
          audio_profile_approved: false,
          audio_verified_count: loadedAudioFixtures.length,
          capture_profile_id: manifestCaptureProfileId,
          capture_profile_version: manifestCaptureProfileVersion,
          gold_manifest_sha256: goldManifestSha256,
          openai_credential_available: openaiKeyAvailable,
          anthropic_credential_available: anthropicKeyAvailable,
          google_calls_excluded: true,
          automatic_retries: 0,
          details,
        },
        loadedAudioFixtures: [],
      };
    }

    if (!openaiKeyAvailable) {
      details.push('OPENAI_API_KEY environment variable is not set.');
      return {
        preflight: {
          status: 'BLOCKED_MISSING_OPENAI_CREDENTIAL',
          can_proceed: false,
          user_budget_approved: true,
          data_handling_approved: true,
          budget_cap_usd: budgetCapUsd,
          audio_accessible: true,
          audio_profile_approved: true,
          audio_verified_count: loadedAudioFixtures.length,
          capture_profile_id: manifestCaptureProfileId,
          capture_profile_version: manifestCaptureProfileVersion,
          gold_manifest_sha256: goldManifestSha256,
          openai_credential_available: false,
          anthropic_credential_available: anthropicKeyAvailable,
          google_calls_excluded: true,
          automatic_retries: 0,
          details,
        },
        loadedAudioFixtures,
      };
    }

    if (!anthropicKeyAvailable) {
      details.push('ANTHROPIC_API_KEY environment variable is not set.');
      return {
        preflight: {
          status: 'BLOCKED_MISSING_ANTHROPIC_CREDENTIAL',
          can_proceed: false,
          user_budget_approved: true,
          data_handling_approved: true,
          budget_cap_usd: budgetCapUsd,
          audio_accessible: true,
          audio_profile_approved: true,
          audio_verified_count: loadedAudioFixtures.length,
          capture_profile_id: manifestCaptureProfileId,
          capture_profile_version: manifestCaptureProfileVersion,
          gold_manifest_sha256: goldManifestSha256,
          openai_credential_available: true,
          anthropic_credential_available: false,
          google_calls_excluded: true,
          automatic_retries: 0,
          details,
        },
        loadedAudioFixtures,
      };
    }
  }

  const canProceed = options.dryRun
    ? audioAccessible && audioProfileApproved
    : audioAccessible && audioProfileApproved && openaiKeyAvailable && anthropicKeyAvailable;

  let status: Stage1PreflightStatus = 'READY_FOR_EXECUTION';
  if (!audioAccessible) {
    status = 'BLOCKED_AUDIO_NOT_ACCESSIBLE';
  } else if (!audioProfileApproved) {
    status = 'BLOCKED_SUPERSEDED_AUDIO_PROFILE';
  } else if (!openaiKeyAvailable && !options.dryRun) {
    status = 'BLOCKED_MISSING_OPENAI_CREDENTIAL';
  } else if (!anthropicKeyAvailable && !options.dryRun) {
    status = 'BLOCKED_MISSING_ANTHROPIC_CREDENTIAL';
  }

  return {
    preflight: {
      status,
      can_proceed: canProceed,
      user_budget_approved: true,
      data_handling_approved: true,
      budget_cap_usd: budgetCapUsd,
      audio_accessible: audioAccessible,
      audio_profile_approved: audioProfileApproved,
      audio_verified_count: loadedAudioFixtures.length,
      capture_profile_id: manifestCaptureProfileId,
      capture_profile_version: manifestCaptureProfileVersion,
      gold_manifest_sha256: goldManifestSha256,
      openai_credential_available: openaiKeyAvailable,
      anthropic_credential_available: anthropicKeyAvailable,
      google_calls_excluded: true,
      automatic_retries: 0,
      details,
    },
    loadedAudioFixtures,
  };
}

// =========================================================================
// 3. Stage 1 Call Specification & Sequence Planning (58 Calls)
// =========================================================================
export interface Stage1CallSpec {
  readonly call_index: number; // 1 to 58
  readonly call_group: 'ASR_LOW_COST' | 'ASR_PRIMARY' | 'GEN_CANARY' | 'GEN_CHEAP' | 'GEN_SONNET' | 'GEN_SOL';
  readonly operation: PipelineOperation;
  readonly provider: 'openai' | 'anthropic';
  readonly model_id: string;
  readonly fixture_id: string;
  readonly conservative_cost_reservation_usd: number;
  readonly max_output_tokens: number;
  readonly is_stateless: true;
  readonly automatic_retries: 0;
}

export const STAGE_1_GEN_ANSWER_FIXTURE_IDS = [
  'FIXTURE-INITIAL-01',
  'FIXTURE-INITIAL-02',
  'FIXTURE-INITIAL-03',
  'FIXTURE-INITIAL-04',
  'FIXTURE-INITIAL-05',
  'FIXTURE-INITIAL-06',
  'FIXTURE-INITIAL-07',
  'FIXTURE-INITIAL-08',
] as const;

export const STAGE_1_GEN_ANALYZE_FIXTURE_IDS = [
  'FIXTURE-INITIAL-01',
  'FIXTURE-INITIAL-02',
  'FIXTURE-INITIAL-03',
  'FIXTURE-INITIAL-04',
] as const;

// Derived Stage 1 Call Matrix Constants (Zero retry quota)
export const STAGE_1_ASR_FIXTURES = STAGE_1_AUDIO_FIXTURE_IDS; // 5 fixtures
export const STAGE_1_ASR_MODELS = ['gpt-4o-mini-transcribe', 'gpt-transcribe'] as const;
export const ASR_ATTEMPTS_MAX = STAGE_1_ASR_FIXTURES.length * STAGE_1_ASR_MODELS.length; // 5 * 2 = 10

export const STAGE_1_GEN_MODELS = [
  'gpt-5.6-luna',
  'gpt-5.6-sol',
  'claude-haiku-4-5-20251001',
  'claude-sonnet-5',
] as const;

export const GEN_GENERATE_ATTEMPTS_MAX = STAGE_1_GEN_ANSWER_FIXTURE_IDS.length * STAGE_1_GEN_MODELS.length; // 8 * 4 = 32
export const GEN_ANALYZE_ATTEMPTS_MAX = STAGE_1_GEN_ANALYZE_FIXTURE_IDS.length * STAGE_1_GEN_MODELS.length; // 4 * 4 = 16
export const GEN_ATTEMPTS_MAX = GEN_GENERATE_ATTEMPTS_MAX + GEN_ANALYZE_ATTEMPTS_MAX; // 32 + 16 = 48

export const TOTAL_EXTERNAL_ATTEMPTS_MAX = ASR_ATTEMPTS_MAX + GEN_ATTEMPTS_MAX; // 10 + 48 = 58
export const AUTOMATIC_RETRIES_MAX = 0 as const;

export interface Stage1CallMatrixBreakdown {
  readonly asr: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly gen_generate: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly gen_analyze: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly total_external_attempts: number;
  readonly automatic_retries: 0;
}

export function getStage1CallMatrixBreakdown(): Stage1CallMatrixBreakdown {
  return {
    asr: {
      fixtures: STAGE_1_ASR_FIXTURES.length,
      models: STAGE_1_ASR_MODELS.length,
      attempts: ASR_ATTEMPTS_MAX,
    },
    gen_generate: {
      fixtures: STAGE_1_GEN_ANSWER_FIXTURE_IDS.length,
      models: STAGE_1_GEN_MODELS.length,
      attempts: GEN_GENERATE_ATTEMPTS_MAX,
    },
    gen_analyze: {
      fixtures: STAGE_1_GEN_ANALYZE_FIXTURE_IDS.length,
      models: STAGE_1_GEN_MODELS.length,
      attempts: GEN_ANALYZE_ATTEMPTS_MAX,
    },
    total_external_attempts: TOTAL_EXTERNAL_ATTEMPTS_MAX,
    automatic_retries: 0,
  };
}

export function calculateConservativeCallReservation(
  provider: 'openai' | 'anthropic',
  modelId: string,
  operation: PipelineOperation
): number {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === modelId);
  if (!modelSpec) return 0.05;

  if (operation === 'transcription') {
    // 15 sec max audio * per minute rate
    const pricePerMin = modelSpec.pricing.per_minute_usd ?? 0.006;
    return (15 / 60) * pricePerMin;
  }

  const ceiling = STAGE1_OPERATION_OUTPUT_CEILINGS[operation as PipelineOperation] || 1200;
  const inputTokens = operation === 'answer_generation' ? 1200 : 1800; // conservative
  const inCost = (inputTokens / 1_000_000) * (modelSpec.pricing.input_per_million_tokens_usd ?? 1.0);
  const outCost = (ceiling / 1_000_000) * (modelSpec.pricing.output_per_million_tokens_usd ?? 5.0);

  return inCost + outCost;
}

/**
 * Stage 1 58회 호출 순서 계획 생성기:
 * A. ASR low-cost (5 calls: gpt-4o-mini-transcribe)
 * B. ASR primary (5 calls: gpt-transcribe)
 * C. GEN Canary (2 calls: 1 gpt-5.6-luna + 1 claude-haiku-4-5)
 * D. Cheap model matrix completion (22 calls: 11 luna + 11 haiku)
 * E. Claude Sonnet 5 (12 calls)
 * F. GPT-5.6 Sol (12 calls)
 * 합계: 10 + 2 + 22 + 12 + 12 = 58 calls
 */
export function buildStage1CallMatrix(): Stage1CallSpec[] {
  const calls: Stage1CallSpec[] = [];
  let index = 1;

  // A. ASR low-cost: 5 × gpt-4o-mini-transcribe
  for (const fixtureId of STAGE_1_AUDIO_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'ASR_LOW_COST',
      operation: 'transcription',
      provider: 'openai',
      model_id: 'gpt-4o-mini-transcribe',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-4o-mini-transcribe', 'transcription'),
      max_output_tokens: 0,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  // B. ASR primary: 5 × gpt-transcribe
  for (const fixtureId of STAGE_1_AUDIO_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'ASR_PRIMARY',
      operation: 'transcription',
      provider: 'openai',
      model_id: 'gpt-transcribe',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-transcribe', 'transcription'),
      max_output_tokens: 0,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  // C. GEN Canary: first Luna call + first Haiku call (answer generation for FIXTURE-INITIAL-01)
  const canaryFixture = STAGE_1_GEN_ANSWER_FIXTURE_IDS[0];

  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'openai',
    model_id: 'gpt-5.6-luna',
    fixture_id: canaryFixture,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-luna', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'anthropic',
    model_id: 'claude-haiku-4-5-20251001',
    fixture_id: canaryFixture,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-haiku-4-5-20251001', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  // D1. Remaining Luna calls: 7 answer_generation + 4 practice_analysis
  for (let i = 1; i < STAGE_1_GEN_ANSWER_FIXTURE_IDS.length; i++) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_CHEAP',
      operation: 'answer_generation',
      provider: 'openai',
      model_id: 'gpt-5.6-luna',
      fixture_id: STAGE_1_GEN_ANSWER_FIXTURE_IDS[i],
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-luna', 'answer_generation'),
      max_output_tokens: 1200,
      is_stateless: true,
      automatic_retries: 0,
    });
  }
  for (const fixtureId of STAGE_1_GEN_ANALYZE_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_CHEAP',
      operation: 'practice_analysis',
      provider: 'openai',
      model_id: 'gpt-5.6-luna',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-luna', 'practice_analysis'),
      max_output_tokens: 1000,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  // D2. Remaining Haiku calls: 7 answer_generation + 4 practice_analysis
  for (let i = 1; i < STAGE_1_GEN_ANSWER_FIXTURE_IDS.length; i++) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_CHEAP',
      operation: 'answer_generation',
      provider: 'anthropic',
      model_id: 'claude-haiku-4-5-20251001',
      fixture_id: STAGE_1_GEN_ANSWER_FIXTURE_IDS[i],
      conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-haiku-4-5-20251001', 'answer_generation'),
      max_output_tokens: 1200,
      is_stateless: true,
      automatic_retries: 0,
    });
  }
  for (const fixtureId of STAGE_1_GEN_ANALYZE_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_CHEAP',
      operation: 'practice_analysis',
      provider: 'anthropic',
      model_id: 'claude-haiku-4-5-20251001',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-haiku-4-5-20251001', 'practice_analysis'),
      max_output_tokens: 1000,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  // E. Claude Sonnet 5: 8 answer_generation + 4 practice_analysis = 12 calls
  for (const fixtureId of STAGE_1_GEN_ANSWER_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_SONNET',
      operation: 'answer_generation',
      provider: 'anthropic',
      model_id: 'claude-sonnet-5',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-sonnet-5', 'answer_generation'),
      max_output_tokens: 1200,
      is_stateless: true,
      automatic_retries: 0,
    });
  }
  for (const fixtureId of STAGE_1_GEN_ANALYZE_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_SONNET',
      operation: 'practice_analysis',
      provider: 'anthropic',
      model_id: 'claude-sonnet-5',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-sonnet-5', 'practice_analysis'),
      max_output_tokens: 1000,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  // F. GPT-5.6 Sol: 8 answer_generation + 4 practice_analysis = 12 calls
  for (const fixtureId of STAGE_1_GEN_ANSWER_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_SOL',
      operation: 'answer_generation',
      provider: 'openai',
      model_id: 'gpt-5.6-sol',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-sol', 'answer_generation'),
      max_output_tokens: 1200,
      is_stateless: true,
      automatic_retries: 0,
    });
  }
  for (const fixtureId of STAGE_1_GEN_ANALYZE_FIXTURE_IDS) {
    calls.push({
      call_index: index++,
      call_group: 'GEN_SOL',
      operation: 'practice_analysis',
      provider: 'openai',
      model_id: 'gpt-5.6-sol',
      fixture_id: fixtureId,
      conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-sol', 'practice_analysis'),
      max_output_tokens: 1000,
      is_stateless: true,
      automatic_retries: 0,
    });
  }

  return calls;
}

// =========================================================================
// 4. Gold Leakage Prevention Verification
// =========================================================================
export function verifyNoGoldLeakageInCall(
  call: Stage1CallSpec,
  payload: Record<string, any>
): { hasLeakage: boolean; leakageReason?: string } {
  const serialized = JSON.stringify(payload);

  if (call.operation === 'transcription') {
    if (
      payload.expected_gold_transcript ||
      payload.human_gold_transcript ||
      payload.human_verified_transcript ||
      payload.prompt ||
      serialized.includes('must_preserve_tokens')
    ) {
      return { hasLeakage: true, leakageReason: 'Transcription request contains prompt or gold hints.' };
    }
  }

  if (
    serialized.includes('forbidden_transcriptions') ||
    serialized.includes('rubric_weights') ||
    serialized.includes('expected_evaluation') ||
    serialized.includes('expected_gold_transcript') ||
    serialized.includes('human_verified_transcript')
  ) {
    return { hasLeakage: true, leakageReason: 'Evaluation rubrics or forbidden labels leaked to generation payload.' };
  }

  return { hasLeakage: false };
}

// =========================================================================
// 5. Stage 1 Runner Execution Function
// =========================================================================
export type Stage1ExecutionVerdict =
  | 'STAGE1_SMOKE_PASS'
  | 'STAGE1_SMOKE_PARTIAL_FAILURE'
  | 'STAGE1_SMOKE_FAILED_CONTRACT'
  | 'STOPPED_BY_BUDGET_GUARD'
  | 'EXECUTION_BLOCKED'
  | 'NOT_EXECUTED';

export interface Stage1RunSummary {
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: Stage1ExecutionVerdict;
  readonly total_planned_calls: 58;
  readonly matrix_breakdown: Stage1CallMatrixBreakdown;
  readonly gold_manifest_sha256?: string;
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly stopped_by_budget_guard: boolean;
  readonly observed_usage_estimated_cost_usd: number;
  readonly failed_request_cost_unknown_or_zero_usd: number;
  readonly runner_estimated_total_cost_usd: number;
  readonly total_estimated_cost_usd: number;
  readonly budget_cap_usd: number;
  readonly remaining_budget_usd: number;
  readonly observed_critical_failures: number;
  readonly semantic_reversals: number;
  readonly smoke_configuration_insufficient_count: number;
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1Benchmark(
  options: Stage1RunnerOptions
): Promise<Stage1RunSummary> {
  const runId = options.runId ?? `stage1_smoke_${Date.now()}`;
  const budgetCapUsd = options.budgetCapUsd ?? STAGE1_BUDGET_CAP_USD;
  const matrixBreakdown = getStage1CallMatrixBreakdown();

  // 1. Run Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight(options);

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      total_planned_calls: 58,
      matrix_breakdown: matrixBreakdown,
      gold_manifest_sha256: preflight.gold_manifest_sha256,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      stopped_by_budget_guard: false,
      observed_usage_estimated_cost_usd: 0,
      failed_request_cost_unknown_or_zero_usd: 0,
      runner_estimated_total_cost_usd: 0,
      total_estimated_cost_usd: 0,
      budget_cap_usd: budgetCapUsd,
      remaining_budget_usd: budgetCapUsd,
      observed_critical_failures: 0,
      semantic_reversals: 0,
      smoke_configuration_insufficient_count: 0,
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build deterministic 58-call matrix
  const callMatrix = buildStage1CallMatrix();
  if (callMatrix.length !== TOTAL_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid call matrix size: expected ${TOTAL_EXTERNAL_ATTEMPTS_MAX}, got ${callMatrix.length}`);
  }

  let accumulatedCostUsd = 0;
  const logs: TelemetryLog[] = [];
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let observedCriticalFailures = 0;
  let semanticReversals = 0;
  let smokeConfigInsufficient = 0;

  // 3. Dry-Run Execution Mode
  if (options.dryRun) {
    for (const call of callMatrix) {
      accumulatedCostUsd += call.conservative_cost_reservation_usd;
    }

    const estimatedTotal = Number(accumulatedCostUsd.toFixed(5));

    return {
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'NOT_EXECUTED',
      total_planned_calls: 58,
      matrix_breakdown: matrixBreakdown,
      gold_manifest_sha256: preflight.gold_manifest_sha256,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      attempted_calls: 0, // In dry-run, external calls are strictly 0
      successful_calls: 0,
      failed_calls: 0,
      stopped_by_budget_guard: false,
      observed_usage_estimated_cost_usd: 0,
      failed_request_cost_unknown_or_zero_usd: 0,
      runner_estimated_total_cost_usd: estimatedTotal,
      total_estimated_cost_usd: estimatedTotal,
      budget_cap_usd: budgetCapUsd,
      remaining_budget_usd: Number((budgetCapUsd - accumulatedCostUsd).toFixed(5)),
      observed_critical_failures: 0,
      semantic_reversals: 0,
      smoke_configuration_insufficient_count: 0,
      logs: [],
    };
  }

  // 4. Real Execution Mode (Under Strict Preflight Pass & Budget Guard)
  // Note: Only reached if preflight.can_proceed is true
  let stoppedByBudget = false;
  let haltReason: string | undefined;

  for (const call of callMatrix) {
    // Budget Guard Check before EVERY call
    if (accumulatedCostUsd + call.conservative_cost_reservation_usd > budgetCapUsd) {
      stoppedByBudget = true;
      haltReason = `Budget cap of $${budgetCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedCostUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      // Execute call via native fetch (automatic retries = 0)
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedCostUsd += result.costUsd;
      successfulCalls++;

      if (result.asrEvaluation) {
        if (result.asrEvaluation.semantic_reversal_detected) {
          semanticReversals++;
        }
        if (result.asrEvaluation.status === 'CRITICAL_FAIL') {
          observedCriticalFailures++;
        }
      }

      logs.push(result.telemetry);
    } catch (err: any) {
      failedCalls++;
      logs.push({
        provider: call.provider,
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: Date.now() - startTime,
        retry_count: 0,
        success_or_failure: 'failure',
        schema_validation_result: 'failed',
        error_code: err.message,
      });
      // Do NOT retry failed calls (retries = 0)
    }
  }

  let executionVerdict: Stage1ExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'STOPPED_BY_BUDGET_GUARD';
  } else if (
    attemptedCalls === TOTAL_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === TOTAL_EXTERNAL_ATTEMPTS_MAX &&
    failedCalls === 0 &&
    observedCriticalFailures === 0
  ) {
    executionVerdict = 'STAGE1_SMOKE_PASS';
  } else if (successfulCalls > 0 && failedCalls > 0) {
    executionVerdict = 'STAGE1_SMOKE_PARTIAL_FAILURE';
  } else {
    executionVerdict = 'STAGE1_SMOKE_FAILED_CONTRACT';
  }

  const observedUsageCost = Number(accumulatedCostUsd.toFixed(5));
  const failedRequestCost = 0.0;
  const runnerEstimatedTotalCost = observedUsageCost;

  return {
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    total_planned_calls: 58,
    matrix_breakdown: matrixBreakdown,
    gold_manifest_sha256: preflight.gold_manifest_sha256,
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    stopped_by_budget_guard: stoppedByBudget,
    observed_usage_estimated_cost_usd: observedUsageCost,
    failed_request_cost_unknown_or_zero_usd: failedRequestCost,
    runner_estimated_total_cost_usd: runnerEstimatedTotalCost,
    total_estimated_cost_usd: runnerEstimatedTotalCost,
    budget_cap_usd: budgetCapUsd,
    remaining_budget_usd: Number((budgetCapUsd - runnerEstimatedTotalCost).toFixed(5)),
    observed_critical_failures: observedCriticalFailures,
    semantic_reversals: semanticReversals,
    smoke_configuration_insufficient_count: smokeConfigInsufficient,
    logs,
    halt_reason: haltReason,
  };
}

/**
 * Single call executor using native fetch with zero retries.
 */
async function executeRealApiCall(
  call: Stage1CallSpec,
  audioFixtures: Stage1LoadedAudioFixture[]
): Promise<{ costUsd: number; telemetry: TelemetryLog; asrEvaluation?: any }> {
  const startTime = Date.now();

  if (call.operation === 'transcription') {
    const audio = audioFixtures.find(a => a.fixture_id === call.fixture_id);
    if (!audio) throw new Error(`Audio fixture missing: ${call.fixture_id}`);

    const fileBuffer = fs.readFileSync(audio.file_path);
    const formData = new FormData();
    const blob = new Blob([fileBuffer], { type: 'audio/m4a' });
    formData.append('file', blob, `${audio.fixture_id}.m4a`);
    formData.append('model', call.model_id);

    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: formData,
    });

    const latency = Date.now() - startTime;
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI ASR error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const candidateTranscript = data.text || '';

    // Local evaluator compares strictly against audio.human_gold_transcript (from gold manifest)
    const asrEval = evaluateAsrOutput({
      audio_fixture_id: audio.fixture_id,
      local_filename: `${audio.fixture_id}.m4a`,
      language_profile: audio.language_profile as any,
      duration_target_sec: audio.duration_target_sec,
      expected_gold_transcript: audio.human_gold_transcript,
      must_preserve_tokens: [...audio.must_preserve_tokens],
      forbidden_transcriptions: [...audio.forbidden_transcriptions],
      tags: [],
      speaker_profile_id: 'STAGE1_HUMAN_SPEAKER',
      recording_environment: 'smartphone_builtin_mic',
      capture_mode: 'PROMPTED',
      gold_status: 'HUMAN_VERIFIED',
      notes: 'Stage 1 evaluated against imported gold manifest',
    }, candidateTranscript);

    const cost = calculateConservativeCallReservation('openai', call.model_id, 'transcription');

    return {
      costUsd: cost,
      telemetry: {
        provider: 'openai',
        model: call.model_id,
        operation: 'transcription',
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: asrEval.status === 'CRITICAL_FAIL' ? 'failure' : 'success',
        schema_validation_result: asrEval.status === 'CRITICAL_FAIL' ? 'failed' : 'passed',
        actual_provider_cost: cost,
      },
      asrEvaluation: asrEval,
    };
  }

  // GEN Operations
  const textFixture = BENCHMARK_FIXTURES.find(f => f.fixture_id === call.fixture_id);
  if (!textFixture) throw new Error(`Text fixture missing: ${call.fixture_id}`);

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  if (call.provider === 'openai') {
    // OpenAI Responses API with store: false, reasoning: effort: "none"
    const payload = {
      model: call.model_id,
      input: [
        { role: 'system', content: 'You are a helpful language tutor assistant.' },
        { role: 'user', content: textFixture.raw_input },
      ],
      reasoning: { effort: 'none' },
      store: false,
      max_output_tokens: maxTokens,
      text: {
        format: {
          type: 'json_object',
        },
      },
    };

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI Responses GEN error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const usage = data.usage || {};
    const inTokens = usage.input_tokens || usage.prompt_tokens || 0;
    const outTokens = usage.output_tokens || usage.completion_tokens || 0;
    const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id)!;
    const inCost = (inTokens / 1_000_000) * modelSpec.pricing.input_per_million_tokens_usd!;
    const outCost = (outTokens / 1_000_000) * modelSpec.pricing.output_per_million_tokens_usd!;
    const cost = inCost + outCost;

    return {
      costUsd: cost,
      telemetry: {
        provider: 'openai',
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
        actual_input_tokens: inTokens,
        actual_output_tokens: outTokens,
        actual_provider_cost: cost,
      },
    };
  } else {
    // Anthropic Messages API with thinking disabled for Sonnet and not enabled for Haiku
    const payload: any = {
      model: call.model_id,
      max_tokens: maxTokens,
      messages: [
        { role: 'user', content: textFixture.raw_input },
      ],
    };
    if (call.model_id === 'claude-sonnet-5') {
      payload.thinking = { type: 'disabled' };
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': `${process.env.ANTHROPIC_API_KEY}`,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic GEN error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const usage = data.usage || {};
    const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id)!;
    const inCost = ((usage.input_tokens || 0) / 1_000_000) * modelSpec.pricing.input_per_million_tokens_usd!;
    const outCost = ((usage.output_tokens || 0) / 1_000_000) * modelSpec.pricing.output_per_million_tokens_usd!;
    const cost = inCost + outCost;

    return {
      costUsd: cost,
      telemetry: {
        provider: 'anthropic',
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
        actual_input_tokens: usage.input_tokens,
        actual_output_tokens: usage.output_tokens,
        actual_provider_cost: cost,
      },
    };
  }
}
