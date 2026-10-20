import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync, linkSync, symlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { SqliteSubscriptionStore } from '../../src/server/billing/subscriptionStore';
import { SubscriptionService } from '../../src/server/billing/subscriptionService';
import { purchaseReference } from '../../src/server/billing/playPublisher';
import { binding, deferred, playResponse, policy, principal, token } from '../helpers/billingFixtures';

let root: string, file: string, now: number, stores: SqliteSubscriptionStore[];
const fixtureKey = Buffer.alloc(32, 71);
function open(key = fixtureKey) { const store = new SqliteSubscriptionStore(file, root, key); stores.push(store); return store; }
function setup(store = open()) {
  const publisher = { getSubscription: jest.fn(async (_token: string) => playResponse()), acknowledgeSubscription: jest.fn(async (_product: string, _token: string) => {}) };
  const revalidate = jest.fn(async () => true), deliver = jest.fn(() => undefined);
  const service = new SubscriptionService(policy, publisher, store, revalidate, deliver, () => now);
  return { service, publisher, store, revalidate, deliver };
}
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'verory-billing-')); file = join(root, 'subscriptions.sqlite'); now = 1000; stores = []; });
afterEach(() => { stores.forEach(store => store.close()); rmSync(root, { recursive: true, force: true }); });

test('verification durably binds encrypted token, delivers trusted entitlement, then acknowledges; no client credit grant', async () => {
  const { service, publisher, store, deliver } = setup();
  deliver.mockImplementation(() => { expect(store.tokensForAccount('fixture-account')).toEqual([token]); expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled(); return undefined; });
  expect(await service.verify(principal(), token)).toMatchObject({ eligible: true, acknowledgementPending: false });
  expect(deliver).toHaveBeenCalledTimes(1); expect(publisher.acknowledgeSubscription).toHaveBeenCalledWith('fixture-subscription', token);
  store.close();
  expect(readFileSync(file).includes(Buffer.from(token))).toBe(false);
  expect(open().tokensForAccount('fixture-account')).toEqual([token]);
  expect(Object.keys(service.catalog(principal()))).toEqual(['available','products','obfuscatedAccountId']);
});
test('delivery failure withholds acknowledgement and successful response; restart retries delivery before acknowledging', async () => {
  const { service, publisher, deliver, store } = setup(); deliver.mockImplementation(() => { throw Error('delivery-not-durable'); });
  await expect(service.verify(principal(), token)).rejects.toThrow('delivery-not-durable');
  expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled(); store.close();
  const second = setup(); const result = await second.service.status(principal());
  expect(second.deliver).toHaveBeenCalledTimes(1); expect(second.publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);
  expect(result.subscriptions[0]).toMatchObject({ eligible: true, acknowledgementPending: false });
});
test('acknowledgement failure survives restart and status requery retries it without duplicate purchase ownership', async () => {
  const first = setup(); first.publisher.acknowledgeSubscription.mockRejectedValue(Error('fixture-ack-failure'));
  expect(await first.service.verify(principal(), token)).toMatchObject({ eligible: true, acknowledgementPending: true }); first.store.close();
  const second = setup(); expect((await second.service.status(principal())).subscriptions).toHaveLength(1);
  expect(second.publisher.getSubscription).toHaveBeenCalledWith(token); expect(second.publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);
  const db = new Database(file, { readonly: true }); expect(db.prepare('SELECT count(*) n FROM billing_subscriptions').get()).toEqual({ n: 1 }); db.close();
});
test.each(['PENDING','ON_HOLD','PAUSED','EXPIRED','PENDING_PURCHASE_CANCELED','UNKNOWN'])('%s reconciles denial and never acknowledges or grants eligibility', async state => {
  const { service, publisher, deliver } = setup(); publisher.getSubscription.mockResolvedValue(playResponse('SUBSCRIPTION_STATE_' + state));
  expect((await service.verify(principal(), token)).eligible).toBe(false); expect(deliver).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ eligible: false })); expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
