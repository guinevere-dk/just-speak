import {mkdtempSync,readFileSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import type {ProviderCosts} from '../../src/config/adminMonitor';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {BudgetLiability,ManagedAiBudget,ManagedPolicy,ManagedTariff,ManagedBudgetMigrationRequiredError} from '../../src/server/accounts/managedAiBudget';

let root:string,now:number,writer:ManagedAiBudget,all:ManagedAiBudget[],seq:number;
let policy:ManagedPolicy,tariff:ManagedTariff,balances:{free:number;real:number;test:number;unknown:number},ownTest:number;
let observation:'fresh'|'stale'|'missing',official:number,trialMaximum:number,coverageAgeMs:number;
const dbPath=()=>join(root,'budget.sqlite');
const id=()=>('autoscale-'+ ++seq).padEnd(20,'x');
const liability=(test=balances.test):BudgetLiability=>({asOfMs:now,accounts:2,freeAvailable:balances.free,freeReserved:0,
 paidAvailable:balances.real+test+balances.unknown,paidReserved:0,paidRealAvailable:balances.real,paidRealReserved:0,paidTestAvailable:test,paidTestReserved:0,paidUnknownAvailable:balances.unknown,paidUnknownReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now)});
const costs=():ProviderCosts|null=>observation==='missing'?null:{status:observation==='fresh'?'available':'stale',currency:'usd',total:official,
 periodStartMs:Date.parse(new Date(now).toISOString().slice(0,7)+'-01T00:00:00.000Z'),periodEndMs:now-coverageAgeMs,syncedAtMs:now,days:[]};
const open=()=>{const w=new ManagedAiBudget(dbPath(),root,tariff,policy,()=>liability(),()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),()=>now,
 (_a,j)=>j.startsWith('free')?{pool:'free',reserved:true}:{pool:'paid',reserved:true,origin:j.startsWith('test')?'test':'real'},
 {trialMonthlyBudgetKrw:trialMaximum},account=>liability(account==='owner'?ownTest:0),costs);all.push(w);return w;};
const sync=()=>{const p=writer.plan();writer.beginProviderSync(p);writer.applyProjectReceipt(p,p.thresholdMicros,()=>{});return p;};
const start=()=>{sync();writer.setRunning(id(),writer.snapshot().policy.revision,true,()=>{});};
const trial=(budgetKrw=trialMaximum,durationMinutes=60)=>{const change={changeId:id(),expectedRevision:writer.snapshot().policy.revision,action:'start' as const,budgetKrw,durationMinutes};writer.setTrial(change,'owner',()=>{});return change;};
const reserve=(job:string,amount=100,accountId='owner')=>{const pool=job.startsWith('free')?'free':'paid',origin=pool==='paid'?job.startsWith('test')?'test' as const:'real' as const:undefined;
 const ref=writer.reference(accountId,job,'answer_generation');writer.reserve(ref,'a'.repeat(64),amount,{accountId,jobId:job,pool,origin,operation:'answer_generation'});return ref;};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'budget-autoscale-'));now=Date.UTC(2026,10,15);all=[];seq=0;balances={free:3,real:2,test:0,unknown:0};ownTest=0;observation='fresh';official=0;trialMaximum=10;coverageAgeMs=0;
 policy={totalMonthlyBudgetKrw:1000,freeMonthlyBudgetKrw:500,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:4};
 tariff={validFromMs:now-40*86400000,validUntilMs:now+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};writer=open();});
afterEach(()=>{all.reverse().forEach(w=>w.close());rmSync(root,{recursive:true,force:true});});

test('future obligations above the global ceiling report a shortfall but still admit bounded real paid work',()=>{
 balances={free:1000,real:1000,test:1000,unknown:1000};ownTest=1000;trial();start();
 const before=writer.snapshot();expect(before.automation!.shortfallMicros).toBeGreaterThan(0);expect(before.limits.effectiveLimitMicros).toBe(1000000);
 expect(()=>reserve('free-must-wait')).toThrow();expect(()=>reserve('test-must-wait')).toThrow();
 writer.finish(reserve('paid-can-progress',100),'success');
 expect(writer.snapshot().costs.estimatedMicros).toBe(100);expect(writer.snapshot().usage.paidReal!.remaining).toBe(1000);
});

