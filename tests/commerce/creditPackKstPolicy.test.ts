import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {KstFreeAllowancePolicy,kstFreeAllowancePeriod,nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal} from '../helpers/billingFixtures';
import {deletionSourceDigest} from '../../src/server/accounts/accountDeletionEvidence';

let root:string,now:number,opened:SqliteCreditPackLedger[],ledger:SqliteCreditPackLedger;
const key=Buffer.alloc(32,83),fingerprint='a'.repeat(64);
const owner=(id='owner-a')=>{const p=principal(id);if(p.account.kind==='signed_in')p.account.session.expiresAtMs=now+3600000;return p;};
const receipt=(n:number)=>'res_'+n.toString(16).padStart(32,'0');
const policy=():KstFreeAllowancePolicy=>({kind:'kst-calendar-v1',cutoverAtMs:Date.UTC(2026,0,31,15)});
const open=(freePolicy?:KstFreeAllowancePolicy)=>{const l=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now,undefined,false,freePolicy);opened.push(l);return l;};
const inspect=<T>(work:(db:Database.Database)=>T)=>{const db=new Database(join(root,'credit-packs.sqlite'),{readonly:true});try{return work(db);}finally{db.close();}};
const spend=(l:SqliteCreditPackLedger,n:number,id='owner-a')=>{l.reserve(owner(id),'job-'+n,fingerprint);l.complete(owner(id),'job-'+n,receipt(n),fingerprint);};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'credit-kst-'));now=Date.UTC(2026,0,15,3);opened=[];ledger=open();ledger.enroll(owner());});
afterEach(()=>{opened.reverse().forEach(l=>l.close());rmSync(root,{recursive:true,force:true});});

test('KST month boundaries are nine hours before UTC, including leap February',()=>{
  const start=Date.UTC(2026,0,31,15);
  expect(kstFreeAllowancePeriod(start-1).periodId).toBe('free:kst:v2:2026-01');
  expect(kstFreeAllowancePeriod(start)).toEqual({periodId:'free:kst:v2:2026-02',startsAtMs:start,expiresAtMs:Date.UTC(2026,1,28,15)});
  expect(kstFreeAllowancePeriod(Date.UTC(2026,1,1)).periodId).toBe('free:kst:v2:2026-02');
  expect(nextKstMonthStart(Date.UTC(2028,1,1))).toBe(Date.UTC(2028,1,29,15));
  expect(()=>kstFreeAllowancePeriod(NaN)).toThrow('ALLOWANCE_CLOCK_INVALID');
});

test('ordinary construction leaves schema v2 and anniversary behavior unchanged',()=>{
  spend(ledger,1);expect(inspect(db=>db.pragma('user_version',{simple:true}))).toBe(2);
  expect(inspect(db=>db.prepare("SELECT name FROM sqlite_master WHERE name='credit_free_policy'").get())).toBeUndefined();
  now=policy().cutoverAtMs;expect(ledger.status(owner()).freeRemaining).toBe(2);
  now=Date.UTC(2026,1,15,3);expect(ledger.status(owner()).freeRemaining).toBe(3);
});

test('first opt-in requires exactly next KST month and failed migration is rolled back',()=>{
  for(const cutoverAtMs of [now,policy().cutoverAtMs+1,Date.UTC(2026,1,28,15)]){
    expect(()=>open({kind:'kst-calendar-v1',cutoverAtMs})).toThrow();
    expect(inspect(db=>db.pragma('user_version',{simple:true}))).toBe(2);
  }
  now=policy().cutoverAtMs;
  expect(()=>open(policy())).toThrow('CREDIT_FREE_CUTOVER_MUST_BE_NEXT_MONTH');
  expect(ledger.status(owner()).freeRemaining).toBe(3);
});

