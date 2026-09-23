/**
 * secretBoundary.test.ts
 * Security Negative & Isolation Tests (v1.0)
 * 
 * Verifies:
 * - Mobile client source tree contains ZERO references to OPENAI_API_KEY.
 * - Mobile gateway adapters require only gatewayBaseUrl and have zero secret fields.
 * - Server code accesses process.env.OPENAI_API_KEY only by name, zero hardcoded secrets.
 * - Server adapters block unauthorized live calls with LIVE_CALL_UNAUTHORIZED.
 * - Gateway server rejects unauthorized requests with HTTP 403 LIVE_CALL_UNAUTHORIZED.
 * - The pipeline functions completely offline with zero credentials.
 * - Versioned contract JSON parsing is safe and resilient.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';
import { AddressInfo } from 'net';
import {
  ServerOpenAiGptTranscribeProvider,
  ServerOpenAiLunaAnswerGenerationProvider,
  ServerOpenAiLunaPracticeAnalysisProvider,
} from '../../src/server/serverOpenAiAdapters';
import { createGatewayServer } from '../../src/server/verificationGatewayServer';
import {
  GatewayTranscriptionProvider,
  GatewayAnswerGenerationProvider,
  GatewayPracticeAnalysisProvider,
} from '../../src/ai/adapters/gatewayAiProvider';
import { FakeAiQualityProvider } from '../../src/ai/adapters/fakeAiQualityProvider';
import { executeLearningPipeline } from '../../src/services/learningPipelineService';
import { createNodeTestDatabase } from '../../src/data/nodeDatabase';
import { getOrCreateLocalProfile } from '../../src/data/repository';
import { parseVersionedJson, QuestionFamily, QuestionVariant } from '../../src/domain/types';

describe('Security Negative & Isolation Tests', () => {
  describe('1. Mobile Client Secret Elimination Audit', () => {
    const mobileDirectories = [
      path.resolve('src', 'features'),
      path.resolve('src', 'data'),
      path.resolve('src', 'domain'),
      path.resolve('src', 'services'),
      path.resolve('src', 'ai', 'adapters'),
    ];

    const mobileFiles = [
      path.resolve('App.tsx'),
      path.resolve('app.json'),
      path.resolve('index.ts'),
    ];

    function checkFilesForPattern(dir: string, pattern: RegExp, violations: string[]) {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          checkFilesForPattern(fullPath, pattern, violations);
        } else if (entry.isFile() && /\.(ts|tsx|js|json)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, 'utf8');
          if (pattern.test(content)) {
            violations.push(fullPath);
          }
        }
      }
    }

    test('Mobile client code contains 0 occurrences of OPENAI_API_KEY', () => {
      const violations: string[] = [];
      const secretPattern = /OPENAI_API_KEY/i;

      for (const dir of mobileDirectories) {
        checkFilesForPattern(dir, secretPattern, violations);
      }
      for (const file of mobileFiles) {
        if (fs.existsSync(file)) {
          const content = fs.readFileSync(file, 'utf8');
          if (secretPattern.test(content)) {
            violations.push(file);
          }
        }
      }

      expect(violations).toEqual([]);
    });

    test('Mobile gateway client adapters accept only gatewayBaseUrl and contain zero secret fields', () => {
      const transcribe = new GatewayTranscriptionProvider({ gatewayBaseUrl: 'http://localhost:3000' });
      const answerGen = new GatewayAnswerGenerationProvider({ gatewayBaseUrl: 'http://localhost:3000' });
      const practiceAnal = new GatewayPracticeAnalysisProvider({ gatewayBaseUrl: 'http://localhost:3000' });

      // No apiKey properties on any client provider instances
      expect((transcribe as any).apiKey).toBeUndefined();
      expect((answerGen as any).apiKey).toBeUndefined();
      expect((practiceAnal as any).apiKey).toBeUndefined();
    });
  });

  describe('2. Server Secret Handling & Authorization Guard Audit', () => {
    test('Server-side adapters reference OPENAI_API_KEY by env variable name only, no hardcoded values', () => {
      const serverCode = fs.readFileSync(path.resolve('src', 'server', 'serverOpenAiAdapters.ts'), 'utf8');
      expect(serverCode).toContain('process.env.OPENAI_API_KEY');
      // Must not contain any actual key literal (e.g. sk-...)
      expect(serverCode).not.toMatch(/sk-[a-zA-Z0-9]{20,}/);
    });

    test('Server adapters default to isLiveCallAuthorized = false and reject live attempts with LIVE_CALL_UNAUTHORIZED', async () => {
      const transcribe = new ServerOpenAiGptTranscribeProvider();
      expect(transcribe.isLiveCallAuthorized).toBe(false);
      await expect(
        transcribe.transcribe({
          requestId: 'req_1',
          audioAsset: { uri: 'test.m4a', duration_ms: 10, file_size_bytes: 10 },
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');

      const answerGen = new ServerOpenAiLunaAnswerGenerationProvider();
      expect(answerGen.isLiveCallAuthorized).toBe(false);
      await expect(
        answerGen.generateAnswer({
          requestId: 'req_2',
          promptEn: 'Hi',
          taskType: 'description',
          originalStoryText: 'Story',
          requestedStyle: 'simple',
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');

      const practiceAnal = new ServerOpenAiLunaPracticeAnalysisProvider();
      expect(practiceAnal.isLiveCallAuthorized).toBe(false);
      await expect(
        practiceAnal.analyzePractice({
          requestId: 'req_3',
          presentedQuestionSnapshot: { variantId: 'v1', promptEn: 'Hi', taskType: 'description' },
          transcriptUsed: { type: 'raw', text: 'Hi' },
          rawTranscriptText: 'Hi',
          answerVersionUsed: { id: 'av1', answerText: 'Hi' },
          helpState: 'script_hidden',
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');
    });

    test('Gateway HTTP server blocks unauthorized requests with HTTP 403 LIVE_CALL_UNAUTHORIZED', async () => {
      const server = createGatewayServer({ upstreamMode: 'live', isLiveCallAuthorized: false });
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const port = (server.address() as AddressInfo).port;
      const baseUrl = `http://127.0.0.1:${port}`;

      try {
        // Health check
        const healthRes = await fetch(`${baseUrl}/health`);
        expect(healthRes.status).toBe(200);
        const healthBody = await healthRes.json();
        expect(healthBody.status).toBe('healthy');

        // Test POST /api/v1/generate-answer without authorization -> 403 LIVE_CALL_UNAUTHORIZED
        const res = await fetch(`${baseUrl}/api/v1/generate-answer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: 'req_unauth',
            promptEn: 'Test',
            taskType: 'description',
            originalStoryText: 'Text',
            requestedStyle: 'simple',
          }),
        });

        expect(res.status).toBe(403);
        const body = await res.json();
        expect(body.error_code).toBe('LIVE_CALL_UNAUTHORIZED');
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });

  describe('3. Zero-Credential Offline Execution', () => {
    test('Pipeline executes 100% offline in fake mode with ZERO API keys in environment', async () => {
      const originalKey = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      try {
        const db = await createNodeTestDatabase(true);
        const profile = await getOrCreateLocalProfile(db);
        const family = (await db.getFirstAsync<QuestionFamily>('SELECT * FROM question_families LIMIT 1;'))!;
        const variant = (await db.getFirstAsync<QuestionVariant>('SELECT * FROM question_variants WHERE family_id = ? LIMIT 1;', [family.id]))!;

        const fakeProvider = new FakeAiQualityProvider();
        const result = await executeLearningPipeline({
          db,
          userId: profile.id,
          family,
          variant,
          audioAsset: {
            id: 'aud_offline_01',
            file_uri: 'file:///offline/test.m4a',
            relative_path: 'offline/test.m4a',
            duration_ms: 3000,
            file_size_bytes: 12000,
            mime_type: 'audio/m4a',
            category: 'initial_story',
            state: 'recorded',
            created_at: new Date().toISOString(),
          },
          requestedStyle: 'simple',
          providers: {
            transcriptionProvider: fakeProvider,
            answerGenerationProvider: fakeProvider,
            practiceAnalysisProvider: fakeProvider,
          },
        });

        expect(result.learningRecord).toBeDefined();
        expect(result.learningRecord.transcript_raw).toBeDefined();
        expect(fakeProvider.asrCalls).toBe(1);
        expect(fakeProvider.answerGenCalls).toBe(1);
        expect(fakeProvider.practiceAnalysisCalls).toBe(1);
      } finally {
        if (originalKey) {
          process.env.OPENAI_API_KEY = originalKey;
        }
      }
    });
  });

  describe('4. Persisted Contract Versioning & Deserialization Safety', () => {
    test('parseVersionedJson correctly detects schema_version and handles missing or corrupt data', () => {
      const validV1 = JSON.stringify({ schema_version: '1.0', answer: 'Hello world' });
      const res1 = parseVersionedJson(validV1);
      expect(res1.version).toBe('1.0');
      expect(res1.data?.answer).toBe('Hello world');

      const missingVersion = JSON.stringify({ answer: 'Legacy' });
      const res2 = parseVersionedJson(missingVersion);
      expect(res2.version).toBe('1.0'); // defaults to 1.0

      const futureVersion = JSON.stringify({ schema_version: '2.0', custom_field: 'v2' });
      const res3 = parseVersionedJson(futureVersion);
      expect(res3.version).toBe('2.0');
      expect(res3.data?.custom_field).toBe('v2');

      const nullInput = parseVersionedJson(null);
      expect(nullInput.version).toBe('unknown');
      expect(nullInput.data).toBeNull();

      const corruptInput = parseVersionedJson('{ not valid json }');
      expect(corruptInput.version).toBe('invalid');
      expect(corruptInput.data).toBeNull();
    });
  });
});