test('cent quantization never crosses a non-integral KRW global ceiling',()=>{
 const smaller=join(root,'small.sqlite');const w=new ManagedAiBudget(smaller,root,{...tariff,fxKrwPerUsdMicros:1300000000},{...policy,totalMonthlyBudgetKrw:14,freeMonthlyBudgetKrw:14},()=>liability(),()=>null,()=>now,undefined,{trialMonthlyBudgetKrw:0},undefined,costs);all.push(w);
 expect(w.plan().thresholdMicros).toBe(10000);expect(w.plan().thresholdMicros).toBeLessThanOrEqual(Math.floor(14e12/1300000000));
});

test('missing total ceiling is rejected rather than inferred from free or trial budget',()=>{
 const {totalMonthlyBudgetKrw,...oldPolicy}=policy;expect(()=>new ManagedAiBudget(join(root,'old.sqlite'),root,tariff,oldPolicy as ManagedPolicy,()=>liability(),()=>null,()=>now)).toThrow();
});

test.each(['stale','missing'] as const)('%s official costs cannot lower a previously applied cap',status=>{
 start();const applied=writer.plan().thresholdMicros;balances={free:0,real:0,test:0,unknown:0};observation=status;
 expect(writer.plan().thresholdMicros).toBe(applied);expect(writer.plan().reduction).toBe(false);
 observation='fresh';expect(writer.plan().thresholdMicros).toBe(10000);expect(writer.plan().reduction).toBe(true);
});

test('a fresh retrieval with day-old cost coverage cannot authorize startup, resume or cap reduction',()=>{
 coverageAgeMs=86400000;expect(costs()!.syncedAtMs).toBe(now);expect(()=>writer.plan()).toThrow();
 coverageAgeMs=0;start();const applied=writer.plan().thresholdMicros;
 balances={free:0,real:0,test:0,unknown:0};coverageAgeMs=86400000;
 expect(writer.plan()).toMatchObject({thresholdMicros:applied,reduction:false});
 writer.setRunning(id(),writer.snapshot().policy.revision,false,()=>{});
 expect(()=>writer.setRunning(id(),writer.snapshot().policy.revision,true,()=>{})).toThrow();
 expect(writer.snapshot().control.state).toBe('stopped');
 coverageAgeMs=900000;expect(writer.plan()).toMatchObject({thresholdMicros:10000,reduction:true});
 coverageAgeMs=900001;expect(writer.plan()).toMatchObject({thresholdMicros:applied,reduction:false});
});

test('lowering the global maximum below the applied cap needs fresh official costs and stays held without them',()=>{
 start();observation='stale';writer.setPolicy(id(),writer.snapshot().policy.revision,20,2500,()=>{},20);
 expect(()=>writer.plan()).toThrow();expect(writer.snapshot().control.state).toBe('held');
 observation='fresh';expect(writer.plan().thresholdMicros).toBe(20000);
});

test('missing or higher unreconciled official cost cannot authorize startup or reconciliation',()=>{
 observation='missing';expect(()=>writer.plan()).toThrow();observation='fresh';official=0.01;expect(()=>writer.plan()).toThrow();
 expect(writer.snapshot().control.state).toBe('held');expect(writer.snapshot().costs.estimatedMicros).toBe(0);
});

test('beginning a provider write durably pauses new admissions; only its exact receipt reopens the lease',()=>{
 start();const p=writer.plan();expect(()=>writer.applyProjectReceipt(p,p.thresholdMicros,()=>{})).toThrow();
 writer.beginProviderSync(p);expect(writer.snapshot().automation!.syncState).toBe('syncing');expect(()=>reserve('in-flight-write')).toThrow();
 writer.applyProjectReceipt(p,p.thresholdMicros,()=>{});writer.finish(reserve('after-receipt'),'success');
 expect(writer.snapshot().automation!.syncState).toBe('idle');
});

