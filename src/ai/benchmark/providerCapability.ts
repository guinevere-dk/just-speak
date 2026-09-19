/**
 * providerCapability.ts
 * Provider Models API capability detection and target model visibility auditor (v1.0)
 * 
 * Rules:
 * - Queries official Models API endpoints (OpenAI /v1/models, Anthropic /v1/models).
 * - Inference calls = 0, costs = $0.00 (Metadata queries only).
 * - NEVER prints or logs API keys, bearer tokens, or sensitive headers.
 * - If a model is ACTIVE in provider documentation but absent from the account's Models API,
 *   it is classified as MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT (never "virtual/nonexistent").
 */

import * as fs from 'fs';
import * as path from 'path';
import { loadBenchmarkEnv } from './benchmarkEnv';

export const TARGET_OPENAI_MODELS = [
  'gpt-4o-mini-transcribe',
  'gpt-transcribe',
  'gpt-5.6-luna',
  'gpt-5.6-sol',
] as const;

export const TARGET_ANTHROPIC_MODELS = [
  'claude-haiku-4-5-20251001',
  'claude-sonnet-5',
] as const;

export const TARGET_DEEPSEEK_MODELS = [
  'deepseek-flash',
  'deepseek-v4-pro',
] as const;

export type ModelAvailabilityStatus =
  | 'MODEL_ACCESSIBLE'
  | 'MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT'
  | 'CREDENTIAL_MISSING'
  | 'AUTH_FAILED'
  | 'QUERY_ERROR';

export interface TargetModelCapabilityResult {
  readonly provider: 'openai' | 'anthropic' | 'deepseek';
  readonly requested_model_id: string;
  readonly visible_to_credential: boolean;
  readonly status: ModelAvailabilityStatus;
  readonly checked_at: string;
  readonly http_status?: number;
  readonly notes: string;
}

export interface ProviderCapabilitySnapshot {
  readonly schema_version: '1.0.0';
  readonly snapshot_id: string;
  readonly checked_at: string;
  readonly openai: {
    readonly credential_available: boolean;
    readonly http_status?: number;
    readonly total_models_visible: number;
    readonly target_results: TargetModelCapabilityResult[];
    readonly accessible_models_sample: string[];
    readonly error_message?: string;
  };
  readonly anthropic: {
    readonly credential_available: boolean;
    readonly http_status?: number;
    readonly total_models_visible: number;
    readonly target_results: TargetModelCapabilityResult[];
    readonly accessible_models_sample: string[];
    readonly error_message?: string;
  };
  readonly deepseek?: {
    readonly credential_available: boolean;
    readonly http_status?: number;
    readonly total_models_visible: number;
    readonly target_results: TargetModelCapabilityResult[];
    readonly accessible_models_sample: string[];
    readonly error_message?: string;
  };
  readonly all_target_models_accessible: boolean;
}

/**
 * Query OpenAI official Models API
 */
export async function queryOpenAiModels(apiKey: string): Promise<{
  status: number;
  modelIds: string[];
  errorMessage?: string;
}> {
  try {
    const res = await fetch('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      return { status: res.status, modelIds: [], errorMessage: `HTTP ${res.status}: ${errText}` };
    }

    const data: any = await res.json();
    const modelIds: string[] = Array.isArray(data.data) ? data.data.map((m: any) => m.id) : [];
    return { status: res.status, modelIds: modelIds.sort() };
  } catch (err: any) {
    return { status: 0, modelIds: [], errorMessage: err.message };
  }
}

/**
 * Query Anthropic official Models API
 */
export async function queryAnthropicModels(apiKey: string): Promise<{
  status: number;
  modelIds: string[];
  errorMessage?: string;
}> {
  try {
    const res = await fetch('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      return { status: res.status, modelIds: [], errorMessage: `HTTP ${res.status}: ${errText}` };
    }

    const data: any = await res.json();
    const modelIds: string[] = Array.isArray(data.data) ? data.data.map((m: any) => m.id) : [];
    return { status: res.status, modelIds: modelIds.sort() };
  } catch (err: any) {
    return { status: 0, modelIds: [], errorMessage: err.message };
  }
}

