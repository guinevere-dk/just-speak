import Database from 'better-sqlite3';
import { createHash } from 'crypto';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { AccountState } from '../../src/commerce/foundation/identity';
import { SqliteCommerceRepository } from '../../src/commerce/storage/sqliteCommerceRepository';
import { COMMERCE_APPLICATION_ID, COMMERCE_V1_TABLE_SQL } from '../../src/commerce/storage/schema';
import { ResultReceiptInput } from '../../src/commerce/storage/resultReceipt';
import { isStrictDescendant } from '../helpers/tempPath';

const policy = { packageName:'com.justspeak.app',productIds:['fixture-product'],maxVerificationAgeMs:5000 };
const account = (id='a',expiresAtMs=10000): AccountState => ({ kind:'signed_in',
  identity:{ accountId:id,provider:'google',subject:'fixture-subject' },
  session:{ sessionId:'fixture-session-'+id,accountId:id,expiresAtMs,revoked:false } });
const allocation = { accountId:'a',allocationId:'allocation-a',purchaseRef:'purchase-a',periodId:'period-a',
  sourceGrant:'cycle-a',credits:3,startsAtMs:900,expiresAtMs:2000 };
const job = { accountId:'a',allocationId:'allocation-a',jobId:'job-a',fingerprint:'fixture-digest',credits:1 };
const result:ResultReceiptInput = { resultId:'res_'+'a'.repeat(32),resultSha256:'b'.repeat(64) };
let root:string,file:string,now:number,repositories:SqliteCommerceRepository[],sequence:number;
const open = () => { const repo=new SqliteCommerceRepository(file,root,policy,()=>now); repositories.push(repo); return repo; };
beforeEach(() => { root=mkdtempSync(join(tmpdir(),'verory-result-unit-'));file=join(root,'commerce.sqlite');now=1000;repositories=[];sequence=0; });
afterEach(() => { repositories.forEach(repo=>repo.close());
  if (!isStrictDescendant(tmpdir(),root)) throw Error('TEST_TEMP_PATH_OUTSIDE_TMPDIR');
  rmSync(root,{ recursive:true,force:true }); });
async function ready() {
  const repo=open();repo.registerAccount('a');repo.registerAccount('b');
  await repo.refreshPurchase(account(),'purchase-a',{ query:async()=>({ accountId:'a',purchaseRef:'purchase-a',
    packageName:policy.packageName,productId:'fixture-product',state:'active',verifiedAtMs:1000,expiresAtMs:3000 }) });
  repo.grantAllocation(account(),allocation);repo.reserve(account(),job);return repo;
}
function inspect() {
  const db=new Database(file,{ readonly:true });
  try { return {
    version:db.pragma('user_version',{ simple:true }),
    tables:db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all(),
    jobs:db.prepare('SELECT job_id,status FROM commerce_jobs ORDER BY job_id').all() as {job_id:string;status:string}[],
    receipts:db.prepare('SELECT job_id,status,result_id FROM commerce_result_receipts ORDER BY job_id').all() as {job_id:string;status:string;result_id:string}[],
    events:db.prepare('SELECT transition FROM commerce_credit_events ORDER BY job_id,transition').all(),
  }; } finally { db.close(); }
}
async function worker(action:string,jobId=job.jobId,resultId=result.resultId) {
  const receiptFile=join(root,`worker-${sequence++}.json`);
  await promisify(execFile)(process.execPath,[resolve(__dirname,'sqliteWorker.cjs'),file,jobId,receiptFile,action,resultId],
    { cwd:resolve(__dirname,'../..') });
  return JSON.parse(readFileSync(receiptFile,'utf8')) as {status:string;state?:string};
}
function seedV1() {
  // Independent pin from the actual e6b51dd version-1 schema, not a newly accepted snapshot.
  expect(createHash('sha256').update(JSON.stringify(COMMERCE_V1_TABLE_SQL)).digest('hex'))
    .toBe('1a860b1891bf031e53f1c0b3a860d442bfa29a801ff69398f9070d2a4a7ff523');
  const db=new Database(file);db.pragma('foreign_keys = ON');
  for (const sql of Object.values(COMMERCE_V1_TABLE_SQL)) db.exec(sql);
  db.pragma(`application_id = ${COMMERCE_APPLICATION_ID}`);db.pragma('user_version = 1');
  db.exec("INSERT INTO commerce_accounts VALUES('a',0); INSERT INTO commerce_purchases VALUES('purchase-a','a','com.justspeak.app','fixture-product','active',3000,1000,1,1,1);");
  db.exec("INSERT INTO commerce_allocations VALUES('allocation-a','a','purchase-a','period-a','cycle-a',3,1,900,2000);");
  db.exec("INSERT INTO commerce_jobs VALUES('a','legacy-reserved','allocation-a','fixture-digest',1,'reserved'); INSERT INTO commerce_jobs VALUES('a','legacy-committed','allocation-a','fixture-digest',1,'committed');");
  db.exec("INSERT INTO commerce_credit_events VALUES('a','legacy-reserved','reserved',1000); INSERT INTO commerce_credit_events VALUES('a','legacy-committed','reserved',1000); INSERT INTO commerce_credit_events VALUES('a','legacy-committed','committed',1000);");
  db.close();
}