test('a purchase change during a provider write invalidates its receipt even when the rounded cap is unchanged',()=>{
 balances.real=100;start();const p=writer.plan();writer.beginProviderSync(p);balances.real++;
 expect(writer.plan().thresholdMicros).toBe(p.thresholdMicros);expect(()=>writer.applyProjectReceipt(p,p.thresholdMicros,()=>{})).toThrow();
 writer.failProviderSync(p);expect(writer.snapshot()).toMatchObject({automation:{syncState:'uncertain'},control:{state:'held'}});
 writer=open();expect(writer.snapshot().automation!.syncState).toBe('uncertain');expect(()=>sync()).toThrow();
});

test('restart during a remote write retains uncertain state and never resumes automatically',()=>{
 start();const p=writer.plan();writer.beginProviderSync(p);writer=open();
 expect(writer.snapshot()).toMatchObject({automation:{syncState:'uncertain'},control:{state:'held'}});
 expect(()=>start()).toThrow();expect(()=>reserve('restart')).toThrow();
});

test('manual stop wins over an older receipt and failure completion',()=>{
 start();const p=writer.plan();writer.beginProviderSync(p);writer.setRunning(id(),writer.snapshot().policy.revision,false,()=>{});
 expect(()=>writer.applyProjectReceipt(p,p.thresholdMicros,()=>{})).toThrow();writer.failProviderSync(p);
 expect(writer.snapshot()).toMatchObject({control:{state:'stopped',reason:'manual_stop'},automation:{syncState:'uncertain'}});
 expect(writer.pendingAlerts().some(a=>a.code==='provider_sync_failed')).toBe(false);
});

test('duplicate commands are inspectable without reviving an old resume or resetting a trial',()=>{
 start();const change=trial();const payload=['start',change.budgetKrw,change.durationMinutes,'owner'];
 expect(writer.changeApplied(change.changeId,payload)).toBe(true);expect(()=>writer.changeApplied(change.changeId,['stop',null,null,'owner'])).toThrow();
 const expires=writer.snapshot().automation!.trial.expiresAtMs;now+=1000;writer.setTrial(change,'owner',()=>{throw Error('must not run')});
 expect(writer.snapshot().automation!.trial.expiresAtMs).toBe(expires);expect(writer.changeApplied(id(),payload)).toBe(false);
});

test('trial contribution uses only verified purchases of the active owner and excludes other accounts and unknown origins',()=>{
 balances={free:0,real:0,test:1000,unknown:1000};ownTest=0;trial();start();
 expect(writer.snapshot().automation!.trial.projectedMicros).toBe(0);expect(writer.plan().thresholdMicros).toBe(10000);
 ownTest=1;expect(writer.snapshot().automation!.trial.projectedMicros).toBe(10000);expect(writer.snapshot().costs.paidLiabilityMicros).toBe(0);
});

test('trial expiry rejects test spending, lowers only future contribution and preserves spent money',()=>{
 balances={free:0,real:0,test:100,unknown:0};ownTest=100;trial(10,1);start();writer.finish(reserve('test-once',100),'success');
 const live=writer.snapshot();expect(live.automation!.trial.projectedMicros).toBeLessThanOrEqual(live.automation!.trial.remainingMicros!);
 now+=60000;sync();expect(writer.snapshot()).toMatchObject({automation:{trial:{state:'expired',projectedMicros:0}},costs:{estimatedMicros:100}});
 expect(()=>reserve('test-expired',1)).toThrow();expect(writer.plan().thresholdMicros).toBeGreaterThanOrEqual(100);
});

test('UTC month boundary ends the session even if its requested duration crosses the boundary',()=>{
 now=Date.UTC(2026,10,30,23,59,30);balances={free:0,real:0,test:1,unknown:0};ownTest=1;trial();
 const boundary=Date.UTC(2026,11,1);expect(writer.snapshot().automation!.trial.expiresAtMs).toBe(boundary);
 now=boundary;expect(writer.snapshot().automation!.trial.state).toBe('expired');expect(writer.snapshot().automation!.trial.projectedMicros).toBe(0);
});

