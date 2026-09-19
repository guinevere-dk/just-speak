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
  getActiveRunnableCandidates,
  ModelProvider,
  DeepSeekPlannedCanaryCall,
  DEEPSEEK_PLANNED_CANARY_MATRIX,
  ChallengerPlannedCanaryCall,
  CHALLENGER_PLANNED_CANARY_MATRIX,
  TargetedRetestPlannedCall,
  TARGETED_RETEST_PLANNED_MATRIX,
  QwenPlannedRetestCall,
  QWEN_PLANNED_RETEST_MATRIX,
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
import { 
  validateAnswerGenerationOutput,
  splitDeterministicSentences,
  resolveEvidenceQuote,
  materializeAnswerGeneration,
  ModelAnswerGenerationV2,
  EvidenceRef,
} from '../contracts/answer-generation.v1';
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
  readonly canary?: boolean;
  readonly evidenceCanary?: boolean;
  readonly microCanary?: boolean;
  readonly referenceCanary?: boolean;
  readonly anthropicCanary?: boolean;
  readonly deepseekCanary?: boolean;
  readonly challengerCanary?: boolean;
  readonly targetedRetest?: boolean;
  readonly qwenRetest?: boolean;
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
  | 'BLOCKED_MISSING_DEEPSEEK_CREDENTIAL'
  | 'BLOCKED_MISSING_MISTRAL_CREDENTIAL'
  | 'BLOCKED_MISSING_GROQ_CREDENTIAL'
  | 'BLOCKED_MISSING_DASHSCOPE_CREDENTIAL'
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
  readonly deepseek_credential_available?: boolean;
  readonly mistral_credential_available?: boolean;
  readonly groq_credential_available?: boolean;
  readonly dashscope_credential_available?: boolean;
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
  const deepseekKeyAvailable = Boolean(process.env.DEEPSEEK_API_KEY && process.env.DEEPSEEK_API_KEY.trim().length > 0);
  const mistralKeyAvailable = Boolean(process.env.MISTRAL_API_KEY && process.env.MISTRAL_API_KEY.trim().length > 0);
  const groqKeyAvailable = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 0);
  const dashscopeKeyAvailable = Boolean(
    (process.env.DASHSCOPE_API_KEY && process.env.DASHSCOPE_API_KEY.trim().length > 0) ||
    (process.env.ALIBABA_API_KEY && process.env.ALIBABA_API_KEY.trim().length > 0)
  );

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

    if (options.deepseekCanary) {
      if (!deepseekKeyAvailable) {
        details.push('DEEPSEEK_API_KEY environment variable is not set.');
        return {
          preflight: {
            status: 'BLOCKED_MISSING_DEEPSEEK_CREDENTIAL',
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
            openai_credential_available: openaiKeyAvailable,
            anthropic_credential_available: anthropicKeyAvailable,
            deepseek_credential_available: false,
            google_calls_excluded: true,
            automatic_retries: 0,
            details,
          },
          loadedAudioFixtures,
        };
      }
    } else {
      const requireOpenAi = !options.anthropicCanary;

      if (requireOpenAi && !openaiKeyAvailable) {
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
            deepseek_credential_available: deepseekKeyAvailable,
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
            openai_credential_available: openaiKeyAvailable,
            anthropic_credential_available: false,
            deepseek_credential_available: deepseekKeyAvailable,
            google_calls_excluded: true,
            automatic_retries: 0,
            details,
          },
          loadedAudioFixtures,
        };
      }
    }
  }

  const requireOpenAi = !options.anthropicCanary && !options.deepseekCanary && !options.challengerCanary && !options.targetedRetest && !options.qwenRetest;
  const canProceed = options.dryRun
    ? audioAccessible && audioProfileApproved
    : options.qwenRetest
    ? audioAccessible && audioProfileApproved && dashscopeKeyAvailable
    : options.targetedRetest
    ? audioAccessible && audioProfileApproved && (mistralKeyAvailable || dashscopeKeyAvailable)
    : options.challengerCanary
    ? audioAccessible && audioProfileApproved && (mistralKeyAvailable || groqKeyAvailable || dashscopeKeyAvailable)
    : options.deepseekCanary
    ? audioAccessible && audioProfileApproved && deepseekKeyAvailable
    : audioAccessible && audioProfileApproved && (requireOpenAi ? openaiKeyAvailable : true) && anthropicKeyAvailable;

  let status: Stage1PreflightStatus = 'READY_FOR_EXECUTION';
  if (!audioAccessible) {
    status = 'BLOCKED_AUDIO_NOT_ACCESSIBLE';
  } else if (!audioProfileApproved) {
    status = 'BLOCKED_SUPERSEDED_AUDIO_PROFILE';
  } else if (options.qwenRetest && !options.dryRun && !dashscopeKeyAvailable) {
    status = 'BLOCKED_MISSING_DASHSCOPE_CREDENTIAL';
  } else if (options.targetedRetest && !options.dryRun && (!mistralKeyAvailable && !dashscopeKeyAvailable)) {
    status = !mistralKeyAvailable ? 'BLOCKED_MISSING_MISTRAL_CREDENTIAL' : 'BLOCKED_MISSING_DASHSCOPE_CREDENTIAL';
  } else if (options.challengerCanary && !options.dryRun && (!mistralKeyAvailable && !groqKeyAvailable && !dashscopeKeyAvailable)) {
    status = !mistralKeyAvailable ? 'BLOCKED_MISSING_MISTRAL_CREDENTIAL' : !groqKeyAvailable ? 'BLOCKED_MISSING_GROQ_CREDENTIAL' : 'BLOCKED_MISSING_DASHSCOPE_CREDENTIAL';
  } else if (options.deepseekCanary && !deepseekKeyAvailable && !options.dryRun) {
    status = 'BLOCKED_MISSING_DEEPSEEK_CREDENTIAL';
  } else if (!openaiKeyAvailable && !options.dryRun && !options.anthropicCanary && !options.deepseekCanary && !options.challengerCanary && !options.targetedRetest && !options.qwenRetest) {
    status = 'BLOCKED_MISSING_OPENAI_CREDENTIAL';
  } else if (!anthropicKeyAvailable && !options.dryRun && !options.deepseekCanary && !options.challengerCanary && !options.targetedRetest && !options.qwenRetest) {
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
      deepseek_credential_available: deepseekKeyAvailable,
      mistral_credential_available: mistralKeyAvailable,
      groq_credential_available: groqKeyAvailable,
      dashscope_credential_available: dashscopeKeyAvailable,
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
  readonly call_group: 'ASR_LOW_COST' | 'ASR_PRIMARY' | 'GEN_CANARY' | 'GEN_CHEAP' | 'GEN_SONNET' | 'GEN_SOL' | 'REFERENCE_CANARY' | 'ANTHROPIC_CANARY' | 'DEEPSEEK_CANARY' | 'CHALLENGER_CANARY';
  readonly operation: PipelineOperation;
  readonly contract_version?: 'v1' | 'v2';
  readonly provider: 'openai' | 'anthropic' | 'deepseek' | 'mistral' | 'groq' | 'alibaba' | ModelProvider;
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

// Canary Matrix Constants (10 Calls Guarded Smoke Matrix)
export const CANARY_ASR_FIXTURE_ID = 'AUD-KO-01';
export const CANARY_GEN_GENERATE_FIXTURE_ID = 'FIX-KO-01';
export const CANARY_GEN_ANALYZE_FIXTURE_ID = 'FIX-KO-02';
export const CANARY_EXTERNAL_ATTEMPTS_MAX = 10 as const;
export const CANARY_BUDGET_CAP_USD = 0.25;
export const STAGE1_HISTORIC_SPEND_USD = 0.00562;
export const STAGE1_TOTAL_CAP_USD = STAGE1_BUDGET_CAP_USD;

export interface Stage1CanaryMatrixBreakdown {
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
  readonly total_external_attempts: 10;
  readonly automatic_retries: 0;
}

export function getStage1CanaryMatrixBreakdown(): Stage1CanaryMatrixBreakdown {
  return {
    asr: { fixtures: 1, models: 2, attempts: 2 },
    gen_generate: { fixtures: 1, models: 4, attempts: 4 },
    gen_analyze: { fixtures: 1, models: 4, attempts: 4 },
    total_external_attempts: 10,
    automatic_retries: 0,
  };
}

export const ANSWER_GENERATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    schema_version: { type: 'string', enum: ['1.0'] },
    status: { type: 'string', enum: ['ready'] },
    answer: {
      type: 'string',
      description: 'The generated natural English answer script. Finalize this complete text first before deriving coach note evidence quotes.',
    },
    expressions: {
      type: 'array',
      description: 'Key English expressions (max 3).',
      items: {
        type: 'object',
        properties: {
          english_expression: { type: 'string' },
          meaning_ko: { type: 'string' },
          usage_example: { type: 'string' },
          source_type: { type: 'string', enum: ['user_actual_expression', 'ai_suggested_expression'] },
        },
        required: ['english_expression', 'meaning_ko', 'usage_example', 'source_type'],
        additionalProperties: false,
      },
    },
    coach_notes: {
      type: 'array',
      description: 'Coach feedback notes grounded in exact evidence quotes.',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['story_flow', 'grammar_reason', 'expression_tip'] },
          message_ko: { type: 'string' },
          evidence_source: { type: 'string', enum: ['user_input', 'recommended_answer'] },
          evidence_quote: {
            type: 'string',
            description: 'Exact verbatim contiguous substring copied character-for-character from recommended_answer (or user_input). Do not paraphrase, shorten with ellipsis, or rewrite.',
          },
          origin: { type: 'string', enum: ['user_expression', 'ai_suggestion'] },
        },
        required: ['kind', 'message_ko', 'evidence_source', 'evidence_quote', 'origin'],
        additionalProperties: false,
      },
    },
    follow_up_question: { type: 'string' },
  },
  required: ['schema_version', 'status', 'answer', 'expressions', 'coach_notes', 'follow_up_question'],
  additionalProperties: false,
} as const;

export const PRACTICE_ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    schema_version: { type: 'string', enum: ['1.0'] },
    status: { type: 'string', enum: ['ready'] },
    question_fit: { type: 'string', enum: ['well_matched', 'partially_matched', 'off_topic'] },
    evidence_backed_corrections: {
      type: 'array',
      description: 'Grammar and expression corrections backed by user quotes.',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['grammar_error', 'optional_refinement'] },
          original_quote: { type: 'string' },
          suggested_correction: { type: 'string' },
          reason_ko: { type: 'string' },
        },
        required: ['kind', 'original_quote', 'suggested_correction', 'reason_ko'],
        additionalProperties: false,
      },
    },
    better_expressions: {
      type: 'array',
      description: 'Better expressions for practice improvement.',
      items: {
        type: 'object',
        properties: {
          english_expression: { type: 'string' },
          meaning_ko: { type: 'string' },
          usage_example: { type: 'string' },
          source_type: { type: 'string', enum: ['user_actual_expression', 'ai_suggested_expression'] },
        },
        required: ['english_expression', 'meaning_ko', 'usage_example', 'source_type'],
        additionalProperties: false,
      },
    },
    next_practice_suggestion: { type: 'string' },
  },
  required: ['schema_version', 'status', 'question_fit', 'evidence_backed_corrections', 'better_expressions', 'next_practice_suggestion'],
  additionalProperties: false,
} as const;

// System prompts for production-equivalent generative tasks
export const ANSWER_GENERATION_SYSTEM_PROMPT = `You are an AI English speaking coach for the Just Speak app. Based on the user's Korean story, generate a natural English answer script ("answer"), up to 3 key expressions ("expressions"), coach notes ("coach_notes"), and a follow-up question ("follow_up_question").

CRITICAL PROCEDURE FOR COACH NOTES & EVIDENCE GROUNDING:
1. FINALIZE ANSWER FIRST: First, write the complete, natural English answer in the "answer" field. The answer must be completely finalized before creating any coach notes.
2. GROUND COACH NOTES IN EXACT VERBATIM EVIDENCE:
   - When "evidence_source" is "recommended_answer", every "evidence_quote" MUST be copied character-for-character directly from your finalized "answer". It MUST be an exact, contiguous substring of "answer".
   - When "evidence_source" is "user_input", every "evidence_quote" MUST be copied character-for-character directly from the user's original Korean story. It MUST be an exact, contiguous substring of the user's story.
   - Do NOT paraphrase, summarize, normalize, or rewrite any quote.
   - Do NOT shorten with ellipsis ("...").
   - Do NOT alter words or fix grammar inside "evidence_quote".
   - If you cannot find an exact verbatim contiguous quote to ground a coach note, do NOT create that coach note.
3. OUTPUT FORMAT: You must return a JSON object with schema_version: "1.0" and status: "ready".`;

export const PRACTICE_ANALYSIS_SYSTEM_PROMPT = `You are an AI English speaking coach for the Just Speak app. Analyze the user's spoken practice against the question. You must return a JSON object with schema_version: "1.0", status: "ready", question_fit ("well_matched" | "partially_matched" | "off_topic"), evidence_backed_corrections, and better_expressions.`;

// Evidence Grounding Micro-Canary Constants (4 Calls Guarded Matrix)
export const EVIDENCE_CANARY_FIXTURE_ID = 'FIX-KO-01';
export const EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX = 4 as const;
export const EVIDENCE_CANARY_BUDGET_CAP_USD = 0.10;
export const STAGE1_CUMULATIVE_HISTORIC_SPEND_USD = 0.05541; // $0.00562 (first paid run) + $0.04979 (canary run)
export const STAGE1_CANONICAL_COMPLETED_CALLS = 10;
export const STAGE1_TOTAL_PLANNED_CALLS = 58;

/**
 * @deprecated RETIRED METRIC.
 * The original Stage 1 smoke design assumed a mechanical 58-call execution under quote-copy V1.
 * Following protocol evolution to Contract V2 (Evidence Reference), provider-specific wire schemas,
 * and multi-provider canaries, the remaining 48 calls represent an obsolete experiment topology.
 * Stage 1 is officially closed as PASS_WITH_EVOLVED_PROTOCOL ($0.12704 spent out of $2.00 cap).
 */
export const STAGE1_REMAINING_CANONICAL_CALLS = 48; // Deprecated obsolete topology remainder
export const STAGE1_REMAINING_CALLS_METRIC_STATUS = 'DEPRECATED_OBSOLETE_TOPOLOGY' as const;

export interface Stage1EvidenceCanaryMatrixBreakdown {
  readonly gen_generate: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly asr: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly gen_analyze: {
    readonly fixtures: number;
    readonly models: number;
    readonly attempts: number;
  };
  readonly total_external_attempts: 4;
  readonly automatic_retries: 0;
}

export function getStage1EvidenceCanaryMatrixBreakdown(): Stage1EvidenceCanaryMatrixBreakdown {
  return {
    gen_generate: { fixtures: 1, models: 4, attempts: 4 },
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_analyze: { fixtures: 0, models: 0, attempts: 0 },
    total_external_attempts: 4,
    automatic_retries: 0,
  };
}

export function getPromptFingerprints(): {
  answer_generation_prompt_sha256: string;
  schema_sha256: string;
  execution_profile_version: string;
} {
  const promptSha = crypto.createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT, 'utf8').digest('hex');
  const schemaSha = crypto.createHash('sha256').update(JSON.stringify(ANSWER_GENERATION_JSON_SCHEMA), 'utf8').digest('hex');
  return {
    answer_generation_prompt_sha256: promptSha,
    schema_sha256: schemaSha,
    execution_profile_version: '2.0.0-evidence-grounded',
  };
}

export function buildStage1EvidenceCanaryMatrix(): Stage1CallSpec[] {
  // Ordered strictly by lowest cost first for safe budgeting:
  // 1. gpt-5.6-luna ($0.00066 actual)
  // 2. claude-haiku-4-5-20251001 ($0.00460 actual)
  // 3. claude-sonnet-5 ($0.01249 actual)
  // 4. gpt-5.6-sol ($0.01162 actual)
  const models = [
    { provider: 'openai' as const, model_id: 'gpt-5.6-luna' },
    { provider: 'anthropic' as const, model_id: 'claude-haiku-4-5-20251001' },
    { provider: 'anthropic' as const, model_id: 'claude-sonnet-5' },
    { provider: 'openai' as const, model_id: 'gpt-5.6-sol' },
  ];

  return models.map((m, idx) => ({
    call_index: idx + 1,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: EVIDENCE_CANARY_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  }));
}

// =========================================================================
// Evidence Reference Contract V2 (Model Schema, Prompt & Canary Matrix)
// =========================================================================

export const ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2 = {
  type: 'object',
  properties: {
    schema_version: { type: 'string', enum: ['2.0'] },
    status: { type: 'string', enum: ['ready'] },
    recommended_answer_sentences: {
      type: 'array',
      description: 'The natural English answer broken down into sequential sentence units. Each element is one full sentence.',
      items: { type: 'string' },
    },
    expressions: {
      type: 'array',
      description: 'Key English expressions (max 3).',
      items: {
        type: 'object',
        properties: {
          english_expression: { type: 'string' },
          meaning_ko: { type: 'string' },
          usage_example: { type: 'string' },
          source_type: { type: 'string', enum: ['user_actual_expression', 'ai_suggested_expression'] },
        },
        required: ['english_expression', 'meaning_ko', 'usage_example', 'source_type'],
        additionalProperties: false,
      },
    },
    coach_notes: {
      type: 'array',
      description: 'Coach feedback notes referencing sentences by index. Do NOT generate quote text.',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['story_flow', 'grammar_reason', 'expression_tip'] },
          message_ko: { type: 'string' },
          evidence_ref: {
            type: 'object',
            description: 'Reference identifying the evidence sentence for this coaching note.',
            properties: {
              source: {
                type: 'string',
                enum: ['recommended_answer', 'user_story'],
                description: 'The source containing the evidence sentence.',
              },
              sentence_index: {
                type: 'integer',
                minimum: 0,
                description: '0-based index of the sentence in the referenced source.',
              },
            },
            required: ['source', 'sentence_index'],
            additionalProperties: false,
          },
          origin: { type: 'string', enum: ['user_expression', 'ai_suggestion'] },
        },
        required: ['kind', 'message_ko', 'evidence_ref', 'origin'],
        additionalProperties: false,
      },
    },
    follow_up_question: { type: 'string' },
  },
  required: [
    'schema_version',
    'status',
    'recommended_answer_sentences',
    'expressions',
    'coach_notes',
    'follow_up_question',
  ],
  additionalProperties: false,
} as const;