test('opt-in preserves old rows, running reservation, paid balance and revision; bridge consumes first',()=>{
  spend(ledger,1);ledger.reserve(owner(),'running-old',fingerprint);ledger.grant(owner(),'synthetic-pack','verory_coaching_5','{}');
  const old=inspect(db=>({jobs:db.prepare('SELECT * FROM credit_jobs ORDER BY job_id').all(),accounts:db.prepare('SELECT * FROM credit_accounts').all(),purchases:db.prepare('SELECT * FROM credit_purchases').all()}));
  const next=open(policy());
  expect(inspect(db=>({jobs:db.prepare('SELECT * FROM credit_jobs ORDER BY job_id').all(),accounts:db.prepare('SELECT * FROM credit_accounts').all(),purchases:db.prepare('SELECT * FROM credit_purchases').all()}))).toEqual(old);
  now=policy().cutoverAtMs-1;expect(next.status(owner())).toMatchObject({freeRemaining:2,available:6,reserved:1});
  now++;expect(next.status(owner())).toMatchObject({freeRemaining:5,purchasedRemaining:5,available:9,reserved:1,renewsAtMs:Date.UTC(2026,1,28,15)});
  next.reserve(owner(),'use-bridge',fingerprint);expect(next.jobInfo(owner(),'use-bridge')?.period_id).toBe('free:0');
  next.complete(owner(),'running-old',receipt(2),fingerprint);next.complete(owner(),'use-bridge',receipt(3),fingerprint);
  expect(next.status(owner())).toMatchObject({freeRemaining:3,purchasedRemaining:5});
  expect(inspect(db=>(db.prepare('SELECT revision FROM credit_accounts').get() as {revision:number}).revision)).toBe(0);
});

test('spent old quota is never restored and bridge disappears at its natural expiry',()=>{
  for(let i=1;i<=3;i++)spend(ledger,i);
  const next=open(policy());now=policy().cutoverAtMs;
  expect(next.status(owner()).freeRemaining).toBe(3);
  now=Date.UTC(2026,1,15,3);expect(next.status(owner()).freeRemaining).toBe(3);
  expect(next.liabilitySnapshot().freeAvailable).toBe(3);
});

test('expired old free holds stay liabilities and can finish without consuming the new window',()=>{
  ledger.reserve(owner(),'old-hold',fingerprint);const next=open(policy());now=policy().cutoverAtMs;
  expect(next.liabilitySnapshot()).toMatchObject({freeAvailable:5,freeReserved:1});
  now=Date.UTC(2026,1,15,3);
  expect(next.liabilitySnapshot()).toMatchObject({freeAvailable:3,freeReserved:1});
  expect(next.reservationForCost('owner-a','old-hold')).toEqual({pool:'free',reserved:true});
  next.complete(owner(),'old-hold',receipt(1),fingerprint);
  expect(next.liabilitySnapshot()).toMatchObject({freeAvailable:3,freeReserved:0});
  expect(next.reservationForCost('owner-a','old-hold')).toEqual({pool:'free',reserved:false});
  expect(next.reserve(owner(),'old-hold',fingerprint)).toMatchObject({kind:'replay',state:'committed'});
});

test('releasing an expired hold does not refill the current calendar grant',()=>{
  ledger.reserve(owner(),'old-hold',fingerprint);const next=open(policy());now=Date.UTC(2026,1,15,3);
  next.releaseUndispatched('owner-a','old-hold');expect(next.liabilitySnapshot()).toMatchObject({freeAvailable:3,freeReserved:0});
});

test('v3 requires matching explicit policy, fences stale v2 connections and captures policy values',()=>{
  const input=policy(),next=open(input);input.cutoverAtMs=Date.UTC(2026,1,28,15);
  expect(()=>ledger.status(owner())).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>ledger.reserve(owner(),'stale',fingerprint)).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>ledger.releaseUndispatched('owner-a','old-hold')).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>ledger.invalidateAccount('owner-a')).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>ledger.deleteFreeAccount('owner-a')).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>open()).toThrow('CREDIT_FREE_POLICY_REQUIRED');
  expect(()=>open(input)).toThrow('CREDIT_FREE_POLICY_MISMATCH');
  expect(next.status(owner()).freeRemaining).toBe(3);
  now=policy().cutoverAtMs;expect(open(policy()).status(owner()).freeRemaining).toBe(6);
});

