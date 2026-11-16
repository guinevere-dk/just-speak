import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, existsSync, linkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { AccountState } from '../../src/commerce/foundation/identity';
import { VerifiedPurchaseSnapshot } from '../../src/commerce/foundation/entitlements';
import { SqliteCommerceRepository, DurableAllocation } from '../../src/commerce/storage/sqliteCommerceRepository';
import { COMMERCE_APPLICATION_ID } from '../../src/commerce/storage/schema';

const policy = { packageName: 'com.justspeak.app', productIds: ['fixture-product'], maxVerificationAgeMs: 5_000 };
const account = (id = 'a', expiresAtMs = 10_000): AccountState => ({ kind: 'signed_in',
  identity: { accountId: id, provider: 'google', subject: 'fixture-subject' },
  session: { sessionId: 'fixture-session-' + id, accountId: id, revoked: false, expiresAtMs } });
const snapshot = (accountId = 'a'): VerifiedPurchaseSnapshot => ({ accountId, purchaseRef: 'purchase-a',
  packageName: policy.packageName, productId: 'fixture-product', state: 'active', expiresAtMs: 3_000, verifiedAtMs: 1_000 });
const allocation: DurableAllocation = { allocationId: 'allocation-a', accountId: 'a', purchaseRef: 'purchase-a',
  periodId: 'period-a', sourceGrant: 'provider-cycle-a', credits: 3, startsAtMs: 900, expiresAtMs: 2_000 };
const job = { allocationId: allocation.allocationId, accountId: 'a', jobId: 'job-a', fingerprint: 'fixture-digest', credits: 1 };
const result = { resultId:'res_'+'a'.repeat(32),resultSha256:'b'.repeat(64) };
let root: string, file: string, now: number, repositories: SqliteCommerceRepository[];
function open() { const repo = new SqliteCommerceRepository(file, root, policy, () => now); repositories.push(repo); return repo; }
beforeEach(() => { root = mkdtempSync(join(tmpdir(),'verory-commerce-')); file = join(root,'commerce.sqlite'); now = 1_000; repositories = []; });
afterEach(() => { repositories.forEach(repo => repo.close()); rmSync(root,{ recursive: true, force: true }); });
async function ready() {
  const repo = open(); repo.registerAccount('a'); repo.registerAccount('b');
  await repo.refreshPurchase(account(),'purchase-a',{ query: async () => snapshot() });
  repo.grantAllocation(account(),allocation); return repo;
}
function deferred<T>() { let resolve!: (value:T)=>void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }

test('dedicated schema and durable receipts survive close/reopen; repeated grants/commit/refund never duplicate credits', async () => {
  const repo = await ready(); repo.reserve(account(),job); repo.close();
  const second = open(); expect(second.balance('a',allocation.allocationId).ledgerAvailable).toBe(2);
  second.grantAllocation(account(),allocation); second.reserve(account(),job);
  second.completeResult(account(),job.jobId,result); second.completeResult(account(),job.jobId,result); second.close();
  const third = open(); third.refund('a',job.jobId); third.refund('a',job.jobId);
  expect(third.reserve(account(),job).status).toBe('refunded');
  expect(third.balance('a',allocation.allocationId)).toEqual({ total:3,ledgerAvailable:3,spendableInModel:3 });
  const inspection = new Database(file,{ readonly:true });
  expect(inspection.pragma('application_id',{ simple:true })).toBe(COMMERCE_APPLICATION_ID);
  expect(inspection.pragma('user_version',{ simple:true })).toBe(2);
  expect(inspection.prepare('SELECT COUNT(*) n FROM commerce_credit_events').get()).toEqual({ n:3 });
  inspection.close();
});
test('wrong filename, traversal and dangling symlink never create/open the target file', () => {
  const target = join(root,'just_speak_v1.db');
  expect(() => new SqliteCommerceRepository(target,root,policy)).toThrow('INVALID_COMMERCE_PATH');
  expect(existsSync(target)).toBe(false);
  expect(() => new SqliteCommerceRepository(join(root,'sub','commerce.sqlite'),root,policy)).toThrow('INVALID_COMMERCE_PATH');
  symlinkSync(target,file);
  expect(() => open()).toThrow('INVALID_COMMERCE_PATH'); expect(existsSync(target)).toBe(false);
});
test.each(['-wal','-shm','-journal'])('%s hardlinked sidecar is rejected without changing unrelated bytes', suffix => {
  open().close();
  const protectedFile = join(root,'unrelated-fixture.db');
  const before = Buffer.alloc(8192,42); writeFileSync(protectedFile,before); linkSync(protectedFile,file+suffix);
  expect(() => open()).toThrow('INVALID_COMMERCE_PATH');
  expect(readFileSync(protectedFile).equals(before)).toBe(true);
});
test.each(['foreign-id','foreign-table','future-version','altered-schema'])('%s DB is rejected without changing its bytes', scenario => {
  if (scenario === 'altered-schema') {
    open().close(); const db = new Database(file); db.exec('ALTER TABLE commerce_accounts ADD COLUMN extra TEXT'); db.close();
  } else {
    const db = new Database(file);
    if (scenario === 'foreign-id') db.pragma('application_id = 1234');
    if (scenario === 'foreign-table') db.exec('CREATE TABLE local_profiles(id TEXT)');
    if (scenario === 'future-version') { db.pragma(`application_id = ${COMMERCE_APPLICATION_ID}`); db.pragma('user_version = 3'); }
    db.close();
  }
  const before = readFileSync(file);
  expect(() => open()).toThrow('NOT_COMMERCE_DATABASE'); expect(readFileSync(file).equals(before)).toBe(true);
});
test('failed ledger write rolls back balance, receipt and status together', async () => {
  const repo = await ready(), injection = new Database(file);
  injection.exec("CREATE TRIGGER fail_event BEFORE INSERT ON commerce_credit_events BEGIN SELECT RAISE(ABORT,'fixture failure'); END;");
  expect(() => repo.reserve(account(),job)).toThrow('fixture failure');
  expect(repo.balance('a',allocation.allocationId).ledgerAvailable).toBe(3);
  expect(() => repo.release('a',job.jobId)).toThrow('UNKNOWN_JOB');
  injection.exec('DROP TRIGGER fail_event'); injection.close();
  repo.reserve(account(),job); repo.completeResult(account(),job.jobId,result);
  expect(repo.balance('a',allocation.allocationId).ledgerAvailable).toBe(2);
});
test('two connections share balances and release/refund receipts; changed input/amount/period is rejected', async () => {
  const first = await ready(), second = open(); first.reserve(account(),job); second.reserve(account(),job);
  second.completeResult(account(),job.jobId,result); first.refund('a',job.jobId); second.refund('a',job.jobId);
  expect(first.balance('a',allocation.allocationId).ledgerAvailable).toBe(3);
  for (const changed of [{ credits:2 },{ fingerprint:'other' },{ allocationId:'future-period' }]) {
    expect(() => second.reserve(account(),{ ...job,...changed })).toThrow('IDEMPOTENCY_CONFLICT');
  }
  expect(() => first.reserve(account('b'),{ ...job,jobId:'other' })).toThrow('ALLOCATION_OWNER_MISMATCH');
  expect(() => second.refund('b',job.jobId)).toThrow('UNKNOWN_JOB');
});
test('negative/NaN/fractional/unsafe credit inputs and conflicting cycle grants cannot change the ledger', async () => {
  const repo = await ready();
  for (const credits of [-1,0,NaN,Infinity,0.5,Number.MAX_SAFE_INTEGER+1]) {
    expect(() => repo.reserve(account(),{ ...job,credits })).toThrow('INVALID_JOB');
    expect(() => repo.grantAllocation(account(),{ ...allocation,credits })).toThrow('INVALID_ALLOCATION');
  }
  expect(() => repo.grantAllocation(account(),{ ...allocation,credits:4 })).toThrow('GRANT_CONFLICT');
  expect(() => repo.grantAllocation(account(),{ ...allocation,allocationId:'duplicate' })).toThrow();
  expect(repo.balance('a',allocation.allocationId).ledgerAvailable).toBe(3);
  let reads = 0;
  expect(repo.reserve(account(),{ ...job,get credits() { return ++reads === 1 ? 1 : -100; } }).credits).toBe(1);
  expect(reads).toBe(1);
});
test('refund restores only the expired allocation quantity, never current-period rights or expired entitlement', async () => {
  const repo = await ready(); repo.reserve(account(),job); repo.completeResult(account(),job.jobId,result);
  const current = { ...allocation,allocationId:'current',periodId:'period-b',sourceGrant:'cycle-b',startsAtMs:2_000,expiresAtMs:3_000 };
  repo.grantAllocation(account(),current); now = 2_000;
  repo.refund('a',job.jobId);
  expect(repo.balance('a',allocation.allocationId)).toEqual({ total:3,ledgerAvailable:3,spendableInModel:0 });
  expect(repo.balance('a','current').ledgerAvailable).toBe(3);
  expect(() => repo.reserve(account(),{ ...job,jobId:'late' })).toThrow('ALLOCATION_EXPIRED');
  now = 3_000;
  expect(repo.eligibleInModel(account(),'purchase-a')).toBe(false);
  expect(repo.balance('a','current').spendableInModel).toBe(0);
});
test('late commit after expiry fails and can release its old reservation; late completion cannot charge after release', async () => {
  const repo = await ready(); repo.reserve(account(),job); now = 2_000;
  expect(() => repo.completeResult(account(),job.jobId,result)).toThrow('ALLOCATION_EXPIRED');
  repo.release('a',job.jobId); repo.close(); const restored = open();
  expect(restored.balance('a',allocation.allocationId).spendableInModel).toBe(0);
  expect(() => restored.commit(account(),job.jobId)).toThrow('INVALID_CREDIT_TRANSITION');
});
test('pending/hold/revoked provider snapshots never permit grant/reservation; canceled unexpired does', async () => {
  const repo = await ready();
  for (const state of ['pending','hold','revoked'] as const) {
    await repo.refreshPurchase(account(),'purchase-a',{ query:async()=>({ ...snapshot(),state }) });
    expect(repo.eligibleInModel(account(),'purchase-a')).toBe(false);
    expect(() => repo.reserve(account(),job)).toThrow('ENTITLEMENT_REQUIRED');
  }
  await repo.refreshPurchase(account(),'purchase-a',{ query:async()=>({ ...snapshot(),state:'canceled' }) });
  expect(repo.reserve(account(),job).status).toBe('reserved');
});
test('unverified wrong-account claim cannot permanently prebind purchase; confirmed owner remains bound after failed revalidation/restart', async () => {
  const repo = open(); repo.registerAccount('a'); repo.registerAccount('b');
  await expect(repo.refreshPurchase(account('b'),'purchase-a',{ query:async()=>snapshot('a') })).rejects.toThrow('VERIFICATION_MISMATCH');
  await repo.refreshPurchase(account(),'purchase-a',{ query:async()=>snapshot() });
  await expect(repo.refreshPurchase(account(),'purchase-a',{ query:async()=>{ throw Error('offline'); } })).rejects.toThrow('offline');
  repo.close(); const restored = open();
  expect(restored.eligibleInModel(account(),'purchase-a')).toBe(false);
  await expect(restored.refreshPurchase(account('b'),'purchase-a',{ query:async()=>snapshot('b') })).rejects.toThrow('PURCHASE_OWNER_MISMATCH');
});
test('late verification is fenced across connections and restart; logout invalidation fences outstanding account work', async () => {
  const first = await ready(), second = open(), delayed = deferred<VerifiedPurchaseSnapshot>();
  const old = first.refreshPurchase(account(),'purchase-a',{ query:()=>delayed.promise });
  await second.refreshPurchase(account(),'purchase-a',{ query:async()=>({ ...snapshot(),state:'revoked' }) });
  delayed.resolve(snapshot()); expect(await old).toBe(false);
  first.close(); expect(open().eligibleInModel(account(),'purchase-a')).toBe(false);
  const later = deferred<VerifiedPurchaseSnapshot>(), pending = second.refreshPurchase(account(),'purchase-a',{ query:()=>later.promise });
  open().invalidateAccount('a'); later.resolve(snapshot()); expect(await pending).toBe(false);
  expect(second.eligibleInModel(account(),'purchase-a')).toBe(false);
});
test('expired/mismatched/guest session cannot finish verification or reserve even with a valid purchase', async () => {
  const repo = await ready(), delayed = deferred<VerifiedPurchaseSnapshot>();
  const pending = repo.refreshPurchase(account('a',1_100),'purchase-a',{ query:()=>delayed.promise });
  now = 1_100; delayed.resolve(snapshot()); await expect(pending).rejects.toThrow('ACCOUNT_REQUIRED');
  expect(repo.eligibleInModel(account(),'purchase-a')).toBe(false);
  expect(() => repo.reserve({ kind:'guest' },job)).toThrow('ACCOUNT_REQUIRED');
  const changed = account('b'); if (changed.kind !== 'signed_in') throw Error('fixture'); changed.session.accountId = 'a';
  expect(() => repo.reserve(changed,job)).toThrow('ACCOUNT_REQUIRED');
});
test('closing during a provider query cannot publish a result to the reopened DB', async () => {
  const repo = await ready(), delayed = deferred<VerifiedPurchaseSnapshot>();
  const pending = repo.refreshPurchase(account(),'purchase-a',{ query:()=>delayed.promise }); repo.close();
  delayed.resolve(snapshot()); expect(await pending).toBe(false);
  expect(open().eligibleInModel(account(),'purchase-a')).toBe(false);
});
test('separate processes atomically compete for a final credit and replay the same receipt', async () => {
  const repo = await ready(); repo.reserve(account(),{ ...job,credits:2 });
  const run = promisify(execFile), worker = resolve(__dirname,'sqliteWorker.cjs');
  let sequence = 0;
  const start = async (jobId:string) => {
    const receiptFile = join(root,`worker-${sequence++}.json`);
    await run(process.execPath,[worker,file,jobId,receiptFile],{ cwd:resolve(__dirname,'../..') });
    return JSON.parse(readFileSync(receiptFile,'utf8')) as { status:string };
  };
  const results = await Promise.all([start('competing-a'),start('competing-b')]);
  expect(results.map(r=>r.status).sort()).toEqual(['INSUFFICIENT_CREDITS','reserved']);
  expect(repo.balance('a',allocation.allocationId).ledgerAvailable).toBe(0);
  repo.release('a',job.jobId);
  const repeats = await Promise.all([start('replayed'),start('replayed')]);
  expect(repeats.map(r=>r.status)).toEqual(['reserved','reserved']);
  expect(repo.balance('a',allocation.allocationId).ledgerAvailable).toBe(1);
},30_000);