test('processed receipt and credit commit survive offline-client restart; acknowledgements never recharge', async()=>{
  const repo=await ready();const processed=repo.completeResult(account(),job.jobId,result);
  expect(processed).toMatchObject({ ...result,accountId:'a',jobId:job.jobId,status:'processed',processedAtMs:1000,acknowledgedAtMs:null });
  expect(repo.completeResult(account(),job.jobId,result)).toEqual(processed);repo.close();
  now=3000;const restored=open(); // entitlement/old period expired, but this result was already committed/paid.
  expect(restored.reconcileResult(account(),job.jobId)).toMatchObject({ state:'recover_processed',job:{ status:'committed' },receipt:processed });
  expect(restored.completeResult(account(),job.jobId,result)).toEqual(processed);
  const ack=restored.acknowledgeResult(account(),job.jobId,result);
  expect(ack).toMatchObject({ status:'acknowledged',acknowledgedAtMs:3000 });
  expect(restored.acknowledgeResult(account(),job.jobId,result)).toEqual(ack);
  expect(restored.reconcileResult(account(),job.jobId).state).toBe('acknowledged');
  expect(restored.balance('a','allocation-a')).toEqual({ total:3,ledgerAvailable:2,spendableInModel:0 });
  expect(inspect().events).toEqual([{ transition:'committed' },{ transition:'reserved' }]);
});

test('compatibility commit cannot bypass result persistence or turn legacy reservations into free completed results', async()=>{
  const repo=await ready();
  expect(()=>repo.commit(account(),job.jobId)).toThrow('RESULT_RECEIPT_REQUIRED');
  expect(inspect()).toMatchObject({ receipts:[],jobs:[{ job_id:job.jobId,status:'reserved' }],events:[{ transition:'reserved' }] });
  repo.completeResult(account(),job.jobId,result);expect(repo.commit(account(),job.jobId).status).toBe('committed');
  expect(inspect().events).toHaveLength(2);expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(2);
});

test('receipt metadata is bounded, captured once and cannot persist raw content or unknown fields', async()=>{
  const repo=await ready();
  for (const raw of [{ ...result,resultId:'private@example.test' },{ ...result,resultId:result.resultId+'\n' },
    { ...result,resultId:'x'.repeat(10000) },{ ...result,resultSha256:'not-a-hash' },{ ...result,resultSha256:result.resultSha256+'\n' }])
    expect(()=>repo.completeResult(account(),job.jobId,raw)).toThrow('INVALID_RESULT_RECEIPT');
  let reads=0;
  const raw={ resultSha256:result.resultSha256,get resultId(){reads++;return reads===1?result.resultId:'private@example.test';},
    transcript:'PRIVATE_SYNTHETIC_TRANSCRIPT_MARKER',audio:'PRIVATE_SYNTHETIC_AUDIO_MARKER' };
  expect(repo.completeResult(account(),job.jobId,raw)).toMatchObject(result);expect(reads).toBe(1);repo.close();
  expect(readFileSync(file).toString('utf8')).not.toMatch(/PRIVATE_SYNTHETIC_(TRANSCRIPT|AUDIO)_MARKER/);
});

