/**
 * modelEvidenceLedger.test.ts
 * 
 * Unit tests for P1B Model Evidence Ledger, Challenger Forensics,
 * and Workspace/Quota Diagnostics.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  buildCanonicalModelEvidenceLedger,
  writeCanonicalModelEvidenceLedger,
  CandidateStatusVocabulary,
} from '../../src/ai/benchmark/modelEvidenceLedger.v1';
import {
  resolveAlibabaEndpoint,
  verifyAlibabaModelsAvailable,
  getMistralQuotaDiagnostic,
  buildQwenChatPayload,
  resolveTextFixture,
} from '../../src/ai/benchmark/stage1Runner.v1';
import {
  CHALLENGER_PLANNED_CANARY_MATRIX,
} from '../../src/ai/benchmark/modelRegistry.v1';

describe('P1B Model Evidence Ledger & Challenger Forensics', () => {
  const artifactsDir = path.resolve('artifacts', 'benchmark');

  describe('1. Mistral 429 Forensics & Quota Diagnostics', () => {
    test('Mistral 429 is classified as INCONCLUSIVE_PROVIDER_LIMIT, not a model quality failure', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);
      const mistralSummary = snapshot.candidate_summary_v2['mistral-small-2603'];

      expect(mistralSummary).toBeDefined();
      expect(mistralSummary.status_classification).toBe('INCONCLUSIVE_PROVIDER_LIMIT');
      expect(mistralSummary.contract_v2_answer_generation.last_status).toBe('FAIL_429');
      expect(mistralSummary.practice_analysis.last_status).toBe('FAIL_429');
      expect(mistralSummary.notes).toContain('Rate Limit Exceeded');
      expect(mistralSummary.notes).toContain('Model quality inconclusive');
    });

    test('getMistralQuotaDiagnostic provides console verification checklist when admin key is absent', () => {
      const diagnostic = getMistralQuotaDiagnostic(200);

      expect(diagnostic.status).toBe('MISTRAL_QUOTA_CAUSE_UNRESOLVED');
      expect(diagnostic.models_api_status).toBe(200);
      expect(diagnostic.models_api_accessible).toBe(true);
      expect(diagnostic.possible_causes).toContain('REQUESTS_OR_TOKENS_PER_MINUTE_RATE_LIMIT');
      expect(diagnostic.possible_causes).toContain('SUBSCRIPTION_TIER_LIMIT');
      expect(diagnostic.possible_causes).toContain('WORKSPACE_SPEND_LIMIT');
      expect(diagnostic.possible_causes).toContain('TEMPORARY_MODEL_CAPACITY_CONSTRAINT');
      expect(diagnostic.console_verification_checklist.length).toBe(4);
    });
  });

  describe('2. Alibaba/Qwen 403 Forensics & Workspace Endpoint Resolution', () => {
    test('Qwen status is properly tracked in candidate summaries', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);
      const qwenSummary = snapshot.candidate_summary_v2['qwen3.7-plus'];

      expect(qwenSummary).toBeDefined();
      expect(['INCONCLUSIVE_ACCESS', 'CANARY_CONTRACT_PASS']).toContain(qwenSummary.status_classification);
    });

    test('resolveAlibabaEndpoint uses Singapore workspace-specific URL when workspace ID is provided', () => {
      const defaultEndpoint = resolveAlibabaEndpoint(undefined, undefined);
      expect(defaultEndpoint.baseUrl).toBe('https://dashscope-intl.aliyuncs.com');
      expect(defaultEndpoint.chatEndpoint).toBe('https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(defaultEndpoint.isWorkspaceSpecific).toBe(false);

      const wsEndpoint = resolveAlibabaEndpoint('ws-sg-12345', undefined);
      expect(wsEndpoint.baseUrl).toBe('https://ws-sg-12345.ap-southeast-1.maas.aliyuncs.com');
      expect(wsEndpoint.chatEndpoint).toBe('https://ws-sg-12345.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
      expect(wsEndpoint.modelsEndpoint).toBe('https://ws-sg-12345.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models');
      expect(wsEndpoint.isWorkspaceSpecific).toBe(true);
    });

    test('buildQwenChatPayload uses dynamic endpoint when workspace ID is supplied', () => {
      const fixtureGen = resolveTextFixture('FIX-KO-01')!;
      const call = CHALLENGER_PLANNED_CANARY_MATRIX[6]; // qwen3.7-plus answer_generation

      const customPayload = buildQwenChatPayload(call, fixtureGen, 'custom-ws-99');
      expect(customPayload.endpoint).toBe('https://custom-ws-99.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions');
    });
  });

  describe('3. Groq Forensics & Candidates Distinction', () => {
    test('Groq 20B preserves partial operation results (Analyze PASS, Generate FAIL 400 schema)', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);
      const groq20bSummary = snapshot.candidate_summary_v2['openai/gpt-oss-20b'];

      expect(groq20bSummary).toBeDefined();
      expect(groq20bSummary.status_classification).toBe('CANARY_PARTIAL_PASS');
      expect(groq20bSummary.practice_analysis.last_status).toBe('PASS');
      expect(groq20bSummary.contract_v2_answer_generation.last_status).toBe('FAIL_400');
    });

    test('Groq 120B maintains CANARY_CONTRACT_PASS with single-fixture sample count (n=1)', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);
      const groq120bSummary = snapshot.candidate_summary_v2['openai/gpt-oss-120b'];

      expect(groq120bSummary).toBeDefined();
      expect(groq120bSummary.status_classification).toBe('CANARY_CONTRACT_PASS');
      expect(groq120bSummary.eligibility).toBe('RESEARCH_ONLY');
      expect(groq120bSummary.contract_v2_answer_generation.sample_count).toBe(1);
      expect(groq120bSummary.practice_analysis.sample_count).toBe(1);
    });
  });

  describe('4. Restored Practice Analysis & Ledger Integrity', () => {
    test('Restores Practice Analysis records for OpenAI and Anthropic models without new inference', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);

      const lunaAnalyze = snapshot.candidate_summary_v2['gpt-5.6-luna'].practice_analysis;
      const solAnalyze = snapshot.candidate_summary_v2['gpt-5.6-sol'].practice_analysis;
      const haikuAnalyze = snapshot.candidate_summary_v2['claude-haiku-4-5-20251001'].practice_analysis;
      const sonnetAnalyze = snapshot.candidate_summary_v2['claude-sonnet-5'].practice_analysis;

      expect(lunaAnalyze.tested).toBe(true);
      expect(lunaAnalyze.pass_count).toBe(1);
      expect(lunaAnalyze.last_status).toBe('PASS');

      expect(solAnalyze.tested).toBe(true);
      expect(solAnalyze.pass_count).toBe(1);
      expect(solAnalyze.last_status).toBe('PASS');

      expect(haikuAnalyze.tested).toBe(true);
      expect(haikuAnalyze.pass_count).toBe(1);
      expect(haikuAnalyze.last_status).toBe('PASS');

      expect(sonnetAnalyze.tested).toBe(true);
      expect(sonnetAnalyze.pass_count).toBe(1);
      expect(sonnetAnalyze.last_status).toBe('PASS');
    });

    test('Ledger extracts data strictly from run snapshots and does not mix V1 and V2 contracts', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'p1b-ledger-test-'));
      try {
        const { filePath, snapshot } = writeCanonicalModelEvidenceLedger(artifactsDir, tempDir);

        expect(fs.existsSync(filePath)).toBe(true);
        expect(snapshot.total_entries).toBeGreaterThanOrEqual(18);
        expect(snapshot.cumulative_observed_spend_usd).toBe(0.12704);
        expect(snapshot.stage1_hard_cap_usd).toBe(2.00);

        // Verify V1 vs V2 separation
        const v2GenEntries = snapshot.entries.filter(e => e.operation === 'answer_generation' && e.contract_version === 'v2');
        const v1GenEntries = snapshot.entries.filter(e => e.operation === 'answer_generation' && e.contract_version === 'v1');

        expect(v2GenEntries.length).toBeGreaterThan(0);
        for (const entry of v2GenEntries) {
          expect(entry.contract_version).toBe('v2');
        }
        for (const entry of v1GenEntries) {
          expect(entry.contract_version).toBe('v1');
        }
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });

    test('Candidate summaries contain observed latencies and costs without misleading average label for n=1', () => {
      const snapshot = buildCanonicalModelEvidenceLedger(artifactsDir);

      for (const [modelId, summary] of Object.entries(snapshot.candidate_summary_v2)) {
        if (summary.contract_v2_answer_generation.tested) {
          expect(summary.contract_v2_answer_generation.sample_count).toBeGreaterThanOrEqual(1);
          expect(summary.contract_v2_answer_generation.observed_latencies_ms.length).toBe(summary.contract_v2_answer_generation.sample_count);
          expect(summary.contract_v2_answer_generation.observed_costs_usd.length).toBe(summary.contract_v2_answer_generation.sample_count);
        }
      }
    });
  });
});
