import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import Database from 'better-sqlite3';
import { SqliteAllowanceLedger } from '../../src/server/billing/allowanceLedger';
import { freeAllowancePeriod, allowanceCopy } from '../../src/commerce/billing/allowancePolicy';
import { principal } from '../helpers/billingFixtures';
import type { SubscriptionView } from '../../src/commerce/billing/contracts';
import { fork } from 'child_process';
let root:string,now:number,stores:SqliteAllowanceLedger[];
const p=()=>{const value=principal();if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+3_600_000;return value;};
const hash='a'.repeat(64);
const receipt=(n:number)=>'res_'+n.toString(16).padStart(32,'0');
const open=()=>{const value=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);stores.push(value);return value;};
const paid=(state:SubscriptionView['state']='active',expiresAtMs=now+86400000):SubscriptionView=>({purchaseRef:'play_'+'b'.repeat(64),productId:'fixture-subscription',basePlanId:'fixture-monthly',
  state,expiresAtMs,verifiedAtMs:now,eligible:['active','canceled','grace'].includes(state)&&expiresAtMs>now,acknowledgementPending:false});
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-allowance-'));now=Date.UTC(2026,0,31,12);stores=[];});
afterEach(()=>{stores.forEach(s=>s.close());rmSync(root,{recursive:true,force:true});});
function spend(s:SqliteAllowanceLedger,n:number){expect(s.reserve(p(),'job-'+n,hash).kind).toBe('admitted');s.complete(p(),'job-'+n,receipt(n),hash);}
test('enrollment, new session and reopen do not stack initial and first monthly free grants',()=>{
  const s=open();s.enroll(p());spend(s,1);s.enroll(p());const second=open();second.enroll(p());
  expect(second.status(p())).toMatchObject({plan:'free',total:3,remaining:2});
  const changed=p();if(changed.account.kind==='signed_in')changed.account.session.sessionId='another-session';s.enroll(changed);expect(s.status(changed).remaining).toBe(2);
});
test('anniversary clamps February, restores original day in March and grants once at exact boundary',()=>{
  const s=open();s.enroll(p());spend(s,1);spend(s,2);spend(s,3);
  const next=Date.UTC(2026,1,28,12);now=next-1;expect(s.status(p()).remaining).toBe(0);now=next;
  expect(s.status(p())).toMatchObject({remaining:3,renewsAtMs:Date.UTC(2026,2,31,12)});expect(open().status(p()).remaining).toBe(3);
  expect(freeAllowancePeriod(Date.UTC(2024,0,31),Date.UTC(2024,1,29))).toMatchObject({periodId:'free:1',expiresAtMs:Date.UTC(2024,2,31)});
});
test('two independent connections competing for the last allowance admit only one and duplicate ID does not dispatch',()=>{
  const a=open();a.enroll(p());spend(a,1);spend(a,2);const b=open();
  expect(a.reserve(p(),'last-a',hash).kind).toBe('admitted');expect(()=>b.reserve(p(),'last-b',hash)).toThrow('ALLOWANCE_EXHAUSTED');
  expect(b.reserve(p(),'last-a',hash)).toMatchObject({kind:'replay',state:'reserved'});expect(b.status(p()).remaining).toBe(0);
  expect(()=>b.reserve(p(),'last-a','c'.repeat(64))).toThrow('IDEMPOTENCY_CONFLICT');
});
test('two simultaneous independent processes cannot both reserve the final credit',async()=>{
  const s=open();s.enroll(p());spend(s,1);spend(s,2);
  const workers=['worker-a','worker-b'].map(job=>fork(join(__dirname,'allowanceWorker.cjs'),[root,String(now),job],{execArgv:['-r','ts-node/register'],silent:true}));
  try{
    await Promise.all(workers.map(worker=>new Promise<void>((yes,no)=>{worker.once('message',()=>yes());worker.once('error',no);worker.once('exit',code=>{if(code)no(Error('worker failed '+code));});})));
    const results=workers.map(worker=>new Promise<any>((yes,no)=>{worker.once('message',yes);worker.once('error',no);worker.once('exit',code=>{if(code)no(Error('worker failed '+code));});}));
    workers.forEach(worker=>worker.send('reserve'));const actual=await Promise.all(results);
    expect(actual.filter(v=>v.result?.kind==='admitted')).toHaveLength(1);expect(actual.filter(v=>v.error==='ALLOWANCE_EXHAUSTED')).toHaveLength(1);
    expect(s.status(p()).remaining).toBe(0);
  }finally{workers.forEach(worker=>{if(!worker.killed)worker.kill();});}
},30000);
test('lost successful response recovers committed receipt after reopen without charging twice',()=>{
  const s=open();s.enroll(p());spend(s,1);const second=open();
  expect(second.reserve(p(),'job-1',hash)).toMatchObject({kind:'replay',state:'committed',resultId:receipt(1)});
  expect(second.complete(p(),'job-1',receipt(1),hash)).toEqual({resultId:receipt(1)});expect(second.status(p()).remaining).toBe(2);
  expect(()=>second.complete(p(),'job-1',receipt(2),hash)).toThrow('RESULT_IDEMPOTENCY_CONFLICT');
});
test('mid-period upgrade supplies 33 total including used free answers; restore/grace extension do not grant again',()=>{
  const s=open();s.enroll(p());spend(s,1);spend(s,2);s.reconcilePaid(p(),paid(),'renewal-1');
  expect(s.status(p())).toMatchObject({plan:'paid',total:33,remaining:31});spend(s,3);
  s.reconcilePaid(p(),paid('grace',now+2*86400000),'renewal-1');expect(open().status(p()).remaining).toBe(30);
  s.reconcilePaid(p(),paid('canceled'),'renewal-1');expect(s.status(p()).remaining).toBe(30);
  now+=1000;s.reconcilePaid(p(),paid(),'renewal-2');expect(s.status(p())).toMatchObject({total:33,remaining:33});
  s.reconcilePaid(p(),paid(),'renewal-2');expect(s.status(p()).remaining).toBe(33);
});
test.each(['pending','hold','paused','expired','revoked','unknown'] as const)('%s withdraws prior paid authority without minting new free allowance',state=>{
  const s=open();s.enroll(p());s.reconcilePaid(p(),paid(),'renewal-1');s.reconcilePaid(p(),paid(state),'renewal-1');
  expect(()=>s.reserve(p(),'denied',hash)).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
});
test('stale/offline verification, logout and wrong account cannot spend paid allowance or complete stale jobs',()=>{
  const s=open();s.enroll(p());s.reconcilePaid(p(),paid(),'renewal-1');s.reserve(p(),'pending',hash);
  s.invalidateAccount('fixture-account');expect(()=>s.complete(p(),'pending',receipt(1),hash)).toThrow('ALLOWANCE_ADMISSION_STALE');
  s.releaseUndispatched('fixture-account','pending');s.reconcilePaid(p(),paid(),'renewal-1');now+=30001;
  expect(()=>s.reserve(p(),'offline',hash)).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
  const b=principal('account-b');if(b.account.kind==='signed_in')b.account.session.expiresAtMs=now+3600000;s.enroll(b);
  expect(()=>s.reconcilePaid(b,paid(),'renewal-1')).toThrow('PURCHASE_ACCOUNT_MISMATCH');expect(s.status(b).remaining).toBe(3);
});
test('an uncertain outstanding job blocks upgrade; only definite undispatched release restores it once',()=>{
  const s=open();s.enroll(p());s.reserve(p(),'pending',hash);expect(()=>s.reconcilePaid(p(),paid(),'renewal-1')).toThrow('ALLOWANCE_JOBS_PENDING');
  s.releaseUndispatched('fixture-account','pending');s.releaseUndispatched('fixture-account','pending');expect(s.status(p()).remaining).toBe(3);
  s.reconcilePaid(p(),paid(),'renewal-1');expect(s.status(p()).remaining).toBe(33);
});
test('expired paid period cannot add free answers in an overlapping anniversary window',()=>{
  const s=open();s.enroll(p());s.reconcilePaid(p(),paid(),'renewal-1');now+=86400000;
  expect(s.status(p())).toMatchObject({plan:'free',total:3,remaining:0,exhausted:true,renewsAtMs:Date.UTC(2026,1,28,12)});expect(()=>s.reserve(p(),'expired-no-new-grant',hash)).toThrow('ALLOWANCE_EXHAUSTED');expect(open().status(p()).remaining).toBe(0);now=Date.UTC(2026,1,28,12);expect(s.status(p()).remaining).toBe(3);
});
test('resubscription includes free usage after the prior paid period ended instead of adding 33 on top',()=>{
  const s=open();s.enroll(p());spend(s,1);s.reconcilePaid(p(),paid(),'renewal-1');
  now=Date.UTC(2026,1,28,12);expect(s.status(p()).remaining).toBe(3);spend(s,2);spend(s,3);
  s.reconcilePaid(p(),paid(),'renewal-2');expect(s.status(p())).toMatchObject({plan:'paid',total:33,remaining:31});
  s.reconcilePaid(p(),paid(),'renewal-2');expect(s.status(p()).remaining).toBe(31);
});
test('reject foreign/learning database and cross-directory targets before schema mutation',()=>{
  const file=join(root,'allowances.sqlite'),db=new Database(file);db.exec('CREATE TABLE learning(note TEXT)');db.close();
  expect(()=>open()).toThrow('NOT_ALLOWANCE_DATABASE');const check=new Database(file);expect(check.pragma('user_version',{simple:true})).toBe(0);check.close();
  expect(()=>new SqliteAllowanceLedger(join(root,'..','allowances.sqlite'),root)).toThrow('INVALID_ALLOWANCE_PATH');
});
test('only an exact owned v1 ledger upgrades; balances and committed receipts survive v2 migration',()=>{
  const s=open();s.enroll(p());spend(s,1);s.close();stores=[];
  const db=new Database(join(root,'allowances.sqlite'));db.exec('DROP TABLE allowance_revocations');db.pragma('user_version=1');db.close();
  const migrated=open();expect(migrated.status(p()).remaining).toBe(2);
  expect(migrated.reserve(p(),'job-1',hash)).toMatchObject({kind:'replay',state:'committed',resultId:receipt(1)});
  const check=new Database(join(root,'allowances.sqlite'),{readonly:true});expect(check.pragma('user_version',{simple:true})).toBe(2);check.close();
});
test('altered v1 schema is rejected without migrating or changing its rows',()=>{
  const s=open();s.enroll(p());spend(s,1);s.close();stores=[];
  const file=join(root,'allowances.sqlite'),db=new Database(file);db.exec('DROP TABLE allowance_revocations; CREATE TABLE unexpected(private TEXT)');db.pragma('user_version=1');db.close();
  expect(()=>open()).toThrow('NOT_ALLOWANCE_DATABASE');const check=new Database(file);
  expect(check.pragma('user_version',{simple:true})).toBe(1);expect(check.prepare('SELECT available FROM allowance_periods').get()).toEqual({available:2});check.close();
});
test('exhaustion copy shows balance, renewal timezone and no automatic extra charge',()=>{
  const copy=allowanceCopy({plan:'free',total:3,remaining:0,renewsAtMs:now,exhausted:true});
  expect(copy.balance).toContain('0/3');expect(copy.renewal).toContain('UTC');expect(copy.notice).toContain('추가 결제는 자동으로 진행되지 않아요');
});


test('expired upgrade cannot spend credits left in the original free row',()=>{
  const s=open();s.enroll(p());spend(s,1);
  expect(s.status(p()).remaining).toBe(2);s.reconcilePaid(p(),paid(),'short-upgrade');
  now+=86400000;expect(s.status(p())).toMatchObject({plan:'free',remaining:0});
  const reopened=open();expect(()=>reopened.reserve(p(),'old-free-credit',hash)).toThrow('ALLOWANCE_EXHAUSTED');
  expect(reopened.reserve(p(),'job-1',hash)).toMatchObject({kind:'replay',state:'committed'});
  const db=new Database(join(root,'allowances.sqlite'),{readonly:true});
  expect(db.prepare("SELECT available FROM allowance_periods WHERE plan='free'").get()).toEqual({available:2});db.close();
  now=Date.UTC(2026,1,28,12);expect(reopened.status(p()).remaining).toBe(3);
});