test('different result/hash replay and result reuse across jobs/accounts reject without changing credits', async()=>{
  const repo=await ready();repo.completeResult(account(),job.jobId,result);
  for (const changed of [{ resultId:'res_'+'c'.repeat(32) },{ resultSha256:'d'.repeat(64) }])
    expect(()=>repo.completeResult(account(),job.jobId,{ ...result,...changed })).toThrow('RESULT_IDEMPOTENCY_CONFLICT');
  const other={ ...job,jobId:'job-other' };repo.reserve(account(),other);
  expect(()=>repo.completeResult(account(),other.jobId,result)).toThrow('UNIQUE constraint failed');
  expect(repo.reconcileResult(account(),other.jobId).state).toBe('pending_result');
  await repo.refreshPurchase(account('b'),'purchase-b',{ query:async()=>({ accountId:'b',purchaseRef:'purchase-b',
    packageName:policy.packageName,productId:'fixture-product',state:'active',verifiedAtMs:1000,expiresAtMs:3000 }) });
  repo.grantAllocation(account('b'),{ ...allocation,accountId:'b',allocationId:'allocation-b',purchaseRef:'purchase-b',sourceGrant:'cycle-b' });
  repo.reserve(account('b'),{ ...job,accountId:'b',allocationId:'allocation-b' });
  expect(()=>repo.completeResult(account('b'),job.jobId,result)).toThrow('UNIQUE constraint failed');
  expect(inspect().receipts).toHaveLength(1);
  expect(repo.balance('b','allocation-b').ledgerAvailable).toBe(2);
});

test.each(['receipt-insert','job-update','commit-event'] as const)('%s failure rolls back receipt/commit/event together', async stage=>{
  const repo=await ready(),db=new Database(file);
  const trigger=stage==='receipt-insert' ? "BEFORE INSERT ON commerce_result_receipts"
    : stage==='job-update' ? "BEFORE UPDATE ON commerce_jobs WHEN NEW.status='committed'"
    : "BEFORE INSERT ON commerce_credit_events WHEN NEW.transition='committed'";
  db.exec(`CREATE TRIGGER fixture_failure ${trigger} BEGIN SELECT RAISE(ABORT,'fixture failure'); END;`);
  try {
    expect(()=>repo.completeResult(account(),job.jobId,result)).toThrow('fixture failure');
    expect(inspect()).toMatchObject({ receipts:[],jobs:[{ job_id:job.jobId,status:'reserved' }],events:[{ transition:'reserved' }] });
    expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(2);
  } finally { db.exec('DROP TRIGGER fixture_failure');db.close(); }
  repo.close();const restored=open();expect(restored.reconcileResult(account(),job.jobId).state).toBe('pending_result');
  restored.completeResult(account(),job.jobId,result);expect(inspect().receipts).toHaveLength(1);
});

test('forced process exit after receipt/ledger writes but before commit recovers the reservation, then charges once', async()=>{
  const repo=await ready();repo.close();const marker=join(root,'crash-marker.json');
  await expect(promisify(execFile)(process.execPath,[resolve(__dirname,'sqliteWorker.cjs'),file,job.jobId,marker,'crash-before-commit'],
    { cwd:resolve(__dirname,'../..') })).rejects.toBeDefined();
  expect(JSON.parse(readFileSync(marker,'utf8'))).toEqual({ stage:'receipt-ledger-event-before-commit' });
  const restored=open();expect(restored.reconcileResult(account(),job.jobId).state).toBe('pending_result');
  expect(inspect().receipts).toEqual([]);expect(restored.balance('a','allocation-a').ledgerAvailable).toBe(2);
  restored.completeResult(account(),job.jobId,result);restored.completeResult(account(),job.jobId,result);
  expect(inspect().events).toHaveLength(2);
});

