import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {BudgetLiability,ManagedAiBudget,ManagedPolicy,ManagedTariff,ManagedFunding} from '../../src/server/accounts/managedAiBudget';
import {GmailBudgetAlerts,ManagedBudgetController} from '../../src/server/admin/budgetConnections';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import type {AdminCapacitySnapshot} from '../../src/config/adminMonitor';

let root:string,now:number,tariff:ManagedTariff,policy:ManagedPolicy,balances:Partial<BudgetLiability>,writers:ManagedAiBudget[];
let funding:ManagedFunding,infraOk:boolean,capacityState:AdminCapacitySnapshot;
const fingerprint='a'.repeat(64);
const path=()=>join(root,'budget.sqlite');
const costs=()=>({status:'available' as const,currency:'usd' as const,periodStartMs:Date.parse(new Date(now).toISOString().slice(0,7)+'-01T00:00:00.000Z'),periodEndMs:now,syncedAtMs:now,total:0,days:[]});
const liability=()=>({asOfMs:now,accounts:2,freeAvailable:3,freeReserved:0,paidAvailable:5,paidReserved:0,refundDebt:0,nextRenewalAtMs:nextKstMonthStart(now),...balances});
const open=()=>{
  const w=new ManagedAiBudget(path(),root,tariff,policy,liability,
    ()=>infraOk?{monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}:{monthlyEstimateMicros:10000,observedAtMs:now-120000,expiresAtMs:now-1000},
    ()=>now,undefined,funding,()=>liability(),costs,undefined,{autoPilot:true,capacity:()=>capacityState});
  writers.push(w);
  return w;
};
let change=0;
const changeId=()=>('autopilot-'+ ++change).padEnd(20,'x');

beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'managed-autopilot-'));
  now=Date.UTC(2026,0,15);
  change=0;balances={};writers=[];infraOk=true;funding={trialMonthlyBudgetKrw:0};
  capacityState={freeDailyUsed:10,freeDailyLimit:200,globalDailyUsed:12,globalDailyLimit:200,globalConcurrencyLimit:8,accountRequestsPerMinute:12};
  tariff={validFromMs:now-40*86400000,validUntilMs:now+400*86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000};
  policy={totalMonthlyBudgetKrw:10000,freeMonthlyBudgetKrw:5000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:4};
});
afterEach(()=>{writers.reverse().forEach(w=>w.close());rmSync(root,{recursive:true,force:true});});

test('autoPilot preserves running across restarts, respects manual_stop, and absorbs transient failures/unknown outcomes',()=>{
  const w1=open();
  expect(w1.snapshot().control.state).toBe('running');
  const ref1=w1.reference('owner','job-1','answer_generation');
  w1.reserve(ref1,fingerprint,100,{accountId:'owner',jobId:'job-1',pool:'paid',operation:'answer_generation'});
  w1.finish(ref1,'unknown');
  expect(w1.snapshot().control.state).toBe('running');

  w1.diagnose('infrastructure_stale');
  const plan=w1.plan();w1.beginProviderSync(plan);w1.failProviderSync(plan);
  expect(w1.snapshot().control.state).toBe('running');

  const w2=open();
  expect(w2.snapshot().control.state).toBe('running');

  w2.setRunning(changeId(),w2.snapshot().policy.revision,false,()=>{});
  expect(w2.snapshot().control).toMatchObject({state:'stopped',reason:'manual_stop'});

  const w3=open();
  expect(w3.snapshot().control).toMatchObject({state:'stopped',reason:'manual_stop'});
  const ref2=w3.reference('owner','job-2','answer_generation');
  expect(()=>w3.reserve(ref2,fingerprint,100,{accountId:'owner',jobId:'job-2',pool:'paid',operation:'answer_generation'})).toThrow();
});

test('autoPilot still enforces monthly maximum ceiling and fires all 4 pre-warning alerts with numeric summary',async()=>{
  policy={totalMonthlyBudgetKrw:500,freeMonthlyBudgetKrw:250,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:4};
  const w=open();
  // ceiling = 500_000 micros (500 KRW at 1e9 fx), workflowMaximum = 227_160 micros.
  // Two paid calls of 200_000 each = 400_000 micros (80%) -> fires monthly-cap-80.
  const ref1=w.reference('owner','job-cap-1','answer_generation');
  w.reserve(ref1,fingerprint,200000,{accountId:'owner',jobId:'job-cap-1',pool:'paid',operation:'answer_generation'});
  w.finish(ref1,'success');
  const ref2=w.reference('owner','job-cap-2','answer_generation');
  w.reserve(ref2,fingerprint,200000,{accountId:'owner',jobId:'job-cap-2',pool:'paid',operation:'answer_generation'});
  w.finish(ref2,'success');

  // Exceed monthly maximum (400_000 + 150_000 > 500_000) -> blocked!
  const refOver=w.reference('owner','job-over','answer_generation');
  expect(()=>w.reserve(refOver,fingerprint,150000,{accountId:'owner',jobId:'job-over',pool:'paid',operation:'answer_generation'})).toThrow();

  // Trigger free-daily-80 (>= 80% of 200 = 160) & required-cap-80
  capacityState={...capacityState,freeDailyUsed:160};
  w.checkCapacityAlerts();
  const pending=w.pendingAlerts();
  expect(pending.filter(a=>a.code==='budget_80_percent').length).toBeGreaterThanOrEqual(2);
  expect(pending.some(a=>a.code==='budget_100_percent')).toBe(true);

  const summary=w.alertSummary();
  expect(summary).toContain('월 사용액 / 최대액:');
  expect(summary).toContain('오늘 무료 일일 풀: 160 / 200회 (80%)');
  expect(summary).toContain('동시 한도: 8건');

  const fetchMock:jest.Mock=jest.fn(async()=>new Response(JSON.stringify({id:'msg-1'}),{status:200,headers:{'Content-Type':'application/json'}}));
  const alerts=new GmailBudgetAlerts({token:async()=>'valid-token-value',fetch:fetchMock as any,summary:()=>w.alertSummary()});
  const controller=new ManagedBudgetController({
    budget:w,
    project:{synchronize:jest.fn(async()=>{throw Error('transient');})},
    alerts,
    refreshInputs:async()=>{throw Error('transient-infra');},
    autoPilot:true,
  });
  await expect(controller.sync()).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalled();
  const bodyJson=JSON.parse(fetchMock.mock.calls[0][1].body);
  const rawMime=Buffer.from(bodyJson.raw,'base64url').toString('utf8');
  const base64Body=rawMime.split('\r\n\r\n')[1];
  const decodedBody=Buffer.from(base64Body,'base64').toString('utf8');
  expect(decodedBody).toContain('오늘 무료 일일 풀: 160 / 200회');
  expect(w.snapshot().control.state).toBe('running');
});