test('unknown account/token cannot poison ownership; confirmed cross-account replay fails before Google', async () => {
  const { service, publisher, store } = setup();
  const wrong = principal('wrong-account'); wrong.obfuscatedAccountId = 'wrong_binding_123456789';
  await expect(service.verify(wrong, token)).rejects.toThrow('PURCHASE_ACCOUNT_MISMATCH');
  expect(store.tokensForAccount('wrong-account')).toEqual([]);
  await service.verify(principal(), token); publisher.getSubscription.mockClear();
  await expect(service.verify(principal('another-account'), token)).rejects.toThrow('PURCHASE_ACCOUNT_MISMATCH');
  expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('status queries server-known purchases despite absence from device, and provider failure never returns cached eligibility', async () => {
  const { service, publisher } = setup(); await service.verify(principal(), token);
  publisher.getSubscription.mockResolvedValue(playResponse('SUBSCRIPTION_STATE_ON_HOLD'));
  expect((await service.status(principal())).subscriptions[0]).toMatchObject({ state: 'hold', eligible: false });
  publisher.getSubscription.mockRejectedValue(Error('PLAY_VERIFICATION_UNAVAILABLE'));
  await expect(service.status(principal())).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE');
  const db = new Database(file, { readonly: true }); expect(db.prepare('SELECT verified FROM billing_subscriptions').get()).toEqual({ verified: 0 }); db.close();
});
test('session expiry/revocation prevents requests and delayed results; account invalidation fences all connections', async () => {
  const first = setup(), second = open(), pending = deferred<unknown>();
  first.publisher.getSubscription.mockImplementation(async () => pending.promise);
  const querying = first.service.verify(principal(), token);
  await new Promise(resolve => setImmediate(resolve)); second.invalidateAccount('fixture-account'); pending.resolve(playResponse());
  await expect(querying).rejects.toThrow('VERIFICATION_SUPERSEDED'); expect(first.deliver).not.toHaveBeenCalled(); expect(first.publisher.acknowledgeSubscription).not.toHaveBeenCalled();
  first.revalidate.mockResolvedValue(false); await expect(first.service.status(principal())).rejects.toThrow('ACCOUNT_REQUIRED');
});
test('out-of-order Google responses cannot deliver or acknowledge an older active state after a newer hold', async () => {
  const first = setup(), second = setup(open()), pending = deferred<unknown>();
  first.publisher.getSubscription.mockImplementation(async () => pending.promise);
  const querying = first.service.verify(principal(), token); await new Promise(resolve => setImmediate(resolve));
  second.publisher.getSubscription.mockResolvedValue(playResponse('SUBSCRIPTION_STATE_ON_HOLD'));
  await second.service.verify(principal(), token); pending.resolve(playResponse());
  await expect(querying).rejects.toThrow('VERIFICATION_SUPERSEDED'); expect(first.deliver).not.toHaveBeenCalled(); expect(first.publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
test('batch status fails closed if an earlier purchase changes while a later one is queried', async () => {
  const first = setup(), second = setup(open()), otherToken = 'fixture-another-token';
  await first.service.verify(principal(), token); await first.service.verify(principal(), otherToken);
  const ordered = first.store.tokensForAccount('fixture-account'), pending = deferred<unknown>();
  first.publisher.getSubscription.mockImplementation(async value => value === ordered[1] ? pending.promise : playResponse());
  const querying = first.service.status(principal()); await new Promise(resolve => setImmediate(resolve));
  second.publisher.getSubscription.mockResolvedValue(playResponse('SUBSCRIPTION_STATE_ON_HOLD'));
  await second.service.verify(principal(), ordered[0]); pending.resolve(playResponse());
  await expect(querying).rejects.toThrow('VERIFICATION_SUPERSEDED');
});
test('expired server session is rejected before provider and no unbound claims survive logout', async () => {
  const { service, publisher, store } = setup(), expired = principal();
  if (expired.account.kind === 'signed_in') expired.account.session.expiresAtMs = now;
  await expect(service.verify(expired, token)).rejects.toThrow('ACCOUNT_REQUIRED'); expect(publisher.getSubscription).not.toHaveBeenCalled();
  store.registerAccount('fixture-account'); store.begin('fixture-account', token); store.invalidateAccount('fixture-account');
  const db = new Database(file, { readonly: true }); expect(db.prepare('SELECT count(*) n FROM billing_subscriptions').get()).toEqual({ n: 0 }); db.close();
});
test('revocation during delivery prevents acknowledgement and response', async () => {
  const { service, store, deliver, publisher } = setup(); deliver.mockImplementation(() => { store.invalidateAccount('fixture-account'); return undefined; });
  await expect(service.verify(principal(), token)).rejects.toThrow('VERIFICATION_SUPERSEDED'); expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
test('expiry during acknowledgement yields no eligible response', async () => {
  const { service, publisher } = setup(); publisher.acknowledgeSubscription.mockImplementation(async () => { now = 100_000; });
  expect((await service.verify(principal(), token)).eligible).toBe(false);
});
test('unconfigured catalog is honest and performs no Google/delivery/token work', async () => {
  const { publisher, store, revalidate, deliver } = setup();
  const service = new SubscriptionService({ ...policy, products: [] }, publisher, store, revalidate, deliver, () => now);
  expect(await service.status(principal())).toEqual({ available: false, products: [], obfuscatedAccountId: null, subscriptions: [] });
  await expect(service.verify(principal(), token)).rejects.toThrow('BILLING_UNAVAILABLE');
  expect(publisher.getSubscription).not.toHaveBeenCalled(); expect(deliver).not.toHaveBeenCalled();
});
test('missing real account revalidation or entitlement reconciliation hook is rejected at startup', () => {
  const { publisher, store, revalidate, deliver } = setup();
  expect(() => new SubscriptionService(policy, publisher, store, undefined as any, deliver)).toThrow('BILLING_CONFIGURATION_INVALID');
  expect(() => new SubscriptionService(policy, publisher, store, revalidate, undefined as any)).toThrow('BILLING_CONFIGURATION_INVALID');
  expect(() => new SubscriptionService(policy, publisher, store, revalidate, (async () => {}) as any)).toThrow('BILLING_CONFIGURATION_INVALID');
});
test('Promise-returning reconciliation is rejected and cannot be acknowledged', async () => {
  const { publisher, store, revalidate } = setup();
  const service = new SubscriptionService(policy, publisher, store, revalidate, (() => Promise.resolve()) as any, () => now);
  await expect(service.verify(principal(), token)).rejects.toThrow('ASYNC_RECONCILIATION_NOT_ALLOWED');
  expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
test('source lock fences other connections for the entire synchronous entitlement publication', async () => {
  const { service, deliver } = setup(), concurrent = new Database(file); concurrent.pragma('busy_timeout = 1');
  deliver.mockImplementation(() => {
    expect(() => concurrent.prepare('UPDATE billing_subscriptions SET verified=0').run()).toThrow(/locked/);
    return undefined;
  });
  try { expect((await service.verify(principal(), token)).eligible).toBe(true); } finally { concurrent.close(); }
});
test('expiry during awaited account revalidation is denied before publication or acknowledgement', async () => {
  const { service, revalidate, deliver, publisher } = setup(); let calls = 0;
  revalidate.mockImplementation(async () => { if (++calls === 2) now = 100_000; return true; });
  expect((await service.verify(principal(), token)).eligible).toBe(false);
  expect(deliver).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ eligible: false }));
  expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
test('token authentication detects wrong encryption key and corrupted ownership/AAD', async () => {
  const { service, store } = setup(); await service.verify(principal(), token); store.close();
  expect(() => open(Buffer.alloc(32, 1)).tokensForAccount('fixture-account')).toThrow('BILLING_TOKEN_UNAVAILABLE');
  const db = new Database(file); db.prepare("INSERT INTO billing_accounts VALUES('other',0)").run();
  db.prepare('UPDATE billing_subscriptions SET account_id=? WHERE purchase_ref=?').run('other', purchaseReference(token)); db.close();
  expect(() => open().tokensForAccount('other')).toThrow('BILLING_TOKEN_UNAVAILABLE');
});
test.each(['','-wal','-shm','-journal'])('hardlinked %s path is rejected and unrelated bytes are unchanged', suffix => {
  const protectedFile = join(root, 'protected.db'), bytes = Buffer.alloc(8192, 72); writeFileSync(protectedFile, bytes); linkSync(protectedFile, file + suffix);
  expect(() => open()).toThrow('INVALID_SUBSCRIPTION_PATH'); expect(readFileSync(protectedFile)).toEqual(bytes);
});
test('foreign DB, symlink and learning DB filenames are rejected without mutation', () => {
  const db = new Database(file); db.exec('CREATE TABLE local_profiles(id TEXT)'); db.close(); const before = readFileSync(file);
  expect(() => open()).toThrow('NOT_SUBSCRIPTION_DATABASE'); expect(readFileSync(file)).toEqual(before);
  const other = join(root, 'learning.db'); writeFileSync(other, 'untouched');
  expect(() => new SqliteSubscriptionStore(other, root, fixtureKey)).toThrow('INVALID_SUBSCRIPTION_PATH');
  const linkRoot = join(root, 'linked'); symlinkSync(root, linkRoot);
  expect(() => new SqliteSubscriptionStore(join(linkRoot, 'subscriptions.sqlite'), linkRoot, fixtureKey)).toThrow('INVALID_SUBSCRIPTION_PATH');
});
test('token limit prevents unlimited durable bound purchases and failed unbound verification leaves no burned claims', async () => {
  const { service, publisher } = setup(); publisher.getSubscription.mockRejectedValue(Error('PLAY_VERIFICATION_UNAVAILABLE'));
  for (let i = 0; i < 10; i++) await expect(service.verify(principal(), token + i)).rejects.toThrow('PLAY_VERIFICATION_UNAVAILABLE');
  publisher.getSubscription.mockResolvedValue(playResponse('SUBSCRIPTION_STATE_EXPIRED'));
  for (let i = 0; i < 8; i++) await service.verify(principal(), token + i);
  await expect(service.verify(principal(), token + 9)).rejects.toThrow('PURCHASE_LIMIT');
});

// The server account verifier supplies the actual provider; billing must not demand a fake Google identity.
test('verified email/password principal preserves its real provider and requires server revalidation', async () => {
  const { service, revalidate, deliver } = setup();
  const user = { ...principal(), account: { ...principal().account } } as import('../../src/server/billing/subscriptionService').BillingPrincipal;
  if (user.account.kind !== 'signed_in') throw Error('fixture');
  user.account.identity = { ...user.account.identity, provider: 'firebase:password' };
  expect((await service.verify(user, token)).eligible).toBe(true);
  expect(deliver).toHaveBeenCalledWith(expect.objectContaining({ account: expect.objectContaining({
    identity: expect.objectContaining({ provider: 'firebase:password' }) }) }), expect.anything());
  revalidate.mockResolvedValue(false);
  await expect(service.verify(user, token)).rejects.toThrow('ACCOUNT_REQUIRED');
});


test('status verifies the account around external work without repeating remote checks between synchronous guards',async()=>{
 const {service,revalidate,publisher}=setup();await service.verify(principal(),token);
 publisher.getSubscription.mockResolvedValue({...playResponse(),acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'});
 revalidate.mockClear();publisher.getSubscription.mockClear();
 expect((await service.status(principal())).subscriptions[0].eligible).toBe(true);
 expect(publisher.getSubscription).toHaveBeenCalledTimes(1);expect(revalidate.mock.calls.length).toBeLessThanOrEqual(3);
 revalidate.mockResolvedValue(false);await expect(service.status(principal())).rejects.toThrow('ACCOUNT_REQUIRED');
});

test('provider-side account revocation while a subscription read is pending prevents publication',async()=>{
 const {service,revalidate,publisher,deliver}=setup(),pending=deferred<unknown>();
 publisher.getSubscription.mockImplementation(async()=>pending.promise);
 const work=service.verify(principal(),token);await new Promise(resolve=>setImmediate(resolve));
 revalidate.mockResolvedValue(false);pending.resolve(playResponse());
 await expect(work).rejects.toThrow('ACCOUNT_REQUIRED');expect(deliver).not.toHaveBeenCalled();expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});


test('a failed acknowledgement still rechecks provider revocation before returning rights',async()=>{
 const {service,revalidate,publisher}=setup();
 publisher.acknowledgeSubscription.mockImplementation(async()=>{revalidate.mockResolvedValue(false);throw Error('SYNTHETIC_ACK_FAILURE');});
 await expect(service.verify(principal(),token)).rejects.toThrow('ACCOUNT_REQUIRED');
});
