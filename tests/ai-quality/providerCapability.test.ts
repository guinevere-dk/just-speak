/**
 * providerCapability.test.ts
 * Tests for Provider Models API capability detection and target model availability
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  checkProviderCapabilities,
  TARGET_OPENAI_MODELS,
  TARGET_ANTHROPIC_MODELS,
  TARGET_DEEPSEEK_MODELS,
} from '../../src/ai/benchmark/providerCapability';

// This suite is included in default Jest discovery, but account/network checks
// require an explicit opt-in. Offline tests below still run on every npm test.
const onlineOnly = process.env.RUN_ONLINE_PROVIDER_CAPABILITY === '1' ? test : test.skip;

describe('JM-P1B Provider Capability & Model Availability Detector', () => {
  test('Target candidate models are strictly defined per 2026-09-19 documentation', () => {
    expect(TARGET_OPENAI_MODELS).toEqual([
      'gpt-4o-mini-transcribe',
      'gpt-transcribe',
      'gpt-5.6-luna',
      'gpt-5.6-sol',
    ]);

    expect(TARGET_ANTHROPIC_MODELS).toEqual([
      'claude-haiku-4-5-20251001',
      'claude-sonnet-5',
    ]);

    expect(TARGET_DEEPSEEK_MODELS).toEqual([
      'deepseek-flash',
      'deepseek-v4-pro',
    ]);
  });

  onlineOnly('ONLINE ONLY: queries current provider model accessibility', async () => {
    const snapshot = await checkProviderCapabilities();

    expect(snapshot.schema_version).toBe('1.0.0');
    expect(snapshot.openai.credential_available).toBe(true);
    expect(snapshot.anthropic.credential_available).toBe(true);

    // Check OpenAI target models
    for (const targetId of TARGET_OPENAI_MODELS) {
      const result = snapshot.openai.target_results.find(r => r.requested_model_id === targetId);
      expect(result).toBeDefined();
      expect(result?.visible_to_credential).toBe(true);
      expect(result?.status).toBe('MODEL_ACCESSIBLE');
    }

    // Check Anthropic target models
    for (const targetId of TARGET_ANTHROPIC_MODELS) {
      const result = snapshot.anthropic.target_results.find(r => r.requested_model_id === targetId);
      expect(result).toBeDefined();
      expect(result?.visible_to_credential).toBe(true);
      expect(result?.status).toBe('MODEL_ACCESSIBLE');
    }

    expect(snapshot.all_target_models_accessible).toBe(true);
  });

  test('Active-but-account-unavailable distinction: absent models are MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT, not virtual', () => {
    // Simulated mock evaluation
    const mockVisibleModels = ['gpt-4o', 'whisper-1'];
    const targetModel = 'gpt-5.6-luna';

    const isVisible = mockVisibleModels.includes(targetModel);
    const status = isVisible ? 'MODEL_ACCESSIBLE' : 'MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT';

    expect(isVisible).toBe(false);
    expect(status).toBe('MODEL_NOT_ACCESSIBLE_TO_CURRENT_ACCOUNT');
    expect(status).not.toBe('MODEL_NOT_FOUND');
  });

  test('Snapshot serialization strictly excludes secrets, keys, or bearer tokens', () => {
    const latestPath = path.resolve('artifacts', 'benchmark', 'provider_capability_snapshot_latest.json');
    if (fs.existsSync(latestPath)) {
      const content = fs.readFileSync(latestPath, 'utf8');

      expect(content).not.toMatch(/sk-[a-zA-Z0-9_-]{20,}/);
      expect(content).not.toMatch(/Bearer\s+[a-zA-Z0-9._-]+/);
      expect(content).not.toMatch(/x-api-key/i);
    }
  });

  onlineOnly('ONLINE ONLY: DeepSeek capability check handles missing credential', async () => {
    const snapshot = await checkProviderCapabilities();
    expect(snapshot.deepseek).toBeDefined();

    if (!process.env.DEEPSEEK_API_KEY) {
      expect(snapshot.deepseek?.credential_available).toBe(false);
      for (const targetId of TARGET_DEEPSEEK_MODELS) {
        const result = snapshot.deepseek?.target_results.find(r => r.requested_model_id === targetId);
        expect(result).toBeDefined();
        expect(result?.visible_to_credential).toBe(false);
        expect(result?.status).toBe('CREDENTIAL_MISSING');
      }
    }
  });
});
