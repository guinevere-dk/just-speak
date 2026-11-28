import {mkdtempSync,readFileSync,copyFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import type {ProviderCosts} from '../../src/config/adminMonitor';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {openManagedBudgetRuntime,managedBaselinePrepareDigest,ManagedBaselinePrepareRequest} from '../../src/server/accounts/managedBudgetRuntime';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {ManagedAiBudget,ManagedBaselineActor,ManagedBaselineApproval,ManagedBaselineBinding,ManagedPolicy,ManagedTariff,
 managedBaselineApprovalDigest,managedProviderCostsDigest} from '../../src/server/accounts/managedAiBudget';

// New synthetic DB fixtures are deliberately preserved; no production inputs,
// provider calls, credentials, existing file deletion or network are used.
let root:string,now:number,writer:ManagedAiBudget,openWriters:Set<ManagedAiBudget>,observation:ProviderCosts|null,policy:ManagedPolicy,tariff:ManagedTariff,sequence:number;
const owner='a'.repeat(64),project='proj_synthetic_baseline',binding={projectId:project,ownerIdentitySha256:owner};
const file=()=>join(root,'budget.sqlite');
const id=()=>('baseline-command-'+ ++sequence).padEnd(24,'x');
const costs=(total:number):ProviderCosts=>({status:'available',currency:'usd',periodStartMs:Date.parse(new Date(now).toISOString().slice(0,7)+'-01T00:00:00Z'),periodEndMs:now,syncedAtMs:now,total,days:total?[{dateUtc:new Date(now).toISOString().slice(0,10),amount:total}]:[]});
const liability=()=>({asOfMs:now,accounts:1,freeAvailable:0,freeReserved:0,paidAvailable:1,paidReserved:0,paidRealAvailable:1,paidRealReserved:0,
 paidTestAvailable:0,paidTestReserved:0,paidUnknownAvailable:0,paidUnknownReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now)});
const open=(b:ManagedBaselineBinding|undefined=binding,path=file())=>{const w=new ManagedAiBudget(path,root,tariff,policy,liability,
 ()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),()=>now,()=>({pool:'paid',reserved:true,origin:'real'}),{trialMonthlyBudgetKrw:0},liability,()=>observation,b);openWriters.add(w);return w;};
const close=(w=writer)=>{w.close();openWriters.delete(w);};
const rows=(sql:string,...args:any[])=>{const db=new Database(file(),{readonly:true});try{return db.prepare(sql).all(...args) as any[];}finally{db.close();}};
const approval=(minimumMonthlyMicros=200000):ManagedBaselineApproval=>({version:1,changeId:id(),generation:writer.generation,expectedRevision:writer.snapshot().policy.revision,
 projectId:project,ownerIdentitySha256:owner,utcMonth:new Date(now).toISOString().slice(0,7),expectedMonthlyMicros:writer.snapshot().costs.estimatedMicros!,
 minimumMonthlyMicros,providerObservationSha256:managedProviderCostsDigest(observation!),approvedAtMs:now,expiresAtMs:now+300000});
const actor=(a:ManagedBaselineApproval):ManagedBaselineActor=>({identitySha256:owner,assertCurrent:digest=>{if(digest!==managedBaselineApprovalDigest(a))throw Error('SYNTHETIC_APPROVAL_MISMATCH');}});
const sync=()=>{const p=writer.plan();writer.beginProviderSync(p);writer.applyProjectReceipt(p,p.thresholdMicros,()=>{});};
const start=()=>{sync();writer.setRunning(id(),writer.snapshot().policy.revision,true,()=>{});};
const hold=()=>writer.setRunning(id(),writer.snapshot().policy.revision,false,()=>{});
const reserve=(job:string,amount=1000)=>{const ref=writer.reference('synthetic-owner',job,'answer_generation');writer.reserve(ref,'b'.repeat(64),amount,{accountId:'synthetic-owner',jobId:job,pool:'paid',origin:'real',operation:'answer_generation'});return ref;};

beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'managed-baseline-fixture-'));now=Date.UTC(2026,10,16,2);openWriters=new Set();sequence=0;
 policy={totalMonthlyBudgetKrw:1000,freeMonthlyBudgetKrw:100,safetyBufferBps:2500,dailyLimitMicros:1000000,maxConcurrent:3};
 tariff={validFromMs:now-40*86400000,validUntilMs:now+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};
 observation=costs(0.2);writer=open();});
afterEach(()=>{for(const w of openWriters)w.close();});

