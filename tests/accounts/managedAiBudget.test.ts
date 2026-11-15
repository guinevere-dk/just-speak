import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {BudgetLiability,CostReservationLookup,ManagedAiBudget,ManagedPolicy,ManagedTariff,ManagedFunding,krwToMicros} from '../../src/server/accounts/managedAiBudget';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';

let root:string,now:number,tariff:ManagedTariff,policy:ManagedPolicy,balances:Partial<BudgetLiability>,writers:ManagedAiBudget[],writer:ManagedAiBudget,change:number,reservationLookup:CostReservationLookup|undefined;
let funding:ManagedFunding;
const fingerprint='a'.repeat(64);
const path=()=>join(root,'budget.sqlite');
const open=()=>{const w=new ManagedAiBudget(path(),root,tariff,policy,()=>({asOfMs:now,accounts:2,freeAvailable:3,freeReserved:0,paidAvailable:5,paidReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now),...balances}),()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),()=>now,reservationLookup,funding);writers.push(w);return w;};
const changeId=()=>('change-'+ ++change).padEnd(20,'x');
const sync=(w=writer)=>{const plan=w.plan();w.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});return plan;};
const start=(w=writer)=>{sync(w);w.setRunning(changeId(),w.snapshot().policy.revision,true,()=>{});};
const reserve=(job:string,amount=100,pool:'free'|'paid'='paid',account='owner')=>{sync();const ref=writer.reference(account,job,'answer_generation');writer.reserve(ref,fingerprint,amount,{accountId:account,jobId:job,pool,operation:'answer_generation',...(pool==='paid'?{origin:reservationLookup?.(account,job)?.origin}:{})});return ref;};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'managed-budget-'));now=Date.UTC(2026,0,15);change=0;balances={};writers=[];reservationLookup=undefined;funding={trialMonthlyBudgetKrw:0};
 tariff={validFromMs:now-40*86400000,validUntilMs:now+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};
 policy={freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2};writer=open();});
afterEach(()=>{writers.reverse().forEach(w=>w.close());rmSync(root,{recursive:true,force:true});});
test('workflow reservation includes maximum accepted audio and the cache-write input premium',()=>{
 expect(writer.workflowMaximum()).toBe(185000+40960+1200);
});

test('startup and restart require fresh project readback and explicit resume, preserving money',()=>{
 expect(writer.snapshot().control.state).toBe('held');start();const ref=reserve('one');writer.finish(ref,'success');
 const next=open();expect(()=>writer.snapshot()).toThrow();expect(next.snapshot()).toMatchObject({control:{state:'held'},costs:{estimatedMicros:100}});
 expect(()=>next.setRunning(changeId(),next.snapshot().policy.revision,true,()=>{})).toThrow();start(next);
 expect(next.snapshot().control.state).toBe('running');
});

test('reservations survive failure and unknown work cannot be resumed or refunded',()=>{
 start();const ref=reserve('unknown');writer.finish(ref,'unknown');
 expect(writer.snapshot()).toMatchObject({costs:{estimatedMicros:100},control:{state:'held'}});
 sync();expect(()=>writer.setRunning(changeId(),writer.snapshot().policy.revision,true,()=>{})).toThrow();
 expect(()=>reserve('blocked')).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(100);
});

test('revision, audit failure and duplicate reservation cannot change budget or charge twice',()=>{
 start();const revision=writer.snapshot().policy.revision;
 expect(()=>writer.setPolicy(changeId(),revision-1,1,0,()=>{})).toThrow();
 const ref=reserve('same');expect(()=>writer.reserve(ref,fingerprint,100,{accountId:'owner',jobId:'same',pool:'paid',operation:'answer_generation'})).toThrow();
 expect(writer.snapshot().costs.estimatedMicros).toBe(100);writer.finish(ref,'success');
 const db=new Database(path());db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'fixture'); END");
 expect(()=>writer.setPolicy(changeId(),writer.snapshot().policy.revision,1,0,()=>{})).toThrow();
 expect((db.prepare('SELECT policy FROM control').get() as {policy:string}).policy).toContain('200000');db.close();
});

