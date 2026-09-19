/**
 * stage1ExecutionProfile.v1.ts
 * P1B Stage 1 (Smoke Test) 실행 프로필, 출력 한도, 예산 상한 및 사전 조건 잠금 (v1.0)
 * 
 * 불변 규칙:
 * - Stage 1 = SMOKE TEST. 목적은 SDK 연결, 계약 준수, JSON 파싱, 텔레메트리, 과금 회계 점검이다 (지능 비교 아님).
 * - 모델별 reasoning/thinking 차이로 비용과 스키마 검증이 흔들리지 않도록 최소 reasoning profile을 강제한다.
 * - Stage 2 quality evaluation profile은 Stage 1의 smoke 설정을 자동 상속하지 않으며 Stage 1 종료 후 결정한다.
 * - 실제 inference API 호출 전까지 비용은 $0.00을 유지하며 API 키는 코드/로그에 절대 커밋하지 않는다.
 */

import { AudioManifestItem, STAGE_1_AUDIO_FIXTURE_IDS } from '../../../tests/ai-quality/audio/audioManifest.v1';
import { PipelineOperation } from '../contracts/common.v1';

// =========================================================================
// 1. Stage Purpose & Profile Concept Separation
// =========================================================================
export const STAGE_1_PURPOSE = 'CONTRACT_SMOKE_TEST' as const;
export const STAGE_1_PROFILE_TYPE = 'CONTRACT_SMOKE_PROFILE' as const;
export const STAGE_2_PROFILE_TYPE = 'QUALITY_EVALUATION_PROFILE' as const;

// =========================================================================
// 2. Stage 1 Model Execution Profiles (Minimal Reasoning Configuration)
// =========================================================================
export interface OpenAiStage1ExecutionProfile {
  readonly model_id: 'gpt-5.6-luna' | 'gpt-5.6-sol';
  readonly reasoning_effort: 'none';
  readonly structured_output: true;
  readonly max_output_tokens: number;
  readonly track_actual_usage: true;
}

export interface AnthropicSonnet5Stage1ExecutionProfile {
  readonly model_id: 'claude-sonnet-5';
  readonly thinking: { readonly type: 'disabled' };
  readonly manual_extended_thinking_budget: null;
  readonly max_tokens: number;
  readonly track_actual_usage: true;
}

export interface AnthropicHaikuStage1ExecutionProfile {
  readonly model_id: 'claude-haiku-4-5-20251001';
  readonly thinking_enabled: false;
  readonly max_tokens: number;
  readonly track_actual_usage: true;
}

export interface DeepSeekStage1ExecutionProfile {
  readonly model_id: 'deepseek-flash' | 'deepseek-v4-pro';
  readonly reasoning_effort: 'none';
  readonly structured_output: true;
  readonly max_output_tokens: number;
  readonly track_actual_usage: true;
}

export interface MistralStage1ExecutionProfile {
  readonly model_id: 'mistral-small-2603';
  readonly reasoning_effort: 'none';
  readonly structured_output: true;
  readonly max_tokens: number;
  readonly track_actual_usage: true;
}

export interface GroqStage1ExecutionProfile {
  readonly model_id: 'openai/gpt-oss-20b' | 'openai/gpt-oss-120b';
  readonly reasoning_effort: 'low';
  readonly structured_output: true;
  readonly max_tokens: number;
  readonly track_actual_usage: true;
}

export interface AlibabaStage1ExecutionProfile {
  readonly model_id: 'qwen3.7-plus';
  readonly enable_thinking: false;
  readonly structured_output: true;
  readonly max_tokens: number;
  readonly track_actual_usage: true;
}

export type Stage1GenExecutionProfile =
  | OpenAiStage1ExecutionProfile
  | AnthropicSonnet5Stage1ExecutionProfile
  | AnthropicHaikuStage1ExecutionProfile
  | DeepSeekStage1ExecutionProfile
  | MistralStage1ExecutionProfile
  | GroqStage1ExecutionProfile
  | AlibabaStage1ExecutionProfile;

// =========================================================================
// 3. Operation Output Ceilings (Target Envelopes)
// =========================================================================
export const STAGE1_OPERATION_OUTPUT_CEILINGS: Record<PipelineOperation, number> = {
  transcription: 0, // ASR does not use max_output_tokens
  answer_generation: 1200, // target envelope = 1,200 tokens
  practice_analysis: 1000, // target envelope = 1,000 tokens
};

export const STAGE1_CONSERVATIVE_INPUT_ESTIMATES: Record<PipelineOperation, number> = {
  transcription: 0,
  answer_generation: 1200,
  practice_analysis: 1800,
};

export type SmokeResultClassification = 
  | 'PASS'
  | 'SMOKE_CONFIGURATION_INSUFFICIENT'
  | 'CONTRACT_FAILURE';

/**
 * Smoke 실행 중 절단(truncation) 또는 스키마 오류 발생 시 분류 헬퍼:
 * 토큰 한도 부족으로 인한 절단은 모델 지능 실패가 아닌 SMOKE_CONFIGURATION_INSUFFICIENT로 분류한다.
 */
export function classifySmokeExecutionResult(options: {
  readonly schema_valid: boolean;
  readonly response_truncated: boolean;
}): SmokeResultClassification {
  if (options.response_truncated) {
    return 'SMOKE_CONFIGURATION_INSUFFICIENT';
  }
  if (!options.schema_valid) {
    return 'CONTRACT_FAILURE';
  }
  return 'PASS';
}

