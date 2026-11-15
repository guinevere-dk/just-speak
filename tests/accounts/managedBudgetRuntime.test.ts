import {mkdtempSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {managedBudgetConfiguration,openManagedBudgetRuntime,gmailSendToken} from '../../src/server/accounts/managedBudgetRuntime';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {captureAdminBudgetSnapshot} from '../../src/config/adminMonitor';
import {LocalMaintenanceQuiescence,createSyntheticLocalCoverageForTests,MaintenanceEvent} from '../../src/server/accounts/maintenanceQuiescence';
const now=Date.UTC(2026,10,15);
const config=()=>({policy:{freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500,dailyLimitMicros:10000000,maxConcurrent:3},tariff:{validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1600000000,inputMicrosPerMillion:2000000,outputMicrosPerMillion:12000000,asrMicrosPerMinute:4500},cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(tmpdir(),'synthetic-not-executed.exe'),executableSha256:'a'.repeat(64)}});
const actor=()=>({identitySha256:'f'.repeat(64),accountId:'synthetic-owner-account',authenticatedAtMs:now,signal:new AbortController().signal,assertCurrent:()=>{}});
const costs=async()=>({status:'available' as const,currency:'usd' as const,periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,total:0,days:[]});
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