test('free budget includes the buffer and paid work does not draw from exhausted free allowance',()=>{
 start();writer.setPolicy(changeId(),writer.snapshot().policy.revision,1,2500,()=>{});start();
 const ref=reserve('free-exhaust',800,'free');writer.finish(ref,'success');
 expect(()=>reserve('free-over',1,'free')).toThrow();
 const paid=reserve('paid-allowed',100,'paid');writer.finish(paid,'success');
 expect(writer.snapshot().limits.freeBudgetMicros).toBe(1000);
 expect(writer.snapshot().costs.estimatedMicros).toBe(900);
});

test('daily and concurrency limits refuse new attempts without releasing existing liability',()=>{
 policy={...policy,dailyLimitMicros:150,maxConcurrent:1};
 // A separate new database is needed because persisted policy wins on reopen.
 const otherRoot=mkdtempSync(join(tmpdir(),'managed-budget-limit-'));
 const other=new ManagedAiBudget(join(otherRoot,'budget.sqlite'),otherRoot,tariff,policy,()=>({asOfMs:now,accounts:1,freeAvailable:0,freeReserved:0,paidAvailable:5,paidReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now)}),()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+1000}),()=>now);
 try{start(other);const context={accountId:'owner',jobId:'a',pool:'paid' as const,operation:'answer_generation' as const},ref=other.reference('owner','a','answer_generation');other.reserve(ref,fingerprint,100,context);
  expect(()=>other.reserve(other.reference('owner','b','answer_generation'),fingerprint,1,{...context,jobId:'b'})).toThrow();other.finish(ref,'success');sync(other);
  expect(()=>other.reserve(other.reference('owner','b','answer_generation'),fingerprint,51,{...context,jobId:'b'})).toThrow();expect(other.snapshot().costs.estimatedMicros).toBe(100);
 }finally{other.close();rmSync(otherRoot,{recursive:true,force:true});}
});

test('KST rollover resets only the service window while UTC spend survives for nine hours',()=>{
 now=Date.UTC(2026,0,31,15)-1;start();writer.finish(reserve('old-free',100,'free'),'success');
 expect(writer.snapshot().usage.free.used).toBe(1);
 now++;sync();expect(writer.snapshot()).toMatchObject({periodStartMs:Date.UTC(2026,0,31,15),usage:{free:{used:0}},costs:{estimatedMicros:100}});
 writer.finish(reserve('new-free',100,'free'),'success');
 now=Date.UTC(2026,1,1);sync();
 expect(writer.snapshot()).toMatchObject({periodStartMs:Date.UTC(2026,0,31,15),usage:{free:{used:1}},costs:{estimatedMicros:0}});
});

test('same UTC month project high-water cannot shrink when paid liability disappears',()=>{
 start();const original=sync().thresholdMicros;balances={paidAvailable:0,freeAvailable:0};expect(sync().thresholdMicros).toBe(original);
 now=Date.UTC(2026,1,1);expect(sync().thresholdMicros).toBeLessThan(original);
});

test('an explicit reduction keeps booked and pending charges in the current month cap',()=>{
 balances={paidAvailable:0};
 start();
 writer.finish(reserve('already-charged',140000,'free'),'success');
 reserve('still-pending',120000,'free');
 const previous=writer.plan().thresholdMicros;

 writer.setPolicy(changeId(),writer.snapshot().policy.revision,0,2500,()=>{});
 const reduced=sync();
 expect(reduced.thresholdMicros).toBe(260000);
 expect(reduced.thresholdMicros).toBeLessThan(previous);
 expect(writer.snapshot()).toMatchObject({
  control:{state:'held'},
  costs:{estimatedMicros:260000,reservedMicros:120000},
 });
});

test('clock rollback poisons the writer even after wall clock catches up',()=>{
 start();const current=now;now--;expect(()=>writer.plan()).toThrow();now=current;expect(()=>writer.plan()).toThrow();
});

test('unknown table, trigger or same-count foreign SQL is rejected without mutating it',()=>{
 const db=new Database(path());db.exec('CREATE TRIGGER unexpected AFTER INSERT ON alerts BEGIN SELECT 1; END');db.close();expect(()=>open()).toThrow();
 const check=new Database(path());expect(check.prepare("SELECT name FROM sqlite_master WHERE name='unexpected'").get()).toBeTruthy();check.exec('DROP TRIGGER unexpected; ALTER TABLE audit ADD COLUMN foreign_value TEXT');check.close();expect(()=>open()).toThrow();
});

