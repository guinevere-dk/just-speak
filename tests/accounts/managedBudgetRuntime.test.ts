import {mkdtempSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {managedBudgetConfiguration,openManagedBudgetRuntime,gmailSendToken,managedBaselinePrepareDigest,ManagedBaselinePreparation,ManagedBaselinePrepareRequest} from '../../src/server/accounts/managedBudgetRuntime';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {captureAdminBudgetSnapshot} from '../../src/config/adminMonitor';
import {managedBaselineApprovalDigest,managedProviderCostsDigest,type ManagedBaselineApproval} from '../../src/server/accounts/managedAiBudget';
import {LocalMaintenanceQuiescence,createSyntheticLocalCoverageForTests,MaintenanceEvent} from '../../src/server/accounts/maintenanceQuiescence';
const now=Date.UTC(2026,10,15);
const config=()=>({policy:{freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500,dailyLimitMicros:10000000,maxConcurrent:3},tariff:{validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1600000000,inputMicrosPerMillion:2000000,outputMicrosPerMillion:12000000,asrMicrosPerMinute:4500},cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(tmpdir(),'synthetic-not-executed.exe'),executableSha256:'a'.repeat(64)}});
const actor=()=>({identitySha256:'f'.repeat(64),accountId:'synthetic-owner-account',authenticatedAtMs:now,signal:new AbortController().signal,assertCurrent:()=>{}});
const costs=async()=>({status:'available' as const,currency:'usd' as const,periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,total:0,days:[]});

function baselineFixture(start=now,tariffDuration=86400000){
 let clock=start,sequence=0;const root=mkdtempSync(join(tmpdir(),'managed-runtime-prepared-'));
 const ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>clock),fetcher=jest.fn();
 const observation=(amount=0.02,stamp=clock)=>({status:'available' as const,currency:'usd' as const,
  periodStartMs:Date.UTC(new Date(stamp).getUTCFullYear(),new Date(stamp).getUTCMonth(),1),periodEndMs:stamp,syncedAtMs:stamp,total:amount,
  days:amount?[{dateUtc:new Date(stamp).toISOString().slice(0,10),amount}]:[]});
 let read=async()=>observation();const reader=jest.fn(()=>read());
 const cfg=config();cfg.tariff={...cfg.tariff,validFromMs:clock-1000,validUntilMs:clock+tariffDuration};
 const runtime=openManagedBudgetRuntime({root,config:cfg,ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,
  infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:clock,expiresAtMs:clock+60000}),refresh:async()=>{}},providerCosts:reader,gmailToken:async()=>{throw Error('not-called');},now:()=>clock});
 const authorize=(digest:string)=>({identitySha256:'f'.repeat(64),assertCurrent:jest.fn((actual:string)=>{if(actual!==digest)throw Error('NOT_APPROVED');})});
 const request=():ManagedBaselinePrepareRequest=>({version:1,requestId:('synthetic-prepare-'+ ++sequence).padEnd(24,'x'),projectId:'proj_synthetic',ownerIdentitySha256:'f'.repeat(64),
  generation:runtime.budget.generation,expectedRevision:runtime.budget.snapshot().policy.revision,requestedAtMs:clock,expiresAtMs:clock+300000});
 const approval=(p:ManagedBaselinePreparation):ManagedBaselineApproval=>({version:1,changeId:('synthetic-commit-'+ ++sequence).padEnd(24,'x'),projectId:p.projectId,ownerIdentitySha256:p.ownerIdentitySha256,
  generation:p.generation,expectedRevision:p.expectedRevision,utcMonth:p.utcMonth,expectedMonthlyMicros:p.expectedMonthlyMicros,minimumMonthlyMicros:p.minimumMonthlyMicros,
  providerObservationSha256:p.providerObservationSha256,approvedAtMs:clock,expiresAtMs:p.expiresAtMs});
 const prepare=async()=>{const r=request();return runtime.prepareProviderBaseline(r,authorize(managedBaselinePrepareDigest(r)));};
 return{runtime,reader,fetcher,observation,authorize,request,approval,prepare,read:(fn:typeof read)=>{read=fn;},at:()=>clock,advance:(ms:number)=>{clock+=ms;},close(){runtime.close();ledger.close();}};
}