test('cancel/failure, expired reservation and invalidation cannot publish a completed free result after restart', async()=>{
  const repo=await ready();repo.release('a',job.jobId);repo.close();
  const second=open();expect(()=>second.completeResult(account(),job.jobId,result)).toThrow('RESULT_RECEIPT_REQUIRED');
  expect(second.reconcileResult(account(),job.jobId).state).toBe('released');
  second.reserve(account(),{ ...job,jobId:'late' });now=2000;
  expect(()=>second.completeResult(account(),'late',result)).toThrow('ALLOCATION_EXPIRED');
  expect(second.reconcileResult(account(),'late').state).toBe('released');
  expect(second.balance('a','allocation-a')).toEqual({ total:3,ledgerAvailable:3,spendableInModel:0 });
  expect(inspect().receipts).toEqual([]);
});

test('reserve replay after logout/reverification retains the original admission; new work cannot complete old callbacks', async()=>{
  const repo=await ready();repo.invalidateAccount('a');
  await repo.refreshPurchase(account(),'purchase-a',{ query:async()=>({ accountId:'a',purchaseRef:'purchase-a',
    packageName:policy.packageName,productId:'fixture-product',state:'active',verifiedAtMs:1000,expiresAtMs:3000 }) });
  expect(repo.reserve(account(),job).status).toBe('reserved');
  expect(()=>repo.completeResult(account(),job.jobId,result)).toThrow('ACCOUNT_CHANGED');
  repo.close();const restored=open();expect(restored.reconcileResult(account(),job.jobId).state).toBe('released');
  expect(restored.balance('a','allocation-a').ledgerAvailable).toBe(3);
});

test('only an active session for the owning account may recover, complete or acknowledge', async()=>{
  const repo=await ready();
  for (const user of [{ kind:'guest' } as AccountState,account('a',1000),account('b')]) {
    expect(()=>repo.completeResult(user,job.jobId,result)).toThrow();
    expect(()=>repo.reconcileResult(user,job.jobId)).toThrow();
  }
  repo.completeResult(account(),job.jobId,result);
  expect(()=>repo.acknowledgeResult(account('b'),job.jobId,result)).toThrow('RESULT_RECEIPT_REQUIRED');
  const invalid=account();if (invalid.kind!=='signed_in') throw Error('fixture');invalid.session.accountId='b';
  expect(()=>repo.reconcileResult(invalid,job.jobId)).toThrow('ACCOUNT_REQUIRED');
});

test('refund withdraws processed/acknowledged metadata atomically and never revives expired rights', async()=>{
  const repo=await ready();repo.completeResult(account(),job.jobId,result);repo.acknowledgeResult(account(),job.jobId,result);
  now=3000;repo.refund('a',job.jobId);repo.close();const restored=open();
  restored.refund('a',job.jobId);
  expect(restored.reconcileResult(account(),job.jobId)).toMatchObject({ state:'refunded',receipt:{ status:'withdrawn' } });
  expect(()=>restored.completeResult(account(),job.jobId,result)).toThrow('RESULT_WITHDRAWN');
  expect(()=>restored.acknowledgeResult(account(),job.jobId,result)).toThrow('RESULT_WITHDRAWN');
  expect(restored.balance('a','allocation-a')).toEqual({ total:3,ledgerAvailable:3,spendableInModel:0 });
});