test('invalid/stale liability timestamps and overflowing aggregate arithmetic fail closed',()=>{
 for(const delta of [{asOfMs:NaN},{asOfMs:now-5001},{nextRenewalAtMs:NaN},{paidAvailable:Number.MAX_SAFE_INTEGER,paidReserved:Number.MAX_SAFE_INTEGER}]){balances=delta;expect(()=>writer.plan()).toThrow();}
 expect(()=>krwToMicros(Number.MAX_SAFE_INTEGER,1)).toThrow();
});

test('distinct account/job pairs cannot collide through colon concatenation',()=>{
 start();writer.finish(reserve('a:b',100,'paid','c'),'success');writer.finish(reserve('a',100,'paid','b:c'),'success');
 expect(writer.snapshot().usage.paid.used).toBe(2);
});

test('provider-shaped unbranded quote objects are rejected',()=>{
 expect(()=>writer.quote('answer_generation',{evidence:'VERIFIED_INPUT_TOKENS',complete:true,model:'gpt-5.6-terra',inputTokens:1,outputTokens:1200,audioSeconds:0} as any)).toThrow();
 expect(()=>writer.quote('transcription',{evidence:'VERIFIED_DECODED',complete:true,model:'gpt-transcribe',inputTokens:0,outputTokens:0,audioSeconds:1} as any)).toThrow();
});

const stage=(operation:'transcription'|'answer_generation',amount:number,pool:'free'|'paid'='paid')=>{
 sync();const ref=writer.reference('owner','workflow',operation);writer.reserve(ref,fingerprint,amount,{accountId:'owner',jobId:'workflow',pool,operation,...(pool==='paid'?{origin:reservationLookup?.('owner','workflow')?.origin}:{})});return ref;
};
test.each(['pending','success','unknown'] as const)('a matching live reservation deducts its %s stage only from future liability',state=>{
 balances={freeAvailable:0,paidAvailable:0,paidReserved:1};reservationLookup=(a,j)=>a==='owner'&&j==='workflow'?{pool:'paid',reserved:true}:null;
 writer=open();start();const unit=writer.workflowMaximum(),ref=stage('transcription',10000);
 if(state!=='pending')writer.finish(ref,state);
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:10000,paidLiabilityMicros:unit-10000});
 if(state==='unknown')expect(writer.snapshot().control.state).toBe('held');
});

test.each(['released','consumed','revoked','pool-changed'] as const)('%s customer reservation cannot discount a different or no-longer-held obligation',state=>{
 let current:ReturnType<CostReservationLookup>={pool:'paid',reserved:true};
 balances={freeAvailable:0,paidAvailable:0,paidReserved:1};reservationLookup=()=>current;writer=open();start();
 const ref=stage('transcription',10000);writer.finish(ref,'success');const unit=writer.workflowMaximum();
 current=state==='revoked'?null:state==='pool-changed'?{pool:'free',reserved:true}:{pool:'paid',reserved:false};
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:10000,paidLiabilityMicros:unit});
 balances={freeAvailable:0,paidAvailable:state==='released'?1:0,paidReserved:0,refundDebt:state==='revoked'?1:0};
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:10000,paidLiabilityMicros:state==='released'?unit:0});
});

test('covered stages are capped per workflow and cannot discount available customer credits',()=>{
 balances={freeAvailable:0,paidAvailable:1,paidReserved:1};reservationLookup=()=>({pool:'paid',reserved:true});writer=open();start();
 const unit=writer.workflowMaximum();writer.finish(stage('transcription',unit),'success');writer.finish(stage('answer_generation',unit),'success');
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:2*unit,paidLiabilityMicros:unit});
 balances={freeAvailable:0,paidAvailable:1,paidReserved:0};expect(writer.snapshot().costs.paidLiabilityMicros).toBe(unit);
});

