import { createServer, Server } from 'http';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { createBillingRouteHandler } from '../../src/server/billing/billingRoutes';
import { SqliteSubscriptionStore } from '../../src/server/billing/subscriptionStore';
import { SubscriptionService } from '../../src/server/billing/subscriptionService';
import { listenLocalHttp } from '../helpers/localHttp';
import { policy, playResponse, principal, token } from '../helpers/billingFixtures';

let root: string, store: SqliteSubscriptionStore, server: Server;
async function setup(enabled = true) {
  root = mkdtempSync(join(tmpdir(), 'verory-billing-http-')); store = new SqliteSubscriptionStore(join(root, 'subscriptions.sqlite'), root, Buffer.alloc(32, 12));
  const publisher = { getSubscription: jest.fn(async () => playResponse()), acknowledgeSubscription: jest.fn(async () => {}) };
  const subscriptions = new SubscriptionService(policy, publisher, store, async () => true, () => undefined, () => 1000);
  const authenticate = jest.fn(async (req: any) => req.headers['x-fixture-account'] === 'fixture-account-session' ? principal() : null);
  const release = jest.fn();
  const authorize = jest.fn(async (req: any) => req.headers.authorization === 'Bearer fixture-licensed-install' ? { release } : false as const);
  const handler = createBillingRouteHandler({ authenticateAccount: authenticate, authorizeInstallAndQuota: authorize, subscriptions: enabled ? subscriptions : undefined });
  server = createServer((req, res) => { void handler(req, res).then(handled => { if (!handled) { res.writeHead(404); res.end(); } }); });
  return { base: await listenLocalHttp(server), publisher, authenticate, authorize, release };
}
const headers = { authorization: 'Bearer fixture-licensed-install', 'x-fixture-account': 'fixture-account-session', 'Content-Type': 'application/json' };
afterEach(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); store?.close(); if (root) rmSync(root, { recursive: true, force: true }); });
test('local HTTP verification requires both account and install gates and returns no raw tokens', async () => {
  const { base, publisher } = await setup();
  const response = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers, body: JSON.stringify({ purchaseToken: token }) });
  expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toBe('no-store');
  const view = await response.json(); expect(view).toMatchObject({ eligible: true }); expect(JSON.stringify(view)).not.toContain(token);
  const status = await fetch(base + '/api/v1/billing/status', { headers }); expect((await status.json()).subscriptions).toHaveLength(1);
  expect(publisher.getSubscription).toHaveBeenCalledTimes(2);
});
test('invalid install and missing account are rejected before body/provider work', async () => {
  const { base, publisher, authenticate } = await setup();
  const invalidInstall = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  expect(invalidInstall.status).toBe(403); expect(authenticate).not.toHaveBeenCalled();
  const missingAccount = await fetch(base + '/api/v1/billing/status', { headers: { authorization: headers.authorization } });
  expect(missingAccount.status).toBe(401); expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test.each([
  '{}', JSON.stringify({ purchaseToken: token, accountId: 'client-trust-attack' }), JSON.stringify({ purchaseToken: token, eligible: true }),
  JSON.stringify({ purchaseToken: token, credits: 60 }), JSON.stringify({ purchaseToken: 'bad\nheader' }), 'null', '{bad',
])('client claims or malformed bodies cannot authorize billing: %s', async body => {
  const { base, publisher } = await setup();
  const response = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers, body });
  expect(response.status).toBe(400); expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('oversized body and wrong HTTP method do no verification work', async () => {
  const { base, publisher } = await setup();
  const tooLarge = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers, body: 'x'.repeat(8193) }); expect(tooLarge.status).toBe(413);
  const method = await fetch(base + '/api/v1/billing/verify', { headers }); expect(method.status).toBe(405); expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('no configured verifier returns honest unavailable status and disables purchase', async () => {
  const { base, publisher } = await setup(false);
  const status = await fetch(base + '/api/v1/billing/status', { headers });
  expect(await status.json()).toEqual({ available: false, obfuscatedAccountId: null, products: [], subscriptions: [] });
  const purchase = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers, body: JSON.stringify({ purchaseToken: token }) });
  expect(purchase.status).toBe(503); expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('unexpected credential/provider error is normalized without private metadata and releases admission; unrelated routes are left alone', async () => {
  const { base, publisher, release } = await setup(); publisher.getSubscription.mockRejectedValue(Error('private-token private-email private-url'));
  const response = await fetch(base + '/api/v1/billing/verify', { method: 'POST', headers, body: JSON.stringify({ purchaseToken: token }) });
  expect(response.status).toBe(503); expect(await response.text()).toBe('{"error_code":"BILLING_UNAVAILABLE"}');
  expect(release).toHaveBeenCalledTimes(1);
  expect((await fetch(base + '/api/v1/access', { headers })).status).toBe(404);
});