test('prepare then exact commit works even when each live Costs read would produce a different timestamp',async()=>{
 const f=baselineFixture();f.read(async()=>{f.advance(1);return f.observation();});
 try{
  const request=f.request(),prepareActor=f.authorize(managedBaselinePrepareDigest(request));
  const p=await f.runtime.prepareProviderBaseline(request,prepareActor);expect(Object.isFrozen(p)).toBe(true);expect(prepareActor.assertCurrent).toHaveBeenCalledTimes(2);
  const a=f.approval(p),commitActor=f.authorize(managedBaselineApprovalDigest(a));
  const receipt=await f.runtime.reconcileProviderBaseline(a,commitActor,p);
  expect(receipt).toMatchObject({addedMicros:20000,state:'HOLD'});expect(f.reader).toHaveBeenCalledTimes(1);expect(commitActor.assertCurrent).toHaveBeenCalledTimes(2);
  expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(20000);expect(f.runtime.controller.snapshot().control.state).toBe('held');expect(f.fetcher).not.toHaveBeenCalled();
  expect(await f.runtime.reconcileProviderBaseline(a,commitActor,p)).toEqual(receipt);expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(20000);
 }finally{f.close();}
});

test.each(['wrong-owner','wrong-project','unapproved-digest','async-authorizer'] as const)('%s cannot prepare or trigger a Costs read',async kind=>{
 const f=baselineFixture();try{const request=f.request(),a=f.authorize(managedBaselinePrepareDigest(request));
  if(kind==='wrong-owner')a.identitySha256='e'.repeat(64);if(kind==='wrong-project')request.projectId='proj_other';
  if(kind==='unapproved-digest')request.requestId='changed-prepare-request';
  const actorValue=kind==='async-authorizer'?{identitySha256:a.identitySha256,assertCurrent:async()=>{throw Error('SYNTHETIC_REJECTED');}}:a;
  await expect(f.runtime.prepareProviderBaseline(request,actorValue)).rejects.toThrow();expect(f.reader).not.toHaveBeenCalled();expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test.each(['expired','revoked-owner','revision'] as const)('prepare rechecks %s after awaiting Costs',async kind=>{
 const f=baselineFixture();let finish!:(value:ReturnType<typeof f.observation>)=>void;const waiting=new Promise<ReturnType<typeof f.observation>>(resolve=>{finish=resolve;});f.read(()=>waiting);
 try{const request=f.request(),a=f.authorize(managedBaselinePrepareDigest(request)),observed=f.observation();const work=f.runtime.prepareProviderBaseline(request,a);
  if(kind==='expired')f.advance(300001);if(kind==='revoked-owner')a.assertCurrent.mockImplementation(()=>{throw Error('REVOKED');});
  if(kind==='revision')f.runtime.budget.setPolicy('synthetic-competing-change',request.expectedRevision,200000,2500,()=>{},300001);
  finish(observed);await expect(work).rejects.toThrow();expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test.each(['tampered-receipt','new-runtime','changed-revision','wrong-project','wrong-observation','past-receipt','expired'] as const)('%s cannot commit prepared money',async kind=>{
 const f=baselineFixture(),other=kind==='new-runtime'?baselineFixture():null;
 try{const p=await f.prepare(),a=f.approval(p);let passed=p;
  if(kind==='tampered-receipt')passed={...p,minimumMonthlyMicros:0};
  if(kind==='changed-revision')f.runtime.budget.setPolicy('synthetic-new-policy-change',p.expectedRevision,200000,2500,()=>{},300001);
  if(kind==='wrong-project')a.projectId='proj_other';if(kind==='wrong-observation')a.providerObservationSha256='0'.repeat(64);
  if(kind==='past-receipt')a.approvedAtMs=p.preparedAtMs-1;if(kind==='expired')f.advance(300000);
  await expect((other?.runtime??f.runtime).reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),passed)).rejects.toThrow();
  expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.reader).toHaveBeenCalledTimes(1);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();other?.close();}
});

test.each(['observation-age','utc-month','tariff'] as const)('preparation lifetime stops at earliest %s boundary',async kind=>{
 const start=kind==='utc-month'?Date.UTC(2026,10,30,23,59,59,900):now,f=baselineFixture(start,kind==='tariff'?100:86400000);
 if(kind==='observation-age')f.read(async()=>f.observation(0.02,f.at()-899900));
 try{const p=await f.prepare();expect(p.expiresAtMs-p.preparedAtMs).toBe(100);const a=f.approval(p);f.advance(100);
  await expect(f.runtime.reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),p)).rejects.toThrow();expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('a changed runtime observation invalidates its preparation without restoring the older cost cache',async()=>{
 const f=baselineFixture();try{const p=await f.prepare(),a=f.approval(p);await f.runtime.reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),p);
  f.advance(1);f.read(async()=>f.observation(0.03));await expect(f.runtime.controller.sync(actor())).rejects.toThrow();
  await expect(f.runtime.reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),p)).rejects.toThrow();
  expect(()=>f.runtime.budget.plan()).toThrow();expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(20000);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('a newer preparation supersedes the old receipt even for identical official amounts',async()=>{
 const f=baselineFixture();try{const old=await f.prepare(),a=f.approval(old);f.advance(1);const current=await f.prepare();
  expect(current.receiptId).not.toBe(old.receiptId);expect(current.providerObservationSha256).not.toBe(old.providerObservationSha256);
  await expect(f.runtime.reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),old)).rejects.toThrow();
  expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('an idempotent receipt cannot outlive another policy revision',async()=>{
 const f=baselineFixture();try{const p=await f.prepare(),a=f.approval(p),auth=f.authorize(managedBaselineApprovalDigest(a));
  await f.runtime.reconcileProviderBaseline(a,auth,p);
  f.runtime.budget.setPolicy('synthetic-policy-after-commit',p.expectedRevision+1,200000,2500,()=>{},300001);
  await expect(f.runtime.reconcileProviderBaseline(a,auth,p)).rejects.toThrow();
  expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(20000);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('closing the runtime while preparation reads cannot create a usable receipt',async()=>{
 const f=baselineFixture();let finish!:(value:ReturnType<typeof f.observation>)=>void;
 const waiting=new Promise<ReturnType<typeof f.observation>>(resolve=>{finish=resolve;});f.read(()=>waiting);
 try{const request=f.request(),work=f.runtime.prepareProviderBaseline(request,f.authorize(managedBaselinePrepareDigest(request)));
  f.runtime.close();finish(f.observation());await expect(work).rejects.toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('a concurrent newer refresh wins over an older pending preparation and neither failure restores old Costs',async()=>{
 const f=baselineFixture();try{const p=await f.prepare(),a=f.approval(p);await f.runtime.reconcileProviderBaseline(a,f.authorize(managedBaselineApprovalDigest(a)),p);
  let finish!:(value:ReturnType<typeof f.observation>)=>void;const waiting=new Promise<ReturnType<typeof f.observation>>(resolve=>{finish=resolve;}),older=f.observation(0.02);let calls=0;
  f.read(()=>++calls===1?waiting:Promise.resolve(f.observation(0.03)));
  const request=f.request(),pending=f.runtime.prepareProviderBaseline(request,f.authorize(managedBaselinePrepareDigest(request)));
  await expect(f.runtime.controller.sync(actor())).rejects.toThrow();finish(older);await expect(pending).rejects.toThrow();
  expect(()=>f.runtime.budget.plan()).toThrow();expect(f.runtime.budget.snapshot().costs.estimatedMicros).toBe(20000);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});
test('default remains off; malformed opt-in is rejected without filesystem or networking',()=>{
 expect(managedBudgetConfiguration({})).toBeNull();expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'0'})).toBeNull();
 for(const v of ['yes','false','2'])expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:v})).toThrow();
 const c=config();expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(c)})).toEqual(c);
 for(const v of [{...c,privateKey:'not-allowed'},{...c,policy:{...c.policy,freeMonthlyBudgetKrw:-1}},{...c,cutoverAtMs:now},{...c,tariff:{...c.tariff,validUntilMs:0}}])expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(v)})).toThrow(/^MANAGED_BUDGET_CONFIG_INVALID$/);
});