test('autoPilot stays running even when tariff validUntilMs and infra are expired while still enforcing cap and manual_stop',()=>{
  tariff={...tariff,validUntilMs:now-1000};
  infraOk=false;
  const w=open();
  expect(w.snapshot().control).toMatchObject({state:'running',reason:'none'});

  w.diagnose('infrastructure_stale');
  expect(w.snapshot().control).toMatchObject({state:'running',reason:'none'});

  const ref=w.reference('owner','job-expired-tariff','answer_generation');
  expect(w.reserve(ref,fingerprint,100,{accountId:'owner',jobId:'job-expired-tariff',pool:'paid',operation:'answer_generation'})).not.toBe(false);
  w.finish(ref,'success');

  // manual_stop still halts even with expired tariff
  w.setRunning(changeId(),w.snapshot().policy.revision,false,()=>{});
  expect(w.snapshot().control).toMatchObject({state:'stopped',reason:'manual_stop'});
});

test('autoPilot ignores historical unknown attempts for maxConcurrent while blocking active pending attempts and preserving unknown cost',()=>{
  policy={totalMonthlyBudgetKrw:500,freeMonthlyBudgetKrw:250,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:1};
  const w=open();
  const ref1=w.reference('owner','job-unknown-1','answer_generation');
  w.reserve(ref1,fingerprint,200000,{accountId:'owner',jobId:'job-unknown-1',pool:'paid',operation:'answer_generation'});
  w.finish(ref1,'unknown');
  expect(w.lastReserveRejectStage()).toBeNull();
  expect(w.snapshot().control).toMatchObject({state:'running',reason:'none'});

  // Historical unknown row must NOT permanently block the single concurrency slot in autoPilot.
  const ref2=w.reference('owner','job-after-unknown','answer_generation');
  expect(()=>w.reserve(ref2,fingerprint,200000,{accountId:'owner',jobId:'job-after-unknown',pool:'paid',operation:'answer_generation'})).not.toThrow();
  expect(w.snapshot().costs.estimatedMicros).toBe(400000);

  // An actively pending row MUST still block a concurrent attempt with safe stage 'budget_concurrency'.
  const ref3=w.reference('owner','job-concurrent','answer_generation');
  expect(()=>w.reserve(ref3,fingerprint,10000,{accountId:'owner',jobId:'job-concurrent',pool:'paid',operation:'answer_generation'})).toThrow();
  expect(w.lastReserveRejectStage()).toBe('budget_concurrency');

  // After finishing ref2, the unknown cost from ref1 (200_000) still counts toward the 500_000 ceiling.
  w.finish(ref2,'success');
  const refOver=w.reference('owner','job-over-ceiling','answer_generation');
  expect(()=>w.reserve(refOver,fingerprint,150000,{accountId:'owner',jobId:'job-over-ceiling',pool:'paid',operation:'answer_generation'})).toThrow();
  expect(w.lastReserveRejectStage()).toBe('budget_monthly_cap');
});

test('non-autoPilot keeps blocking maxConcurrent on historical unknown attempts',()=>{
  policy={totalMonthlyBudgetKrw:500,freeMonthlyBudgetKrw:250,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:1};
  const strictRoot=mkdtempSync(join(tmpdir(),'managed-strict-'));
  const strict=new ManagedAiBudget(join(strictRoot,'budget.sqlite'),strictRoot,tariff,policy,liability,
    ()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),
    ()=>now,undefined,funding,()=>liability(),costs,undefined,{autoPilot:false});
  try{
    const plan=strict.plan();strict.beginProviderSync(plan);strict.applyProjectReceipt(plan,plan.thresholdMicros,()=>{});
    strict.setRunning(changeId(),strict.snapshot().policy.revision,true,()=>{});
    const ref1=strict.reference('owner','strict-1','answer_generation');
    strict.reserve(ref1,fingerprint,100,{accountId:'owner',jobId:'strict-1',pool:'paid',operation:'answer_generation'});
    strict.finish(ref1,'unknown');
    expect(strict.snapshot().control.state).toBe('held');
    const ref2=strict.reference('owner','strict-2','answer_generation');
    expect(()=>strict.reserve(ref2,fingerprint,100,{accountId:'owner',jobId:'strict-2',pool:'paid',operation:'answer_generation'})).toThrow();
    expect(strict.lastReserveRejectStage()).toBe('budget_not_ready');
  }finally{strict.close();rmSync(strictRoot,{recursive:true,force:true});}
});