test('fresh exact owner approval adds a conservative floor without enabling AI or changing entitlements',()=>{
 expect(()=>writer.plan()).toThrow();const before=writer.snapshot(),a=approval(),receipt=writer.reconcileProviderBaseline(a,actor(a)),after=writer.snapshot();
 expect(receipt).toEqual({approvalSha256:managedBaselineApprovalDigest(a),addedMicros:200000,monthlyBaselineMicros:200000,revision:a.expectedRevision+1,state:'HOLD'});
 expect(after.control.state).toBe('held');expect(after.costs.estimatedMicros).toBe(200000);expect(after.usage).toEqual(before.usage);
 expect(after.limits.appliedProjectLimitMicros).toBeNull();expect(()=>reserve('still-held')).toThrow();
 expect(rows('SELECT pool,operation,funding,amount,attempt_count FROM settled_totals')).toEqual([{pool:'external',operation:'baseline',funding:'external',amount:200000,attempt_count:0}]);
 expect(rows('PRAGMA user_version')).toEqual([{user_version:3}]);start();writer.finish(reserve('after-explicit-resume'),'success');
 expect(writer.snapshot().costs.estimatedMicros).toBe(201000);
});

test('no signed or authenticated authority is inferred from receipt JSON or an owner hash alone',()=>{
 const a=approval(),before=rows('SELECT * FROM control');
 expect(()=>writer.reconcileProviderBaseline(a,{identitySha256:owner} as ManagedBaselineActor)).toThrow();
 expect(rows('SELECT * FROM control')).toEqual(before);expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('the exact approval digest must be accepted immediately before a write',()=>{
 const a=approval(),approved=actor(a),changed={...a,minimumMonthlyMicros:210000};
 expect(()=>writer.reconcileProviderBaseline(changed,approved)).toThrow();expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('an asynchronous authority callback cannot authorize a write',()=>{
 const a=approval();expect(()=>writer.reconcileProviderBaseline(a,{identitySha256:owner,assertCurrent:async()=>{}})).toThrow();expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test.each([
 ['wrong project',{projectId:'proj_other'}],['wrong owner',{ownerIdentitySha256:'b'.repeat(64)}],['wrong generation',{generation:'another-generation'}],
 ['wrong UTC month',{utcMonth:'2026-10'}],['stale revision',{expectedRevision:0}],['different baseline',{expectedMonthlyMicros:1}],
 ['below official cost',{minimumMonthlyMicros:199999}],['above unchanged global cap',{minimumMonthlyMicros:1000001}],
 ['expired authorization',{expiresAtMs:Date.UTC(2026,10,16,2)}],['future authorization',{approvedAtMs:Date.UTC(2026,10,16,2)+1}],
 ['overlong authorization',{expiresAtMs:Date.UTC(2026,10,16,2)+300001}],['wrong observation digest',{providerObservationSha256:'c'.repeat(64)}],
] as const)('%s is rejected without a monetary mutation',(_label,patch)=>{
 const a={...approval(),...patch} as ManagedBaselineApproval;
 expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test.each(['missing','stale','refreshed-different','wrong-period','unbalanced-days'] as const)('%s provider observation cannot become a baseline',kind=>{
 const a=approval();if(kind==='missing')observation=null;
 else if(kind==='stale')observation={...observation!,status:'stale'};
 else if(kind==='refreshed-different')observation=costs(0.21);
 else if(kind==='wrong-period')observation={...observation!,periodStartMs:observation!.periodStartMs-86400000};
 else observation={...observation!,days:[]};
 expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('freshly approved but old provider material is still rejected',()=>{
 observation={...observation!,periodEndMs:now-900001,syncedAtMs:now-900001,days:[{dateUtc:'2026-11-01',amount:0.2}]};
 const a=approval();expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('a live or missing project-bound runtime cannot reconcile',()=>{
 observation=costs(0);start();const a=approval();expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();
 hold();
 const unbound=new ManagedAiBudget(join(root,'unbound.sqlite'),root,tariff,policy,liability,()=>null,()=>now,undefined,{trialMonthlyBudgetKrw:0},liability,()=>observation);openWriters.add(unbound);
 const b={...a,generation:unbound.generation,expectedRevision:unbound.snapshot().policy.revision};
 expect(()=>unbound.reconcileProviderBaseline(b,actor(b))).toThrow();
});

test('identical approval is idempotent and a reused ID with another amount is rejected',()=>{
 const a=approval(),receipt=writer.reconcileProviderBaseline(a,actor(a)),before=rows('SELECT * FROM control');
 expect(writer.reconcileProviderBaseline({...a},actor(a))).toEqual(receipt);expect(rows('SELECT * FROM control')).toEqual(before);
 expect(rows('SELECT SUM(amount) amount FROM settled_totals')).toEqual([{amount:200000}]);
 const changed={...a,minimumMonthlyMicros:210000};expect(()=>writer.reconcileProviderBaseline(changed,actor(changed))).toThrow();
});

test('later reconciliations only add the difference and never lower existing money',()=>{
 const first=approval();writer.reconcileProviderBaseline(first,actor(first));observation=costs(0.25);
 const next=approval(260000);expect(writer.reconcileProviderBaseline(next,actor(next)).addedMicros).toBe(60000);
 observation=costs(0.1);const lower=approval(100000);expect(()=>writer.reconcileProviderBaseline(lower,actor(lower))).toThrow();
 expect(writer.snapshot().costs.estimatedMicros).toBe(260000);
});

test.each(['pending','unknown'] as const)('%s reservations survive and prevent baseline reconciliation',state=>{
 observation=costs(0);start();const ref=reserve('unfinished');if(state==='unknown')writer.finish(ref,'unknown');else hold();
 observation=costs(0.2);const before=rows('SELECT * FROM attempts'),a=approval();
 expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(rows('SELECT * FROM attempts')).toEqual(before);expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('uncertain provider sync cannot be erased by a monetary baseline',()=>{
 observation=costs(0);const p=writer.plan();writer.beginProviderSync(p);writer.failProviderSync(p);observation=costs(0.2);
 const a=approval();expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(rows('SELECT state FROM sync_journal')).toEqual([{state:'uncertain'}]);
});

test('a competing policy change invalidates the previously reviewed baseline',()=>{
 const a=approval();writer.setPolicy(id(),a.expectedRevision,100,2500,()=>{},900);
 expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();expect(writer.snapshot().policy.totalMonthlyBudgetKrw).toBe(900);expect(rows('SELECT * FROM settled_totals')).toEqual([]);
});

test('a provider observation changed during authorization rolls the whole baseline back',()=>{
 const a=approval();expect(()=>writer.reconcileProviderBaseline(a,{identitySha256:owner,assertCurrent:()=>{observation=costs(0.3);}})).toThrow();
 expect(rows('SELECT * FROM settled_totals')).toEqual([]);expect(rows('SELECT revision FROM control')).toEqual([{revision:a.expectedRevision}]);
});

test.each(['expired','utc-month','tariff-expired','observation-stale'] as const)('%s during synchronous authorization cannot write a baseline',kind=>{
 if(kind==='utc-month'){now=Date.UTC(2026,10,30,23,59,59,900);observation=costs(0.2);}
 if(kind==='tariff-expired'){close();tariff={...tariff,validUntilMs:now+100};writer=open();}
 if(kind==='observation-stale')observation={...costs(0.2),periodEndMs:now-899900,syncedAtMs:now-899900,days:[{dateUtc:'2026-11-16',amount:0.2}]};
 const a=approval(),before=rows('SELECT * FROM settled_totals');
 expect(()=>writer.reconcileProviderBaseline(a,{identitySha256:owner,assertCurrent:digest=>{
  expect(digest).toBe(managedBaselineApprovalDigest(a));now+=kind==='expired'?300001:200;
 }})).toThrow();
 expect(rows('SELECT * FROM settled_totals')).toEqual(before);
 expect(rows('SELECT * FROM audit WHERE change_id=?',a.changeId)).toEqual([]);
});

test.each(['expired','utc-month','observation-stale'] as const)('idempotent replay rechecks %s after authorization',kind=>{
 if(kind==='utc-month'){now=Date.UTC(2026,10,30,23,59,59,900);observation=costs(0.2);}
 if(kind==='observation-stale')observation={...costs(0.2),periodEndMs:now-899900,syncedAtMs:now-899900,days:[{dateUtc:'2026-11-16',amount:0.2}]};
 const a=approval();writer.reconcileProviderBaseline(a,actor(a));const before=rows('SELECT * FROM settled_totals');
 expect(()=>writer.reconcileProviderBaseline(a,{identitySha256:owner,assertCurrent:()=>{now+=kind==='expired'?300001:200;}})).toThrow();
 expect(rows('SELECT * FROM settled_totals')).toEqual(before);
});

test('a valid short authority check uses the current day and timestamp without consuming a new revision twice',()=>{
 now=Date.UTC(2026,10,16,23,59,59,900);observation=costs(0.2);const a=approval();
 const receipt=writer.reconcileProviderBaseline(a,{identitySha256:owner,assertCurrent:()=>{now+=200;}});
 expect(rows('SELECT utc_month,utc_day,amount FROM settled_totals')).toEqual([{utc_month:'2026-11',utc_day:'2026-11-17',amount:200000}]);
 expect(rows('SELECT changed,last_ms,held FROM control')).toEqual([{changed:now,last_ms:now,held:1}]);
 expect(receipt.revision).toBe(a.expectedRevision+1);
});

test.each(['expired','revoked-owner'] as const)('runtime Costs preparation cannot retain an %s authorization across its read',async kind=>{
 const ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,19),()=>now);
 let finish!:(value:ProviderCosts)=>void,revoked=false;
 const waiting=new Promise<ProviderCosts>(resolve=>{finish=resolve;}),fetcher=jest.fn();
 const runtime=openManagedBudgetRuntime({root,ledger,config:{policy,tariff,cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,
  ffmpeg:{executablePath:join(root,'synthetic-never-executed'),executableSha256:'d'.repeat(64)}},projectId:project,
  adminKey:'sk-admin-synthetic-review-only',inferenceKey:'sk-synthetic-review-only',ownerIdentitySha256:owner,fetchImpl:fetcher,
  infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},
  providerCosts:()=>waiting,gmailToken:async()=>{throw Error('SYNTHETIC_MAIL_FORBIDDEN');},now:()=>now});
 try{
  const a:ManagedBaselinePrepareRequest={version:1,requestId:'synthetic-prepare-await-test',projectId:project,ownerIdentitySha256:owner,
   generation:runtime.budget.generation,expectedRevision:runtime.budget.snapshot().policy.revision,requestedAtMs:now,expiresAtMs:now+300000};
  const result=runtime.prepareProviderBaseline(a,{identitySha256:owner,assertCurrent:digest=>{if(revoked||digest!==managedBaselinePrepareDigest(a))throw Error('SYNTHETIC_REVOKED');}});
  if(kind==='expired')now+=300001;else revoked=true;
  finish(observation!);await expect(result).rejects.toThrow();
  const db=new Database(join(root,'managed-ai-budget.sqlite'),{readonly:true});
  try{expect(db.prepare('SELECT SUM(amount) amount FROM settled_totals').get()).toEqual({amount:null});expect(db.prepare('SELECT held FROM control').get()).toEqual({held:1});}finally{db.close();}
  expect(fetcher).not.toHaveBeenCalled();
 }finally{runtime.close();ledger.close();}
});

test('restart and isolated copied DB keep the floor and HOLD but reject the old generation approval',()=>{
 const a=approval();writer.reconcileProviderBaseline(a,actor(a));close();const copy=join(root,'isolated-copy.sqlite');copyFileSync(file(),copy);writer=open();
 expect(writer.snapshot()).toMatchObject({costs:{estimatedMicros:200000},control:{state:'held'}});expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();
 const restored=open(binding,copy);expect(restored.snapshot()).toMatchObject({costs:{estimatedMicros:200000},control:{state:'held'}});expect(()=>restored.reconcileProviderBaseline(a,actor(a))).toThrow();
});

test('the persisted project cannot be changed or omitted on reopening',()=>{
 const a=approval();writer.reconcileProviderBaseline(a,actor(a));close();const before=readFileSync(file());
 expect(()=>open({...binding,projectId:'proj_another'})).toThrow();expect(readFileSync(file())).toEqual(before);
 expect(()=>new ManagedAiBudget(file(),root,tariff,policy,liability,()=>null,()=>now)).toThrow();expect(readFileSync(file())).toEqual(before);
});

test('the baseline counts conservatively against the application day without fabricating AI attempts',()=>{
 close();policy={...policy,dailyLimitMicros:200000};writer=open(binding,join(root,'daily-budget.sqlite'));const a=approval();writer.reconcileProviderBaseline(a,actor(a));start();
 expect(()=>reserve('today-is-full')).toThrow();expect(writer.snapshot().usage.generationAttempts).toBe(0);now+=86400000;observation=costs(0.2);sync();writer.finish(reserve('next-day'),'success');
 expect(writer.snapshot().costs.estimatedMicros).toBe(201000);
});

test('an external baseline survives account erasure and is never a personal usage record',()=>{
 observation=costs(0);start();writer.finish(reserve('paid-story'),'success');hold();observation=costs(0.2);const a=approval();writer.reconcileProviderBaseline(a,actor(a));
 const inventory=writer.deletionInventory('synthetic-owner');writer.eraseAccount('synthetic-owner',inventory.digest,'baseline-erasure-operation');
 expect(writer.snapshot().costs.estimatedMicros).toBe(200000);expect(rows("SELECT amount,attempt_count FROM settled_totals WHERE funding='external'")).toEqual([{amount:199000,attempt_count:0}]);
 expect(JSON.stringify(rows("SELECT * FROM settled_totals WHERE funding='external'"))).not.toContain('synthetic-owner');
});

test('new UTC month cannot replay an old floor and retains the old anonymous cost evidence',()=>{
 const a=approval();writer.reconcileProviderBaseline(a,actor(a));now=Date.UTC(2026,11,1,2);observation=costs(0);
 expect(writer.snapshot().costs.estimatedMicros).toBe(0);expect(()=>writer.reconcileProviderBaseline(a,actor(a))).toThrow();
 expect(rows("SELECT utc_month,amount FROM settled_totals WHERE funding='external'")).toEqual([{utc_month:'2026-11',amount:200000}]);
});
