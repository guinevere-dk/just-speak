import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {randomBytes,randomUUID} from 'crypto';
import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import {createAccountGatewayComposition,CANDIDATE_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {AdminMonitor,adminIdentityHash} from '../../src/server/admin/adminMonitor';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2} from '../../src/config/adminMonitor';
import {AI_REPORT_PATH} from '../../src/config/aiSafety';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {PLAY_APP_SIGNING_SHA256,PLAY_PACKAGE_NAME} from '../../src/server/playIntegrity';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';
import {policy} from '../helpers/billingFixtures';

describe('per-install 3-tier account rate-limit split', () => {
  let root: string;
  let now: number;
  let nowSpy: jest.SpyInstance<number, []>;
  let beta: BetaStore;
  let accounts: SqliteAccountStore;
  let participation: SqliteAccountServiceParticipation;
  let ledger: SqliteAllowanceLedger;
  let subscriptions: SqliteSubscriptionStore;
  let results: SqliteAccountAiResults;
  let reports: SqliteAiReports;
  let operations: OperationsStore;
  let server: Server | undefined;
  let base: string;
  let upstream: jest.Mock;
  let service: AccountSessionService;
  let headers: Record<string, string>;
  let issued: Awaited<ReturnType<AccountSessionService['exchange']>>;
  let ownerHash: string;
  let monitor: AdminMonitor;

  const stop = async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(r => server!.close(() => r()));
      server = undefined;
    }
  };

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'verory-rate-split-'));
    now = Date.parse('2026-11-30T12:00:10Z');
    nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
    beta = new BetaStore(join(root, 'gateway.sqlite'), () => new Date(now));
    accounts = new SqliteAccountStore(join(root, 'accounts.sqlite'), root, () => now);
    participation = new SqliteAccountServiceParticipation(join(root, 'account-service.sqlite'), root, () => now);
    ledger = new SqliteAllowanceLedger(join(root, 'allowances.sqlite'), root, () => now);
    subscriptions = new SqliteSubscriptionStore(join(root, 'subscriptions.sqlite'), root, Buffer.alloc(32, 71));
    results = new SqliteAccountAiResults(join(root, 'account-ai.sqlite'), root, Buffer.alloc(32, 72), 60000, () => now);
    reports = new SqliteAiReports(join(root, 'ai-reports.sqlite'), root, Buffer.alloc(32, 73), 86400000, () => now);
    operations = new OperationsStore(join(root, 'operations.sqlite'), root);
    const verifier = {
      verify: async () => ({
        issuer: 'https://securetoken.google.com/verory',
        subject: 'fixture-rate-split-A',
        provider: 'firebase' as const,
        expiresAtMs: now + 3600_000,
        authenticatedAtMs: now - 1000,
      }),
    };
    service = new AccountSessionService(accounts, verifier, h => beta.accountInstallProof(h), () => now);
    const installId = 'jmi_' + randomBytes(32).toString('base64url');
    const challenge = beta.createPlayChallenge(installId);
    const credential = beta.completePlayBootstrap({
      challengeId: challenge.challenge_id,
      installId,
      nonce: challenge.nonce,
      packageName: PLAY_PACKAGE_NAME,
      certificateSha256: PLAY_APP_SIGNING_SHA256,
      versionCode: 95,
    }).credential;
    const authorization = 'Bearer ' + credential;
    const reqId = 'areq_' + randomUUID();
    issued = await service.exchange(authorization, reqId, 'fixture-id', service.challenge(authorization, reqId).revision);
    participation.accept(issued.principal, ACCOUNT_SERVICE_VERSION, true, { band: '19_plus', guardianPermission: false });
    ownerHash = adminIdentityHash(issued.principal)!;
    monitor = new AdminMonitor([ownerHash], operations, new OpenAiCosts(null, () => now), () => now, undefined, ownerHash);
    headers = {
      Authorization: authorization,
      'X-Verory-Account-Session': issued.sessionToken,
      'X-Verory-Firebase-Token': 'fixture-id',
      'X-Verory-AI-Workflow': 'answer_generation',
      'Content-Type': 'application/json',
    };
    upstream = jest.fn(mockBetaUpstream);
  });

  afterEach(async () => {
    await stop();
    nowSpy.mockRestore();
    operations.close();
    reports.close();
    results.close();
    subscriptions.close();
    ledger.close();
    participation.close();
    accounts.close();
    beta.close();
    rmSync(root, { recursive: true, force: true });
  });

  async function startDirectGateway(accountReadRequestsPerMinute: number | undefined = 60) {
    const safety = mockSafetyConfig(beta.path);
    safety.requestsPerMinute = 12;
    safety.perTokenDailyAsr = 30;
    safety.perTokenDailyLlm = 30;
    safety.globalDailyAttempts = 60;
    const publisher = {
      getSubscription: jest.fn(async () => { throw Error('UNUSED'); }),
      acknowledgeSubscription: jest.fn(async () => {}),
    };
    const parts = createAccountGatewayComposition({
      accounts: service,
      participation,
      allowances: ledger,
      candidatePolicyId: CANDIDATE_ACCOUNT_POLICY_ID,
      subscriptions,
      publisher,
      policy,
      results,
      reports,
      now: () => now,
    });
    server = createGatewayServer({
      upstreamMode: 'mock',
      store: beta,
      safety,
      ...parts,
      accountOperations: monitor,
      ...(accountReadRequestsPerMinute !== undefined ? { accountReadRequestsPerMinute } : {}),
      onLog: () => {},
      mockUpstream: (...args) => upstream(...args),
    });
    base = await listenLocalHttp(server);
  }

  const readGet = (path: string) => {
    const h = { ...headers };
    delete h['Content-Type'];
    return fetch(base + path, { headers: h });
  };
  const aiResultCheck = (submissionId: string) =>
    fetch(base + '/api/v1/account/ai-result', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...betaGenerationInput(), submissionId }),
    });
  const transcribe = (submissionId = 'sub-split') => {
    const form = new FormData();
    form.append('requestId', 'req-' + submissionId);
    form.append('submissionId', submissionId);
    form.append('duration_ms', '1000');
    form.append('file', new Blob([Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 77, 52, 65, 32])], { type: 'audio/m4a' }), 'fixture.m4a');
    const h = { ...headers };
    delete h['Content-Type'];
    return fetch(base + '/api/v1/transcribe', { method: 'POST', headers: h, body: form });
  };
  const generate = (submissionId = 'sub-split') =>
    fetch(base + '/api/v1/generate-answer', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...betaGenerationInput(), submissionId }),
    });
  const submitReport = (n: number) =>
    fetch(base + AI_REPORT_PATH, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requestId: 'airq_' + n.toString(16).padStart(24, '0'),
        kind: 'feedback',
        reason: 'other',
        excerpt: 'rate split verification',
      }),
    });

  test('rejects invalid accountReadRequestsPerMinute fail-closed', () => {
    const safety = mockSafetyConfig(beta.path);
    safety.requestsPerMinute = 12;
    for (const invalid of [0, -1, 11, 61, 12.5, Number.NaN]) {
      expect(() =>
        createGatewayServer({
          upstreamMode: 'mock',
          store: beta,
          safety,
          accountReadRequestsPerMinute: invalid,
        }),
      ).toThrow('ACCOUNT_READ_LIMIT_INVALID');
    }
  });

  test('lightweight read and recovery burst does not starve AI dispatch', async () => {
    await startDirectGateway(60);
    for (let i = 0; i < 4; i++) {
      expect((await readGet('/api/v1/account/service/status')).status).toBe(200);
      expect((await readGet('/api/v1/billing/allowance')).status).toBe(200);
      expect((await readGet(ADMIN_MONITOR_ACCESS)).status).toBe(200);
      expect((await readGet(ADMIN_MONITOR_STATUS)).status).toBe(200);
      // Query-stringed V2 path also routes through the read bucket without hitting 429.
      expect((await readGet(ADMIN_MONITOR_STATUS_V2)).status).not.toBe(429);
    }
    expect((await aiResultCheck('sub-read-burst')).status).not.toBe(429);
    expect((await transcribe('sub-read-burst')).status).toBe(200);
    expect((await generate('sub-read-burst')).status).toBe(200);
  });

  test('AI dispatch remains strictly capped at 12/min while lightweight reads continue to succeed', async () => {
    await startDirectGateway(60);
    for (let i = 0; i < 12; i++) {
      expect((await generate('sub-ai-cap')).status).toBe(200);
    }
    const blocked = await generate('sub-ai-cap');
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error_code).toBe('RATE_LIMITED');

    expect((await readGet('/api/v1/account/service/status')).status).toBe(200);
    expect((await readGet('/api/v1/billing/allowance')).status).toBe(200);
    expect((await readGet(ADMIN_MONITOR_ACCESS)).status).toBe(200);
  });

  test('sensitive writes stay strictly capped at 12/min without starving reads or AI dispatch', async () => {
    await startDirectGateway(60);
    for (let i = 0; i < 12; i++) {
      expect((await submitReport(1)).status).toBe(202);
    }
    const blocked = await submitReport(1);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error_code).toBe('RATE_LIMITED');

    expect((await readGet('/api/v1/account/service/status')).status).toBe(200);
    expect((await generate('sub-after-write-cap')).status).toBe(200);
  });

  test('lightweight read bucket is strictly capped at 60/min without blocking AI dispatch or sensitive writes', async () => {
    await startDirectGateway(60);
    for (let i = 0; i < 60; i++) {
      expect((await readGet('/api/v1/account/service/status')).status).toBe(200);
    }
    const blocked = await readGet('/api/v1/account/service/status');
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error_code).toBe('RATE_LIMITED');

    expect((await generate('sub-after-read-cap')).status).toBe(200);
    expect((await submitReport(99)).status).toBe(202);
  });

  test('createAccountVerificationServer wires 60/min read split in play-licensed mode while enforcing 12/min safety caps', async () => {
    const safety = {
      ...mockSafetyConfig(beta.path),
      perTokenDailyAsr: 3,
      perTokenDailyLlm: 3,
      globalDailyAttempts: 48,
      requestsPerMinute: 12,
      perTokenConcurrency: 1,
      globalConcurrency: 3,
    };
    const verifier = {
      verify: async () => ({
        issuer: 'https://securetoken.google.com/verory',
        subject: 'fixture-rate-split-A',
        provider: 'firebase' as const,
        expiresAtMs: now + 3600_000,
        authenticatedAtMs: now - 1000,
      }),
    };
    server = createAccountVerificationServer({
      phase: 'ai-approved',
      admissionPolicy: 'play-licensed',
      store: beta,
      safety,
      playIntegrityVerifier: { decode: async () => { throw Error('unused'); } },
      isReady: () => true,
      onLog: () => {},
      now: () => now,
      authority: {
        accounts,
        verifier,
        participation,
        allowances: ledger,
        subscriptions,
        reports,
        operations: monitor,
        publisher: {
          getSubscription: jest.fn(async () => { throw Error('unused'); }),
          acknowledgeSubscription: jest.fn(async () => {}),
          listVoidedPurchases: async () => ({ voidedPurchases: [] }),
        },
        identities: [],
        installs: [],
        notification: {
          subscription: 'projects/verory/subscriptions/verory-play-rtdn-push',
          authenticate: { verify: async () => {} },
        },
      },
      ai: {
        results,
        upstream: { upstreamMode: 'mock', mockUpstream: (...args) => upstream(...args) },
      },
    });
    base = await listenLocalHttp(server);

    for (let i = 0; i < 5; i++) {
      expect((await readGet('/api/v1/account/service/status')).status).toBe(200);
      expect((await readGet('/api/v1/billing/allowance')).status).toBe(200);
      expect((await readGet(ADMIN_MONITOR_ACCESS)).status).toBe(200);
    }
    expect((await transcribe('closed-beta-sub')).status).toBe(200);
    expect((await generate('closed-beta-sub')).status).toBe(200);

    for (let i = 0; i < 12; i++) {
      expect((await submitReport(200)).status).toBe(202);
    }
    const blockedReport = await submitReport(200);
    expect(blockedReport.status).toBe(429);
    expect((await blockedReport.json()).error_code).toBe('RATE_LIMITED');
  });
});