test('an expired free-window hold retains only unfinished cost across the provider month boundary',()=>{
 balances={freeAvailable:0,freeReserved:1,paidAvailable:0};reservationLookup=()=>({pool:'free',reserved:true});writer=open();start();
 writer.finish(stage('transcription',10000,'free'),'success');const unit=writer.workflowMaximum();now=Date.UTC(2026,1,1);
 expect(writer.plan().thresholdMicros).toBe(Math.ceil((unit-10000)*1.25/10000)*10000);
 const db=new Database(path(),{readonly:true});try{expect((db.prepare('SELECT SUM(amount) n FROM attempts').get() as {n:number}).n).toBe(10000);}finally{db.close();}
});

test('a failed stage with a released customer hold keeps its charge and restores full remaining work liability',()=>{
 let held=true;balances={freeAvailable:0,paidAvailable:0,paidReserved:1};reservationLookup=()=>({pool:'paid',reserved:held});writer=open();start();
 writer.finish(stage('transcription',10000),'unknown');held=false;balances={freeAvailable:0,paidAvailable:1,paidReserved:0};
 expect(writer.snapshot()).toMatchObject({control:{state:'held'},costs:{estimatedMicros:10000,paidLiabilityMicros:writer.workflowMaximum()}});
});

test('rolling hour admits at most twenty first-ever free accounts; prior free users and paid requests are exempt',()=>{
 start();const began=now;
 for(let i=0;i<20;i++)writer.finish(reserve('first',1,'free','new-'+i),'success');
 const db=new Database(path(),{readonly:true});try{expect((db.prepare('SELECT COUNT(*) n FROM attempts').get() as {n:number}).n).toBe(20);}finally{db.close();}
 expect(()=>reserve('first',1,'free','new-20')).toThrow();
 writer.finish(reserve('second',1,'free','new-0'),'success');writer.finish(reserve('paid',1,'paid','paid-owner'),'success');
 const replacement=open();writer=replacement;start();expect(()=>reserve('first',1,'free','new-20')).toThrow();
 now=began+3600000;writer.finish(reserve('first',1,'free','new-20'),'success');
 expect(writer.snapshot().usage.free.used).toBe(22);
});

test('bounded primitive context is captured once and malformed IDs never enter attempts',()=>{
 start();for(const id of ['', 'x'.repeat(161),'has space','line\nfeed'])expect(()=>writer.reference(id,'job','answer_generation')).toThrow();
 const ref=writer.reference('owner','bounded','answer_generation');
 expect(()=>writer.reserve(ref,fingerprint,1,{accountId:'owner',jobId:'x'.repeat(161),pool:'paid',operation:'answer_generation'})).toThrow();
 let reads=0;writer.reserve(ref,fingerprint,1,{get accountId(){reads++;return reads===1?'owner':'changed';},jobId:'bounded',pool:'paid',operation:'answer_generation'});
 expect(reads).toBe(1);expect(writer.snapshot().costs.estimatedMicros).toBe(1);
});

test('matched-coverage arithmetic remains checked at unsafe aggregate boundaries',()=>{
 reservationLookup=()=>({pool:'paid',reserved:true});writer=open();start();writer.finish(stage('transcription',1),'success');
 balances={paidAvailable:Number.MAX_SAFE_INTEGER,paidReserved:Number.MAX_SAFE_INTEGER};expect(()=>writer.plan()).toThrow();
});

function funded(real=0,test=0,unknown=0):Partial<BudgetLiability>{return {paidAvailable:real+test+unknown,paidReserved:0,
 paidRealAvailable:real,paidRealReserved:0,paidTestAvailable:test,paidTestReserved:0,paidUnknownAvailable:unknown,paidUnknownReserved:0};}

test('test and unclassified purchases never expand the real-paid liability or the project target',()=>{
 balances={freeAvailable:0,...funded()};funding={trialMonthlyBudgetKrw:10};writer=open();start();
 const initial=writer.plan().thresholdMicros;
 balances={freeAvailable:0,...funded(0,1000,1000)};
 expect(writer.plan().thresholdMicros).toBe(initial);
 expect(writer.snapshot()).toMatchObject({costs:{paidLiabilityMicros:0},usage:{paid:{remaining:2000}}});
 balances={freeAvailable:0,...funded(1,1000,1000)};
 expect(writer.plan().thresholdMicros).toBeGreaterThan(initial);
 expect(writer.snapshot().costs.paidLiabilityMicros).toBe(writer.workflowMaximum());
});