test('two SQLite connections share one calendar grant and cannot reserve its last unit twice',()=>{
  const a=open(policy()),b=open(policy());now=policy().cutoverAtMs;a.enroll(owner('new-owner'));
  spend(a,1,'new-owner');spend(b,2,'new-owner');
  a.reserve(owner('new-owner'),'last',fingerprint);
  expect(()=>b.reserve(owner('new-owner'),'other',fingerprint)).toThrow('ALLOWANCE_EXHAUSTED');
  expect(b.reserve(owner('new-owner'),'last',fingerprint)).toMatchObject({kind:'replay'});
  b.complete(owner('new-owner'),'last',receipt(3),fingerprint);
  for(let i=0;i<4;i++){a.status(owner('new-owner'));b.liabilitySnapshot();}
  expect(inspect(db=>(db.prepare('SELECT COUNT(*) n FROM credit_free_windows WHERE account_id=?').get('new-owner') as {n:number}).n)).toBe(1);
  expect(a.status(owner('new-owner')).freeRemaining).toBe(0);
  now=Date.UTC(2026,1,28,15);expect(b.status(owner('new-owner')).freeRemaining).toBe(3);
});

test('skipped months do not accumulate grants and paid credits survive calendar rollover',()=>{
  ledger.grant(owner(),'persistent-pack','verory_coaching_15','{}');const next=open(policy());
  now=Date.UTC(2026,4,12);expect(next.status(owner())).toMatchObject({freeRemaining:3,purchasedRemaining:15});
  expect(inspect(db=>db.prepare('SELECT period_id FROM credit_free_windows').all())).toEqual([{period_id:'free:kst:v2:2026-05'}]);
  now=Date.UTC(2029,4,12);expect(next.status(owner())).toMatchObject({freeRemaining:3,purchasedRemaining:15});
});

test('aggregate liabilities preserve per-owner refund debt, reservations and trusted eligibility',()=>{
  ledger.grant(owner(),'refunded-pack','verory_coaching_5','{}');for(let i=1;i<=5;i++)spend(ledger,i);
  ledger.revokePurchase(purchaseReference('refunded-pack'));
  ledger.enroll(owner('owner-b'));ledger.grant(owner('owner-b'),'valid-pack','verory_coaching_15','{}');
  for(let i=11;i<=13;i++)spend(ledger,i,'owner-b');ledger.reserve(owner('owner-b'),'paid-hold',fingerprint);
  ledger.enroll(owner('excluded'));ledger.reserve(owner('excluded'),'free-hold',fingerprint);
  const next=open(policy());now=policy().cutoverAtMs;
  const snapshot=next.liabilitySnapshot(new Set(['owner-a','owner-b']));
  expect(snapshot).toEqual({asOfMs:now,accounts:2,freeAvailable:6,freeReserved:0,paidAvailable:14,paidReserved:1,refundDebt:2,nextRenewalAtMs:Date.UTC(2026,1,28,15)});
  expect(next.liabilitySnapshot(id=>id!=='excluded')).toEqual(snapshot);
  expect(JSON.stringify(snapshot)).not.toMatch(/owner|token|account_id|purchase_ref/);
  expect(next.reservationForCost('owner-b','paid-hold')).toEqual({pool:'paid',reserved:true,origin:'unknown'});
  expect(next.reservationForCost('owner-b','missing')).toBeNull();
  expect(next.liabilitySnapshot(new Set())).toMatchObject({accounts:0,freeAvailable:0,paidAvailable:0,nextRenewalAtMs:null});
});

test('calendar windows join deletion inventory and disappear with an explicitly deleted free account',()=>{
  const next=open(policy()),before=next.deletionInventory('owner-a');now=policy().cutoverAtMs;next.status(owner());
  const inventory=next.deletionInventory('owner-a');
  expect(inventory.scopes.find(s=>s.scope==='credit_free_windows')?.count).toBe(2);
  expect(()=>deletionSourceDigest([inventory])).not.toThrow();
  expect(()=>next.eraseRetainedAccount('owner-a',before.digest)).toThrow('ACCOUNT_DELETION_SOURCE_CHANGED');
  next.deleteFreeAccount('owner-a');
  expect(inspect(db=>db.prepare('SELECT * FROM credit_free_windows').all())).toEqual([]);
  expect(next.liabilitySnapshot().accounts).toBe(0);
});

test('v3 refuses clock rollback instead of reviving an expired free period',()=>{
  const next=open(policy());now=Date.UTC(2026,2,1);next.status(owner());now=policy().cutoverAtMs;
  expect(()=>next.status(owner())).toThrow('ALLOWANCE_CLOCK_INVALID');
});
