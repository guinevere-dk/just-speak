import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {ManagedAiBudget,ManagedPolicy,ManagedTariff} from '../../src/server/accounts/managedAiBudget';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';

let root:string,now:number,writer:ManagedAiBudget,all:ManagedAiBudget[],sequence:number;
let policy:ManagedPolicy,tariff:ManagedTariff;
const file=()=>join(root,'budget.sqlite');
const change=()=>('erasure-change-'+ ++sequence).padEnd(24,'x');
const liability=()=>({asOfMs:now,accounts:100,freeAvailable:300,freeReserved:0,paidAvailable:100,paidReserved:0,paidRealAvailable:50,paidRealReserved:0,paidTestAvailable:50,paidTestReserved:0,paidUnknownAvailable:0,paidUnknownReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now)});
const open=()=>{const w=new ManagedAiBudget(file(),root,tariff,policy,liability,()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),()=>now,
 (_a,j)=>j.startsWith('free')?{pool:'free',reserved:true}:{pool:'paid',reserved:true,origin:j.startsWith('test')?'test':'real'},
 {trialMonthlyBudgetKrw:100},liability,()=>({status:'available',currency:'usd',total:0,periodStartMs:Date.parse(new Date(now).toISOString().slice(0,7)+'-01T00:00:00.000Z'),periodEndMs:now,syncedAtMs:now,days:[]}));all.push(w);return w;};
const sync=()=>{const p=writer.plan();writer.beginProviderSync(p);writer.applyProjectReceipt(p,p.thresholdMicros,()=>{});};
const start=()=>{sync();writer.setRunning(change(),writer.snapshot().policy.revision,true,()=>{});};
const hold=()=>writer.setRunning(change(),writer.snapshot().policy.revision,false,()=>{});
const reserve=(job:string,account='owner',amount=100,operation:'transcription'|'answer_generation'='answer_generation')=>{
 sync();const pool=job.startsWith('free')?'free':'paid',origin=pool==='free'?undefined:job.startsWith('test')?'test':'real';
 const ref=writer.reference(account,job,operation);writer.reserve(ref,'a'.repeat(64),amount,{accountId:account,jobId:job,pool,origin,operation});return ref;
};
const settled=(job:string,account='owner',amount=100,op:'transcription'|'answer_generation'='answer_generation')=>{const r=reserve(job,account,amount,op);writer.finish(r,'success');return r;};
const erase=(account='owner',id='opaque-erasure-operation-001')=>{hold();const inventory=writer.deletionInventory(account);const receipt=writer.eraseAccount(account,inventory.digest,id);return {inventory,receipt,id};};
const trial=(action:'start'|'stop',account='owner')=>writer.setTrial({action,changeId:change(),expectedRevision:writer.snapshot().policy.revision,...(action==='start'?{budgetKrw:100,durationMinutes:60}: {})} as any,account,()=>{});
const rows=(sql:string,...args:any[])=>{const db=new Database(file());try{return db.prepare(sql).all(...args) as any[];}finally{db.close();}};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'managed-erasure-fixture-'));now=Date.UTC(2026,10,15);all=[];sequence=0;
 policy={totalMonthlyBudgetKrw:200000,freeMonthlyBudgetKrw:100000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:4};
 tariff={validFromMs:now-40*86400000,validUntilMs:now+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};writer=open();});
afterEach(()=>{all.reverse().forEach(w=>w.close());rmSync(root,{recursive:true,force:true});});

test('settled erasure unlinks account/job/ref/trial data while retaining exact real/free/test money and usage',()=>{
 trial('start');start();const refs=[settled('free-story','owner',40,'transcription'),settled('free-story','owner',60),settled('paid-story','owner',100),settled('test-story','owner',200)];trial('stop');hold();
 const before=writer.snapshot(),{inventory,receipt}=erase();expect(inventory.blockers).toEqual([]);expect(receipt.archivedMicros).toBe(400);expect(writer.deletionInventory('owner').count).toBe(0);
 const after=writer.snapshot();expect(after.costs.estimatedMicros).toBe(before.costs.estimatedMicros);expect(after.usage).toEqual(before.usage);expect(after.limits.effectiveLimitMicros).toBe(before.limits.effectiveLimitMicros);expect(after.control.state).toBe('held');
 expect(rows('SELECT * FROM attempts')).toEqual([]);expect(rows('SELECT * FROM trial_sessions')).toEqual([]);
 const archive=JSON.stringify(rows('SELECT * FROM settled_totals'));for(const value of ['owner','free-story','paid-story','test-story',...refs])expect(archive).not.toContain(value);
 expect(rows('SELECT funding,SUM(amount) amount FROM settled_totals GROUP BY funding')).toEqual([{funding:'free',amount:100},{funding:'real',amount:100},{funding:'test',amount:200}]);
});