test('global cap is mandatory and independently bounds the free and trial pools',()=>{
 const c=config(),env=(value:unknown)=>({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(value)});
 for(const value of [{...c,policy:{...c.policy,totalMonthlyBudgetKrw:undefined}},{...c,policy:{...c.policy,totalMonthlyBudgetKrw:199999}},{...c,trialMonthlyBudgetKrw:300001}])expect(()=>managedBudgetConfiguration(env(value))).toThrow('MANAGED_BUDGET_CONFIG_INVALID');
 expect(managedBudgetConfiguration(env({...c,trialMonthlyBudgetKrw:250000}))?.trialMonthlyBudgetKrw).toBe(250000);
});

test('cap-linked alert ID is optional, explicit, and cannot contain a path or extra policy fields',()=>{
 const c={...config(),capLinkedAlertId:'synthetic-full-cap-alert'};
 expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(c)})).toEqual(c);
 expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(c)})).toBeNull();
 for(const id of [null,1,'','a'.repeat(129),'../other','id?query','id\nheader'])expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify({...c,capLinkedAlertId:id})})).toThrow(/^MANAGED_BUDGET_CONFIG_INVALID$/);
 expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify({...c,alertRecipients:['other@example.invalid']})})).toThrow(/^MANAGED_BUDGET_CONFIG_INVALID$/);
});