test('receipt withdrawal failure rolls back refund quantity/status/event, and acknowledgement clock failure does not charge', async()=>{
  const repo=await ready();repo.completeResult(account(),job.jobId,result);
  now=999;expect(()=>repo.acknowledgeResult(account(),job.jobId,result)).toThrow('INVALID_RESULT_CLOCK');now=1000;
  const db=new Database(file);db.exec("CREATE TRIGGER fixture_failure BEFORE UPDATE ON commerce_result_receipts WHEN NEW.status='withdrawn' BEGIN SELECT RAISE(ABORT,'fixture failure'); END;");
  try {
    expect(()=>repo.refund('a',job.jobId)).toThrow('fixture failure');
    expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(2);
    expect(repo.reconcileResult(account(),job.jobId)).toMatchObject({ state:'recover_processed',job:{ status:'committed' },receipt:{ status:'processed' } });
    expect(inspect().events).toHaveLength(2);
  } finally { db.exec('DROP TRIGGER fixture_failure');db.close(); }
});

test('independent connections replay completion/refund and fence acknowledgement after refund', async()=>{
  const first=await ready(),second=open();first.completeResult(account(),job.jobId,result);
  second.completeResult(account(),job.jobId,result);second.acknowledgeResult(account(),job.jobId,result);
  first.refund('a',job.jobId);second.refund('a',job.jobId);
  expect(()=>second.acknowledgeResult(account(),job.jobId,result)).toThrow('RESULT_WITHDRAWN');
  expect(first.balance('a','allocation-a').ledgerAvailable).toBe(3);expect(inspect().events).toHaveLength(3);
});

test('separate processes duplicate completion once, then race acknowledgement/refund without resurrection', async()=>{
  const repo=await ready();repo.close();
  const completions=await Promise.all([worker('complete'),worker('complete')]);
  expect(completions.map(x=>x.status)).toEqual(['processed','processed']);
  expect(inspect().receipts).toHaveLength(1);expect(inspect().events).toHaveLength(2);
  const results=await Promise.all([worker('acknowledge'),worker('refund')]);
  expect(['acknowledged','RESULT_WITHDRAWN']).toContain(results[0].status);expect(results[1].status).toBe('refunded');
  const restored=open();expect(restored.reconcileResult(account(),job.jobId)).toMatchObject({ state:'refunded',receipt:{ status:'withdrawn' } });
  expect(restored.balance('a','allocation-a').ledgerAvailable).toBe(3);
},30000);

test('separate processes conflicting completions and completion/cancellation races serialize without partial receipts', async()=>{
  const repo=await ready();repo.close();
  const conflict=await Promise.all([worker('complete'),worker('complete',job.jobId,'res_'+'c'.repeat(32))]);
  expect(conflict.map(x=>x.status).sort()).toEqual(['RESULT_IDEMPOTENCY_CONFLICT','processed']);
  const second=open();second.reserve(account(),{ ...job,jobId:'race' });second.close();
  await Promise.all([worker('complete','race','res_'+'d'.repeat(32)),worker('release','race')]);
  const restored=open(),outcome=restored.reconcileResult(account(),'race');
  expect(['recover_processed','released']).toContain(outcome.state);
  expect(outcome.receipt===null).toBe(outcome.state==='released');
  expect(restored.balance('a','allocation-a').ledgerAvailable).toBe(outcome.state==='released'?2:1);
},30000);

test('separate processes cannot reuse one result ID to commit two reserved jobs', async()=>{
  const repo=await ready();repo.reserve(account(),{ ...job,jobId:'second' });repo.close();
  const outputs=await Promise.all([worker('complete'),worker('complete','second')]);
  expect(outputs.filter(x=>x.status==='processed')).toHaveLength(1);
  expect(outputs.filter(x=>x.status.includes('UNIQUE constraint failed'))).toHaveLength(1);
  const snapshot=inspect();expect(snapshot.receipts).toHaveLength(1);
  expect(snapshot.jobs.filter(x=>x.status==='committed')).toHaveLength(1);
  const restored=open(),pending=snapshot.jobs.find(x=>x.status==='reserved')!;
  restored.release('a',pending.job_id);expect(restored.balance('a','allocation-a').ledgerAvailable).toBe(2);
},30000);