test('test purchase projection rises and falls independently of real liability and the live cap',()=>{
 balances={freeAvailable:0,...funded(2,0,7)};writer=open();start();
 const target=writer.plan().thresholdMicros,realLiability=2*writer.workflowMaximum();
 expect(writer.snapshot().costs.testPurchaseProjectedMicros).toBe(0);
 for(const remaining of [30,29,0]){
  balances={freeAvailable:0,...funded(2,remaining,700)};
  expect(writer.snapshot().costs).toMatchObject({paidLiabilityMicros:realLiability,testPurchaseProjectedMicros:Math.ceil(remaining*writer.workflowMaximum()*1.25)});
  expect(writer.plan().thresholdMicros).toBe(target);
 }
});

test('test projection deducts an already charged stage only while the matching test hold remains',()=>{
 funding={trialMonthlyBudgetKrw:100};balances={freeAvailable:0,...funded(0,1),paidReserved:1,paidTestReserved:1};
 let held=true;reservationLookup=()=>({pool:'paid',reserved:held,origin:'test'});writer=open();start();
 const unit=writer.workflowMaximum();writer.finish(stage('transcription',10000),'success');
 expect(writer.snapshot().costs).toMatchObject({estimatedMicros:10000,paidLiabilityMicros:0,testPurchaseProjectedMicros:Math.ceil((2*unit-10000)*1.25)});
 held=false;balances={freeAvailable:0,...funded(0,2)};
 expect(writer.snapshot().costs.testPurchaseProjectedMicros).toBe(Math.ceil(2*unit*1.25));
});

test('unclassified legacy, expired tariff and unrepresentable test projections stay unknown',()=>{
 expect(writer.snapshot().costs.testPurchaseProjectedMicros).toBeNull();
 balances={freeAvailable:0,...funded(0,Number.MAX_SAFE_INTEGER)};writer=open();
 expect(writer.plan().thresholdMicros).toBe(10000);
 expect(writer.snapshot().costs.testPurchaseProjectedMicros).toBeNull();
 balances={...funded(0,1)};now=tariff.validUntilMs;
 expect(writer.snapshot().costs.testPurchaseProjectedMicros).toBeNull();
});

test('trial use spends its fixed slice while free grants keep their own slice inside the buffered company ceiling',()=>{
 funding={trialMonthlyBudgetKrw:4};balances={freeAvailable:100,...funded(0,1)};
 reservationLookup=(_account,job)=>job.startsWith('free')?{pool:'free',reserved:true}:{pool:'paid',reserved:true,origin:'test'};writer=open();start();
 writer.setPolicy(changeId(),writer.snapshot().policy.revision,10,2500,()=>{});start();
 writer.finish(reserve('trial-full',3200),'success');
 expect(()=>reserve('trial-over',1)).toThrow();
 writer.finish(reserve('free-full',4800,'free'),'success');
 expect(()=>reserve('free-over',1,'free')).toThrow();
 expect(writer.snapshot()).toMatchObject({costs:{estimatedMicros:8000,paidLiabilityMicros:0},limits:{freeBudgetMicros:10000},usage:{free:{used:1},paid:{used:1}}});
 const db=new Database(path(),{readonly:true});try{
  expect(db.prepare('SELECT pool,funding,amount FROM attempts ORDER BY amount').all()).toEqual([
   {pool:'paid',funding:'test',amount:3200},{pool:'free',funding:'free',amount:4800}]);
 }finally{db.close();}
});

test.each(['unknown','missing','no lookup'] as const)('strict paid origin %s blocks only that attempt and free users can continue',mode=>{
 balances={freeAvailable:3,...funded(0,0,1)};
 reservationLookup=mode==='no lookup'?undefined:(_account,job)=>job==='free-continues'?{pool:'free',reserved:true}:mode==='missing'?{pool:'paid',reserved:true}:{pool:'paid',reserved:true,origin:'unknown'};
 writer=open();start();expect(()=>reserve('unclassified')).toThrow();
 expect(writer.snapshot()).toMatchObject({control:{state:'running'},costs:{estimatedMicros:0,paidLiabilityMicros:0}});
 writer.finish(reserve('free-continues',100,'free'),'success');
 expect(writer.snapshot().costs.estimatedMicros).toBe(100);
 expect(writer.pendingAlerts().some(a=>a.code==='reconciliation_required')).toBe(true);
});

