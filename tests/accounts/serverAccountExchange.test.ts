import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes, randomUUID } from 'crypto';
import type { Server } from 'http';
import Database from 'better-sqlite3';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { PLAY_PACKAGE_NAME, PLAY_APP_SIGNING_SHA256 } from '../../src/server/playIntegrity';
import { SqliteAccountStore } from '../../src/server/accounts/sqliteAccountStore';
import { AccountSessionService } from '../../src/server/accounts/accountSessionService';
import { accountRuntimeFromEnv } from '../../src/server/accounts/accountRuntime';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import type { VerifiedFirebaseIdentity } from '../../src/server/accounts/firebaseTokenVerifier';
import { listenLocalHttp } from '../helpers/localHttp';

const nonce = () => 'areq_' + randomUUID();
let dir: string, now: number, beta: BetaStore, accounts: SqliteAccountStore, service: AccountSessionService;
let verify: jest.Mock<Promise<VerifiedFirebaseIdentity>, [string]>, server: Server | undefined;
const identity = (subject = 'synthetic-email-a'): VerifiedFirebaseIdentity => ({
  issuer: 'https://securetoken.google.com/verory', subject, provider: 'firebase', expiresAtMs: now + 3600_000, authenticatedAtMs: now - 1000,
});
function install() {
  const id = 'jmi_' + randomBytes(32).toString('base64url'), challenge = beta.createPlayChallenge(id);
  return beta.completePlayBootstrap({ challengeId: challenge.challenge_id, installId: id, nonce: challenge.nonce,
    packageName: PLAY_PACKAGE_NAME, certificateSha256: PLAY_APP_SIGNING_SHA256, versionCode: 23 });
}
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'verory-account-exchange-')); now = Date.now();
  beta = new BetaStore(join(dir, 'gateway.sqlite'), () => new Date(now));
  accounts = new SqliteAccountStore(join(dir, 'accounts.sqlite'), dir, () => now);
  verify = jest.fn(async (_token: string) => identity());
  service = new AccountSessionService(accounts, { verify }, header => beta.accountInstallProof(header), () => now);
});
afterEach(async () => {
  if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); server = undefined; }
  accounts.close(); beta.close(); rmSync(dir, { recursive: true, force: true });
});
const bearer = (credential: string) => 'Bearer ' + credential;
async function exchange(header: string | undefined, request: string, token: string, signal?: AbortSignal) {
  const revision = service.challenge(header, request).revision;
  return service.exchange(header, request, token, revision, signal);
}
test('email identity is Firebase, stable across installations, and never gets a grant or email bypass', async () => {
  const a = install(), b = install();
  const first = await exchange(bearer(a.credential), nonce(), 'synthetic-email-id-token');
  const second = await exchange(bearer(b.credential), nonce(), 'synthetic-email-id-token');
  expect(first.principal.account.identity).toMatchObject({ provider: 'firebase', issuer: identity().issuer, subject: identity().subject });
  expect(second.principal.account.identity.accountId).toBe(first.principal.account.identity.accountId);
  expect(second.principal.obfuscatedAccountId).toBe(first.principal.obfuscatedAccountId);
  expect(first.principal).not.toHaveProperty('grant'); expect(first.principal).not.toHaveProperty('email');
  expect(first.principal.account.session.expiresAtMs).toBe(now + 15 * 60_000);
});
test('manual beta credential cannot replace verified Play installation authentication', async () => {
  const manual = beta.create('synthetic-reviewer-label');
  await expect(exchange(bearer(manual.token), nonce(), 'synthetic-token')).rejects.toMatchObject({ code: 'PLAY_VERIFICATION_FAILED' });
  expect(verify).not.toHaveBeenCalled();
  await expect(exchange(undefined, nonce(), 'synthetic-token')).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
});
test('held verification cannot mint a session after installation credential revocation', async () => {
  const i = install(); let release!: (value: VerifiedFirebaseIdentity) => void;
  verify.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const pending = exchange(bearer(i.credential), nonce(), 'synthetic-token');
  const denied = expect(pending).rejects.toMatchObject({ code: 'AUTH_REVOKED' });
  beta.revoke(beta.authenticate(bearer(i.credential)).id); release(identity()); await denied;
});
test('B exchange supersedes held A verification and preserves B session', async () => {
  const i = install(); let release!: (value: VerifiedFirebaseIdentity) => void;
  verify.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const a = exchange(bearer(i.credential), nonce(), 'synthetic-a');
  const denied = expect(a).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  verify.mockResolvedValueOnce(identity('synthetic-b'));
  const b = await exchange(bearer(i.credential), nonce(), 'synthetic-b');
  release(identity()); await denied;
  expect(accounts.authenticate(beta.accountInstallProof(bearer(i.credential)), b.sessionToken).principal.account.identity.subject).toBe('synthetic-b');
});
test('logout cancels exact pending exchange; old logout nonce cannot cancel B', async () => {
  const i = install(), request = nonce(); let release!: (value: VerifiedFirebaseIdentity) => void;
  verify.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const pending = exchange(bearer(i.credential), request, 'synthetic-a'), denied = expect(pending).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  service.logout(bearer(i.credential), request); release(identity()); await denied;
  verify.mockResolvedValueOnce(identity('synthetic-b'));
  const b = await exchange(bearer(i.credential), nonce(), 'synthetic-b');
  service.logout(bearer(i.credential), request);
  expect(accounts.authenticate(beta.accountInstallProof(bearer(i.credential)), b.sessionToken).principal.account.identity.subject).toBe('synthetic-b');
});
test('aborted exchange rejects late SDK success with no valid session', async () => {
  const i = install(), signal = new AbortController(); let release!: (value: VerifiedFirebaseIdentity) => void;
  verify.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const pending = exchange(bearer(i.credential), nonce(), 'synthetic-a', signal.signal), denied = expect(pending).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  signal.abort(); release(identity()); await denied;
});
test('request authority rechecks SDK status and rejects mismatched/revoked account or disposed proof', async () => {
  const i = install(), header = bearer(i.credential), issued = await exchange(header, nonce(), 'synthetic-a');
  const authority = await service.authenticate(header, issued.sessionToken, 'synthetic-a');
  const captured = JSON.parse(JSON.stringify(authority.principal)); delete captured.account.identity.issuer;
  expect(await authority.revalidate(captured)).toBe(true);
  expect(verify).toHaveBeenCalledTimes(3);
  expect(await authority.revalidate({ ...captured, account: { ...captured.account, identity: { ...captured.account.identity, issuer: 'wrong' } } })).toBe(false);
  verify.mockRejectedValueOnce(new GatewayError('AUTH_REVOKED')); expect(await authority.revalidate()).toBe(false);
  verify.mockResolvedValueOnce(identity('synthetic-b')); expect(await authority.revalidate()).toBe(false);
  authority.dispose(); expect(await authority.revalidate()).toBe(false);
});
test('an authenticated authority cannot survive server logout, expiry or account disable', async () => {
  const i = install(), header = bearer(i.credential), issued = await exchange(header, nonce(), 'synthetic-a');
  const authority = await service.authenticate(header, issued.sessionToken, 'synthetic-a');
  service.logout(header, issued.requestId); expect(await authority.revalidate()).toBe(false); authority.dispose();
  const fresh = await exchange(header, nonce(), 'synthetic-a');
  const next = await service.authenticate(header, fresh.sessionToken, 'synthetic-a');
  accounts.revokeAccount(fresh.principal.account.identity.accountId); expect(await next.revalidate()).toBe(false); next.dispose();
  verify.mockResolvedValueOnce(identity('synthetic-c'));
  const short = await exchange(header, nonce(), 'synthetic-c'); now = short.principal.account.session.expiresAtMs;
  await expect(service.authenticate(header, short.sessionToken, 'synthetic-c')).rejects.toMatchObject({ code: 'AUTH_EXPIRED' });
});
test('disabled runtime uses no default account path or SDK and opens no account database', () => {
  expect(accountRuntimeFromEnv({ FIREBASE_PROJECT_ID: 'verory' }, beta)).toBeUndefined();
  expect(() => accountRuntimeFromEnv({ VERORY_ACCOUNT_AUTH_ENABLED: '1', FIREBASE_PROJECT_ID: 'verory' }, beta)).toThrow('ACCOUNT_CONFIGURATION_INCOMPLETE');
});
test('account deployment rejects Windows before creating a DB because Node modes cannot verify NTFS ACLs',()=>{
  const platform=Object.getOwnPropertyDescriptor(process,'platform')!;
  Object.defineProperty(process,'platform',{...platform,value:'win32'});
  const target=join(dir,'runtime-not-created.sqlite');
  try{
    expect(()=>accountRuntimeFromEnv({VERORY_ACCOUNT_AUTH_ENABLED:'1',FIREBASE_PROJECT_ID:'verory',
      VERORY_ACCOUNT_STORE_PATH:target,VERORY_ACCOUNT_PERSISTENT_ROOT:dir},beta)).toThrow('ACCOUNT_PLATFORM_UNSUPPORTED');
    const fs=require('fs');expect(fs.existsSync(target)).toBe(false);expect(verify).not.toHaveBeenCalled();
  }finally{Object.defineProperty(process,'platform',platform);}
});
async function httpFixture(enabled = true, requestsPerMinute = 50) {
  const i = install(); const logs: string[] = [];
  server = createGatewayServer({ upstreamMode: 'mock', store: beta,
    safety: { ...mockSafetyConfig(beta.path), requestsPerMinute }, accountSessions: enabled ? service : undefined, onLog: value => logs.push(value) });
  const url = await listenLocalHttp(server);
  const post = async (path: string, body: unknown, credential = i.credential) => {
    if (path.endsWith('/session') && body && typeof body === 'object') body = { expected_revision: 0, ...body };
    const response = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: bearer(credential) }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  return { i, logs, post };
}
test('HTTP exchange/status/logout works, redacts logs, and preserves operations DB/usage', async () => {
  const { i, logs, post } = await httpFixture(), request = nonce(), token = 'synthetic-never-log-id-token';
  const snapshot = () => { const db = new Database(beta.path, { readonly: true }); try { return db.prepare('SELECT name,sql FROM sqlite_master ORDER BY name').all(); } finally { db.close(); } };
  const before = snapshot(), usage = beta.globalUsage();
  const exchanged = await post('/api/v1/account/session', { request_id: request, id_token: token });
  expect(exchanged.status).toBe(200); expect(exchanged.body.principal.account.identity.provider).toBe('firebase');
  expect((await post('/api/v1/account/status', { session_token: exchanged.body.sessionToken, id_token: token })).status).toBe(200);
  expect((await post('/api/v1/account/logout', { request_id: request })).status).toBe(200);
  expect((await post('/api/v1/account/status', { session_token: exchanged.body.sessionToken, id_token: token })).status).toBe(403);
  expect(snapshot()).toEqual(before); expect(beta.globalUsage()).toEqual(usage);
  for (const secret of [i.credential, token, exchanged.body.sessionToken]) expect(logs.join('\n')).not.toContain(secret);
});
test('HTTP refuses all client account/grant/reviewer fields and missing runtime config', async () => {
  const { post } = await httpFixture();
  for (const field of ['accountId', 'email', 'issuer', 'subject', 'reviewer', 'grant'])
    expect((await post('/api/v1/account/session', { request_id: nonce(), id_token: 'synthetic-token', [field]: 'synthetic-reviewer' })).status).toBe(400);
  expect(verify).not.toHaveBeenCalled();
});
test('HTTP cancellation before session admission fences the nonce and stale A cannot revoke newer B', async () => {
  const { post } = await httpFixture(), a = nonce(), b = nonce();
  const old = await post('/api/v1/account/challenge', { request_id: a });
  expect(old.status).toBe(200); expect(old.body.revision).toBe(0);
  expect((await post('/api/v1/account/logout', { request_id: a })).status).toBe(200);
  expect((await post('/api/v1/account/session', { request_id: a, expected_revision: old.body.revision, id_token: 'synthetic-a' })).status).toBe(401);
  const next = await post('/api/v1/account/challenge', { request_id: b });
  const issued = await post('/api/v1/account/session', { request_id: b, expected_revision: next.body.revision, id_token: 'synthetic-b' });
  expect(issued.status).toBe(200);
  expect((await post('/api/v1/account/session', { request_id: nonce(), expected_revision: old.body.revision, id_token: 'synthetic-a' })).status).toBe(401);
  expect((await post('/api/v1/account/logout', { request_id: a })).status).toBe(200);
  expect((await post('/api/v1/account/status', { session_token: issued.body.sessionToken, id_token: 'synthetic-b' })).status).toBe(200);
  expect(verify).toHaveBeenCalledTimes(2);
});
test('HTTP disabled account API stays unavailable without weakening existing installation access', async () => {
  const { i, post } = await httpFixture(false);
  expect((await post('/api/v1/account/session', { request_id: nonce(), id_token: 'synthetic-token' })).status).toBe(503);
  expect(beta.authenticate(bearer(i.credential))).toBeDefined(); expect(verify).not.toHaveBeenCalled();
});
test('account API uses existing rate limiter without spending AI quota', async () => {
  const { post } = await httpFixture(true, 1);
  expect((await post('/api/v1/account/session', { request_id: nonce(), id_token: 'synthetic-token' })).status).toBe(200);
  expect((await post('/api/v1/account/logout', { request_id: nonce() })).status).toBe(429);
  expect(beta.globalUsage()).toBe(0);
});