/**
 * Query DeepSeek official Models API
 */
export async function queryDeepSeekModels(apiKey: string): Promise<{
  status: number;
  modelIds: string[];
  errorMessage?: string;
}> {
  try {
    const res = await fetch('https://api.deepseek.com/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      return { status: res.status, modelIds: [], errorMessage: `HTTP ${res.status}: ${errText}` };
    }

    const data: any = await res.json();
    const modelIds: string[] = Array.isArray(data.data) ? data.data.map((m: any) => m.id) : [];
    return { status: res.status, modelIds: modelIds.sort() };
  } catch (err: any) {
    return { status: 0, modelIds: [], errorMessage: err.message };
  }
}

/**
 * Perform comprehensive capability audit for all Stage 1 candidate models
 */
export async function checkProviderCapabilities(customTimestamp?: string): Promise<ProviderCapabilitySnapshot> {
  // Ensure local env is loaded safely
  loadBenchmarkEnv();

  const nowIso = customTimestamp ?? new Date().toISOString();
  const snapshotId = `cap_${Date.now()}`;

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();

  // 1. Audit OpenAI Models
  let openaiStatus = 0;
  let openaiModelIds: string[] = [];
  let openaiError: string | undefined;

  if (!openaiKey) {
    openaiError = 'OPENAI_API_KEY is not configured in environment or .env.local';
  } else {
    const res = await queryOpenAiModels(openaiKey);
    openaiStatus = res.status;
    openaiModelIds = res.modelIds;
    openaiError = res.errorMessage;
  }

  const openaiResults: TargetModelCapabilityResult[] = TARGET_OPENAI_MODELS.map(targetId => {
    if (!openaiKey) {
      return {
        provider: 'openai',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'CREDENTIAL_MISSING',
        checked_at: nowIso,
        notes: 'OPENAI_API_KEY not configured.',
      };
    }

    if (openaiStatus === 401 || openaiStatus === 403) {
      return {
        provider: 'openai',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'AUTH_FAILED',
        checked_at: nowIso,
        http_status: openaiStatus,
        notes: `Authentication failed on OpenAI Models API (HTTP ${openaiStatus}).`,
      };
    }

    const isVisible = openaiModelIds.includes(targetId);
    return {
      provider: 'openai',
      requested_model_id: targetId,
      visible_to_credential: isVisible,
      status: isVisible ? 'MODEL_ACCESSIBLE' : 'MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT',
      checked_at: nowIso,
      http_status: openaiStatus,
      notes: isVisible
        ? 'Model is visible and accessible to current credential.'
        : 'Model is active in documentation but not accessible/visible to the current account tier/workspace.',
    };
  });

  // 2. Audit Anthropic Models
  let anthropicStatus = 0;
  let anthropicModelIds: string[] = [];
  let anthropicError: string | undefined;

  if (!anthropicKey) {
    anthropicError = 'ANTHROPIC_API_KEY is not configured in environment or .env.local';
  } else {
    const res = await queryAnthropicModels(anthropicKey);
    anthropicStatus = res.status;
    anthropicModelIds = res.modelIds;
    anthropicError = res.errorMessage;
  }

  const anthropicResults: TargetModelCapabilityResult[] = TARGET_ANTHROPIC_MODELS.map(targetId => {
    if (!anthropicKey) {
      return {
        provider: 'anthropic',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'CREDENTIAL_MISSING',
        checked_at: nowIso,
        notes: 'ANTHROPIC_API_KEY not configured.',
      };
    }

    if (anthropicStatus === 401 || anthropicStatus === 403) {
      return {
        provider: 'anthropic',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'AUTH_FAILED',
        checked_at: nowIso,
        http_status: anthropicStatus,
        notes: `Authentication failed on Anthropic Models API (HTTP ${anthropicStatus}).`,
      };
    }

    const isVisible = anthropicModelIds.includes(targetId);
    return {
      provider: 'anthropic',
      requested_model_id: targetId,
      visible_to_credential: isVisible,
      status: isVisible ? 'MODEL_ACCESSIBLE' : 'MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT',
      checked_at: nowIso,
      http_status: anthropicStatus,
      notes: isVisible
        ? 'Model is visible and accessible to current credential.'
        : 'Model is active in documentation but not accessible/visible to the current account tier/workspace.',
    };
  });

  // 3. Audit DeepSeek Models (Optional / Research Only)
  let deepseekStatus = 0;
  let deepseekModelIds: string[] = [];
  let deepseekError: string | undefined;

  if (!deepseekKey) {
    deepseekError = 'DEEPSEEK_API_KEY is not configured in environment or .env.local';
  } else {
    const res = await queryDeepSeekModels(deepseekKey);
    deepseekStatus = res.status;
    deepseekModelIds = res.modelIds;
    deepseekError = res.errorMessage;
  }

  const deepseekResults: TargetModelCapabilityResult[] = TARGET_DEEPSEEK_MODELS.map(targetId => {
    if (!deepseekKey) {
      return {
        provider: 'deepseek',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'CREDENTIAL_MISSING',
        checked_at: nowIso,
        notes: 'DEEPSEEK_API_KEY not configured.',
      };
    }

    if (deepseekStatus === 401 || deepseekStatus === 403) {
      return {
        provider: 'deepseek',
        requested_model_id: targetId,
        visible_to_credential: false,
        status: 'AUTH_FAILED',
        checked_at: nowIso,
        http_status: deepseekStatus,
        notes: `Authentication failed on DeepSeek Models API (HTTP ${deepseekStatus}).`,
      };
    }

    const isVisible = deepseekModelIds.includes(targetId);
    return {
      provider: 'deepseek',
      requested_model_id: targetId,
      visible_to_credential: isVisible,
      status: isVisible ? 'MODEL_ACCESSIBLE' : 'MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT',
      checked_at: nowIso,
      http_status: deepseekStatus,
      notes: isVisible
        ? 'Model is visible and accessible to current credential.'
        : 'Model is active in documentation but not accessible/visible to the current account tier/workspace.',
    };
  });

  const allTargetAccessible =
    openaiResults.every(r => r.visible_to_credential) &&
    anthropicResults.every(r => r.visible_to_credential);

  const snapshot: ProviderCapabilitySnapshot = {
    schema_version: '1.0.0',
    snapshot_id: snapshotId,
    checked_at: nowIso,
    openai: {
      credential_available: !!openaiKey,
      http_status: openaiStatus || undefined,
      total_models_visible: openaiModelIds.length,
      target_results: openaiResults,
      accessible_models_sample: openaiModelIds.slice(0, 20),
      error_message: openaiError,
    },
    anthropic: {
      credential_available: !!anthropicKey,
      http_status: anthropicStatus || undefined,
      total_models_visible: anthropicModelIds.length,
      target_results: anthropicResults,
      accessible_models_sample: anthropicModelIds.slice(0, 20),
      error_message: anthropicError,
    },
    deepseek: {
      credential_available: !!deepseekKey,
      http_status: deepseekStatus || undefined,
      total_models_visible: deepseekModelIds.length,
      target_results: deepseekResults,
      accessible_models_sample: deepseekModelIds.slice(0, 20),
      error_message: deepseekError,
    },
    all_target_models_accessible: allTargetAccessible,
  };

  return snapshot;
}

/**
 * Save capability snapshot to Git-ignored artifacts folder
 */
export function saveProviderCapabilitySnapshot(
  snapshot: ProviderCapabilitySnapshot,
  customDir?: string
): string {
  const artifactsDir = customDir || path.resolve('artifacts', 'benchmark');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
  }

  const timestamp = snapshot.checked_at.replace(/[:.]/g, '-');
  const filePath = path.join(artifactsDir, `provider_capability_snapshot_${timestamp}.json`);
  fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), 'utf8');

  // Also write latest symlink/file for convenience
  const latestPath = path.join(artifactsDir, 'provider_capability_snapshot_latest.json');
  fs.writeFileSync(latestPath, JSON.stringify(snapshot, null, 2), 'utf8');

  return filePath;
}