test('a zero default trial allocation refuses a known test purchase without spending real funding',()=>{
 balances={...funded(10,1)};reservationLookup=()=>({pool:'paid',reserved:true,origin:'test'});writer=open();start();
 expect(()=>reserve('no-trial-allocation')).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(0);
});

test('caller origin cannot override the trusted reservation lookup',()=>{
 balances={...funded(10,1)};reservationLookup=()=>({pool:'paid',reserved:true,origin:'test'});writer=open();start();
 const ref=writer.reference('owner','forged-real','answer_generation');
 expect(()=>writer.reserve(ref,fingerprint,100,{accountId:'owner',jobId:'forged-real',pool:'paid',operation:'answer_generation',origin:'real'} as any)).toThrow();
 expect(writer.snapshot().costs.estimatedMicros).toBe(0);
});

test('strict context must carry the trusted origin and cannot relabel paid funds as free',()=>{
 balances={...funded(1)};reservationLookup=()=>({pool:'paid',reserved:true,origin:'real'});writer=open();start();
 const ref=writer.reference('owner','missing-context-origin','answer_generation');
 expect(()=>writer.reserve(ref,fingerprint,100,{accountId:'owner',jobId:'missing-context-origin',pool:'paid',operation:'answer_generation'})).toThrow();
 expect(()=>reserve('pretend-free',100,'free')).toThrow();expect(writer.snapshot().costs.estimatedMicros).toBe(0);
});

test('trial consumption renews on KST month start and survives restart without being charged to free grants',()=>{
 funding={trialMonthlyBudgetKrw:1};balances={freeAvailable:0,...funded(0,1)};reservationLookup=()=>({pool:'paid',reserved:true,origin:'test'});
 now=Date.UTC(2026,0,31,15)-1;writer=open();start();writer.finish(reserve('old-trial',800),'success');
 writer=open();start();expect(()=>reserve('same-month',1)).toThrow();
 now++;writer.finish(reserve('new-trial',800),'success');
 expect(writer.snapshot()).toMatchObject({usage:{free:{used:0},paid:{used:1}},costs:{estimatedMicros:1600,paidLiabilityMicros:0}});
 now=Date.UTC(2026,1,1);sync();expect(()=>reserve('same-kst-window',1)).toThrow();
});

test('trial config cannot raise the company budget and lowering policy below its fixed slice is atomic',()=>{
 funding={trialMonthlyBudgetKrw:5};writer=open();start();const before=writer.snapshot().policy;
 expect(()=>writer.setPolicy(changeId(),before.revision,4,2500,()=>{})).toThrow();expect(writer.snapshot().policy).toEqual(before);
 funding={trialMonthlyBudgetKrw:200001};expect(()=>open()).toThrow();
});

test.each([{paidRealAvailable:1},{...funded(1,2),paidAvailable:5},{...funded(1),paidUnknownReserved:NaN}])('partial or inconsistent funding inventory is rejected: %p',delta=>{
 balances=delta;expect(()=>writer.plan()).toThrow();
});

test('only a matching real origin can discount real-paid reserved liability',()=>{
 funding={trialMonthlyBudgetKrw:100};balances={freeAvailable:0,...funded(),paidReserved:2,paidRealReserved:1,paidTestReserved:1};
 let origin:'real'|'test'='test';reservationLookup=()=>({pool:'paid',reserved:true,origin});writer=open();start();
 writer.finish(stage('transcription',10000),'success');
 expect(writer.snapshot().costs.paidLiabilityMicros).toBe(writer.workflowMaximum());
 origin='real';writer.finish(reserve('real-stage',10000),'success');
 expect(writer.snapshot().costs.paidLiabilityMicros).toBe(writer.workflowMaximum()-10000);
});