test('configured cap-linked alert reaches the provider only on explicit sync and preserves startup HOLD',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-linked-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now);
 const id='synthetic-full-cap-alert',base='https://api.openai.com/v1/organization/projects/proj_synthetic',capUrl=base+'/spend_limit',alertUrl=base+'/spend_alerts/'+id;
 const channel={type:'email',recipients:['owner@example.invalid'],subject_prefix:'PRIVATE_SUBJECT'};let cap=200,alert=200;
 const fetcher=jest.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);let body:unknown;
  if(url==='https://api.openai.com/v1/organization/spend_limit')body={object:'organization.spend_limit',currency:'USD',interval:'month',threshold_amount:1000000,enforcement:{status:'enforcing'}};
  else if(url===capUrl){if(init?.method==='POST')cap=JSON.parse(String(init.body)).threshold_amount;body={object:'project.spend_limit',currency:'USD',interval:'month',threshold_amount:cap,enforcement:{status:'enforcing'}};}
  else{
   if(url===alertUrl&&init?.method==='POST'){const updated=JSON.parse(String(init.body));expect(updated.notification_channel).toEqual(channel);alert=updated.threshold_amount;}
   else if(url!==base+'/spend_alerts?limit=100')throw Error('UNEXPECTED_TEST_ENDPOINT');
   const item={id,object:'project.spend_alert',currency:'USD',interval:'month',threshold_amount:alert,notification_channel:channel};body=url===alertUrl?item:{object:'list',has_more:false,data:[item]};
  }
  const response=new Response(JSON.stringify(body));Object.defineProperty(response,'url',{value:url});return response;
 });
 try{
  const parsed=managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify({...config(),capLinkedAlertId:id})})!;
  const runtime=openManagedBudgetRuntime({root,config:parsed,ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},providerCosts:costs,gmailToken:async()=>{throw Error('synthetic-mail-unavailable');},now:()=>now});
  try{
   expect(fetcher).not.toHaveBeenCalled();expect(runtime.controller.snapshot().control.state).toBe('held');
   await runtime.controller.sync(actor());
   expect(fetcher.mock.calls.filter(([,init])=>init?.method==='POST').map(([url,init])=>[url,JSON.parse(String(init?.body)).threshold_amount])).toEqual([[alertUrl,1],[capUrl,1]]);
   expect({cap,alert}).toEqual({cap:1,alert:1});expect(runtime.controller.snapshot().control.state).toBe('held');
   expect(JSON.stringify(runtime.controller.snapshot())).not.toMatch(/PRIVATE_SUBJECT|owner@|sk-admin/);
  }finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});
