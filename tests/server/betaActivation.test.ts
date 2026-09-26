import { Server } from 'http';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { listenLocalHttp } from '../helpers/localHttp';

let dir: string, store: BetaStore, server: Server, url: string, now: Date, logs: string[];
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'just-speak-activation-')); now = new Date();
  store = new BetaStore(join(dir, 'ops.sqlite'), () => now); logs = [];
  server = createGatewayServer({ upstreamMode: 'mock', store, safety: mockSafetyConfig(store.path), onLog: value => logs.push(value) });
  url = await listenLocalHttp(server);
});
afterEach(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); rmSync(dir, { recursive: true, force: true }); });
const redeem = (reference: string) => fetch(url + '/api/v1/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference }) });
test('one-time redemption is atomic, credential authenticates MOCK AI, quotas/revocation/log redaction remain enforced', async () => {
  const invitation = store.createActivation('test');
  const results = await Promise.all([redeem(invitation.reference), redeem(invitation.reference)]);
  expect(results.map(r => r.status).sort()).toEqual([200,401]);
  const session = await results.find(r => r.status === 200)!.json();
  expect(session.session_id).toMatch(/^install_/);
  const headers = { Authorization: 'Bearer ' + session.credential, 'Content-Type': 'application/json' };
  const response = await fetch(url + '/api/v1/generate-answer', { method: 'POST', headers, body: JSON.stringify({ requestId: 'synthetic', promptEn: 'Describe home.', taskType: 'description', originalStoryText: 'I live near work.', requestedStyle: 'simple' }) });
  expect(response.status).toBe(200); expect((await response.json()).provider_metadata.provider).toBe('gateway_mock');
  const token = store.authenticate(headers.Authorization); expect(store.usage(token.id).llm).toBe(1);
  store.revoke(token.id);
  expect((await fetch(url + '/api/v1/access', { headers })).status).toBe(403);
  expect(JSON.stringify(logs)).not.toContain(session.credential); expect(JSON.stringify(logs)).not.toContain(invitation.reference);
  expect(readFileSync(store.path).includes(Buffer.from(session.credential))).toBe(false);
  expect(readFileSync(store.path).includes(Buffer.from(invitation.reference))).toBe(false);
});
test('expired/revoked/malformed invitation cannot redeem; expired sessions cannot authorize or reserve', async () => {
  const expired = store.createActivation('expired', 1000); now = new Date(now.getTime() + 1001);
  expect((await redeem(expired.reference)).status).toBe(401);
  const revoked = store.createActivation('revoked'); store.revokeActivation(revoked.id);
  expect((await redeem(revoked.reference)).status).toBe(401); expect((await redeem('wrong')).status).toBe(401);
  const invite = store.createActivation('session', 1000, 1000), session = store.redeemActivation(invite.reference);
  const token = store.authenticate('Bearer ' + session.credential); now = new Date(now.getTime() + 1001);
  expect(() => store.authenticate('Bearer ' + session.credential)).toThrow(expect.objectContaining({ code: 'AUTH_EXPIRED' }));
  expect(() => store.reserve(token.id, 'transcription', 'expired', mockSafetyConfig(store.path))).toThrow(expect.objectContaining({ code: 'AUTH_EXPIRED' }));
});
test('redemption persists across store reopen, bearer is scoped to a fresh server installation session', () => {
  const invitation = store.createActivation('reopen'), session = store.redeemActivation(invitation.reference), path = store.path;
  store.close(); store = new BetaStore(path, () => now);
  expect(() => store.redeemActivation(invitation.reference)).toThrow();
  expect(store.authenticate('Bearer ' + session.credential)).toBeDefined();
  const second = store.redeemActivation(store.createActivation('second').reference);
  expect(second.session_id).not.toBe(session.session_id); expect(second.credential).not.toBe(session.credential);
});
test('activation bounded rate/body never dispatches AI; missing signer keeps domain verification unavailable', async () => {
  const oversized = await fetch(url + '/api/v1/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(1025) });
  expect(oversized.status).toBe(413);
  for (let i = 0; i < 19; i++) await redeem('wrong');
  expect((await redeem('wrong')).status).toBe(429); expect(store.globalUsage()).toBe(0);
  expect((await fetch(url + '/.well-known/assetlinks.json')).status).toBe(404);
  const page = await fetch(url + '/activate'); expect(page.headers.get('referrer-policy')).toBe('no-referrer');
  expect(await page.text()).not.toMatch(/<script|jmb_/);
});