test('version1 migration preserves all historical ledger rows and never fabricates admissions or results', ()=>{
  seedV1();const repo=open();expect(inspect().version).toBe(2);expect(inspect().tables).toHaveLength(7);
  expect(repo.reconcileResult(account(),'legacy-reserved').state).toBe('legacy_reconciliation');
  expect(repo.reconcileResult(account(),'legacy-committed').state).toBe('legacy_reconciliation');
  expect(()=>repo.completeResult(account(),'legacy-reserved',result)).toThrow('RESULT_ADMISSION_REQUIRED');
  expect(()=>repo.commit(account(),'legacy-reserved')).toThrow('RESULT_RECEIPT_REQUIRED');
  expect(()=>repo.completeResult(account(),'legacy-committed',result)).toThrow('RESULT_RECEIPT_REQUIRED');
  expect(inspect().events).toHaveLength(3);expect(inspect().receipts).toEqual([]);
  repo.release('a','legacy-reserved');repo.refund('a','legacy-committed');expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(3);
});

test('independent processes opening version1 serialize migration and preserve the historical reservation', async()=>{
  seedV1();const outputs=await Promise.all([worker('reconcile','legacy-reserved'),worker('reconcile','legacy-reserved')]);
  expect(outputs.map(x=>x.state)).toEqual(['legacy_reconciliation','legacy_reconciliation']);
  const repo=open();expect(inspect().version).toBe(2);expect(inspect().tables).toHaveLength(7);
  expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(1);expect(inspect().events).toHaveLength(3);
},30000);

test('migration failure after creating new tables rolls back schema and version atomically', ()=>{
  seedV1();const original=Database.prototype.pragma;
  const spy=jest.spyOn(Database.prototype,'pragma').mockImplementation(function(this:Database.Database,source:string,options?:any):any {
    if (source==='user_version = 2') throw Error('fixture migration failure');return original.call(this,source,options);
  });
  try { expect(()=>open()).toThrow('fixture migration failure'); } finally { spy.mockRestore(); }
  const db=new Database(file);expect(db.pragma('user_version',{ simple:true })).toBe(1);
  expect(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get()).toEqual({ n:5 });db.close();
  expect(inspectAfterMigrationRetry()).toBe(2);
});
function inspectAfterMigrationRetry() { const repo=open();repo.close();return inspect().version; }

test('forced process death during migration recovers v1 and permits clean retry without changing old balances', async()=>{
  seedV1();const marker=join(root,'migration-crash-marker.json');
  await expect(promisify(execFile)(process.execPath,[resolve(__dirname,'sqliteWorker.cjs'),file,'unused',marker,'crash-migration'],
    { cwd:resolve(__dirname,'../..') })).rejects.toBeDefined();
  expect(JSON.parse(readFileSync(marker,'utf8'))).toEqual({ stage:'migration-tables-before-version-commit' });
  const db=new Database(file);expect(db.pragma('user_version',{ simple:true })).toBe(1);db.close();
  const repo=open();expect(inspect().version).toBe(2);expect(repo.balance('a','allocation-a').ledgerAvailable).toBe(1);
  expect(inspect().receipts).toEqual([]);expect(inspect().events).toHaveLength(3);
},30000);

test.each(['wrong-id','unexpected-object','broken-foreign-key','altered-v1'] as const)('%s v1-shaped DB is rejected before migration',kind=>{
  seedV1();const db=new Database(file);
  if (kind==='wrong-id') db.pragma('application_id = 1234');
  if (kind==='unexpected-object') db.exec('CREATE TABLE unrelated_private_data(value TEXT)');
  if (kind==='broken-foreign-key') { db.pragma('foreign_keys = OFF');db.exec("UPDATE commerce_allocations SET account_id='missing-owner'"); }
  if (kind==='altered-v1') db.exec('ALTER TABLE commerce_jobs ADD COLUMN unrelated TEXT');
  db.close();const bytes=readFileSync(file);
  expect(()=>open()).toThrow(kind==='broken-foreign-key'?'COMMERCE_INTEGRITY_FAILED':'NOT_COMMERCE_DATABASE');
  expect(readFileSync(file).equals(bytes)).toBe(true);
});