test('starting a runtime scheduler retains HOLD and makes zero provider, mail or decoder calls',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),fetcher=jest.fn(),refresh=jest.fn(async()=>{});
 try{
  const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>null,refresh},gmailToken:async()=>{throw Error('not-called');},now:()=>now});
  try{runtime.start();await new Promise<void>(resolve=>setImmediate(resolve));expect(runtime.controller.snapshot().control.state).toBe('held');expect(fetcher).not.toHaveBeenCalled();expect(refresh).not.toHaveBeenCalled();expect(readdirSync(root).some(n=>n.endsWith('.m4a'))).toBe(false);expect(()=>runtime.gate.context!('absent','job','transcription')).toThrow('COST_RESERVATION_REQUIRED');}finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});
test('mail transport accepts only send-only OAuth configuration, construction sends nothing',()=>{
 const good={clientId:'synthetic-client-id',clientSecret:'synthetic-client-secret',refreshToken:'synthetic-refresh-token',scope:'https://www.googleapis.com/auth/gmail.send'};
 expect(typeof gmailSendToken(JSON.stringify(good))).toBe('function');
 for(const bad of [{...good,scope:'https://mail.google.com/'},{...good,extra:'secret'},{...good,refreshToken:'bad\nheader'}])expect(()=>gmailSendToken(JSON.stringify(bad))).toThrow(/^ALERT_AUTH_CONFIG_INVALID$/);
});

test('provider observation shares the runtime clock and survives strict snapshot timestamp validation',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-clock-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now);
 const fetcher=jest.fn(async(input:unknown)=>{const url=String(input);
  const project=url.includes('/projects/'),body={object:(project?'project':'organization')+'.spend_limit',currency:'USD',interval:'month',threshold_amount:project?1:1000000,enforcement:{status:'enforcing'}};
  const response=new Response(JSON.stringify(body));Object.defineProperty(response,'url',{value:url});return response;
 });
 try{
  const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},providerCosts:costs,gmailToken:async()=>{throw Error('synthetic-mail-unavailable');},now:()=>now});
  try{
   await runtime.controller.sync(actor());
   const snapshot=captureAdminBudgetSnapshot(runtime.controller.snapshot(),now);
   expect(snapshot.provider).toEqual({observedAtMs:now,thresholdMicros:10000,enforcement:'enforcing'});
   expect(snapshot.control.state).toBe('held');expect(fetcher).toHaveBeenCalledTimes(3);
  }finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});

test.each(['missing','failed','stale','unreconciled'])('a %s official cost observation cannot authorize the first provider write',async kind=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-costs-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),fetcher=jest.fn();
 const providerCosts=kind==='missing'?undefined:async()=>{
  if(kind==='failed')throw Error('PRIVATE_UPSTREAM_MESSAGE');const value=await costs();
  return kind==='stale'?{...value,periodEndMs:now-900001,syncedAtMs:now-900001}:kind==='unreconciled'?{...value,total:0.01}:value;
 };
 try{
  const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},providerCosts,gmailToken:async()=>{throw Error('synthetic-mail-unavailable');},now:()=>now});
  try{
   await expect(runtime.controller.control({expectedRevision:runtime.budget.snapshot().policy.revision,changeId:'synthetic-first-resume01',action:'resume'},actor())).rejects.toThrow('OPERATIONS_UNAVAILABLE');
   expect(fetcher).not.toHaveBeenCalled();expect(runtime.controller.snapshot().control.state).toBe('held');
   expect(JSON.stringify(runtime.controller.snapshot())).not.toContain('PRIVATE_UPSTREAM_MESSAGE');
  }finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});

test('trial liability is scoped to the server-authenticated account and never the whole ledger',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-trial-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),funding=jest.spyOn(ledger,'fundingSnapshot');
 const fetcher=jest.fn(async(input:unknown)=>{const url=String(input),project=url.includes('/projects/');
  const response=new Response(JSON.stringify({object:(project?'project':'organization')+'.spend_limit',currency:'USD',interval:'month',threshold_amount:project?1:1000000,enforcement:{status:'inactive'}}));Object.defineProperty(response,'url',{value:url});return response;
 });
 try{
  const runtime=openManagedBudgetRuntime({root,config:{...config(),trialMonthlyBudgetKrw:1000},ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},providerCosts:costs,gmailToken:async()=>{throw Error('synthetic-mail-unavailable');},now:()=>now});
  try{
   await runtime.controller.trial({expectedRevision:runtime.budget.snapshot().policy.revision,changeId:'synthetic-bounded-trial1',action:'start',budgetKrw:100,durationMinutes:10},actor());
   const scoped=funding.mock.calls.map(([eligible])=>eligible).filter(value=>value instanceof Set) as Set<string>[];
   expect(scoped.length).toBeGreaterThan(0);expect(scoped.every(set=>set.size===1&&set.has('synthetic-owner-account'))).toBe(true);
   const snapshot=runtime.controller.snapshot();expect(snapshot.automation?.trial).toMatchObject({state:'active',projectedMicros:0});expect(snapshot.control.state).toBe('held');
   expect(JSON.stringify(snapshot)).not.toContain('synthetic-owner-account');
  }finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});