export const ANSWER_GENERATION_SYSTEM_PROMPT_V2 = `You are an AI English speaking coach for the Just Speak app. Based on the user's Korean story, generate a natural English answer script divided into sentences, up to 3 key expressions, coach notes, and a follow-up question.

CRITICAL RULES FOR SENTENCE UNITS & EVIDENCE REFERENCES:
1. SENTENCE UNITS: Provide the recommended English answer in "recommended_answer_sentences" as an array of complete, sequential sentences.
2. EVIDENCE REFERENCES ("evidence_ref"):
   - DO NOT generate quote text ("evidence_quote"). Quote text is strictly forbidden and will be rejected.
   - For each coach note, specify the evidence sentence using "evidence_ref":
     - "source": "recommended_answer" (if referencing a sentence from your recommended English answer) OR "user_story" (if referencing a sentence from the user's Korean story).
     - "sentence_index": The 0-based integer index of the referenced sentence.
       - If source is "recommended_answer": index 0 is your first recommended sentence, index 1 is your second, etc.
       - If source is "user_story": index 0 is the first sentence ([0]) of the provided User Story Sentences, index 1 is the second ([1]), etc.
   - ONLY use existing, valid sentence indices. Out-of-range indices are strictly invalid.
3. OUTPUT FORMAT: Return a JSON object with schema_version: "2.0" and status: "ready".`;

// Evidence Reference Micro-Canary Constants (4 Calls, $0.10 Subcap)
export const REFERENCE_CANARY_FIXTURE_ID = 'FIX-KO-01';
export const REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX = 4 as const;
export const REFERENCE_CANARY_BUDGET_CAP_USD = 0.10;
export const REFERENCE_CANARY_HISTORIC_SPEND_USD = 0.08724;

/**
 * Recursively normalize a canonical JSON Schema for a specific provider wire format.
 *
 * ARCHITECTURAL PRINCIPLE:
 * DOMAIN CONTRACT != PROVIDER WIRE SCHEMA
 *
 * - Canonical domain contract defines business invariants (e.g. sentence_index >= 0, integer).
 * - Provider wire schema adapts to provider API capabilities and validator quirks.
 * - Anthropic Structured Outputs currently rejects numerical constraints (minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf).
 * - OpenAI Structured Outputs supports minimum/maximum in strict JSON Schema.
 * - This function deep-clones the canonical schema and NEVER mutates the source.
 */
export function normalizeStructuredOutputSchemaForProvider(
  canonicalSchema: any,
  provider: ModelProvider | string
): any {
  if (provider !== 'anthropic') {
    return JSON.parse(JSON.stringify(canonicalSchema));
  }

  function transformNode(node: any): any {
    if (node === null || typeof node !== 'object') {
      return node;
    }

    if (Array.isArray(node)) {
      return node.map(transformNode);
    }

    const cloned: Record<string, any> = {};
    for (const [key, val] of Object.entries(node)) {
      // Strip unsupported Anthropic numerical constraints
      if (
        key === 'minimum' ||
        key === 'maximum' ||
        key === 'exclusiveMinimum' ||
        key === 'exclusiveMaximum' ||
        key === 'multipleOf'
      ) {
        continue;
      }

      cloned[key] = transformNode(val);
    }

    // Enhance sentence_index description for clarity when minimum is omitted in wire schema
    if (cloned.type === 'integer' && cloned.description?.includes('sentence')) {
      cloned.description = 'Zero-based sentence index. Must be >= 0 and within the referenced source sentence array.';
    }

    return cloned;
  }

  return transformNode(canonicalSchema);
}

export function buildProviderAnswerGenerationSchema(
  provider: ModelProvider | string,
  contractVersion: 'v1' | 'v2' = 'v2'
): any {
  const canonicalSchema = contractVersion === 'v2'
    ? ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2
    : ANSWER_GENERATION_JSON_SCHEMA;
  return normalizeStructuredOutputSchemaForProvider(canonicalSchema, provider);
}

export function getReferencePromptFingerprints(): {
  readonly answer_generation_contract_version: string;
  readonly prompt_sha256: string;
  readonly schema_sha256: string;
  readonly canonical_contract_sha256: string;
  readonly openai_wire_schema_sha256: string;
  readonly anthropic_wire_schema_sha256: string;
  readonly deepseek_wire_schema_sha256: string;
  readonly materializer_version: string;
  readonly execution_profile_version: string;
} {
  const promptSha = crypto.createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT_V2, 'utf8').digest('hex');
  const canonicalSchemaSha = crypto.createHash('sha256').update(JSON.stringify(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2), 'utf8').digest('hex');
  const openaiSchema = buildProviderAnswerGenerationSchema('openai', 'v2');
  const anthropicSchema = buildProviderAnswerGenerationSchema('anthropic', 'v2');
  const deepseekSchema = buildProviderAnswerGenerationSchema('deepseek', 'v2');
  const openaiSha = crypto.createHash('sha256').update(JSON.stringify(openaiSchema), 'utf8').digest('hex');
  const anthropicSha = crypto.createHash('sha256').update(JSON.stringify(anthropicSchema), 'utf8').digest('hex');
  const deepseekSha = crypto.createHash('sha256').update(JSON.stringify(deepseekSchema), 'utf8').digest('hex');

  return {
    answer_generation_contract_version: '2.0.0-evidence-reference',
    prompt_sha256: promptSha,
    schema_sha256: canonicalSchemaSha,
    canonical_contract_sha256: canonicalSchemaSha,
    openai_wire_schema_sha256: openaiSha,
    anthropic_wire_schema_sha256: anthropicSha,
    deepseek_wire_schema_sha256: deepseekSha,
    materializer_version: '2.0.0-deterministic-reference-materializer',
    execution_profile_version: '2.0.0-reference-grounded',
  };
}

export function buildStage1ReferenceCanaryMatrix(): Stage1CallSpec[] {
  const models = [
    { provider: 'openai' as const, model_id: 'gpt-5.6-luna' },
    { provider: 'anthropic' as const, model_id: 'claude-haiku-4-5-20251001' },
    { provider: 'anthropic' as const, model_id: 'claude-sonnet-5' },
    { provider: 'openai' as const, model_id: 'gpt-5.6-sol' },
  ];

  return models.map((m, idx) => ({
    call_index: idx + 1,
    call_group: 'REFERENCE_CANARY',
    operation: 'answer_generation',
    contract_version: 'v2',
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: REFERENCE_CANARY_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  }));
}


export function resolveTextFixture(fixtureId: string): BenchmarkFixture | undefined {
  const direct = BENCHMARK_FIXTURES.find(f => f.fixture_id === fixtureId);
  if (direct) return direct;
  const match = fixtureId.match(/FIXTURE-INITIAL-0?(\d+)/);
  if (match) {
    const idx = parseInt(match[1], 10) - 1;
    if (idx >= 0 && idx < BENCHMARK_FIXTURES.length) {
      return BENCHMARK_FIXTURES[idx];
    }
  }
  return undefined;
}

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
  provider: 'openai' | 'anthropic' | 'deepseek' | ModelProvider,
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

/**
 * Stage 1 Canary 10회 호출 순서 계획 생성기:
 * 1. gpt-4o-mini-transcribe (ASR, AUD-KO-01)
 * 2. gpt-transcribe (ASR, AUD-KO-01)
 * 3. gpt-5.6-luna (GENERATE, FIX-KO-01)
 * 4. gpt-5.6-luna (ANALYZE, FIX-KO-02)
 * 5. claude-haiku-4-5-20251001 (GENERATE, FIX-KO-01)
 * 6. claude-haiku-4-5-20251001 (ANALYZE, FIX-KO-02)
 * 7. claude-sonnet-5 (GENERATE, FIX-KO-01)
 * 8. claude-sonnet-5 (ANALYZE, FIX-KO-02)
 * 9. gpt-5.6-sol (GENERATE, FIX-KO-01)
 * 10. gpt-5.6-sol (ANALYZE, FIX-KO-02)
 */