test.each(['pending','unknown'] as const)('%s work cannot erase, settle, refund or disappear',state=>{
 start();const ref=reserve('unfinished');if(state==='unknown')writer.finish(ref,'unknown');hold();const i=writer.deletionInventory('owner');expect(i.blockers).toContain('managed-budget-'+state);
 expect(()=>writer.eraseAccount('owner',i.digest,'unresolved-operation-001')).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(100);expect(rows('SELECT state FROM attempts')).toEqual([{state}]);expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('running writer, active trial and in-flight provider write each block deletion',()=>{
 trial('start');start();settled('test-one');let i=writer.deletionInventory('owner');expect(i.blockers).toEqual(expect.arrayContaining(['managed-budget-maintenance-hold-required','managed-budget-active-trial']));
 hold();trial('stop');const p=writer.plan();writer.beginProviderSync(p);i=writer.deletionInventory('owner');expect(i.blockers).toContain('managed-budget-provider-sync-unresolved');expect(()=>writer.eraseAccount('owner',i.digest,'sync-operation-0001')).toThrow();
 writer.failProviderSync(p);expect(writer.deletionInventory('owner').blockers).toContain('managed-budget-provider-sync-unresolved');
});

test('source change or operation reuse with another digest cannot erase or double archive',()=>{
 start();settled('paid-one');hold();const first=writer.deletionInventory('owner');start();settled('paid-two');hold();expect(()=>writer.eraseAccount('owner',first.digest,'changed-operation-0001')).toThrow();
 const done=erase();expect(()=>writer.verifyErasure(done.id,'b'.repeat(64))).toThrow();expect(()=>writer.eraseAccount('owner','b'.repeat(64),done.id)).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(200);
});

test('retry after commit and process reopen returns exact receipt with costs once, restart held',()=>{
 start();settled('paid-one');const {inventory,receipt,id}=erase();expect(writer.eraseAccount('owner',inventory.digest,id)).toEqual(receipt);
 writer=open();expect(writer.verifyErasure(id,inventory.digest)).toEqual(receipt);expect(writer.eraseAccount('owner',inventory.digest,id)).toEqual(receipt);
 expect(writer.snapshot()).toMatchObject({control:{state:'held'},costs:{estimatedMicros:100},usage:{paid:{used:1}}});expect(rows('SELECT SUM(amount) amount FROM settled_totals')).toEqual([{amount:100}]);
});

test('SQL failure between aggregation and removal atomically restores both sides and omits receipt',()=>{
 start();settled('paid-one');hold();const i=writer.deletionInventory('owner');const db=new Database(file());db.exec("CREATE TRIGGER injected_abort BEFORE DELETE ON attempts BEGIN SELECT RAISE(ABORT,'synthetic'); END");
 expect(()=>writer.eraseAccount('owner',i.digest,'abort-operation-0001')).toThrow();expect(rows('SELECT amount FROM attempts')).toEqual([{amount:100}]);expect(rows('SELECT * FROM settled_totals')).toEqual([]);expect(rows('SELECT * FROM erasure_receipts')).toEqual([]);
 db.exec('DROP TRIGGER injected_abort');db.close();writer=open();expect(writer.snapshot().costs.estimatedMicros).toBe(100);
});

test('daily budget still rejects work after all prior owner attempts were erased',()=>{
 policy.dailyLimitMicros=150;writer.close();all=[];const db=new Database(file());db.prepare('UPDATE control SET policy=?').run(JSON.stringify(policy));db.close();writer=open();start();settled('paid-one');erase();start();expect(()=>reserve('paid-two','new-owner',51)).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(100);
});

test('free service-window budget still includes erased attempts',()=>{
 start();writer.setPolicy(change(),writer.snapshot().policy.revision,1,2500,()=>{},200000);start();settled('free-one','owner',800);erase();start();expect(()=>reserve('free-two','new-owner',1)).toThrow();expect(writer.snapshot().usage.free.used).toBe(1);
});

test('erasure cannot clear shared test-purchase monthly budget for another trial',()=>{
 trial('start');start();settled('test-one','owner',80000);trial('stop');erase();trial('start','another-owner');start();expect(()=>reserve('test-two','another-owner',1)).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(80000);
});

test('twenty new free accounts remain twenty after erasure; a new UID cannot gain a slot',()=>{
 start();for(let i=0;i<20;i++)settled('free-one','account-'+i,1);
 erase('account-0');start();expect(()=>reserve('free-one','account-20',1)).toThrow();expect(rows('SELECT account_count FROM signup_windows')).toEqual([{account_count:1}]);
 now+=3600000;start();settled('free-one','account-20',1);expect(writer.snapshot().usage.free.used).toBe(21);
});

test('archived UTC and KST dates preserve the nine-hour rollover difference',()=>{
 now=Date.UTC(2026,10,30,15)-1;start();settled('free-one');erase();now++;expect(writer.snapshot()).toMatchObject({usage:{free:{used:0}},costs:{estimatedMicros:100}});
 now=Date.UTC(2026,11,1);expect(writer.snapshot()).toMatchObject({costs:{estimatedMicros:0}});expect(rows('SELECT SUM(amount) amount FROM settled_totals')).toEqual([{amount:100}]);
});

test('exact v2 schema migrates atomically without changing attempts or policy, starts held',()=>{
 start();settled('paid-one');const before=rows('SELECT * FROM attempts');writer.close();all=[];const db=new Database(file());db.exec('DROP TABLE settled_totals; DROP TABLE signup_windows; DROP TABLE erasure_receipts; PRAGMA user_version=2;');db.close();
 writer=open();expect(rows('SELECT * FROM attempts')).toEqual(before);expect(rows('PRAGMA user_version')).toEqual([{user_version:3}]);expect(writer.snapshot()).toMatchObject({costs:{estimatedMicros:100},control:{state:'held'}});expect(erase().receipt.archivedMicros).toBe(100);
});

test('malformed v2 cannot partially migrate or alter its held state',()=>{
 writer.close();all=[];const db=new Database(file());db.exec('DROP TABLE settled_totals; DROP TABLE signup_windows; DROP TABLE erasure_receipts; PRAGMA user_version=2; ALTER TABLE audit ADD COLUMN foreign_value TEXT');const before=db.prepare('SELECT * FROM control').get();db.close();
 expect(()=>open()).toThrow();expect(rows('SELECT * FROM control')).toEqual([before]);expect(rows('PRAGMA user_version')).toEqual([{user_version:2}]);expect(rows("SELECT name FROM sqlite_master WHERE name='settled_totals'")).toEqual([]);
});

test('a failure after migration DDL rolls back its tables and version with the original evidence intact',()=>{
 writer.close();all=[];const db=new Database(file());db.exec('DROP TABLE settled_totals; DROP TABLE signup_windows; DROP TABLE erasure_receipts; PRAGMA user_version=2; DELETE FROM control');db.close();
 // The v2 table definitions are exact, but its missing control row makes final
 // validation fail after migration DDL. Transactional rollback is mandatory.
 expect(()=>open()).toThrow();expect(rows('PRAGMA user_version')).toEqual([{user_version:2}]);expect(rows("SELECT name FROM sqlite_master WHERE name IN ('settled_totals','signup_windows','erasure_receipts')")).toEqual([]);expect(rows('SELECT * FROM control')).toEqual([]);
});

test('corrupt receipt and attempt currency data fail closed instead of certifying erasure',()=>{
 start();settled('paid-one');hold();const db=new Database(file());db.exec("UPDATE attempts SET funding='unknown'");expect(()=>writer.deletionInventory('owner')).toThrow();db.exec("UPDATE attempts SET funding='real'");db.close();
 const {id,inventory}=erase();const edit=new Database(file());edit.exec('UPDATE erasure_receipts SET archived_micros=0');edit.close();expect(()=>writer.verifyErasure(id,inventory.digest)).toThrow();
});