test('managed startup is explicitly inventoried; unbound or drained startup creates no budget DB',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-maintenance-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),fetcher=jest.fn();
 const options={root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>null,refresh:async()=>{}},gmailToken:async()=>{throw Error('not-called');},now:()=>now};
 const unbound=new LocalMaintenanceQuiescence();
 try{
  expect(()=>openManagedBudgetRuntime({...options,quiescence:unbound})).toThrow('UNKNOWN_WRITER_NO_GO');
  expect(readdirSync(root).filter(file=>file.startsWith('managed-ai-budget'))).toEqual([]);
  const tracker=new LocalMaintenanceQuiescence(),owner={},surfaces=['managed-budget-startup','managed-budget-sync'] as const;
  tracker.bindWriterSurfaces(owner,surfaces);tracker.attestSyntheticCoverage({bindingOwner:owner,surfaces,capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
  await tracker.drain({owner:{},timeoutMs:1000});
  expect(()=>openManagedBudgetRuntime({...options,quiescence:tracker})).toThrow('WRITE_ADMISSION_CLOSED');
  expect(readdirSync(root).filter(file=>file.startsWith('managed-ai-budget'))).toEqual([]);expect(fetcher).not.toHaveBeenCalled();
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});

test('managed scheduler is a named writer and skips draining intervals without losing later ticks',async()=>{
 jest.useFakeTimers();jest.setSystemTime(now);
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-tick-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),events:MaintenanceEvent[]=[];
 const tracker=new LocalMaintenanceQuiescence({onEvent:event=>events.push(event)}),owner={},surfaces=['managed-budget-startup','managed-budget-sync'] as const;
 tracker.bindWriterSurfaces(owner,surfaces);tracker.attestSyntheticCoverage({bindingOwner:owner,surfaces,capability:createSyntheticLocalCoverageForTests(),unknownWriters:[]});
 let finish!:()=>void;const work=new Promise<void>(resolve=>{finish=resolve;});
 const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:jest.fn(),infrastructure:{read:()=>null,refresh:async()=>{}},gmailToken:async()=>{throw Error('not-called');},now:()=>now,quiescence:tracker});
 const sync=jest.spyOn(runtime.controller,'sync').mockImplementationOnce(()=>work).mockResolvedValue(undefined);
 try{
  expect(events.some(event=>event.surface==='managed-budget-startup'&&event.event==='maintenance_writer_enter')).toBe(true);
  runtime.start();expect(sync).toHaveBeenCalledTimes(1);const waiting=tracker.drain({owner:{},timeoutMs:1000});
  expect(tracker.snapshot()).toMatchObject({state:'DRAINING',scope:'LOCAL_PROCESS_ONLY',productionGate:'NO_GO_EXTERNAL_WRITERS'});
  expect(tracker.snapshot().inFlight).toBeGreaterThan(0);finish();const lease=await waiting;
  await jest.advanceTimersByTimeAsync(60000);expect(sync).toHaveBeenCalledTimes(1);
  tracker.resume(lease);await jest.advanceTimersByTimeAsync(60000);expect(sync).toHaveBeenCalledTimes(2);
  expect(events.some(event=>event.surface==='managed-budget-sync'&&event.event==='maintenance_writer_enter')).toBe(true);
 }finally{runtime.close();await jest.advanceTimersByTimeAsync(0);ledger.close();rmSync(root,{recursive:true,force:true});jest.useRealTimers();}
});