export function buildStage1CanaryMatrix(): Stage1CallSpec[] {
  const calls: Stage1CallSpec[] = [];
  let index = 1;

  // 1. gpt-4o-mini-transcribe (ASR, AUD-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'ASR_LOW_COST',
    operation: 'transcription',
    provider: 'openai',
    model_id: 'gpt-4o-mini-transcribe',
    fixture_id: CANARY_ASR_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-4o-mini-transcribe', 'transcription'),
    max_output_tokens: 0,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 2. gpt-transcribe (ASR, AUD-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'ASR_PRIMARY',
    operation: 'transcription',
    provider: 'openai',
    model_id: 'gpt-transcribe',
    fixture_id: CANARY_ASR_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-transcribe', 'transcription'),
    max_output_tokens: 0,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 3. gpt-5.6-luna GENERATE (FIX-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'openai',
    model_id: 'gpt-5.6-luna',
    fixture_id: CANARY_GEN_GENERATE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-luna', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 4. gpt-5.6-luna ANALYZE (FIX-KO-02)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'practice_analysis',
    provider: 'openai',
    model_id: 'gpt-5.6-luna',
    fixture_id: CANARY_GEN_ANALYZE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-luna', 'practice_analysis'),
    max_output_tokens: 1000,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 5. claude-haiku-4-5-20251001 GENERATE (FIX-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'anthropic',
    model_id: 'claude-haiku-4-5-20251001',
    fixture_id: CANARY_GEN_GENERATE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-haiku-4-5-20251001', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 6. claude-haiku-4-5-20251001 ANALYZE (FIX-KO-02)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'practice_analysis',
    provider: 'anthropic',
    model_id: 'claude-haiku-4-5-20251001',
    fixture_id: CANARY_GEN_ANALYZE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-haiku-4-5-20251001', 'practice_analysis'),
    max_output_tokens: 1000,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 7. claude-sonnet-5 GENERATE (FIX-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'anthropic',
    model_id: 'claude-sonnet-5',
    fixture_id: CANARY_GEN_GENERATE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-sonnet-5', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 8. claude-sonnet-5 ANALYZE (FIX-KO-02)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'practice_analysis',
    provider: 'anthropic',
    model_id: 'claude-sonnet-5',
    fixture_id: CANARY_GEN_ANALYZE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('anthropic', 'claude-sonnet-5', 'practice_analysis'),
    max_output_tokens: 1000,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 9. gpt-5.6-sol GENERATE (FIX-KO-01)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'answer_generation',
    provider: 'openai',
    model_id: 'gpt-5.6-sol',
    fixture_id: CANARY_GEN_GENERATE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-sol', 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  });

  // 10. gpt-5.6-sol ANALYZE (FIX-KO-02)
  calls.push({
    call_index: index++,
    call_group: 'GEN_CANARY',
    operation: 'practice_analysis',
    provider: 'openai',
    model_id: 'gpt-5.6-sol',
    fixture_id: CANARY_GEN_ANALYZE_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('openai', 'gpt-5.6-sol', 'practice_analysis'),
    max_output_tokens: 1000,
    is_stateless: true,
    automatic_retries: 0,
  });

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

export async function runStage1Benchmark(options: Stage1RunnerOptions & { canary: true }): Promise<CanaryRunSummary>;
export async function runStage1Benchmark(options: Stage1RunnerOptions & { canary?: false }): Promise<Stage1RunSummary>;
export async function runStage1Benchmark(options: Stage1RunnerOptions): Promise<Stage1RunSummary | CanaryRunSummary>;
export async function runStage1Benchmark(
  options: Stage1RunnerOptions
): Promise<Stage1RunSummary | CanaryRunSummary> {
  if (options.canary) {
    return runStage1CanaryBenchmark(options);
  }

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

// =========================================================================
// 6. Request Builders & Single Call Executor (Shared between Canary & Full)
// =========================================================================
export function buildOpenAiTranscriptionFormData(
  call: Stage1CallSpec,
  audio: Stage1LoadedAudioFixture
): { formData: FormData; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (call.model_id !== modelSpec.model_id) {
    throw new Error(`Model ID mismatch: registry=${modelSpec.model_id}, outbound=${call.model_id}`);
  }
  if (call.model_id.includes('preview') || call.model_id.includes('whisper')) {
    throw new Error(`Prohibited model alias used: ${call.model_id}`);
  }

  const fileBuffer = fs.readFileSync(audio.file_path);
  const formData = new FormData();
  const blob = new Blob([fileBuffer], { type: 'audio/m4a' });
  formData.append('file', blob, `${audio.fixture_id}.m4a`);
  formData.append('model', call.model_id);

  return {
    formData,
    endpoint: 'https://api.openai.com/v1/audio/transcriptions',
  };
}

export function buildOpenAiResponsesPayload(
  call: Stage1CallSpec,
  textFixture: BenchmarkFixture
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (call.model_id !== modelSpec.model_id) {
    throw new Error(`Model ID mismatch: registry=${modelSpec.model_id}, outbound=${call.model_id}`);
  }
  if (call.model_id.includes('preview') || call.model_id.includes('whisper')) {
    throw new Error(`Prohibited model alias used: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let schemaName: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    if (call.contract_version === 'v2') {
      schemaName = 'answer_generation_v2';
      jsonSchema = buildProviderAnswerGenerationSchema('openai', 'v2');
      systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
    } else {
      schemaName = 'answer_generation';
      jsonSchema = buildProviderAnswerGenerationSchema('openai', 'v1');
      systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT;
      userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser Story: ${textFixture.raw_input}`;
    }
  } else {
    schemaName = 'practice_analysis';
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload = {
    model: call.model_id,
    input: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    store: false,
    reasoning: { effort: 'none' },
    max_output_tokens: maxTokens,
    text: {
      format: {
        type: 'json_schema',
        name: schemaName,
        strict: true,
        schema: jsonSchema,
      },
    },
  };

  return {
    payload,
    endpoint: 'https://api.openai.com/v1/responses',
  };
}

export function buildAnthropicMessagesPayload(
  call: Stage1CallSpec,
  textFixture: BenchmarkFixture
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (call.model_id !== modelSpec.model_id) {
    throw new Error(`Model ID mismatch: registry=${modelSpec.model_id}, outbound=${call.model_id}`);
  }
  if (call.model_id.includes('preview') || call.model_id.includes('whisper')) {
    throw new Error(`Prohibited model alias used: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    if (call.contract_version === 'v2') {
      jsonSchema = buildProviderAnswerGenerationSchema('anthropic', 'v2');
      systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
    } else {
      jsonSchema = buildProviderAnswerGenerationSchema('anthropic', 'v1');
      systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT;
      userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser Story: ${textFixture.raw_input}`;
    }
  } else {
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload: any = {
    model: call.model_id,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [
      { role: 'user', content: userContent },
    ],
    output_config: {
      format: {
        type: 'json_schema',
        schema: jsonSchema,
      },
    },
  };

  if (call.model_id === 'claude-sonnet-5') {
    payload.thinking = { type: 'disabled' };
  }

  return {
    payload,
    endpoint: 'https://api.anthropic.com/v1/messages',
  };
}

// =========================================================================
// DeepSeek Responses API Contract & Payload Builder (Research Only Preflight)
// =========================================================================
export const DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
export const DEEPSEEK_RESPONSES_ENDPOINT = 'https://api.deepseek.com/responses';
export const DEEPSEEK_MODELS_ENDPOINT = 'https://api.deepseek.com/models';
export const DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX = 4 as const;
export const DEEPSEEK_CANARY_PROPOSED_SUBCAP_USD = 0.05;
export const DEEPSEEK_CANARY_ESTIMATED_COST_USD = 0.01621;

export function buildDeepSeekResponsesPayload(
  call: Stage1CallSpec | DeepSeekPlannedCanaryCall,
  textFixture: BenchmarkFixture
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (modelSpec.product_eligibility !== 'RESEARCH_ONLY') {
    throw new Error(`DeepSeek model must be marked RESEARCH_ONLY: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let schemaName: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    schemaName = 'answer_generation_v2';
    jsonSchema = buildProviderAnswerGenerationSchema('deepseek', 'v2');
    systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
    const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
  } else {
    schemaName = 'practice_analysis';
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload = {
    model: call.model_id,
    input: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    store: false,
    reasoning: { effort: 'none' },
    max_output_tokens: maxTokens,
    text: {
      format: {
        type: 'json_schema',
        name: schemaName,
        schema: jsonSchema,
      },
    },
  };

  return {
    payload,
    endpoint: DEEPSEEK_RESPONSES_ENDPOINT,
  };
}

// =========================================================================
// Challenger Chat Completions Payload Builders (Mistral, Groq, Alibaba/Qwen)
// =========================================================================
export const MISTRAL_BASE_URL = 'https://api.mistral.ai';
export const MISTRAL_CHAT_ENDPOINT = 'https://api.mistral.ai/v1/chat/completions';
export const MISTRAL_MODELS_ENDPOINT = 'https://api.mistral.ai/v1/models';

export const GROQ_BASE_URL = 'https://api.groq.com';
export const GROQ_CHAT_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODELS_ENDPOINT = 'https://api.groq.com/openai/v1/models';

export const ALIBABA_DEFAULT_BASE_URL = 'https://dashscope-intl.aliyuncs.com';
export const ALIBABA_BASE_URL = 'https://dashscope-intl.aliyuncs.com';
export const ALIBABA_CHAT_ENDPOINT = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions';
export const ALIBABA_MODELS_ENDPOINT = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models';

export function resolveAlibabaEndpoint(
  workspaceId?: string,
  customBaseUrl?: string
): {
  baseUrl: string;
  chatEndpoint: string;
  modelsEndpoint: string;
  isWorkspaceSpecific: boolean;
} {
  const ws = workspaceId ?? process.env.ALIBABA_WORKSPACE_ID ?? process.env.DASHSCOPE_WORKSPACE_ID;
  const custom = customBaseUrl ?? process.env.ALIBABA_BASE_URL ?? process.env.DASHSCOPE_BASE_URL;

  if (custom) {
    const cleanBase = custom.replace(/\/+$/, '');
    return {
      baseUrl: cleanBase,
      chatEndpoint: `${cleanBase}/compatible-mode/v1/chat/completions`,
      modelsEndpoint: `${cleanBase}/compatible-mode/v1/models`,
      isWorkspaceSpecific: Boolean(ws),
    };
  }

  if (ws && ws.trim().length > 0) {
    const cleanWs = ws.trim();
    const wsBase = `https://${cleanWs}.ap-southeast-1.maas.aliyuncs.com`;
    return {
      baseUrl: wsBase,
      chatEndpoint: `${wsBase}/compatible-mode/v1/chat/completions`,
      modelsEndpoint: `${wsBase}/compatible-mode/v1/models`,
      isWorkspaceSpecific: true,
    };
  }

  return {
    baseUrl: ALIBABA_DEFAULT_BASE_URL,
    chatEndpoint: `${ALIBABA_DEFAULT_BASE_URL}/compatible-mode/v1/chat/completions`,
    modelsEndpoint: `${ALIBABA_DEFAULT_BASE_URL}/compatible-mode/v1/models`,
    isWorkspaceSpecific: false,
  };
}

export function buildMistralChatPayload(
  call: Stage1CallSpec | ChallengerPlannedCanaryCall,
  textFixture: BenchmarkFixture
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (modelSpec.product_eligibility !== 'RESEARCH_ONLY') {
    throw new Error(`Mistral challenger model must be marked RESEARCH_ONLY: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let schemaName: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    schemaName = 'answer_generation_v2';
    jsonSchema = buildProviderAnswerGenerationSchema('mistral', 'v2');
    systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
    const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
  } else {
    schemaName = 'practice_analysis';
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload = {
    model: call.model_id,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    reasoning_effort: 'none',
    max_tokens: maxTokens,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: schemaName,
        schema: jsonSchema,
        strict: true,
      },
    },
  };

  return {
    payload,
    endpoint: MISTRAL_CHAT_ENDPOINT,
  };
}

export function buildGroqChatPayload(
  call: Stage1CallSpec | ChallengerPlannedCanaryCall,
  textFixture: BenchmarkFixture
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (modelSpec.product_eligibility !== 'RESEARCH_ONLY') {
    throw new Error(`Groq challenger model must be marked RESEARCH_ONLY: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let schemaName: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    schemaName = 'answer_generation_v2';
    jsonSchema = buildProviderAnswerGenerationSchema('groq', 'v2');
    systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
    const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
  } else {
    schemaName = 'practice_analysis';
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload = {
    model: call.model_id,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    reasoning_effort: 'low',
    max_tokens: maxTokens,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: schemaName,
        strict: true,
        schema: jsonSchema,
      },
    },
  };

  return {
    payload,
    endpoint: GROQ_CHAT_ENDPOINT,
  };
}

export function buildQwenChatPayload(
  call: Stage1CallSpec | ChallengerPlannedCanaryCall,
  textFixture: BenchmarkFixture,
  workspaceId?: string
): { payload: any; endpoint: string } {
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);
  if (modelSpec.product_eligibility !== 'RESEARCH_ONLY') {
    throw new Error(`Qwen challenger model must be marked RESEARCH_ONLY: ${call.model_id}`);
  }

  const profile = getStage1ExecutionProfile(call.model_id, call.operation);
  const maxTokens = 'max_output_tokens' in profile ? profile.max_output_tokens : profile.max_tokens;

  let systemPrompt: string;
  let userContent: string;
  let schemaName: string;
  let jsonSchema: any;

  if (call.operation === 'answer_generation') {
    schemaName = 'answer_generation_v2';
    jsonSchema = buildProviderAnswerGenerationSchema('alibaba', 'v2');
    systemPrompt = ANSWER_GENERATION_SYSTEM_PROMPT_V2;
    const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\n\nUser Story Sentences (0-based indices for evidence_ref):\n${userStorySentences.map((s, idx) => `[${idx}] ${s}`).join('\n')}`;
  } else {
    schemaName = 'practice_analysis';
    jsonSchema = PRACTICE_ANALYSIS_JSON_SCHEMA;
    systemPrompt = PRACTICE_ANALYSIS_SYSTEM_PROMPT;
    userContent = `Question (EN): ${textFixture.presented_question.promptEn}\nQuestion (KO): ${textFixture.presented_question.promptKo}\nUser\'s Spoken Practice: ${textFixture.raw_input}`;
  }

  const payload = {
    model: call.model_id,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    enable_thinking: false,
    max_tokens: maxTokens,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: schemaName,
        schema: jsonSchema,
        strict: true,
      },
    },
  };

  const endpointConfig = resolveAlibabaEndpoint(workspaceId);

  return {
    payload,
    endpoint: endpointConfig.chatEndpoint,
  };
}

export interface ApiCallExecutionResult {
  costUsd: number;
  telemetry: TelemetryLog;
  httpStatus: number;
  success: boolean;
  schemaValid: boolean;
  contractValid: boolean;
  errorTaxonomy: string;
  errorMessage?: string;
  inputTokens: number;
  outputTokens: number;
  endpoint: string;
  rawText?: string;
  parsedOutput?: any;
  rawModelOutput?: any;
  asrEvaluation?: any;
}

/**
 * Single call executor using native fetch with zero retries.
 */
export async function executeRealApiCall(
  call: Stage1CallSpec,
  audioFixtures: Stage1LoadedAudioFixture[]
): Promise<ApiCallExecutionResult> {
  const startTime = Date.now();
  const modelSpec = BENCHMARK_MODEL_REGISTRY_V1.find(m => m.model_id === call.model_id);
  if (!modelSpec) throw new Error(`Model not found in registry: ${call.model_id}`);

  // ASR Operation
  if (call.operation === 'transcription') {
    const audio = audioFixtures.find(a => a.fixture_id === call.fixture_id);
    if (!audio) throw new Error(`Audio fixture missing: ${call.fixture_id}`);

    const { formData, endpoint } = buildOpenAiTranscriptionFormData(call, audio);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: formData,
    });

    const latency = Date.now() - startTime;
    const httpStatus = response.status;

    if (!response.ok) {
      const errText = await response.text();
      let errorTaxonomy = 'HTTP_ERROR';
      if (httpStatus === 401 || httpStatus === 403) errorTaxonomy = 'AUTH_ERROR';
      else if (httpStatus === 429) errorTaxonomy = 'RATE_LIMIT_ERROR';
      else if (errText.includes('billing') || errText.includes('quota') || httpStatus === 402) errorTaxonomy = 'BILLING_ERROR';

      return {
        costUsd: 0,
        telemetry: {
          provider: 'openai',
          model: call.model_id,
          operation: 'transcription',
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          error_code: `HTTP_${httpStatus}`,
        },
        httpStatus,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy,
        errorMessage: `OpenAI ASR error (${httpStatus}): ${errText.slice(0, 300)}`,
        inputTokens: 0,
        outputTokens: 0,
        endpoint,
      };
    }

    const data = await response.json();
    const candidateTranscript = data.text || '';
    const isNonEmpty = typeof candidateTranscript === 'string' && candidateTranscript.trim().length > 0;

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

    const pricePerMin = modelSpec.pricing.per_minute_usd ?? 0.006;
    const durationSec = audio.duration_target_sec || 14;
    const cost = Number(((durationSec / 60) * pricePerMin).toFixed(6));
    const success = isNonEmpty && asrEval.status !== 'CRITICAL_FAIL';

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
        success_or_failure: success ? 'success' : 'failure',
        schema_validation_result: isNonEmpty ? 'passed' : 'failed',
        actual_provider_cost: cost,
      },
      httpStatus: 200,
      success,
      schemaValid: isNonEmpty,
      contractValid: isNonEmpty,
      errorTaxonomy: success ? 'NONE' : (isNonEmpty ? 'ASR_ACCURACY_FAILURE' : 'EMPTY_TRANSCRIPT'),
      errorMessage: success ? undefined : (isNonEmpty ? 'ASR critical accuracy failure' : 'Empty transcript returned'),
      inputTokens: 0,
      outputTokens: 0,
      endpoint,
      rawText: candidateTranscript,
      parsedOutput: data,
      asrEvaluation: asrEval,
    };
  }

  // GEN Operations
  const textFixture = resolveTextFixture(call.fixture_id);
  if (!textFixture) throw new Error(`Text fixture missing: ${call.fixture_id}`);

  if (call.provider === 'openai') {
    const { payload, endpoint } = buildOpenAiResponsesPayload(call, textFixture);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    const httpStatus = response.status;

    if (!response.ok) {
      const errText = await response.text();
      let errorTaxonomy = 'HTTP_ERROR';
      if (httpStatus === 401 || httpStatus === 403) errorTaxonomy = 'AUTH_ERROR';
      else if (httpStatus === 429) errorTaxonomy = 'RATE_LIMIT_ERROR';
      else if (errText.includes('billing') || errText.includes('quota') || httpStatus === 402) errorTaxonomy = 'BILLING_ERROR';

      return {
        costUsd: 0,
        telemetry: {
          provider: 'openai',
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          error_code: `HTTP_${httpStatus}`,
        },
        httpStatus,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy,
        errorMessage: `OpenAI Responses GEN error (${httpStatus}): ${errText.slice(0, 300)}`,
        inputTokens: 0,
        outputTokens: 0,
        endpoint,
      };
    }

    const data = await response.json();
    const usage = data.usage || {};
    const inTokens = usage.input_tokens || usage.prompt_tokens || 0;
    const outTokens = usage.output_tokens || usage.completion_tokens || 0;
    const inCost = (inTokens / 1_000_000) * (modelSpec.pricing.input_per_million_tokens_usd ?? 1.0);
    const outCost = (outTokens / 1_000_000) * (modelSpec.pricing.output_per_million_tokens_usd ?? 5.0);
    const cost = Number((inCost + outCost).toFixed(6));

    // Extract text from Responses API output
    let textContent = data.output_text || '';
    if (!textContent && Array.isArray(data.output)) {
      for (const item of data.output) {
        if (item.type === 'message' && Array.isArray(item.content)) {
          for (const c of item.content) {
            if (c.type === 'output_text' && c.text) {
              textContent += c.text;
            } else if (c.text) {
              textContent += c.text;
            }
          }
        }
      }
    }

    let parsed: any;
    let parseError: string | undefined;
    try {
      parsed = JSON.parse(textContent);
    } catch (e: any) {
      parseError = e.message;
    }

    if (!parsed || parseError) {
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
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy: 'PARSE_ERROR',
        errorMessage: `Failed to parse output JSON: ${parseError}`,
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
      };
    }

    if (call.operation === 'answer_generation' && call.contract_version === 'v2') {
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      const materializeRes = materializeAnswerGeneration(parsed, userStorySentences, {
        requestId: `req_${call.fixture_id}`,
        promptEn: textFixture.presented_question.promptEn,
        promptKo: textFixture.presented_question.promptKo,
        taskType: textFixture.task,
        originalStoryText: textFixture.raw_input,
        requestedStyle: 'rich',
      });

      const success = materializeRes.valid;
      const contractValid = materializeRes.valid;
      const schemaValid = Boolean(
        parsed &&
        typeof parsed === 'object' &&
        parsed.schema_version === '2.0' &&
        parsed.status === 'ready' &&
        Array.isArray(parsed.recommended_answer_sentences) &&
        parsed.recommended_answer_sentences.length > 0
      );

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
          success_or_failure: success ? 'success' : 'failure',
          schema_validation_result: schemaValid ? 'passed' : 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success,
        schemaValid,
        contractValid,
        errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
        errorMessage: success ? undefined : materializeRes.errors.join('; '),
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
        parsedOutput: success ? materializeRes.productOutput : parsed,
        rawModelOutput: parsed,
      };
    }

    const validationRes = call.operation === 'answer_generation'
      ? validateAnswerGenerationOutput(parsed)
      : validatePracticeAnalysisOutput(parsed);

    const success = validationRes.valid;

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
        success_or_failure: success ? 'success' : 'failure',
        schema_validation_result: success ? 'passed' : 'failed',
        actual_input_tokens: inTokens,
        actual_output_tokens: outTokens,
        actual_provider_cost: cost,
      },
      httpStatus: 200,
      success,
      schemaValid: success,
      contractValid: success,
      errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
      errorMessage: success ? undefined : validationRes.errors.join('; '),
      inputTokens: inTokens,
      outputTokens: outTokens,
      endpoint,
      rawText: textContent,
      parsedOutput: parsed,
    };
  } else if (call.provider === 'anthropic') {
    // Anthropic GEN
    const { payload, endpoint } = buildAnthropicMessagesPayload(call, textFixture);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': `${process.env.ANTHROPIC_API_KEY}`,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    const httpStatus = response.status;

    if (!response.ok) {
      const errText = await response.text();
      let errorTaxonomy = 'HTTP_ERROR';
      if (httpStatus === 401 || httpStatus === 403) errorTaxonomy = 'AUTH_ERROR';
      else if (httpStatus === 429) errorTaxonomy = 'RATE_LIMIT_ERROR';
      else if (errText.includes('credit') || errText.includes('billing') || httpStatus === 402) errorTaxonomy = 'BILLING_ERROR';

      return {
        costUsd: 0,
        telemetry: {
          provider: 'anthropic',
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          error_code: `HTTP_${httpStatus}`,
        },
        httpStatus,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy,
        errorMessage: `Anthropic GEN error (${httpStatus}): ${errText.slice(0, 300)}`,
        inputTokens: 0,
        outputTokens: 0,
        endpoint,
      };
    }

    const data = await response.json();
    const usage = data.usage || {};
    const inTokens = usage.input_tokens || 0;
    const outTokens = usage.output_tokens || 0;
    const inCost = (inTokens / 1_000_000) * (modelSpec.pricing.input_per_million_tokens_usd ?? 1.0);
    const outCost = (outTokens / 1_000_000) * (modelSpec.pricing.output_per_million_tokens_usd ?? 5.0);
    const cost = Number((inCost + outCost).toFixed(6));

    let textContent = '';
    if (Array.isArray(data.content)) {
      for (const c of data.content) {
        if (c.type === 'text' && c.text) {
          textContent += c.text;
        }
      }
    }

    let parsed: any;
    let parseError: string | undefined;
    try {
      parsed = JSON.parse(textContent);
    } catch (e: any) {
      parseError = e.message;
    }

    if (!parsed || parseError) {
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
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy: 'PARSE_ERROR',
        errorMessage: `Failed to parse output JSON: ${parseError}`,
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
      };
    }

    if (call.operation === 'answer_generation' && call.contract_version === 'v2') {
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      const materializeRes = materializeAnswerGeneration(parsed, userStorySentences, {
        requestId: `req_${call.fixture_id}`,
        promptEn: textFixture.presented_question.promptEn,
        promptKo: textFixture.presented_question.promptKo,
        taskType: textFixture.task,
        originalStoryText: textFixture.raw_input,
        requestedStyle: 'rich',
      });

      const success = materializeRes.valid;
      const contractValid = materializeRes.valid;
      const schemaValid = Boolean(
        parsed &&
        typeof parsed === 'object' &&
        parsed.schema_version === '2.0' &&
        parsed.status === 'ready' &&
        Array.isArray(parsed.recommended_answer_sentences) &&
        parsed.recommended_answer_sentences.length > 0
      );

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
          success_or_failure: success ? 'success' : 'failure',
          schema_validation_result: schemaValid ? 'passed' : 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success,
        schemaValid,
        contractValid,
        errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
        errorMessage: success ? undefined : materializeRes.errors.join('; '),
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
        parsedOutput: success ? materializeRes.productOutput : parsed,
        rawModelOutput: parsed,
      };
    }

    const validationRes = call.operation === 'answer_generation'
      ? validateAnswerGenerationOutput(parsed)
      : validatePracticeAnalysisOutput(parsed);

    const success = validationRes.valid;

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
        success_or_failure: success ? 'success' : 'failure',
        schema_validation_result: success ? 'passed' : 'failed',
        actual_input_tokens: inTokens,
        actual_output_tokens: outTokens,
        actual_provider_cost: cost,
      },
      httpStatus: 200,
      success,
      schemaValid: success,
      contractValid: success,
      errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
      errorMessage: success ? undefined : validationRes.errors.join('; '),
      inputTokens: inTokens,
      outputTokens: outTokens,
      endpoint,
      rawText: textContent,
      parsedOutput: parsed,
    };
  } else if (call.provider === 'deepseek') {
    // DeepSeek Responses GEN (Research Only)
    const { payload, endpoint } = buildDeepSeekResponsesPayload(call, textFixture);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    const httpStatus = response.status;

    if (!response.ok) {
      const errText = await response.text();
      let errorTaxonomy = 'HTTP_ERROR';
      if (httpStatus === 401 || httpStatus === 403) errorTaxonomy = 'AUTH_ERROR';
      else if (httpStatus === 429) errorTaxonomy = 'RATE_LIMIT_ERROR';
      else if (errText.includes('insufficient_balance') || errText.includes('billing') || errText.includes('quota') || httpStatus === 402) errorTaxonomy = 'BILLING_ERROR';

      return {
        costUsd: 0,
        telemetry: {
          provider: 'deepseek',
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          error_code: `HTTP_${httpStatus}`,
        },
        httpStatus,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy,
        errorMessage: `DeepSeek Responses GEN error (${httpStatus}): ${errText.slice(0, 300)}`,
        inputTokens: 0,
        outputTokens: 0,
        endpoint,
      };
    }

    const data = await response.json();
    const usage = data.usage || {};
    const inTokens = usage.input_tokens || usage.prompt_tokens || 0;
    const outTokens = usage.output_tokens || usage.completion_tokens || 0;
    const inCost = (inTokens / 1_000_000) * (modelSpec.pricing.input_per_million_tokens_usd ?? 0.30);
    const outCost = (outTokens / 1_000_000) * (modelSpec.pricing.output_per_million_tokens_usd ?? 1.20);
    const cost = Number((inCost + outCost).toFixed(6));

    let textContent = data.output_text || '';
    if (!textContent && Array.isArray(data.output)) {
      for (const item of data.output) {
        if (item.type === 'message' && Array.isArray(item.content)) {
          for (const c of item.content) {
            if (c.type === 'output_text' && c.text) {
              textContent += c.text;
            } else if (c.text) {
              textContent += c.text;
            }
          }
        }
      }
    }
    if (!textContent && data.choices && Array.isArray(data.choices) && data.choices[0]?.message?.content) {
      textContent = data.choices[0].message.content;
    }

    let parsed: any;
    let parseError: string | undefined;
    try {
      parsed = JSON.parse(textContent);
    } catch (e: any) {
      parseError = e.message;
    }

    if (!parsed || parseError) {
      return {
        costUsd: cost,
        telemetry: {
          provider: 'deepseek',
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy: 'PARSE_ERROR',
        errorMessage: `Failed to parse output JSON: ${parseError}`,
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
      };
    }

    if (call.operation === 'answer_generation') {
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      const materializeRes = materializeAnswerGeneration(parsed, userStorySentences, {
        requestId: `req_${call.fixture_id}`,
        promptEn: textFixture.presented_question.promptEn,
        promptKo: textFixture.presented_question.promptKo,
        taskType: textFixture.task,
        originalStoryText: textFixture.raw_input,
        requestedStyle: 'rich',
      });

      const success = materializeRes.valid;
      const contractValid = materializeRes.valid;
      const schemaValid = Boolean(
        parsed &&
        typeof parsed === 'object' &&
        parsed.schema_version === '2.0' &&
        parsed.status === 'ready' &&
        Array.isArray(parsed.recommended_answer_sentences) &&
        parsed.recommended_answer_sentences.length > 0
      );

      return {
        costUsd: cost,
        telemetry: {
          provider: 'deepseek',
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: success ? 'success' : 'failure',
          schema_validation_result: schemaValid ? 'passed' : 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success,
        schemaValid,
        contractValid,
        errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
        errorMessage: success ? undefined : materializeRes.errors.join('; '),
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
        parsedOutput: success ? materializeRes.productOutput : parsed,
        rawModelOutput: parsed,
      };
    }

    const validationRes = validatePracticeAnalysisOutput(parsed);
    const success = validationRes.valid;

    return {
      costUsd: cost,
      telemetry: {
        provider: 'deepseek',
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: success ? 'success' : 'failure',
        schema_validation_result: success ? 'passed' : 'failed',
        actual_input_tokens: inTokens,
        actual_output_tokens: outTokens,
        actual_provider_cost: cost,
      },
      httpStatus: 200,
      success,
      schemaValid: success,
      contractValid: success,
      errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
      errorMessage: success ? undefined : validationRes.errors.join('; '),
      inputTokens: inTokens,
      outputTokens: outTokens,
      endpoint,
      rawText: textContent,
      parsedOutput: parsed,
    };
  } else if (call.provider === 'mistral' || call.provider === 'groq' || call.provider === 'alibaba') {
    let payload: any;
    let endpoint: string;
    let apiKey: string;

    if (call.provider === 'mistral') {
      const res = buildMistralChatPayload(call, textFixture);
      payload = res.payload;
      endpoint = res.endpoint;
      apiKey = process.env.MISTRAL_API_KEY ?? '';
    } else if (call.provider === 'groq') {
      const res = buildGroqChatPayload(call, textFixture);
      payload = res.payload;
      endpoint = res.endpoint;
      apiKey = process.env.GROQ_API_KEY ?? '';
    } else {
      const res = buildQwenChatPayload(call, textFixture);
      payload = res.payload;
      endpoint = res.endpoint;
      apiKey = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY) ?? '';
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const latency = Date.now() - startTime;
    const httpStatus = response.status;

    if (!response.ok) {
      const errText = await response.text();
      let errorTaxonomy = 'HTTP_ERROR';
      if (httpStatus === 401 || httpStatus === 403) errorTaxonomy = 'AUTH_ERROR';
      else if (httpStatus === 429) errorTaxonomy = 'RATE_LIMIT_ERROR';
      else if (errText.includes('insufficient_balance') || errText.includes('billing') || errText.includes('quota') || httpStatus === 402) errorTaxonomy = 'BILLING_ERROR';

      return {
        costUsd: 0,
        telemetry: {
          provider: call.provider,
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          error_code: `HTTP_${httpStatus}`,
        },
        httpStatus,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy,
        errorMessage: `${call.provider} Chat Completions GEN error (${httpStatus}): ${errText.slice(0, 300)}`,
        inputTokens: 0,
        outputTokens: 0,
        endpoint,
      };
    }

    const data = await response.json();
    const usage = data.usage || {};
    const inTokens = usage.prompt_tokens || usage.input_tokens || 0;
    const outTokens = usage.completion_tokens || usage.output_tokens || 0;
    const inCost = (inTokens / 1_000_000) * (modelSpec.pricing.input_per_million_tokens_usd ?? 0.0);
    const outCost = (outTokens / 1_000_000) * (modelSpec.pricing.output_per_million_tokens_usd ?? 0.0);
    const cost = Number((inCost + outCost).toFixed(6));

    let textContent = data.choices?.[0]?.message?.content || '';

    let parsed: any;
    let parseError: string | undefined;
    try {
      parsed = JSON.parse(textContent);
    } catch (e: any) {
      parseError = e.message;
    }

    if (!parsed || parseError) {
      return {
        costUsd: cost,
        telemetry: {
          provider: call.provider,
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: 'failure',
          schema_validation_result: 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success: false,
        schemaValid: false,
        contractValid: false,
        errorTaxonomy: 'PARSE_ERROR',
        errorMessage: `Failed to parse output JSON: ${parseError}`,
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
      };
    }

    if (call.operation === 'answer_generation') {
      const userStorySentences = splitDeterministicSentences(textFixture.raw_input);
      const materializeRes = materializeAnswerGeneration(parsed, userStorySentences, {
        requestId: `req_${call.fixture_id}`,
        promptEn: textFixture.presented_question.promptEn,
        promptKo: textFixture.presented_question.promptKo,
        taskType: textFixture.task,
        originalStoryText: textFixture.raw_input,
        requestedStyle: 'rich',
      });

      const success = materializeRes.valid;
      const contractValid = materializeRes.valid;
      const schemaValid = Boolean(
        parsed &&
        typeof parsed === 'object' &&
        parsed.schema_version === '2.0' &&
        parsed.status === 'ready' &&
        Array.isArray(parsed.recommended_answer_sentences) &&
        parsed.recommended_answer_sentences.length > 0
      );

      return {
        costUsd: cost,
        telemetry: {
          provider: call.provider,
          model: call.model_id,
          operation: call.operation,
          started_at: new Date(startTime).toISOString(),
          finished_at: new Date().toISOString(),
          latency_ms: latency,
          retry_count: 0,
          success_or_failure: success ? 'success' : 'failure',
          schema_validation_result: schemaValid ? 'passed' : 'failed',
          actual_input_tokens: inTokens,
          actual_output_tokens: outTokens,
          actual_provider_cost: cost,
        },
        httpStatus: 200,
        success,
        schemaValid,
        contractValid,
        errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
        errorMessage: success ? undefined : materializeRes.errors.join('; '),
        inputTokens: inTokens,
        outputTokens: outTokens,
        endpoint,
        rawText: textContent,
        parsedOutput: success ? materializeRes.productOutput : parsed,
        rawModelOutput: parsed,
      };
    }

    const validationRes = validatePracticeAnalysisOutput(parsed);
    const success = validationRes.valid;

    return {
      costUsd: cost,
      telemetry: {
        provider: call.provider,
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: success ? 'success' : 'failure',
        schema_validation_result: success ? 'passed' : 'failed',
        actual_input_tokens: inTokens,
        actual_output_tokens: outTokens,
        actual_provider_cost: cost,
      },
      httpStatus: 200,
      success,
      schemaValid: success,
      contractValid: success,
      errorTaxonomy: success ? 'NONE' : 'CONTRACT_INVALID',
      errorMessage: success ? undefined : validationRes.errors.join('; '),
      inputTokens: inTokens,
      outputTokens: outTokens,
      endpoint,
      rawText: textContent,
      parsedOutput: parsed,
    };
  } else {
    throw new Error(`Unsupported provider: ${(call as any).provider}`);
  }
}

// =========================================================================
// 7. Stage 1 Canary Benchmark Runner (10 Calls, $0.25 Subcap)
// =========================================================================
export interface CanaryCallResult {
  readonly call_index: number;
  readonly operation: PipelineOperation;
  readonly fixture_id: string;
  readonly provider: 'openai' | 'anthropic' | 'deepseek' | 'mistral' | 'groq' | 'alibaba' | ModelProvider;
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly error_taxonomy: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
}

export type CanaryExecutionVerdict =
  | 'CANARY_DRY_RUN_READY'
  | 'CANARY_PASS'
  | 'CANARY_FAILED_CONTRACT'
  | 'CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface CanaryRunSummary {
  readonly is_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: CanaryExecutionVerdict;
  readonly canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly budget_cap_usd: number;
  readonly observed_usage_estimated_cost_usd: number;
  readonly failed_request_cost_unknown_or_zero_usd: number;
  readonly runner_estimated_total_cost_usd: number;
  readonly total_estimated_cost_usd: number;
  readonly remaining_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 10;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly full_stage1_allowed: boolean;
  readonly matrix_breakdown: Stage1CanaryMatrixBreakdown;
  readonly gold_manifest_sha256?: string;
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly calls: CanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1CanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<CanaryRunSummary> {
  const runId = options.runId ?? `stage1_canary_${Date.now()}`;
  const canaryCapUsd = CANARY_BUDGET_CAP_USD;
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD;
  const historicSpendUsd = STAGE1_HISTORIC_SPEND_USD;
  const matrixBreakdown = getStage1CanaryMatrixBreakdown();

  // 1. Run Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight(options);

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      budget_cap_usd: stage1TotalCapUsd,
      observed_usage_estimated_cost_usd: 0,
      failed_request_cost_unknown_or_zero_usd: 0,
      runner_estimated_total_cost_usd: 0,
      total_estimated_cost_usd: 0,
      remaining_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 10,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      full_stage1_allowed: false,
      matrix_breakdown: matrixBreakdown,
      gold_manifest_sha256: preflight.gold_manifest_sha256,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build deterministic 10-call canary matrix
  const canaryCalls = buildStage1CanaryMatrix();
  if (canaryCalls.length !== CANARY_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid canary matrix size: expected ${CANARY_EXTERNAL_ATTEMPTS_MAX}, got ${canaryCalls.length}`);
  }

  // 3. Dry-Run Execution Mode
  if (options.dryRun) {
    let plannedCanaryCost = 0;
    for (const call of canaryCalls) {
      plannedCanaryCost += call.conservative_cost_reservation_usd;
    }
    const estimatedCanaryTotal = Number(plannedCanaryCost.toFixed(5));

    return {
      is_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'CANARY_DRY_RUN_READY',
      canary_subcap_usd: canaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      budget_cap_usd: stage1TotalCapUsd,
      observed_usage_estimated_cost_usd: 0,
      failed_request_cost_unknown_or_zero_usd: 0,
      runner_estimated_total_cost_usd: estimatedCanaryTotal,
      total_estimated_cost_usd: estimatedCanaryTotal,
      remaining_budget_usd: Number((stage1TotalCapUsd - (historicSpendUsd + estimatedCanaryTotal)).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 10,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      full_stage1_allowed: false,
      matrix_breakdown: matrixBreakdown,
      gold_manifest_sha256: preflight.gold_manifest_sha256,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Live Execution Mode
  let accumulatedCanaryCostUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const canaryResults: CanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of canaryCalls) {
    // Budget check before EVERY call: both canary subcap and total Stage 1 cap
    if (accumulatedCanaryCostUsd + call.conservative_cost_reservation_usd > canaryCapUsd) {
      stoppedByBudget = true;
      haltReason = `Canary sub-budget cap of $${canaryCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedCanaryCostUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedCanaryCostUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Canary: $${accumulatedCanaryCostUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedCanaryCostUsd += result.costUsd;
      logs.push(result.telemetry);

      const canaryRes: CanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation,
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
      };

      canaryResults.push(canaryRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal abort conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: CanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation,
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: call.provider === 'openai' ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      canaryResults.push(failRes);
      logs.push({
        provider: call.provider,
        model: call.model_id,
        operation: call.operation,
        started_at: new Date(startTime).toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: latency,
        retry_count: 0,
        success_or_failure: 'failure',
        schema_validation_result: 'failed',
        error_code: err.message,
      });

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Canary halted immediately due to fatal auth error: ${err.message}`;
        break;
      }
    }
  }

  // Determine Canary Verdict
  let executionVerdict: CanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === CANARY_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === CANARY_EXTERNAL_ATTEMPTS_MAX &&
    failedCalls === 0 &&
    contractValidCount === CANARY_EXTERNAL_ATTEMPTS_MAX
  ) {
    executionVerdict = 'CANARY_PASS';
  } else {
    executionVerdict = 'CANARY_FAILED_CONTRACT';
  }

  const fullStage1Allowed = executionVerdict === 'CANARY_PASS';
  const canarySpend = Number(accumulatedCanaryCostUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + canarySpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  const summary: CanaryRunSummary = {
    is_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    canary_subcap_usd: canaryCapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    canary_spend_usd: canarySpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    budget_cap_usd: stage1TotalCapUsd,
    observed_usage_estimated_cost_usd: canarySpend,
    failed_request_cost_unknown_or_zero_usd: 0,
    runner_estimated_total_cost_usd: canarySpend,
    total_estimated_cost_usd: canarySpend,
    remaining_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 10,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    full_stage1_allowed: fullStage1Allowed,
    matrix_breakdown: matrixBreakdown,
    gold_manifest_sha256: preflight.gold_manifest_sha256,
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    calls: canaryResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Canary Artifact (Git-ignored)
  const artifactsDir = path.resolve('artifacts', 'benchmark');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }
  const artifactPath = path.join(artifactsDir, `stage1_canary_${runId}.json`);
  fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');

  return summary;
}

// =========================================================================
// 8. Evidence Grounding Micro-Canary Runner (4 Calls, $0.10 Subcap)
// =========================================================================
export interface EvidenceCanaryCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation';
  readonly fixture_id: string;
  readonly provider: 'openai' | 'anthropic' | 'deepseek' | 'mistral' | 'groq' | 'alibaba' | ModelProvider;
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_quote_count: number;
  readonly evidence_grounding_pass: boolean;
  readonly error_taxonomy?: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly answer_snippet?: string;
  readonly quotes?: readonly string[];
}

export type EvidenceCanaryExecutionVerdict =
  | 'EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY'
  | 'EVIDENCE_GROUNDING_CANARY_PASS'
  | 'EVIDENCE_GROUNDING_CANARY_FAILED'
  | 'EVIDENCE_GROUNDING_CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface EvidenceCanaryRunSummary {
  readonly is_evidence_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: EvidenceCanaryExecutionVerdict;
  readonly micro_canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly micro_canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 4;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly evidence_grounding_pass_count: number;
  readonly full_stage1_resume_allowed: boolean;
  readonly canonical_completed_calls: number;
  readonly remaining_canonical_calls: 48;
  readonly matrix_breakdown: Stage1EvidenceCanaryMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_prompt_sha256: string;
    readonly schema_sha256: string;
    readonly execution_profile_version: string;
  };
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly calls: EvidenceCanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1EvidenceCanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<EvidenceCanaryRunSummary> {
  const runId = options.runId ?? `stage1_evidence_canary_${Date.now()}`;
  const microCanaryCapUsd = EVIDENCE_CANARY_BUDGET_CAP_USD;
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD;
  const historicSpendUsd = STAGE1_CUMULATIVE_HISTORIC_SPEND_USD;
  const matrixBreakdown = getStage1EvidenceCanaryMatrixBreakdown();
  const fingerprints = getPromptFingerprints();

  // 1. Run Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight(options);

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_evidence_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_grounding_pass_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build deterministic 4-call micro-canary matrix
  const microCalls = buildStage1EvidenceCanaryMatrix();
  if (microCalls.length !== EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid micro-canary matrix size: expected ${EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX}, got ${microCalls.length}`);
  }

  // 3. Dry-Run Execution Mode
  if (options.dryRun) {
    let plannedCost = 0;
    for (const call of microCalls) {
      plannedCost += call.conservative_cost_reservation_usd;
    }
    const estimatedTotal = Number(plannedCost.toFixed(5));

    return {
      is_evidence_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_grounding_pass_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Live Execution Mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let evidenceGroundingPassCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const microResults: EvidenceCanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of microCalls) {
    // Budget check before EVERY call: both micro-canary subcap and total Stage 1 cap
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > microCanaryCapUsd) {
      stoppedByBudget = true;
      haltReason = `Micro-canary sub-budget cap of $${microCanaryCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Micro: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      const coachNotes = result.parsedOutput?.coach_notes ?? [];
      const quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
      const evidenceQuoteCount = quotes.length;
      const isGroundingPass = result.contractValid;

      if (isGroundingPass) {
        evidenceGroundingPassCount++;
      }

      const microRes: EvidenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_quote_count: evidenceQuoteCount,
        evidence_grounding_pass: isGroundingPass,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
      };

      microResults.push(microRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal abort conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Micro-canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: EvidenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: call.provider === 'openai' ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_quote_count: 0,
        evidence_grounding_pass: false,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      microResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Micro-canary halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedMicroSpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedMicroSpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: EvidenceCanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'EVIDENCE_GROUNDING_CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    contractValidCount === EVIDENCE_CANARY_EXTERNAL_ATTEMPTS_MAX
  ) {
    executionVerdict = 'EVIDENCE_GROUNDING_CANARY_PASS';
  } else {
    executionVerdict = 'EVIDENCE_GROUNDING_CANARY_FAILED';
  }

  const fullStage1ResumeAllowed = executionVerdict === 'EVIDENCE_GROUNDING_CANARY_PASS';
  const canonicalCompleted = fullStage1ResumeAllowed ? 10 : 0;

  const summary: EvidenceCanaryRunSummary = {
    is_evidence_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    micro_canary_subcap_usd: microCanaryCapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    micro_canary_spend_usd: roundedMicroSpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 4,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    evidence_grounding_pass_count: evidenceGroundingPassCount,
    full_stage1_resume_allowed: fullStage1ResumeAllowed,
    canonical_completed_calls: canonicalCompleted,
    remaining_canonical_calls: 48,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    calls: microResults,
    logs,
    halt_reason: haltReason,
  };

  // 5. Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `stage1_evidence_canary_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write evidence canary run artifact: ${err.message}`);
  }

  return summary;
}

// =========================================================================
// 9. Evidence Reference Micro-Canary Runner (4 Calls, $0.10 Subcap)
// =========================================================================
export interface EvidenceReferenceCanaryCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation';
  readonly fixture_id: string;
  readonly provider: 'openai' | 'anthropic' | 'deepseek' | 'mistral' | 'groq' | 'alibaba' | ModelProvider;
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid: boolean;
  readonly materialization_success: boolean;
  readonly sentences_count: number;
  readonly evidence_quote_count: number;
  readonly error_taxonomy: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly answer_snippet?: string;
  readonly quotes?: string[];
  readonly raw_sentences?: string[];
  readonly raw_refs?: Array<{ source: string; sentence_index: number }>;
}

export type EvidenceReferenceCanaryExecutionVerdict =
  | 'EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY'
  | 'EVIDENCE_REFERENCE_CANARY_PASS'
  | 'EVIDENCE_REFERENCE_CANARY_FAILED'
  | 'EVIDENCE_REFERENCE_CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface EvidenceReferenceCanaryRunSummary {
  readonly is_evidence_reference_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: EvidenceReferenceCanaryExecutionVerdict;
  readonly micro_canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly micro_canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 4;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly evidence_ref_valid_count: number;
  readonly materialization_success_count: number;
  readonly full_stage1_resume_allowed: boolean;
  readonly canonical_completed_calls: number;
  readonly remaining_canonical_calls: 48;
  readonly matrix_breakdown: Stage1EvidenceCanaryMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly calls: EvidenceReferenceCanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1EvidenceReferenceCanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<EvidenceReferenceCanaryRunSummary> {
  const runId = options.runId ?? `stage1_evidence_reference_${Date.now()}`;
  const microCanaryCapUsd = REFERENCE_CANARY_BUDGET_CAP_USD; // $0.10
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = REFERENCE_CANARY_HISTORIC_SPEND_USD; // $0.08724
  const matrixBreakdown = getStage1EvidenceCanaryMatrixBreakdown();
  const fingerprints = getReferencePromptFingerprints();

  // 1. Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight(options);

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_evidence_reference_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_ref_valid_count: 0,
      materialization_success_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 4-call matrix
  const referenceCalls = buildStage1ReferenceCanaryMatrix();
  if (referenceCalls.length !== REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid reference canary matrix size: expected ${REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX}, got ${referenceCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_evidence_reference_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_ref_valid_count: 0,
      materialization_success_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Live execution mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let evidenceRefValidCount = 0;
  let materializationSuccessCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const canaryResults: EvidenceReferenceCanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of referenceCalls) {
    // Budget check before EVERY call
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > microCanaryCapUsd) {
      stoppedByBudget = true;
      haltReason = `Reference canary sub-budget cap of $${microCanaryCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Canary: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      const rawModel = result.rawModelOutput;
      const rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
        ? rawModel.recommended_answer_sentences
        : [];
      const rawRefs = Array.isArray(rawModel?.coach_notes)
        ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
        : [];

      const coachNotes = result.parsedOutput?.coach_notes ?? [];
      const quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
      const isRefValid = result.contractValid;
      const isMatSuccess = result.contractValid && quotes.length > 0;

      if (isRefValid) {
        evidenceRefValidCount++;
      }
      if (isMatSuccess) {
        materializationSuccessCount++;
      }

      const callRes: EvidenceReferenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences.length,
        evidence_quote_count: quotes.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      canaryResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Reference canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: EvidenceReferenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: call.provider === 'openai' ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      canaryResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Reference canary halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedMicroSpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedMicroSpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: EvidenceReferenceCanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'EVIDENCE_REFERENCE_CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    contractValidCount === REFERENCE_CANARY_EXTERNAL_ATTEMPTS_MAX
  ) {
    executionVerdict = 'EVIDENCE_REFERENCE_CANARY_PASS';
  } else {
    executionVerdict = 'EVIDENCE_REFERENCE_CANARY_FAILED';
  }

  // Full Stage 1 resume is NEVER auto-started
  const fullStage1ResumeAllowed = false;
  const canonicalCompleted = executionVerdict === 'EVIDENCE_REFERENCE_CANARY_PASS' ? 10 : 0;

  const summary: EvidenceReferenceCanaryRunSummary = {
    is_evidence_reference_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    micro_canary_subcap_usd: microCanaryCapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    micro_canary_spend_usd: roundedMicroSpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 4,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    evidence_ref_valid_count: evidenceRefValidCount,
    materialization_success_count: materializationSuccessCount,
    full_stage1_resume_allowed: fullStage1ResumeAllowed,
    canonical_completed_calls: canonicalCompleted,
    remaining_canonical_calls: 48,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    calls: canaryResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `stage1_evidence_reference_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write evidence reference canary run artifact: ${err.message}`);
  }

  return summary;
}

// =========================================================================
// 10. Anthropic Reference Canary Runner (2 Calls, $0.05 Subcap)
// =========================================================================
export const ANTHROPIC_CANARY_FIXTURE_ID = 'FIX-KO-01';
export const ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX = 2 as const;
export const ANTHROPIC_CANARY_BUDGET_CAP_USD = 0.05;
export const ANTHROPIC_CANARY_HISTORIC_SPEND_USD = 0.10000;

export interface Stage1AnthropicCanaryMatrixBreakdown {
  readonly asr: { readonly fixtures: number; readonly models: number; readonly attempts: 0 };
  readonly gen_generate: { readonly fixtures: 1; readonly models: 2; readonly attempts: 2 };
  readonly gen_analyze: { readonly fixtures: 0; readonly models: 0; readonly attempts: 0 };
  readonly total_external_attempts: 2;
  readonly automatic_retries: 0;
}

export function getStage1AnthropicCanaryMatrixBreakdown(): Stage1AnthropicCanaryMatrixBreakdown {
  return {
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_generate: { fixtures: 1, models: 2, attempts: 2 },
    gen_analyze: { fixtures: 0, models: 0, attempts: 0 },
    total_external_attempts: 2,
    automatic_retries: 0,
  };
}

export function buildStage1AnthropicReferenceCanaryMatrix(): Stage1CallSpec[] {
  const models = [
    { provider: 'anthropic' as const, model_id: 'claude-haiku-4-5-20251001' },
    { provider: 'anthropic' as const, model_id: 'claude-sonnet-5' },
  ];

  return models.map((m, idx) => ({
    call_index: idx + 1,
    call_group: 'ANTHROPIC_CANARY',
    operation: 'answer_generation',
    contract_version: 'v2',
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: ANTHROPIC_CANARY_FIXTURE_ID,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, 'answer_generation'),
    max_output_tokens: 1200,
    is_stateless: true,
    automatic_retries: 0,
  }));
}

export type AnthropicReferenceCanaryExecutionVerdict =
  | 'ANTHROPIC_REFERENCE_CANARY_DRY_RUN_READY'
  | 'ANTHROPIC_REFERENCE_CANARY_PASS'
  | 'ANTHROPIC_REFERENCE_CANARY_FAILED'
  | 'ANTHROPIC_REFERENCE_CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface AnthropicReferenceCanaryRunSummary {
  readonly is_anthropic_reference_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: AnthropicReferenceCanaryExecutionVerdict;
  readonly micro_canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly micro_canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 2;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly evidence_ref_valid_count: number;
  readonly materialization_success_count: number;
  readonly full_stage1_resume_allowed: boolean;
  readonly canonical_completed_calls: number;
  readonly remaining_canonical_calls: number;
  readonly matrix_breakdown: Stage1AnthropicCanaryMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly canonical_contract_sha256: string;
    readonly openai_wire_schema_sha256: string;
    readonly anthropic_wire_schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly deepseek_api_key_available?: boolean;
  readonly calls: EvidenceReferenceCanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1AnthropicReferenceCanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<AnthropicReferenceCanaryRunSummary> {
  const runId = options.runId ?? `stage1_anthropic_reference_${Date.now()}`;
  const microCanaryCapUsd = ANTHROPIC_CANARY_BUDGET_CAP_USD; // $0.05
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = ANTHROPIC_CANARY_HISTORIC_SPEND_USD; // $0.10000
  const matrixBreakdown = getStage1AnthropicCanaryMatrixBreakdown();
  const fingerprints = getReferencePromptFingerprints();

  // 1. Preflight Gates (Anthropic-only canary requires anthropic credential)
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight({
    ...options,
    anthropicCanary: true,
  });

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_anthropic_reference_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 2,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_ref_valid_count: 0,
      materialization_success_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 2-call matrix
  const canaryCalls = buildStage1AnthropicReferenceCanaryMatrix();
  if (canaryCalls.length !== ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid Anthropic canary matrix size: expected ${ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX}, got ${canaryCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_anthropic_reference_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'ANTHROPIC_REFERENCE_CANARY_DRY_RUN_READY',
      micro_canary_subcap_usd: microCanaryCapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      micro_canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 2,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      evidence_ref_valid_count: 0,
      materialization_success_count: 0,
      full_stage1_resume_allowed: false,
      canonical_completed_calls: 0,
      remaining_canonical_calls: 48,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Live execution mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let evidenceRefValidCount = 0;
  let materializationSuccessCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const canaryResults: EvidenceReferenceCanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of canaryCalls) {
    // Pre-call budget checks
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > microCanaryCapUsd) {
      stoppedByBudget = true;
      haltReason = `Anthropic canary sub-budget cap of $${microCanaryCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Canary: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      const rawModel = result.rawModelOutput;
      const rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
        ? rawModel.recommended_answer_sentences
        : [];
      const rawRefs = Array.isArray(rawModel?.coach_notes)
        ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
        : [];

      const coachNotes = result.parsedOutput?.coach_notes ?? [];
      const quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
      const isRefValid = result.contractValid;
      const isMatSuccess = result.contractValid && quotes.length > 0;

      if (isRefValid) {
        evidenceRefValidCount++;
      }
      if (isMatSuccess) {
        materializationSuccessCount++;
      }

      const callRes: EvidenceReferenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences.length,
        evidence_quote_count: quotes.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      canaryResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Anthropic canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: EvidenceReferenceCanaryCallResult = {
        call_index: call.call_index,
        operation: 'answer_generation',
        fixture_id: call.fixture_id,
        provider: call.provider,
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: 'https://api.anthropic.com/v1/messages',
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      canaryResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Anthropic canary halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedMicroSpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedMicroSpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: AnthropicReferenceCanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'ANTHROPIC_REFERENCE_CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    contractValidCount === ANTHROPIC_CANARY_EXTERNAL_ATTEMPTS_MAX
  ) {
    executionVerdict = 'ANTHROPIC_REFERENCE_CANARY_PASS';
  } else {
    executionVerdict = 'ANTHROPIC_REFERENCE_CANARY_FAILED';
  }

  // Full Stage 1 resume is NEVER auto-started
  const fullStage1ResumeAllowed = false;
  const canonicalCompleted = executionVerdict === 'ANTHROPIC_REFERENCE_CANARY_PASS' ? 10 : 0;

  const summary: AnthropicReferenceCanaryRunSummary = {
    is_anthropic_reference_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    micro_canary_subcap_usd: microCanaryCapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    micro_canary_spend_usd: roundedMicroSpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 2,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    evidence_ref_valid_count: evidenceRefValidCount,
    materialization_success_count: materializationSuccessCount,
    full_stage1_resume_allowed: fullStage1ResumeAllowed,
    canonical_completed_calls: canonicalCompleted,
    remaining_canonical_calls: 48,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    calls: canaryResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `stage1_anthropic_reference_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write Anthropic reference canary run artifact: ${err.message}`);
  }

  return summary;
}

// =========================================================================
// 11. DeepSeek Research Canary Runner (4 Calls, $0.05 Subcap, Non-identifying text)
// =========================================================================
export const DEEPSEEK_CANARY_HISTORIC_SPEND_USD = 0.11730;
export const DEEPSEEK_CANARY_BUDGET_CAP_USD = 0.05;

export interface Stage1DeepSeekCanaryMatrixBreakdown {
  readonly asr: { readonly fixtures: number; readonly models: number; readonly attempts: 0 };
  readonly gen_generate: { readonly fixtures: 1; readonly models: 2; readonly attempts: 2 };
  readonly gen_analyze: { readonly fixtures: 1; readonly models: 2; readonly attempts: 2 };
  readonly total_external_attempts: 4;
  readonly automatic_retries: 0;
}

export function getStage1DeepSeekCanaryMatrixBreakdown(): Stage1DeepSeekCanaryMatrixBreakdown {
  return {
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_generate: { fixtures: 1, models: 2, attempts: 2 },
    gen_analyze: { fixtures: 1, models: 2, attempts: 2 },
    total_external_attempts: 4,
    automatic_retries: 0,
  };
}

export function buildStage1DeepSeekCanaryMatrix(): Stage1CallSpec[] {
  return DEEPSEEK_PLANNED_CANARY_MATRIX.map(m => ({
    call_index: m.call_index,
    call_group: 'DEEPSEEK_CANARY' as const,
    operation: m.operation,
    contract_version: m.operation === 'answer_generation' ? ('v2' as const) : undefined,
    provider: 'deepseek' as const,
    model_id: m.model_id,
    fixture_id: m.fixture_id,
    conservative_cost_reservation_usd: calculateConservativeCallReservation('deepseek', m.model_id, m.operation),
    max_output_tokens: 1200,
    is_stateless: true as const,
    automatic_retries: 0 as const,
  }));
}

export async function verifyDeepSeekModelsAvailable(apiKey: string): Promise<{
  ok: boolean;
  models: string[];
  missing_required_models: string[];
  error?: string;
}> {
  try {
    const response = await fetch(DEEPSEEK_MODELS_ENDPOINT, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        models: [],
        missing_required_models: ['deepseek-flash', 'deepseek-v4-pro'],
        error: `DeepSeek models API returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await response.json();
    const modelList: string[] = Array.isArray(data?.data)
      ? data.data.map((m: any) => m.id).filter(Boolean)
      : [];

    const required = ['deepseek-flash', 'deepseek-v4-pro'];
    const missing = required.filter(id => !modelList.includes(id));

    return {
      ok: missing.length === 0,
      models: modelList,
      missing_required_models: missing,
      error: missing.length > 0 ? `Required DeepSeek models missing from GET /models: ${missing.join(', ')}` : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      missing_required_models: ['deepseek-flash', 'deepseek-v4-pro'],
      error: `Failed to call DeepSeek models API: ${err.message}`,
    };
  }
}

export type DeepSeekCanaryExecutionVerdict =
  | 'DEEPSEEK_CANARY_DRY_RUN_READY'
  | 'DEEPSEEK_CANARY_PASS'
  | 'DEEPSEEK_CANARY_FAILED'
  | 'DEEPSEEK_CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface DeepSeekCanaryCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly provider: 'deepseek';
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid?: boolean;
  readonly materialization_success?: boolean;
  readonly sentences_count?: number;
  readonly evidence_quote_count?: number;
  readonly error_taxonomy?: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly answer_snippet?: string;
  readonly quotes?: readonly string[];
  readonly raw_sentences?: readonly string[];
  readonly raw_refs?: readonly any[];
}

export interface DeepSeekCanaryRunSummary {
  readonly is_deepseek_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: DeepSeekCanaryExecutionVerdict;
  readonly canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 4;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly models_api_verified: boolean;
  readonly discovered_models?: readonly string[];
  readonly full_stage1_resume_allowed: false;
  readonly matrix_breakdown: Stage1DeepSeekCanaryMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly canonical_contract_sha256: string;
    readonly openai_wire_schema_sha256: string;
    readonly deepseek_wire_schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly openai_api_key_available?: boolean;
  readonly anthropic_api_key_available?: boolean;
  readonly deepseek_api_key_available?: boolean;
  readonly calls: DeepSeekCanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1DeepSeekCanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<DeepSeekCanaryRunSummary> {
  const runId = options.runId ?? `stage1_deepseek_canary_${Date.now()}`;
  const canarySubcapUsd = DEEPSEEK_CANARY_BUDGET_CAP_USD; // $0.05
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = DEEPSEEK_CANARY_HISTORIC_SPEND_USD; // $0.11730
  const matrixBreakdown = getStage1DeepSeekCanaryMatrixBreakdown();
  const fingerprints = getReferencePromptFingerprints();

  // 1. Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight({
    ...options,
    deepseekCanary: true,
  });

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_deepseek_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints: {
        ...fingerprints,
        deepseek_wire_schema_sha256: fingerprints.deepseek_wire_schema_sha256 ?? fingerprints.openai_wire_schema_sha256,
      },
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      deepseek_api_key_available: preflight.deepseek_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 4-call matrix
  const canaryCalls = buildStage1DeepSeekCanaryMatrix();
  if (canaryCalls.length !== DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX) {
    throw new Error(`Invalid DeepSeek canary matrix size: expected ${DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX}, got ${canaryCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_deepseek_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'DEEPSEEK_CANARY_DRY_RUN_READY',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints: {
        ...fingerprints,
        deepseek_wire_schema_sha256: fingerprints.deepseek_wire_schema_sha256 ?? fingerprints.openai_wire_schema_sha256,
      },
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      deepseek_api_key_available: preflight.deepseek_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Models API verification before inference
  const deepseekApiKey = process.env.DEEPSEEK_API_KEY!;
  const modelsCheck = await verifyDeepSeekModelsAvailable(deepseekApiKey);
  if (!modelsCheck.ok) {
    return {
      is_deepseek_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: 'READY_FOR_EXECUTION',
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      discovered_models: modelsCheck.models,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints: {
        ...fingerprints,
        deepseek_wire_schema_sha256: fingerprints.deepseek_wire_schema_sha256 ?? fingerprints.openai_wire_schema_sha256,
      },
      openai_api_key_available: preflight.openai_credential_available,
      anthropic_api_key_available: preflight.anthropic_credential_available,
      deepseek_api_key_available: preflight.deepseek_credential_available,
      calls: [],
      logs: [],
      halt_reason: modelsCheck.error ?? 'DeepSeek models API pre-check failed',
    };
  }

  // 5. Live execution mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const canaryResults: DeepSeekCanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of canaryCalls) {
    // Pre-call budget checks
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > canarySubcapUsd) {
      stoppedByBudget = true;
      haltReason = `DeepSeek canary sub-budget cap of $${canarySubcapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Canary: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      let isRefValid: boolean | undefined;
      let isMatSuccess: boolean | undefined;
      let rawSentences: readonly string[] | undefined;
      let rawRefs: readonly any[] | undefined;
      let quotes: readonly string[] | undefined;

      if (call.operation === 'answer_generation') {
        const rawModel = result.rawModelOutput;
        rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
          ? rawModel.recommended_answer_sentences
          : [];
        rawRefs = Array.isArray(rawModel?.coach_notes)
          ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
          : [];

        const coachNotes = result.parsedOutput?.coach_notes ?? [];
        quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
        isRefValid = result.contractValid;
        isMatSuccess = result.contractValid && Boolean(quotes && quotes.length > 0);
      }

      const callRes: DeepSeekCanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: 'deepseek',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences?.length,
        evidence_quote_count: quotes?.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      canaryResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `DeepSeek canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: DeepSeekCanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: 'deepseek',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: DEEPSEEK_RESPONSES_ENDPOINT,
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      canaryResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `DeepSeek canary halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedCanarySpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedCanarySpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: DeepSeekCanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'DEEPSEEK_CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    successfulCalls === DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX &&
    contractValidCount === DEEPSEEK_CANARY_EXTERNAL_ATTEMPTS_MAX
  ) {
    executionVerdict = 'DEEPSEEK_CANARY_PASS';
  } else {
    executionVerdict = 'DEEPSEEK_CANARY_FAILED';
  }

  const summary: DeepSeekCanaryRunSummary = {
    is_deepseek_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    canary_subcap_usd: canarySubcapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    canary_spend_usd: roundedCanarySpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 4,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    models_api_verified: modelsCheck.ok,
    discovered_models: modelsCheck.models,
    full_stage1_resume_allowed: false,
    matrix_breakdown: matrixBreakdown,
    fingerprints: {
      ...fingerprints,
      deepseek_wire_schema_sha256: fingerprints.deepseek_wire_schema_sha256 ?? fingerprints.openai_wire_schema_sha256,
    },
    openai_api_key_available: preflight.openai_credential_available,
    anthropic_api_key_available: preflight.anthropic_credential_available,
    deepseek_api_key_available: preflight.deepseek_credential_available,
    calls: canaryResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `deepseek_canary_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const altArtifactPath = path.join(artifactDir, `stage1_deepseek_canary_${runId}.json`);
    fs.writeFileSync(altArtifactPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write DeepSeek canary run artifact: ${err.message}`);
  }

  return summary;
}

// =========================================================================
// 12. Challenger Cost Benchmark Preflight & Canary (8 Calls, $0.05 Subcap)
// =========================================================================
export const CHALLENGER_CANARY_CALL_COUNT = 8 as const;
export const CHALLENGER_CANARY_BUDGET_CAP_USD = 0.05;
export const CHALLENGER_CANARY_ESTIMATED_ENVELOPE_COST_USD = 0.009145;
export const CHALLENGER_CANARY_HISTORIC_SPEND_USD = 0.12573;

export interface Stage1ChallengerCanaryMatrixBreakdown {
  readonly asr: { readonly fixtures: number; readonly models: number; readonly attempts: 0 };
  readonly gen_generate: { readonly fixtures: 1; readonly models: 4; readonly attempts: 4 };
  readonly gen_analyze: { readonly fixtures: 1; readonly models: 4; readonly attempts: 4 };
  readonly total_external_attempts: 8;
  readonly automatic_retries: 0;
}

export function getStage1ChallengerCanaryMatrixBreakdown(): Stage1ChallengerCanaryMatrixBreakdown {
  return {
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_generate: { fixtures: 1, models: 4, attempts: 4 },
    gen_analyze: { fixtures: 1, models: 4, attempts: 4 },
    total_external_attempts: 8,
    automatic_retries: 0,
  };
}

export function buildStage1ChallengerCanaryMatrix(): Stage1CallSpec[] {
  return CHALLENGER_PLANNED_CANARY_MATRIX.map(m => ({
    call_index: m.call_index,
    call_group: 'CHALLENGER_CANARY' as const,
    operation: m.operation,
    contract_version: m.operation === 'answer_generation' ? ('v2' as const) : undefined,
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: m.fixture_id,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, m.operation),
    max_output_tokens: 1200,
    is_stateless: true as const,
    automatic_retries: 0 as const,
  }));
}

export async function verifyMistralModelsAvailable(apiKey: string): Promise<{
  ok: boolean;
  models: string[];
  missing_required_models: string[];
  error?: string;
}> {
  try {
    const response = await fetch(MISTRAL_MODELS_ENDPOINT, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        models: [],
        missing_required_models: ['mistral-small-2603'],
        error: `Mistral models API returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await response.json();
    const modelList: string[] = Array.isArray(data?.data)
      ? data.data.map((m: any) => m.id).filter(Boolean)
      : [];

    const required = ['mistral-small-2603'];
    const missing = required.filter(id => !modelList.includes(id) && !modelList.some((m: string) => m.startsWith('mistral-small')));

    return {
      ok: missing.length === 0,
      models: modelList,
      missing_required_models: missing,
      error: missing.length > 0 ? `Required Mistral models missing from GET /models: ${missing.join(', ')}` : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      missing_required_models: ['mistral-small-2603'],
      error: `Failed to call Mistral models API: ${err.message}`,
    };
  }
}

export async function verifyGroqModelsAvailable(apiKey: string): Promise<{
  ok: boolean;
  models: string[];
  missing_required_models: string[];
  error?: string;
}> {
  try {
    const response = await fetch(GROQ_MODELS_ENDPOINT, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        models: [],
        missing_required_models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
        error: `Groq models API returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await response.json();
    const modelList: string[] = Array.isArray(data?.data)
      ? data.data.map((m: any) => m.id).filter(Boolean)
      : [];

    const required = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
    const missing = required.filter(id => !modelList.includes(id));

    return {
      ok: missing.length === 0,
      models: modelList,
      missing_required_models: missing,
      error: missing.length > 0 ? `Required Groq models missing from GET /models: ${missing.join(', ')}` : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      missing_required_models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
      error: `Failed to call Groq models API: ${err.message}`,
    };
  }
}

export async function verifyAlibabaModelsAvailable(apiKey: string, workspaceId?: string): Promise<{
  ok: boolean;
  models: string[];
  missing_required_models: string[];
  catalog_visible: boolean;
  workspace_configured: boolean;
  inference_access_verified: boolean;
  endpoint_used: string;
  error?: string;
}> {
  const endpointConfig = resolveAlibabaEndpoint(workspaceId);
  try {
    const response = await fetch(endpointConfig.modelsEndpoint, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        models: [],
        missing_required_models: ['qwen3.7-plus'],
        catalog_visible: false,
        workspace_configured: endpointConfig.isWorkspaceSpecific,
        inference_access_verified: false,
        endpoint_used: endpointConfig.modelsEndpoint,
        error: `Alibaba models API returned HTTP ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = await response.json();
    const modelList: string[] = Array.isArray(data?.data)
      ? data.data.map((m: any) => m.id).filter(Boolean)
      : [];

    const required = ['qwen3.7-plus'];
    const missing = required.filter(id => !modelList.includes(id) && !modelList.some((m: string) => m.startsWith('qwen')));
    const catalogVisible = missing.length === 0;

    return {
      ok: catalogVisible,
      models: modelList,
      missing_required_models: missing,
      catalog_visible: catalogVisible,
      workspace_configured: endpointConfig.isWorkspaceSpecific,
      inference_access_verified: false, // Remains false until live inference passes
      endpoint_used: endpointConfig.modelsEndpoint,
      error: missing.length > 0 ? `Required Alibaba/Qwen models missing from GET /models: ${missing.join(', ')}` : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      missing_required_models: ['qwen3.7-plus'],
      catalog_visible: false,
      workspace_configured: endpointConfig.isWorkspaceSpecific,
      inference_access_verified: false,
      endpoint_used: endpointConfig.modelsEndpoint,
      error: `Failed to call Alibaba models API: ${err.message}`,
    };
  }
}

export interface MistralQuotaDiagnostic {
  readonly status: 'MISTRAL_QUOTA_CAUSE_UNRESOLVED' | 'MISTRAL_BILLING_ACTIVE';
  readonly models_api_status: number;
  readonly models_api_accessible: boolean;
  readonly possible_causes: readonly [
    'REQUESTS_OR_TOKENS_PER_MINUTE_RATE_LIMIT',
    'SUBSCRIPTION_TIER_LIMIT',
    'WORKSPACE_SPEND_LIMIT',
    'TEMPORARY_MODEL_CAPACITY_CONSTRAINT'
  ];
  readonly console_verification_checklist: readonly [
    'Check Mistral Console > Billing > Payment method and plan tier (Free vs Build Tier 1+)',
    'Check Mistral Console > Limits & Quotas (RPM, TPM, and monthly limit)',
    'Verify workspace spend cap has not been reached',
    'Verify API key is linked to the intended paid workspace'
  ];
}

export function getMistralQuotaDiagnostic(modelsApiStatus: number = 200): MistralQuotaDiagnostic {
  return {
    status: 'MISTRAL_QUOTA_CAUSE_UNRESOLVED',
    models_api_status: modelsApiStatus,
    models_api_accessible: modelsApiStatus === 200,
    possible_causes: [
      'REQUESTS_OR_TOKENS_PER_MINUTE_RATE_LIMIT',
      'SUBSCRIPTION_TIER_LIMIT',
      'WORKSPACE_SPEND_LIMIT',
      'TEMPORARY_MODEL_CAPACITY_CONSTRAINT',
    ],
    console_verification_checklist: [
      'Check Mistral Console > Billing > Payment method and plan tier (Free vs Build Tier 1+)',
      'Check Mistral Console > Limits & Quotas (RPM, TPM, and monthly limit)',
      'Verify workspace spend cap has not been reached',
      'Verify API key is linked to the intended paid workspace',
    ],
  };
}

export function getChallengerPromptFingerprints(): {
  readonly answer_generation_contract_version: string;
  readonly prompt_sha256: string;
  readonly schema_sha256: string;
  readonly canonical_contract_sha256: string;
  readonly mistral_wire_schema_sha256: string;
  readonly groq_wire_schema_sha256: string;
  readonly alibaba_wire_schema_sha256: string;
  readonly materializer_version: string;
  readonly execution_profile_version: string;
} {
  const promptSha = crypto.createHash('sha256').update(ANSWER_GENERATION_SYSTEM_PROMPT_V2, 'utf8').digest('hex');
  const canonicalSchemaSha = crypto.createHash('sha256').update(JSON.stringify(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2), 'utf8').digest('hex');
  const mistralSchema = buildProviderAnswerGenerationSchema('mistral', 'v2');
  const groqSchema = buildProviderAnswerGenerationSchema('groq', 'v2');
  const alibabaSchema = buildProviderAnswerGenerationSchema('alibaba', 'v2');
  const mistralSha = crypto.createHash('sha256').update(JSON.stringify(mistralSchema), 'utf8').digest('hex');
  const groqSha = crypto.createHash('sha256').update(JSON.stringify(groqSchema), 'utf8').digest('hex');
  const alibabaSha = crypto.createHash('sha256').update(JSON.stringify(alibabaSchema), 'utf8').digest('hex');

  return {
    answer_generation_contract_version: '2.0.0-evidence-reference',
    prompt_sha256: promptSha,
    schema_sha256: canonicalSchemaSha,
    canonical_contract_sha256: canonicalSchemaSha,
    mistral_wire_schema_sha256: mistralSha,
    groq_wire_schema_sha256: groqSha,
    alibaba_wire_schema_sha256: alibabaSha,
    materializer_version: '2.0.0-deterministic-reference-materializer',
    execution_profile_version: '2.0.0-challenger-grounded',
  };
}

export type ChallengerCanaryExecutionVerdict =
  | 'CHALLENGER_PREFLIGHT_READY'
  | 'CHALLENGER_CANARY_DRY_RUN_READY'
  | 'CHALLENGER_CANARY_PASS'
  | 'CHALLENGER_CANARY_FAILED'
  | 'CHALLENGER_CANARY_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface ChallengerCanaryCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly provider: 'mistral' | 'groq' | 'alibaba';
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid?: boolean;
  readonly materialization_success?: boolean;
  readonly sentences_count?: number;
  readonly evidence_quote_count?: number;
  readonly error_taxonomy: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly answer_snippet?: string;
  readonly quotes?: readonly string[];
  readonly raw_sentences?: readonly string[];
  readonly raw_refs?: readonly any[];
}

export interface ChallengerCanaryRunSummary {
  readonly is_challenger_canary: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: ChallengerCanaryExecutionVerdict;
  readonly canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 8;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly models_api_verified: boolean;
  readonly mistral_models_verified?: boolean;
  readonly groq_models_verified?: boolean;
  readonly alibaba_models_verified?: boolean;
  readonly discovered_mistral_models?: string[];
  readonly discovered_groq_models?: string[];
  readonly discovered_alibaba_models?: string[];
  readonly full_stage1_resume_allowed: false;
  readonly matrix_breakdown: Stage1ChallengerCanaryMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly canonical_contract_sha256: string;
    readonly mistral_wire_schema_sha256: string;
    readonly groq_wire_schema_sha256: string;
    readonly alibaba_wire_schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly mistral_api_key_available?: boolean;
  readonly groq_api_key_available?: boolean;
  readonly dashscope_api_key_available?: boolean;
  readonly calls: ChallengerCanaryCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1ChallengerCanaryBenchmark(
  options: Stage1RunnerOptions
): Promise<ChallengerCanaryRunSummary> {
  const runId = options.runId ?? `stage1_challenger_canary_${Date.now()}`;
  const canarySubcapUsd = CHALLENGER_CANARY_BUDGET_CAP_USD; // $0.05
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = CHALLENGER_CANARY_HISTORIC_SPEND_USD; // $0.12573
  const matrixBreakdown = getStage1ChallengerCanaryMatrixBreakdown();
  const fingerprints = getChallengerPromptFingerprints();

  // 1. Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight({
    ...options,
    challengerCanary: true,
  });

  if (!preflight.can_proceed && !options.dryRun) {
    return {
      is_challenger_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 8,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      groq_api_key_available: preflight.groq_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 8-call matrix
  const canaryCalls = buildStage1ChallengerCanaryMatrix();
  if (canaryCalls.length !== CHALLENGER_CANARY_CALL_COUNT) {
    throw new Error(`Invalid Challenger canary matrix size: expected ${CHALLENGER_CANARY_CALL_COUNT}, got ${canaryCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_challenger_canary: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'CHALLENGER_CANARY_DRY_RUN_READY',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 8,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      groq_api_key_available: preflight.groq_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      calls: [],
      logs: [],
    };
  }

  // 4. Models API verification before inference
  const mistralKey = process.env.MISTRAL_API_KEY!;
  const groqKey = process.env.GROQ_API_KEY!;
  const dashscopeKey = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY)!;

  const [mistralCheck, groqCheck, alibabaCheck] = await Promise.all([
    verifyMistralModelsAvailable(mistralKey),
    verifyGroqModelsAvailable(groqKey),
    verifyAlibabaModelsAvailable(dashscopeKey),
  ]);

  const allModelsVerified = mistralCheck.ok && groqCheck.ok && alibabaCheck.ok;
  if (!allModelsVerified) {
    const errorDetails = [
      !mistralCheck.ok ? `Mistral: ${mistralCheck.error}` : null,
      !groqCheck.ok ? `Groq: ${groqCheck.error}` : null,
      !alibabaCheck.ok ? `Alibaba: ${alibabaCheck.error}` : null,
    ].filter(Boolean).join('; ');

    return {
      is_challenger_canary: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: 'READY_FOR_EXECUTION',
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 8,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      mistral_models_verified: mistralCheck.ok,
      groq_models_verified: groqCheck.ok,
      alibaba_models_verified: alibabaCheck.ok,
      discovered_mistral_models: mistralCheck.models,
      discovered_groq_models: groqCheck.models,
      discovered_alibaba_models: alibabaCheck.models,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      groq_api_key_available: preflight.groq_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      calls: [],
      logs: [],
      halt_reason: `Models API pre-check failed: ${errorDetails}`,
    };
  }

  // 5. Live execution mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const canaryResults: ChallengerCanaryCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of canaryCalls) {
    // Pre-call budget checks
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > canarySubcapUsd) {
      stoppedByBudget = true;
      haltReason = `Challenger canary sub-budget cap of $${canarySubcapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Canary: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      let isRefValid: boolean | undefined;
      let isMatSuccess: boolean | undefined;
      let rawSentences: readonly string[] | undefined;
      let rawRefs: readonly any[] | undefined;
      let quotes: readonly string[] | undefined;

      if (call.operation === 'answer_generation') {
        const rawModel = result.rawModelOutput;
        rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
          ? rawModel.recommended_answer_sentences
          : [];
        rawRefs = Array.isArray(rawModel?.coach_notes)
          ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
          : [];

        const coachNotes = result.parsedOutput?.coach_notes ?? [];
        quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
        isRefValid = result.contractValid;
        isMatSuccess = result.contractValid && Boolean(quotes && quotes.length > 0);
      }

      const callRes: ChallengerCanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: call.provider as 'mistral' | 'groq' | 'alibaba',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences?.length,
        evidence_quote_count: quotes?.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      canaryResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Challenger canary halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: ChallengerCanaryCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: call.provider as 'mistral' | 'groq' | 'alibaba',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: call.provider === 'mistral' ? MISTRAL_CHAT_ENDPOINT : call.provider === 'groq' ? GROQ_CHAT_ENDPOINT : ALIBABA_CHAT_ENDPOINT,
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      canaryResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Challenger canary halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedCanarySpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedCanarySpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: ChallengerCanaryExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'CHALLENGER_CANARY_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === CHALLENGER_CANARY_CALL_COUNT &&
    successfulCalls === CHALLENGER_CANARY_CALL_COUNT &&
    contractValidCount === CHALLENGER_CANARY_CALL_COUNT
  ) {
    executionVerdict = 'CHALLENGER_CANARY_PASS';
  } else {
    executionVerdict = 'CHALLENGER_CANARY_FAILED';
  }

  const summary: ChallengerCanaryRunSummary = {
    is_challenger_canary: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    canary_subcap_usd: canarySubcapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    canary_spend_usd: roundedCanarySpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 8,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    models_api_verified: allModelsVerified,
    mistral_models_verified: mistralCheck.ok,
    groq_models_verified: groqCheck.ok,
    alibaba_models_verified: alibabaCheck.ok,
    discovered_mistral_models: mistralCheck.models,
    discovered_groq_models: groqCheck.models,
    discovered_alibaba_models: alibabaCheck.models,
    full_stage1_resume_allowed: false,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    mistral_api_key_available: preflight.mistral_credential_available,
    groq_api_key_available: preflight.groq_credential_available,
    dashscope_api_key_available: preflight.dashscope_credential_available,
    calls: canaryResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `challenger_canary_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const altArtifactPath = path.join(artifactDir, `stage1_challenger_canary_${runId}.json`);
    fs.writeFileSync(altArtifactPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write Challenger canary run artifact: ${err.message}`);
  }

  return summary;
}

export async function runStage1ChallengerPreflightBenchmark(
  options: Stage1RunnerOptions
): Promise<ChallengerCanaryRunSummary> {
  return runStage1ChallengerCanaryBenchmark({
    ...options,
    dryRun: true,
  });
}

// =========================================================================
// 13. Targeted 4-Call Retest (Mistral Pacing & Alibaba Singapore Workspace)
// =========================================================================
export const TARGETED_RETEST_CALL_COUNT = 4 as const;
export const TARGETED_RETEST_BUDGET_CAP_USD = 0.02;
export const TARGETED_RETEST_HISTORIC_SPEND_USD = 0.12704;
export const MISTRAL_PACING_DELAY_MS = 1500;

export interface Stage1TargetedRetestMatrixBreakdown {
  readonly asr: { readonly fixtures: number; readonly models: number; readonly attempts: 0 };
  readonly gen_generate: { readonly fixtures: 1; readonly models: 2; readonly attempts: 2 };
  readonly gen_analyze: { readonly fixtures: 1; readonly models: 2; readonly attempts: 2 };
  readonly total_external_attempts: 4;
  readonly automatic_retries: 0;
}

export function getStage1TargetedRetestMatrixBreakdown(): Stage1TargetedRetestMatrixBreakdown {
  return {
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_generate: { fixtures: 1, models: 2, attempts: 2 },
    gen_analyze: { fixtures: 1, models: 2, attempts: 2 },
    total_external_attempts: 4,
    automatic_retries: 0,
  };
}

export function buildStage1TargetedRetestMatrix(): Stage1CallSpec[] {
  return TARGETED_RETEST_PLANNED_MATRIX.map(m => ({
    call_index: m.call_index,
    call_group: 'CHALLENGER_CANARY' as const,
    operation: m.operation,
    contract_version: m.operation === 'answer_generation' ? ('v2' as const) : undefined,
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: m.fixture_id,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, m.operation),
    max_output_tokens: 1200,
    is_stateless: true as const,
    automatic_retries: 0 as const,
  }));
}

export type TargetedRetestExecutionVerdict =
  | 'TARGETED_RETEST_DRY_RUN_READY'
  | 'TARGETED_RETEST_PASS'
  | 'TARGETED_RETEST_FAILED'
  | 'TARGETED_RETEST_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface TargetedRetestCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly provider: 'mistral' | 'alibaba';
  readonly registry_model_id: string;
  readonly outbound_model_id: string;
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid?: boolean;
  readonly materialization_success?: boolean;
  readonly sentences_count?: number;
  readonly evidence_quote_count?: number;
  readonly error_taxonomy: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly provider_pacing_delay_ms?: number;
  readonly answer_snippet?: string;
  readonly quotes?: readonly string[];
  readonly raw_sentences?: readonly string[];
  readonly raw_refs?: readonly any[];
}

export interface TargetedRetestRunSummary {
  readonly is_targeted_retest: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: TargetedRetestExecutionVerdict;
  readonly canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 4;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly models_api_verified: boolean;
  readonly mistral_models_verified?: boolean;
  readonly alibaba_models_verified?: boolean;
  readonly discovered_mistral_models?: string[];
  readonly discovered_alibaba_models?: string[];
  readonly full_stage1_resume_allowed: false;
  readonly matrix_breakdown: Stage1TargetedRetestMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly canonical_contract_sha256: string;
    readonly mistral_wire_schema_sha256: string;
    readonly alibaba_wire_schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly mistral_api_key_available?: boolean;
  readonly dashscope_api_key_available?: boolean;
  readonly alibaba_workspace_id?: string;
  readonly alibaba_endpoint_used?: string;
  readonly calls: TargetedRetestCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1TargetedRetestBenchmark(
  options: Stage1RunnerOptions
): Promise<TargetedRetestRunSummary> {
  loadBenchmarkEnv();
  const runId = options.runId ?? `stage1_targeted_retest_${Date.now()}`;
  const canarySubcapUsd = TARGETED_RETEST_BUDGET_CAP_USD; // $0.02
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = TARGETED_RETEST_HISTORIC_SPEND_USD; // $0.12704
  const matrixBreakdown = getStage1TargetedRetestMatrixBreakdown();
  const allFingerprints = getChallengerPromptFingerprints();
  const fingerprints = {
    answer_generation_contract_version: allFingerprints.answer_generation_contract_version,
    prompt_sha256: allFingerprints.prompt_sha256,
    schema_sha256: allFingerprints.schema_sha256,
    canonical_contract_sha256: allFingerprints.canonical_contract_sha256,
    mistral_wire_schema_sha256: allFingerprints.mistral_wire_schema_sha256,
    alibaba_wire_schema_sha256: allFingerprints.alibaba_wire_schema_sha256,
    materializer_version: allFingerprints.materializer_version,
    execution_profile_version: allFingerprints.execution_profile_version,
  };

  const alibabaWorkspaceId = process.env.ALIBABA_WORKSPACE_ID ?? process.env.DASHSCOPE_WORKSPACE_ID;
  const endpointInfo = resolveAlibabaEndpoint(alibabaWorkspaceId);

  // 1. Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight({
    ...options,
    targetedRetest: true,
  });

  if (!preflight.can_proceed) {
    return {
      is_targeted_retest: true,
      run_id: runId,
      is_dry_run: options.dryRun,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 4-call matrix
  const retestCalls = buildStage1TargetedRetestMatrix();
  if (retestCalls.length !== TARGETED_RETEST_CALL_COUNT) {
    throw new Error(`Invalid targeted retest matrix size: expected ${TARGETED_RETEST_CALL_COUNT}, got ${retestCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_targeted_retest: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'TARGETED_RETEST_DRY_RUN_READY',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
    };
  }

  // 4. Models API verification before inference
  const mistralKey = process.env.MISTRAL_API_KEY!;
  const dashscopeKey = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY)!;

  const [mistralCheck, alibabaCheck] = await Promise.all([
    verifyMistralModelsAvailable(mistralKey),
    verifyAlibabaModelsAvailable(dashscopeKey, alibabaWorkspaceId),
  ]);

  const allModelsVerified = mistralCheck.ok && alibabaCheck.ok;
  if (!allModelsVerified) {
    const errorDetails = [
      !mistralCheck.ok ? `Mistral: ${mistralCheck.error}` : null,
      !alibabaCheck.ok ? `Alibaba: ${alibabaCheck.error}` : null,
    ].filter(Boolean).join('; ');

    return {
      is_targeted_retest: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: 'READY_FOR_EXECUTION',
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 4,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      mistral_models_verified: mistralCheck.ok,
      alibaba_models_verified: alibabaCheck.ok,
      discovered_mistral_models: mistralCheck.models,
      discovered_alibaba_models: alibabaCheck.models,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      mistral_api_key_available: preflight.mistral_credential_available,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
      halt_reason: `Models API pre-check failed: ${errorDetails}`,
    };
  }

  // 5. Mistral cooldown after Models API query
  await new Promise(resolve => setTimeout(resolve, MISTRAL_PACING_DELAY_MS));

  // 6. Live execution mode
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const retestResults: TargetedRetestCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (let i = 0; i < retestCalls.length; i++) {
    const call = retestCalls[i];

    // Inter-call pacing for Mistral
    if (i > 0 && call.provider === 'mistral') {
      await new Promise(resolve => setTimeout(resolve, MISTRAL_PACING_DELAY_MS));
    }

    // Pre-call budget checks
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > canarySubcapUsd) {
      stoppedByBudget = true;
      haltReason = `Targeted retest sub-budget cap of $${canarySubcapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Retest: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();
    const pacingDelayApplied = call.provider === 'mistral' ? MISTRAL_PACING_DELAY_MS : undefined;

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;

      const telemetryLog: TelemetryLog = {
        ...result.telemetry,
        provider_pacing_delay_ms: pacingDelayApplied,
      };
      logs.push(telemetryLog);

      let isRefValid: boolean | undefined;
      let isMatSuccess: boolean | undefined;
      let rawSentences: readonly string[] | undefined;
      let rawRefs: readonly any[] | undefined;
      let quotes: readonly string[] | undefined;

      if (call.operation === 'answer_generation') {
        const rawModel = result.rawModelOutput;
        rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
          ? rawModel.recommended_answer_sentences
          : [];
        rawRefs = Array.isArray(rawModel?.coach_notes)
          ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
          : [];

        const coachNotes = result.parsedOutput?.coach_notes ?? [];
        quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
        isRefValid = result.contractValid;
        isMatSuccess = result.contractValid && Boolean(quotes && quotes.length > 0);
      }

      const callRes: TargetedRetestCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: call.provider as 'mistral' | 'alibaba',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences?.length,
        evidence_quote_count: quotes?.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        provider_pacing_delay_ms: pacingDelayApplied,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      retestResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Targeted retest halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: TargetedRetestCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: call.provider as 'mistral' | 'alibaba',
        registry_model_id: call.model_id,
        outbound_model_id: call.model_id,
        endpoint: call.provider === 'mistral' ? MISTRAL_CHAT_ENDPOINT : endpointInfo.chatEndpoint,
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
        provider_pacing_delay_ms: pacingDelayApplied,
      };
      retestResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Targeted retest halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedRetestSpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedRetestSpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));

  let executionVerdict: TargetedRetestExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'TARGETED_RETEST_STOPPED_BY_BUDGET';
  } else if (
    attemptedCalls === TARGETED_RETEST_CALL_COUNT &&
    successfulCalls === TARGETED_RETEST_CALL_COUNT &&
    contractValidCount === TARGETED_RETEST_CALL_COUNT
  ) {
    executionVerdict = 'TARGETED_RETEST_PASS';
  } else {
    executionVerdict = 'TARGETED_RETEST_FAILED';
  }

  const summary: TargetedRetestRunSummary = {
    is_targeted_retest: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    canary_subcap_usd: canarySubcapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    canary_spend_usd: roundedRetestSpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 4,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    models_api_verified: allModelsVerified,
    mistral_models_verified: mistralCheck.ok,
    alibaba_models_verified: alibabaCheck.ok,
    discovered_mistral_models: mistralCheck.models,
    discovered_alibaba_models: alibabaCheck.models,
    full_stage1_resume_allowed: false,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    mistral_api_key_available: preflight.mistral_credential_available,
    dashscope_api_key_available: preflight.dashscope_credential_available,
    alibaba_workspace_id: alibabaWorkspaceId,
    alibaba_endpoint_used: endpointInfo.chatEndpoint,
    calls: retestResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `targeted_retest_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const altArtifactPath = path.join(artifactDir, `stage1_targeted_retest_${runId}.json`);
    fs.writeFileSync(altArtifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const snapshotPath = path.join(artifactDir, `stage1_targeted_retest_snapshot.json`);
    fs.writeFileSync(snapshotPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write targeted retest run artifact: ${err.message}`);
  }

  return summary;
}

export async function runStage1TargetedRetestPreflightBenchmark(
  options: Stage1RunnerOptions
): Promise<TargetedRetestRunSummary> {
  return runStage1TargetedRetestBenchmark({
    ...options,
    dryRun: true,
  });
}

// =========================================================================
// 14. Qwen Final Targeted Retest (2 Calls, $0.01 Subcap, Immutable Workspace)
// =========================================================================
export const QWEN_RETEST_CALL_COUNT = 2 as const;
export const QWEN_RETEST_BUDGET_CAP_USD = 0.01;
export const QWEN_RETEST_HISTORIC_SPEND_USD = 0.12704;

export interface Stage1QwenRetestMatrixBreakdown {
  readonly asr: { readonly fixtures: number; readonly models: number; readonly attempts: 0 };
  readonly gen_generate: { readonly fixtures: 1; readonly models: 1; readonly attempts: 1 };
  readonly gen_analyze: { readonly fixtures: 1; readonly models: 1; readonly attempts: 1 };
  readonly total_external_attempts: 2;
  readonly automatic_retries: 0;
}

export function getStage1QwenRetestMatrixBreakdown(): Stage1QwenRetestMatrixBreakdown {
  return {
    asr: { fixtures: 0, models: 0, attempts: 0 },
    gen_generate: { fixtures: 1, models: 1, attempts: 1 },
    gen_analyze: { fixtures: 1, models: 1, attempts: 1 },
    total_external_attempts: 2,
    automatic_retries: 0,
  };
}

export function buildStage1QwenRetestMatrix(): Stage1CallSpec[] {
  return QWEN_PLANNED_RETEST_MATRIX.map(m => ({
    call_index: m.call_index,
    call_group: 'CHALLENGER_CANARY' as const,
    operation: m.operation,
    contract_version: m.operation === 'answer_generation' ? ('v2' as const) : undefined,
    provider: m.provider,
    model_id: m.model_id,
    fixture_id: m.fixture_id,
    conservative_cost_reservation_usd: calculateConservativeCallReservation(m.provider, m.model_id, m.operation),
    max_output_tokens: 1200,
    is_stateless: true as const,
    automatic_retries: 0 as const,
  }));
}

export type QwenRetestExecutionVerdict =
  | 'QWEN_RETEST_DRY_RUN_READY'
  | 'QWEN_TARGETED_RETEST_PASS'
  | 'QWEN_MODEL_ENTITLEMENT_DENIED'
  | 'QWEN_WORKSPACE_CONFIGURATION_INVALID'
  | 'QWEN_CONTRACT_INCOMPATIBLE'
  | 'QWEN_WORKSPACE_PREFLIGHT_FAILED'
  | 'QWEN_RETEST_FAILED'
  | 'QWEN_RETEST_STOPPED_BY_BUDGET'
  | 'EXECUTION_BLOCKED';

export interface QwenRetestCallResult {
  readonly call_index: number;
  readonly operation: 'answer_generation' | 'practice_analysis';
  readonly fixture_id: string;
  readonly provider: 'alibaba';
  readonly registry_model_id: 'qwen3.7-plus';
  readonly outbound_model_id: 'qwen3.7-plus';
  readonly endpoint: string;
  readonly http_status: number;
  readonly success: boolean;
  readonly schema_valid: boolean;
  readonly contract_valid: boolean;
  readonly evidence_ref_valid?: boolean;
  readonly materialization_success?: boolean;
  readonly sentences_count?: number;
  readonly evidence_quote_count?: number;
  readonly error_taxonomy: string;
  readonly error_message?: string;
  readonly latency_ms: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly estimated_cost_usd: number;
  readonly answer_snippet?: string;
  readonly quotes?: readonly string[];
  readonly raw_sentences?: readonly string[];
  readonly raw_refs?: readonly any[];
}

export interface QwenRetestRunSummary {
  readonly is_qwen_retest: true;
  readonly run_id: string;
  readonly is_dry_run: boolean;
  readonly preflight_status: Stage1PreflightStatus;
  readonly execution_verdict: QwenRetestExecutionVerdict;
  readonly canary_subcap_usd: number;
  readonly stage1_total_cap_usd: number;
  readonly historic_stage1_spend_usd: number;
  readonly canary_spend_usd: number;
  readonly cumulative_stage1_spend_usd: number;
  readonly remaining_stage1_budget_usd: number;
  readonly stopped_by_budget_guard: boolean;
  readonly total_planned_calls: 2;
  readonly attempted_calls: number;
  readonly successful_calls: number;
  readonly failed_calls: number;
  readonly contract_valid_count: number;
  readonly models_api_verified: boolean;
  readonly alibaba_models_verified?: boolean;
  readonly discovered_alibaba_models?: string[];
  readonly catalog_visible: boolean;
  readonly workspace_configured: boolean;
  readonly inference_access_verified: boolean;
  readonly full_stage1_resume_allowed: false;
  readonly matrix_breakdown: Stage1QwenRetestMatrixBreakdown;
  readonly fingerprints: {
    readonly answer_generation_contract_version: string;
    readonly prompt_sha256: string;
    readonly schema_sha256: string;
    readonly canonical_contract_sha256: string;
    readonly alibaba_wire_schema_sha256: string;
    readonly materializer_version: string;
    readonly execution_profile_version: string;
  };
  readonly dashscope_api_key_available?: boolean;
  readonly alibaba_workspace_id_available?: boolean;
  readonly alibaba_workspace_id?: string;
  readonly alibaba_endpoint_used?: string;
  readonly calls: QwenRetestCallResult[];
  readonly logs: TelemetryLog[];
  readonly halt_reason?: string;
}

export async function runStage1QwenRetestBenchmark(
  options: Stage1RunnerOptions
): Promise<QwenRetestRunSummary> {
  loadBenchmarkEnv();
  const runId = options.runId ?? `stage1_qwen_retest_${Date.now()}`;
  const canarySubcapUsd = QWEN_RETEST_BUDGET_CAP_USD; // $0.01
  const stage1TotalCapUsd = STAGE1_TOTAL_CAP_USD; // $2.00
  const historicSpendUsd = QWEN_RETEST_HISTORIC_SPEND_USD; // $0.12704
  const matrixBreakdown = getStage1QwenRetestMatrixBreakdown();
  const allFingerprints = getChallengerPromptFingerprints();
  const fingerprints = {
    answer_generation_contract_version: allFingerprints.answer_generation_contract_version,
    prompt_sha256: allFingerprints.prompt_sha256,
    schema_sha256: allFingerprints.schema_sha256,
    canonical_contract_sha256: allFingerprints.canonical_contract_sha256,
    alibaba_wire_schema_sha256: allFingerprints.alibaba_wire_schema_sha256,
    materializer_version: allFingerprints.materializer_version,
    execution_profile_version: allFingerprints.execution_profile_version,
  };

  const alibabaWorkspaceId = process.env.ALIBABA_WORKSPACE_ID ?? process.env.DASHSCOPE_WORKSPACE_ID;
  const endpointInfo = resolveAlibabaEndpoint(alibabaWorkspaceId);

  // 1. Preflight Gates
  const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight({
    ...options,
    qwenRetest: true,
  });

  if (!preflight.can_proceed) {
    return {
      is_qwen_retest: true,
      run_id: runId,
      is_dry_run: options.dryRun,
      preflight_status: preflight.status,
      execution_verdict: 'EXECUTION_BLOCKED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 2,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      catalog_visible: false,
      workspace_configured: endpointInfo.isWorkspaceSpecific,
      inference_access_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id_available: Boolean(alibabaWorkspaceId && alibabaWorkspaceId.trim().length > 0),
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
      halt_reason: preflight.details.join('; '),
    };
  }

  // 2. Build 2-call matrix
  const retestCalls = buildStage1QwenRetestMatrix();
  if (retestCalls.length !== QWEN_RETEST_CALL_COUNT) {
    throw new Error(`Invalid Qwen retest matrix size: expected ${QWEN_RETEST_CALL_COUNT}, got ${retestCalls.length}`);
  }

  // 3. Dry run mode
  if (options.dryRun) {
    return {
      is_qwen_retest: true,
      run_id: runId,
      is_dry_run: true,
      preflight_status: preflight.status,
      execution_verdict: 'QWEN_RETEST_DRY_RUN_READY',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 2,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      catalog_visible: true,
      workspace_configured: endpointInfo.isWorkspaceSpecific,
      inference_access_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id_available: Boolean(alibabaWorkspaceId && alibabaWorkspaceId.trim().length > 0),
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
    };
  }

  // 4. Models API verification before inference
  const dashscopeKey = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY)!;
  const alibabaCheck = await verifyAlibabaModelsAvailable(dashscopeKey, alibabaWorkspaceId);

  if (!alibabaCheck.ok) {
    return {
      is_qwen_retest: true,
      run_id: runId,
      is_dry_run: false,
      preflight_status: 'READY_FOR_EXECUTION',
      execution_verdict: 'QWEN_WORKSPACE_PREFLIGHT_FAILED',
      canary_subcap_usd: canarySubcapUsd,
      stage1_total_cap_usd: stage1TotalCapUsd,
      historic_stage1_spend_usd: historicSpendUsd,
      canary_spend_usd: 0,
      cumulative_stage1_spend_usd: historicSpendUsd,
      remaining_stage1_budget_usd: Number((stage1TotalCapUsd - historicSpendUsd).toFixed(5)),
      stopped_by_budget_guard: false,
      total_planned_calls: 2,
      attempted_calls: 0,
      successful_calls: 0,
      failed_calls: 0,
      contract_valid_count: 0,
      models_api_verified: false,
      alibaba_models_verified: false,
      discovered_alibaba_models: alibabaCheck.models,
      catalog_visible: alibabaCheck.catalog_visible,
      workspace_configured: endpointInfo.isWorkspaceSpecific,
      inference_access_verified: false,
      full_stage1_resume_allowed: false,
      matrix_breakdown: matrixBreakdown,
      fingerprints,
      dashscope_api_key_available: preflight.dashscope_credential_available,
      alibaba_workspace_id_available: Boolean(alibabaWorkspaceId && alibabaWorkspaceId.trim().length > 0),
      alibaba_workspace_id: alibabaWorkspaceId,
      alibaba_endpoint_used: endpointInfo.chatEndpoint,
      calls: [],
      logs: [],
      halt_reason: `Alibaba Models API pre-check failed: ${alibabaCheck.error}`,
    };
  }

  // 5. Live execution mode (2 calls only)
  let accumulatedSpendUsd = 0;
  let attemptedCalls = 0;
  let successfulCalls = 0;
  let failedCalls = 0;
  let contractValidCount = 0;
  let stoppedByBudget = false;
  let haltReason: string | undefined;
  const retestResults: QwenRetestCallResult[] = [];
  const logs: TelemetryLog[] = [];

  for (const call of retestCalls) {
    // Pre-call budget checks
    if (accumulatedSpendUsd + call.conservative_cost_reservation_usd > canarySubcapUsd) {
      stoppedByBudget = true;
      haltReason = `Qwen retest sub-budget cap of $${canarySubcapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Accumulated: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    if (historicSpendUsd + accumulatedSpendUsd + call.conservative_cost_reservation_usd > stage1TotalCapUsd) {
      stoppedByBudget = true;
      haltReason = `Cumulative Stage 1 budget cap of $${stage1TotalCapUsd.toFixed(2)} would be exceeded by call ${call.call_index} (${call.model_id}). Historic: $${historicSpendUsd.toFixed(5)}, Retest: $${accumulatedSpendUsd.toFixed(4)}`;
      break;
    }

    attemptedCalls++;
    const startTime = Date.now();

    try {
      const result = await executeRealApiCall(call, loadedAudioFixtures);
      accumulatedSpendUsd += result.costUsd;
      logs.push(result.telemetry);

      let isRefValid: boolean | undefined;
      let isMatSuccess: boolean | undefined;
      let rawSentences: readonly string[] | undefined;
      let rawRefs: readonly any[] | undefined;
      let quotes: readonly string[] | undefined;

      if (call.operation === 'answer_generation') {
        const rawModel = result.rawModelOutput;
        rawSentences = Array.isArray(rawModel?.recommended_answer_sentences)
          ? rawModel.recommended_answer_sentences
          : [];
        rawRefs = Array.isArray(rawModel?.coach_notes)
          ? rawModel.coach_notes.map((n: any) => n.evidence_ref).filter(Boolean)
          : [];

        const coachNotes = result.parsedOutput?.coach_notes ?? [];
        quotes = coachNotes.map((n: any) => n.evidence_quote).filter(Boolean);
        isRefValid = result.contractValid;
        isMatSuccess = result.contractValid && Boolean(quotes && quotes.length > 0);
      }

      const callRes: QwenRetestCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: 'alibaba',
        registry_model_id: 'qwen3.7-plus',
        outbound_model_id: 'qwen3.7-plus',
        endpoint: result.endpoint,
        http_status: result.httpStatus,
        success: result.success,
        schema_valid: result.schemaValid,
        contract_valid: result.contractValid,
        evidence_ref_valid: isRefValid,
        materialization_success: isMatSuccess,
        sentences_count: rawSentences?.length,
        evidence_quote_count: quotes?.length,
        error_taxonomy: result.errorTaxonomy,
        error_message: result.errorMessage,
        latency_ms: result.telemetry.latency_ms,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        estimated_cost_usd: result.costUsd,
        answer_snippet: typeof result.parsedOutput?.answer === 'string' ? result.parsedOutput.answer.slice(0, 100) : undefined,
        quotes,
        raw_sentences: rawSentences,
        raw_refs: rawRefs,
      };

      retestResults.push(callRes);

      if (result.contractValid) {
        contractValidCount++;
      }

      if (result.success && result.contractValid) {
        successfulCalls++;
      } else {
        failedCalls++;
      }

      // Check fatal conditions
      if (
        result.errorTaxonomy === 'AUTH_ERROR' ||
        result.errorTaxonomy === 'BILLING_ERROR' ||
        result.errorTaxonomy === 'CREDENTIAL_LEAKAGE'
      ) {
        haltReason = `Qwen retest halted immediately due to fatal condition: ${result.errorTaxonomy} (${result.errorMessage ?? 'No message'})`;
        break;
      }
    } catch (err: any) {
      failedCalls++;
      const latency = Date.now() - startTime;
      const errorTaxonomy = err.message?.includes('AUTH') ? 'AUTH_ERROR' : 'UNEXPECTED_ERROR';
      const failRes: QwenRetestCallResult = {
        call_index: call.call_index,
        operation: call.operation as 'answer_generation' | 'practice_analysis',
        fixture_id: call.fixture_id,
        provider: 'alibaba',
        registry_model_id: 'qwen3.7-plus',
        outbound_model_id: 'qwen3.7-plus',
        endpoint: endpointInfo.chatEndpoint,
        http_status: 0,
        success: false,
        schema_valid: false,
        contract_valid: false,
        evidence_ref_valid: false,
        materialization_success: false,
        sentences_count: 0,
        evidence_quote_count: 0,
        error_taxonomy: errorTaxonomy,
        error_message: err.message,
        latency_ms: latency,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      retestResults.push(failRes);

      if (errorTaxonomy === 'AUTH_ERROR') {
        haltReason = `Qwen retest halted due to AUTH_ERROR: ${err.message}`;
        break;
      }
    }
  }

  const roundedRetestSpend = Number(accumulatedSpendUsd.toFixed(5));
  const cumulativeSpend = Number((historicSpendUsd + roundedRetestSpend).toFixed(5));
  const remainingBudget = Number((stage1TotalCapUsd - cumulativeSpend).toFixed(5));
  const inferenceAccessVerified = successfulCalls === QWEN_RETEST_CALL_COUNT && contractValidCount === QWEN_RETEST_CALL_COUNT;

  let executionVerdict: QwenRetestExecutionVerdict;
  if (stoppedByBudget) {
    executionVerdict = 'QWEN_RETEST_STOPPED_BY_BUDGET';
  } else if (inferenceAccessVerified) {
    executionVerdict = 'QWEN_TARGETED_RETEST_PASS';
  } else if (retestResults.some(r => r.http_status === 403 || r.error_message?.includes('AccessDenied'))) {
    executionVerdict = 'QWEN_MODEL_ENTITLEMENT_DENIED';
  } else if (retestResults.some(r => r.http_status === 400 && r.error_message?.includes('Workspace endpoint is invalid'))) {
    executionVerdict = 'QWEN_WORKSPACE_CONFIGURATION_INVALID';
  } else if (retestResults.some(r => r.http_status === 200 && !r.contract_valid)) {
    executionVerdict = 'QWEN_CONTRACT_INCOMPATIBLE';
  } else {
    executionVerdict = 'QWEN_RETEST_FAILED';
  }

  const summary: QwenRetestRunSummary = {
    is_qwen_retest: true,
    run_id: runId,
    is_dry_run: false,
    preflight_status: stoppedByBudget ? 'STOPPED_BY_BUDGET_GUARD' : 'READY_FOR_EXECUTION',
    execution_verdict: executionVerdict,
    canary_subcap_usd: canarySubcapUsd,
    stage1_total_cap_usd: stage1TotalCapUsd,
    historic_stage1_spend_usd: historicSpendUsd,
    canary_spend_usd: roundedRetestSpend,
    cumulative_stage1_spend_usd: cumulativeSpend,
    remaining_stage1_budget_usd: remainingBudget,
    stopped_by_budget_guard: stoppedByBudget,
    total_planned_calls: 2,
    attempted_calls: attemptedCalls,
    successful_calls: successfulCalls,
    failed_calls: failedCalls,
    contract_valid_count: contractValidCount,
    models_api_verified: alibabaCheck.ok,
    alibaba_models_verified: alibabaCheck.ok,
    discovered_alibaba_models: alibabaCheck.models,
    catalog_visible: alibabaCheck.catalog_visible,
    workspace_configured: endpointInfo.isWorkspaceSpecific,
    inference_access_verified: inferenceAccessVerified,
    full_stage1_resume_allowed: false,
    matrix_breakdown: matrixBreakdown,
    fingerprints,
    dashscope_api_key_available: preflight.dashscope_credential_available,
    alibaba_workspace_id_available: Boolean(alibabaWorkspaceId && alibabaWorkspaceId.trim().length > 0),
    alibaba_workspace_id: alibabaWorkspaceId,
    alibaba_endpoint_used: endpointInfo.chatEndpoint,
    calls: retestResults,
    logs,
    halt_reason: haltReason,
  };

  // Persist Git-ignored raw run artifact
  try {
    const artifactDir = path.resolve('artifacts', 'benchmark');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    const artifactPath = path.join(artifactDir, `qwen_retest_${runId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const altArtifactPath = path.join(artifactDir, `stage1_qwen_retest_${runId}.json`);
    fs.writeFileSync(altArtifactPath, JSON.stringify(summary, null, 2), 'utf8');
    const snapshotPath = path.join(artifactDir, `stage1_qwen_retest_snapshot.json`);
    fs.writeFileSync(snapshotPath, JSON.stringify(summary, null, 2), 'utf8');
  } catch (err: any) {
    console.warn(`[Warning] Failed to write Qwen retest run artifact: ${err.message}`);
  }

  return summary;
}

export async function runStage1QwenRetestPreflightBenchmark(
  options: Stage1RunnerOptions
): Promise<QwenRetestRunSummary> {
  return runStage1QwenRetestBenchmark({
    ...options,
    dryRun: true,
  });
}

// Re-export Canonical Model Evidence Ledger
export {
  CandidateStatusVocabulary,
  ModelEligibility,
  ModelEvidenceLedgerEntry,
  CandidateSummaryV2,
  ModelEvidenceLedgerSnapshot,
  OFFICIAL_MODEL_ELIGIBILITIES,
  buildCanonicalModelEvidenceLedger,
  writeCanonicalModelEvidenceLedger,
} from './modelEvidenceLedger.v1';

// Re-export Stage 2 Design & Stage 1 Closeout
export {
  STAGE1_CLOSEOUT_STATUS,
  STAGE1_CLOSEOUT_AUDIT,
  STAGE1_OBSOLETE_REMAINING_48_CALLS_STATUS,
  STAGE2_GEN_SCREENING_MODELS,
  STAGE2_PRODUCTION_QUALITY_GEN_MODELS,
  STAGE2_RESEARCH_ONLY_GEN_MODELS,
  STAGE2_ASR_SCREENING_MODELS,
  STAGE2_LOCAL_ASR_BASELINE,
  STAGE2_RESERVE_MODELS,
  STAGE2_GEN_ANSWER_CALLS,
  STAGE2_GEN_PRACTICE_CALLS,
  STAGE2_GEN_TOTAL_CALLS,
  STAGE2_ASR_TOTAL_CALLS,
  STAGE2_TOTAL_EXTERNAL_CALLS,
  getStage2MatrixBreakdown,
  calculateStage2GenExpectedCostUsd,
  calculateStage2AsrExpectedCostUsd,
  calculateStage2TotalExpectedCostUsd,
  getStage2CostEnvelopeEstimate,
  PROPOSED_STAGE2_BUDGET_CAP_USD,
  STAGE2_DEFAULT_APPROVAL_GATE,
  validateStage2DataBoundary,
  canRunJevBenchmark,
} from './stage2Design.v1';