/**
 * Stage 1 모델별 구체적 실행 프로필 생성기
 */
export function getStage1ExecutionProfile(
  modelId: string,
  operation: PipelineOperation
): Stage1GenExecutionProfile {
  const ceiling = STAGE1_OPERATION_OUTPUT_CEILINGS[operation] || 1200;

  switch (modelId) {
    case 'gpt-5.6-luna':
    case 'gpt-5.6-sol':
      return {
        model_id: modelId,
        reasoning_effort: 'none',
        structured_output: true,
        max_output_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'deepseek-flash':
    case 'deepseek-v4-pro':
      return {
        model_id: modelId,
        reasoning_effort: 'none',
        structured_output: true,
        max_output_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'claude-sonnet-5':
      return {
        model_id: 'claude-sonnet-5',
        thinking: { type: 'disabled' },
        manual_extended_thinking_budget: null,
        max_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'claude-haiku-4-5-20251001':
      return {
        model_id: 'claude-haiku-4-5-20251001',
        thinking_enabled: false,
        max_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'mistral-small-2603':
      return {
        model_id: 'mistral-small-2603',
        reasoning_effort: 'none',
        structured_output: true,
        max_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'openai/gpt-oss-20b':
    case 'openai/gpt-oss-120b':
      return {
        model_id: modelId,
        reasoning_effort: 'low',
        structured_output: true,
        max_tokens: ceiling,
        track_actual_usage: true,
      };
    case 'qwen3.7-plus':
      return {
        model_id: 'qwen3.7-plus',
        enable_thinking: false,
        structured_output: true,
        max_tokens: ceiling,
        track_actual_usage: true,
      };
    default:
      throw new Error(`Unsupported model for Stage 1 execution profile: ${modelId}`);
  }
}

// =========================================================================
// 4. Stage 1 Cost & Budget Metadata
// =========================================================================
export const STAGE1_ESTIMATED_ENVELOPE_COST_USD = 0.59273; // ~$0.59
export const STAGE1_BUDGET_CAP_USD = 2.00;

export function isWithinStage1BudgetCap(cumulativeProjectedOrActualSpendUsd: number): boolean {
  return cumulativeProjectedOrActualSpendUsd <= STAGE1_BUDGET_CAP_USD;
}

// =========================================================================
// 5. Stage 1 ASR 5-Clip Audio Readiness Check
// =========================================================================
export const STAGE1_AUDIO_STATUS_WHEN_UNRECORDED = 'BLOCKED_WAITING_FOR_AUDIO_CAPTURE' as const;

export function checkStage1AudioReadiness(fixtures: AudioManifestItem[]): {
  readonly ready: boolean;
  readonly status: 'READY' | 'BLOCKED_WAITING_FOR_AUDIO_CAPTURE';
  readonly unverified_fixture_ids: string[];
} {
  const stage1Fixtures = fixtures.filter(f => (STAGE_1_AUDIO_FIXTURE_IDS as readonly string[]).includes(f.audio_fixture_id));
  const unverified = stage1Fixtures
    .filter(f => f.gold_status !== 'HUMAN_VERIFIED')
    .map(f => f.audio_fixture_id);

  if (stage1Fixtures.length < 5 || unverified.length > 0) {
    return {
      ready: false,
      status: STAGE1_AUDIO_STATUS_WHEN_UNRECORDED,
      unverified_fixture_ids: unverified,
    };
  }

  return {
    ready: true,
    status: 'READY',
    unverified_fixture_ids: [],
  };
}

// =========================================================================
// 6. Stage 1 Hard Preconditions Check
// =========================================================================
export interface Stage1PreconditionsState {
  readonly user_budget_approved: boolean;
  readonly data_handling_approved: boolean;
  readonly five_stage1_audio_fixtures_human_verified: boolean;
  readonly openai_api_credential_available: boolean;
  readonly anthropic_api_credential_available: boolean;
  readonly execution_profiles_resolved: boolean;
  readonly working_tree_clean: boolean;
  readonly tests_pass: boolean;
}

export interface Stage1PreconditionsCheckResult {
  readonly can_start: boolean;
  readonly missing_preconditions: string[];
}

/**
 * Stage 1 벤치마크 실행 전 8대 필수 사전 조건 검사
 */
export function checkStage1Preconditions(state: Stage1PreconditionsState): Stage1PreconditionsCheckResult {
  const missing: string[] = [];

  if (!state.user_budget_approved) {
    missing.push('USER_BUDGET_APPROVED');
  }
  if (!state.data_handling_approved) {
    missing.push('DATA_HANDLING_APPROVED');
  }
  if (!state.five_stage1_audio_fixtures_human_verified) {
    missing.push('FIVE_STAGE1_AUDIO_FIXTURES_HUMAN_VERIFIED');
  }
  if (!state.openai_api_credential_available) {
    missing.push('OPENAI_API_CREDENTIAL_AVAILABLE');
  }
  if (!state.anthropic_api_credential_available) {
    missing.push('ANTHROPIC_API_CREDENTIAL_AVAILABLE');
  }
  if (!state.execution_profiles_resolved) {
    missing.push('EXECUTION_PROFILES_RESOLVED');
  }
  if (!state.working_tree_clean) {
    missing.push('WORKING_TREE_CLEAN');
  }
  if (!state.tests_pass) {
    missing.push('TESTS_PASS');
  }

  return {
    can_start: missing.length === 0,
    missing_preconditions: missing,
  };
}
