import {mkdtempSync,rmSync} from 'fs';
import {join} from 'path';
import {tmpdir} from 'os';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import {ManagedBudgetController} from '../../src/server/admin/budgetConnections';
import {captureAdminBudgetSnapshot} from '../../src/config/adminMonitor';
import {syntheticProviderCosts} from '../helpers/providerCosts';

let root:string,now:number,expires:number,staleInfrastructure:boolean,budget:ManagedAiBudget,change:number;
const id=()=>('diagnostic-change-'+ ++change).padEnd(25,'x');
const sync=()=>{const plan=budget.plan();budget.beginProviderSync(plan);budget.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});};
const start=()=>{sync();budget.setRunning(id(),budget.snapshot().policy.revision,true,()=>{});};
const reserve=(job:string,amount:number,pool:'free'|'paid'='paid')=>{const ref=budget.reference('account',job,'answer_generation');budget.reserve(ref,'a'.repeat(64),amount,{accountId:'account',jobId:job,pool,operation:'answer_generation'});return ref;};
const finishAlerts=()=>budget.pendingAlerts().forEach(a=>budget.finishAlert(a.id,true));
beforeEach(()=>{
 root=mkdtempSync(join(tmpdir(),'budget-diagnostics-'));now=Date.UTC(2026,10,15);expires=now+3600000;staleInfrastructure=false;change=0;
 budget=new ManagedAiBudget(join(root,'budget.sqlite'),root,
  {validFromMs:now-1000,validUntilMs:expires,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {freeMonthlyBudgetKrw:1,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>({asOfMs:now,accounts:1,freeAvailable:3,freeReserved:0,paidAvailable:5,paidReserved:0,refundDebt:0,nextRenewalAtMs:null}),
  ()=>({monthlyEstimateMicros:10000,observedAtMs:now-1000,expiresAtMs:staleInfrastructure?now-1:now+60000}),()=>now,undefined,undefined,undefined,()=>syntheticProviderCosts(now));
});
afterEach(()=>{budget.close();rmSync(root,{recursive:true,force:true});});

test('tariff expiry remains observable, creates a new durable alert, and cannot authorize spend or resume',()=>{
 start();finishAlerts();now=expires;
 const view=captureAdminBudgetSnapshot(budget.snapshot(),now);
 expect(view).toMatchObject({control:{state:'held',reason:'reconciliation_required'},limits:{effectiveLimitMicros:null,projectStatus:'pending'},costs:{fxKrwPerUsdMicros:null,paidLiabilityMicros:null}});
 expect(budget.pendingAlerts()).toEqual([]); // snapshot itself writes no diagnostics
 expect(()=>budget.quote('answer_generation',undefined)).toThrow();
 expect(()=>budget.plan()).toThrow();expect(()=>reserve('expired',1)).toThrow();
 expect(()=>budget.setRunning(id(),view.policy.revision,true,()=>{})).toThrow();
 const alerts=budget.pendingAlerts();expect(alerts).toHaveLength(1);expect(alerts[0].code).toBe('reconciliation_required');
 budget.finishAlert(alerts[0].id,false);expect(budget.snapshot().alerts).toContainEqual({code:'reconciliation_required',delivery:'failed',occurredAtMs:now});
 expect(budget.snapshot().costs.estimatedMicros).toBe(0);
});

test('an already dispatched attempt can settle after tariff expiry without reopening spend',()=>{
 start();const ref=reserve('pending',100);now=expires;expect(()=>budget.plan()).toThrow();budget.finish(ref,'success');
 expect(budget.snapshot()).toMatchObject({control:{state:'held'},costs:{estimatedMicros:100,reservedMicros:0}});expect(()=>reserve('new',1)).toThrow();
});

test('infrastructure expiry refusal persists the precise alert outside the rejected reservation',()=>{
 start();finishAlerts();staleInfrastructure=true;expect(()=>reserve('stale-infrastructure',100)).toThrow();
 expect(budget.snapshot()).toMatchObject({control:{state:'held',reason:'infrastructure_stale'},costs:{estimatedMicros:0}});
 expect(budget.pendingAlerts().map(a=>a.code)).toEqual(['infrastructure_stale']);
 staleInfrastructure=false;sync();expect(budget.snapshot().control.state).toBe('held');
});

test('a request exceeding remaining free budget records a denial alert without holding valid paid work',()=>{
 start();finishAlerts();budget.finish(reserve('free-near-limit',751,'free'),'success');
 expect(()=>reserve('free-denied',50,'free')).toThrow();expect(budget.pendingAlerts().map(a=>a.code)).toContain('budget_100_percent');
 expect(budget.snapshot()).toMatchObject({control:{state:'running'},costs:{estimatedMicros:751}});
 budget.finish(reserve('paid-still-valid',100,'paid'),'success');expect(budget.snapshot().costs.estimatedMicros).toBe(851);
});

test('old provider readback is pending, and integrity clock rollback still makes diagnostics fail closed',()=>{
 start();now+=900001;expect(budget.snapshot().limits.projectStatus).toBe('pending');
 budget.setRunning(id(),budget.snapshot().policy.revision,false,()=>{});now=expires;budget.diagnose('reconciliation_required');now--;
 expect(()=>budget.snapshot()).toThrow();expect(()=>budget.diagnose('infrastructure_stale')).toThrow();expect(()=>budget.pendingAlerts()).toThrow();
});

test('scheduled refresh failure while stopped records infrastructure and failed-mail states without resuming',async()=>{
 start();finishAlerts();budget.setRunning(id(),budget.snapshot().policy.revision,false,()=>{});
 const send=jest.fn(async()=>{throw Error('synthetic-mail-failure');}),project={synchronize:jest.fn()};
 const controller=new ManagedBudgetController({budget,project,refreshInputs:async()=>{throw Error('synthetic-infrastructure-failure');},alerts:{send}});
 const actor={identitySha256:'a'.repeat(64),authenticatedAtMs:now,signal:new AbortController().signal,assertCurrent:()=>{}};
 try{await controller.sync();expect(send).not.toHaveBeenCalled();await expect(controller.sync(actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(project.synchronize).not.toHaveBeenCalled();expect(send).toHaveBeenCalledTimes(2);
  const view=controller.snapshot();expect(view.control).toMatchObject({state:'stopped',reason:'manual_stop'});expect(view.alerts).toEqual(expect.arrayContaining([{code:'ai_stopped',delivery:'failed',occurredAtMs:now},{code:'infrastructure_stale',delivery:'failed',occurredAtMs:now}]));
 }finally{controller.close();}
});
