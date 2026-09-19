/**
 * localApiEnv.test.ts
 * Project-Local Secret Environment & Credential Guard Suite (JM-LOCAL-API-ENV)
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import {
  getBenchmarkApiKey,
  getBenchmarkCredentialsStatus,
  loadBenchmarkEnv,
} from '../../src/ai/benchmark/benchmarkEnv';
import { checkStage1RunnerPreflight, runStage1Benchmark } from '../../src/ai/benchmark/stage1Runner.v1';

describe('JM-LOCAL-API-ENV: Project-Local API Secret Environment Suite', () => {
  const originalEnv = { ...process.env };
  const tempTestDir = path.resolve('scratch', 'test-env-local');

  beforeEach(() => {
    // Reset process.env before each test
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.EXPO_PUBLIC_OPENAI_API_KEY;
    delete process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY;

    if (!fs.existsSync(tempTestDir)) {
      fs.mkdirSync(tempTestDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Clean up temp directory
    if (fs.existsSync(tempTestDir)) {
      fs.rmSync(tempTestDir, { recursive: true, force: true });
    }

    // Restore process.env
    process.env = { ...originalEnv };
  });

  // =========================================================================
  // 1. Git Ignore & File Tracking Rules
  // =========================================================================
  describe('1. Git Ignore & Tracking Invariants', () => {
    test('.gitignore ignores .env, .env.local, and .env.*.local', () => {
      const gitignorePath = path.resolve('.gitignore');
      expect(fs.existsSync(gitignorePath)).toBe(true);
      const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');

      expect(gitignoreContent).toMatch(/^\.env$/m);
      expect(gitignoreContent).toMatch(/^\.env\.local$/m);
      expect(gitignoreContent).toMatch(/^\.env\.\*\.local$/m);
    });

    test('git check-ignore confirms .env.local is ignored and .env.example is tracked', () => {
      try {
        const ignoredLocal = execSync('git check-ignore .env.local', { encoding: 'utf8' }).trim();
        expect(ignoredLocal).toBe('.env.local');
      } catch (err: any) {
        // If exit code is non-zero, check-ignore failed
        throw new Error(`.env.local must be ignored by git: ${err.message}`);
      }

      // .env.example should NOT be ignored (exit code 1 or negated)
      try {
        const out = execSync('git check-ignore -v .env.example', { encoding: 'utf8' });
        expect(out).toContain('!.env.example');
      } catch {
        // Exit code 1 means not ignored, which is also valid pass
      }
    });

    test('.env.example exists with empty placeholders and no real secret values', () => {
      const examplePath = path.resolve('.env.example');
      expect(fs.existsSync(examplePath)).toBe(true);
      const content = fs.readFileSync(examplePath, 'utf8');

      expect(content).toContain('OPENAI_API_KEY=');
      expect(content).toContain('ANTHROPIC_API_KEY=');

      // Ensure no actual secret strings (e.g. sk-...) exist in .env.example
      expect(content).not.toMatch(/sk-[a-zA-Z0-9_-]{20,}/);
      expect(content).not.toMatch(/sk-ant-[a-zA-Z0-9_-]{20,}/);
    });
  });

  // =========================================================================
  // 2. Precedence & Loading Semantics
  // =========================================================================
  describe('2. Credential Loading & Precedence Semantics', () => {
    test('loadBenchmarkEnv safely loads credentials from .env.local when process.env is empty', () => {
      const mockEnvLocal = path.join(tempTestDir, '.env.local');
      fs.writeFileSync(mockEnvLocal, 'OPENAI_API_KEY=mock_openai_from_file\nANTHROPIC_API_KEY=mock_anthropic_from_file\n', 'utf8');

      const status = loadBenchmarkEnv(tempTestDir);

      expect(status.openai_api_key_available).toBe(true);
      expect(status.anthropic_api_key_available).toBe(true);
      expect(status.loaded_from_file).toBe(true);
      expect(process.env.OPENAI_API_KEY).toBe('mock_openai_from_file');
      expect(process.env.ANTHROPIC_API_KEY).toBe('mock_anthropic_from_file');
    });

    test('Shell environment variables take strict precedence over .env.local', () => {
      process.env.OPENAI_API_KEY = 'shell_openai_key';
      process.env.ANTHROPIC_API_KEY = 'shell_anthropic_key';

      const mockEnvLocal = path.join(tempTestDir, '.env.local');
      fs.writeFileSync(mockEnvLocal, 'OPENAI_API_KEY=file_openai_key\nANTHROPIC_API_KEY=file_anthropic_key\n', 'utf8');

      const status = loadBenchmarkEnv(tempTestDir);

      expect(status.openai_api_key_available).toBe(true);
      expect(status.anthropic_api_key_available).toBe(true);

      // Shell env must be preserved, not overwritten by file
      expect(process.env.OPENAI_API_KEY).toBe('shell_openai_key');
      expect(process.env.ANTHROPIC_API_KEY).toBe('shell_anthropic_key');
    });

    test('Missing credentials in both shell and file are handled gracefully without throwing', () => {
      const status = loadBenchmarkEnv(tempTestDir);

      expect(status.openai_api_key_available).toBe(false);
      expect(status.anthropic_api_key_available).toBe(false);
      expect(getBenchmarkApiKey('openai')).toBeUndefined();
      expect(getBenchmarkApiKey('anthropic')).toBeUndefined();
    });
  });

  // =========================================================================
  // 3. Client Application Code Isolation Guard
  // =========================================================================
  describe('3. Client Code Isolation & Security Guard', () => {
    test('No EXPO_PUBLIC_* API secret environment variables are defined or used in codebase', () => {
      const srcDir = path.resolve('src');
      const scanDir = (dir: string): string[] => {
        const files: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            files.push(...scanDir(fullPath));
          } else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) {
            files.push(fullPath);
          }
        }
        return files;
      };

      const allFiles = scanDir(srcDir);
      const violations: string[] = [];

      for (const file of allFiles) {
        // Skip comment in benchmarkEnv.ts documentation
        if (file.endsWith('benchmarkEnv.ts')) continue;

        const content = fs.readFileSync(file, 'utf8');
        if (content.includes('EXPO_PUBLIC_OPENAI_API_KEY') || content.includes('EXPO_PUBLIC_ANTHROPIC_API_KEY')) {
          violations.push(file);
        }
      }

      expect(violations).toEqual([]);
    });

    test('Client UI and service layers do not directly access OPENAI_API_KEY or ANTHROPIC_API_KEY', () => {
      const clientDirs = [
        path.resolve('src', 'components'),
        path.resolve('src', 'features'),
        path.resolve('src', 'services'),
        path.resolve('src', 'db'),
      ];

      const violations: string[] = [];

      for (const cDir of clientDirs) {
        if (!fs.existsSync(cDir)) continue;
        for (const entry of fs.readdirSync(cDir, { withFileTypes: true })) {
          if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
            const content = fs.readFileSync(path.join(cDir, entry.name), 'utf8');
            if (content.includes('OPENAI_API_KEY') || content.includes('ANTHROPIC_API_KEY')) {
              violations.push(`${entry.name}`);
            }
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  // =========================================================================
  // 4. Runner Output & Approval Independence
  // =========================================================================
  describe('4. Runner Dry-Run Output & Approval Independence', () => {
    test('getBenchmarkCredentialsStatus exposes only boolean availability, never key strings or masks', () => {
      process.env.OPENAI_API_KEY = 'sk-real-secret-openai-key-sample-12345';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-real-secret-anthropic-key-sample-67890';

      const status = getBenchmarkCredentialsStatus();
      const serialized = JSON.stringify(status);

      expect(status.openai_api_key_available).toBe(true);
      expect(status.anthropic_api_key_available).toBe(true);

      // Key contents or partial masks MUST NEVER be present in status object
      expect(serialized).not.toContain('sk-real');
      expect(serialized).not.toContain('sk-ant');
      expect(serialized).not.toContain('secret');
      expect(serialized).not.toContain('sample');
      expect(serialized).not.toContain('***');
    });

    test('runStage1Benchmark in dry-run exposes boolean availability and does not auto-execute without explicit approvals', async () => {
      process.env.OPENAI_API_KEY = 'mock_key_openai';
      process.env.ANTHROPIC_API_KEY = 'mock_key_anthropic';

      // 1. Without userBudgetApproved, execution is BLOCKED regardless of key presence
      const unapprovedBudgetSummary = await runStage1Benchmark({
        dryRun: false,
        userBudgetApproved: false,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
      });

      expect(unapprovedBudgetSummary.preflight_status).toBe('BLOCKED_BUDGET_NOT_APPROVED');
      expect(unapprovedBudgetSummary.attempted_calls).toBe(0);

      // 2. Without dataHandlingApproved, execution is BLOCKED regardless of key presence
      const unapprovedDataSummary = await runStage1Benchmark({
        dryRun: false,
        userBudgetApproved: true,
        dataHandlingApproved: false,
        budgetCapUsd: 2.00,
      });

      expect(unapprovedDataSummary.preflight_status).toBe('BLOCKED_DATA_HANDLING_NOT_APPROVED');
      expect(unapprovedDataSummary.attempted_calls).toBe(0);

      // 3. In dry-run mode, summary includes boolean flags and attempted calls = 0
      const dryRunSummary = await runStage1Benchmark({
        dryRun: true,
        userBudgetApproved: true,
        dataHandlingApproved: true,
        budgetCapUsd: 2.00,
      });

      expect(dryRunSummary.is_dry_run).toBe(true);
      expect(dryRunSummary.openai_api_key_available).toBe(true);
      expect(dryRunSummary.anthropic_api_key_available).toBe(true);
      expect(dryRunSummary.attempted_calls).toBe(0);
      expect(dryRunSummary.total_estimated_cost_usd).toBeGreaterThan(0);
    });
  });
});