test('stopping and restarting trial cannot erase current month spend or allow another account to spend',()=>{
 balances={free:0,real:0,test:1,unknown:0};ownTest=1;trial();start();expect(()=>reserve('test-other',1,'another')).toThrow();
 writer.finish(reserve('test-drain',8000),'success');writer.setTrial({changeId:id(),expectedRevision:writer.snapshot().policy.revision,action:'stop'},'owner',()=>{});
 now++;trial();sync();expect(writer.snapshot().automation!.trial.remainingMicros).toBe(0);expect(()=>reserve('test-again',1)).toThrow();
 expect(writer.snapshot().costs.estimatedMicros).toBe(8000);
});

test('lowering maximum beneath booked and in-flight costs is atomic and never releases money',()=>{
 start();writer.finish(reserve('booked',15000),'success');reserve('pending',15000);const prior=writer.snapshot().policy;
 expect(()=>writer.setPolicy(id(),prior.revision,10,2500,()=>{},10)).toThrow();expect(writer.snapshot().policy).toEqual(prior);
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:30000,reservedMicros:15000});
});

test.each(['pending','unknown'] as const)('%s previous-month costs remain a cap floor and cannot silently resume',state=>{
 now=Date.UTC(2026,10,30,23,59);start();const ref=reserve('carry',20000);if(state==='unknown')writer.finish(ref,'unknown');
 now=Date.UTC(2026,11,1);balances={free:0,real:0,test:0,unknown:0};expect(writer.plan().thresholdMicros).toBe(20000);
 sync();expect(()=>writer.setRunning(id(),writer.snapshot().policy.revision,true,()=>{})).toThrow();
});

test('schema v1 is preserved byte-for-byte and requires an explicit migration',()=>{
 const legacyPath=join(root,'legacy.sqlite'),db=new Database(legacyPath);db.exec('CREATE TABLE preserved(id INTEGER PRIMARY KEY,value TEXT); INSERT INTO preserved VALUES(1,\'old-money-evidence\'); PRAGMA application_id=1447252790; PRAGMA user_version=1;');db.close();
 const before=readFileSync(legacyPath);expect(()=>new ManagedAiBudget(legacyPath,root,tariff,policy,()=>liability(),()=>null,()=>now)).toThrow(ManagedBudgetMigrationRequiredError);
 expect(readFileSync(legacyPath)).toEqual(before);const proof=new Database(legacyPath,{readonly:true});try{expect(proof.prepare('SELECT value FROM preserved').get()).toEqual({value:'old-money-evidence'});}finally{proof.close();}
});

test('abortReadOnlySync clears syncing only for matching no-op plans, and clearUncertainSyncForOwner requires held + settled',()=>{
 balances={free:1,real:0,test:0,unknown:0};
 start();
 const noop=writer.plan();
 writer.beginProviderSync(noop);
 writer.abortReadOnlySync(noop);
 expect(writer.snapshot().automation!.syncState).toBe('idle');

 // Cannot abort a plan that intended a write (thresholdMicros !== appliedThresholdMicros)
 balances.real=10;
 const writePlan=writer.plan();
 expect(writePlan.thresholdMicros).not.toBe(writePlan.appliedThresholdMicros);
 writer.beginProviderSync(writePlan);
 expect(()=>writer.abortReadOnlySync(writePlan)).toThrow();
 writer.failProviderSync(writePlan);
 expect(writer.snapshot()).toMatchObject({control:{state:'held'},automation:{syncState:'uncertain'}});

 // Rejects wrong revision or unsettled attempts
 const rev=writer.snapshot().policy.revision;
 expect(()=>writer.clearUncertainSyncForOwner(rev+1,()=>{})).toThrow();
 writer.clearUncertainSyncForOwner(rev,()=>{});
 expect(writer.snapshot().automation!.syncState).toBe('idle');
 sync();start();
 expect(writer.snapshot().control.state).toBe('running');

 // Rejects clearing uncertain when an unsettled attempt exists
 const pendingRef=reserve('paid-unsettled',10000);
 balances.real++;
 const p2=writer.plan();
 writer.beginProviderSync(p2);
 writer.failProviderSync(p2);
 expect(()=>writer.clearUncertainSyncForOwner(writer.snapshot().policy.revision,()=>{})).toThrow();
 writer.finish(pendingRef,'success');
 writer.clearUncertainSyncForOwner(writer.snapshot().policy.revision,()=>{});
 expect(writer.snapshot().automation!.syncState).toBe('idle');
});
