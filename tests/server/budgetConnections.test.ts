import {OpenAiProjectSpendCap,GmailBudgetAlerts,ManagedBudgetController} from '../../src/server/admin/budgetConnections';
import {adminBudgetFixture} from '../helpers/adminBudget';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
const receipt=(kind:'project'|'organization',amount=100,extra:Record<string,unknown>={})=>({object:kind+'.spend_limit',threshold_amount:amount,currency:'USD',interval:'month',enforcement:{status:'enforcing'},...extra});
const organizationUrl='https://api.openai.com/v1/organization/spend_limit';
const projectUrl='https://api.openai.com/v1/organization/projects/proj_synthetic/spend_limit';
const mailUrl='https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const withUrl=(reply:Response,url:string)=>{Object.defineProperty(reply,'url',{value:url});return reply;};
const response=(value:unknown,url=organizationUrl)=>withUrl(new Response(JSON.stringify(value)),url);
const provider=(fetcher:jest.Mock)=>new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:fetcher});
test('project cap uses fixed GET/POST-if-changed/GET with exact cents and never writes the organization',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',100),projectUrl)).mockResolvedValueOnce(response(receipt('project',200),projectUrl)).mockResolvedValueOnce(response(receipt('project',200),projectUrl));
 expect(await provider(fetcher).synchronize(2000000)).toBe(2000000);
 expect(fetcher.mock.calls.map(([url,init])=>[new URL(url).pathname,init.method])).toEqual([
  ['/v1/organization/spend_limit','GET'],['/v1/organization/projects/proj_synthetic/spend_limit','GET'],['/v1/organization/projects/proj_synthetic/spend_limit','POST'],['/v1/organization/projects/proj_synthetic/spend_limit','GET']]);
 expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({threshold_amount:200,currency:'USD',interval:'month'});
 for(const [,init] of fetcher.mock.calls)expect(init.redirect).toBe('error');
});
test('unchanged cap makes no POST; non-cent amount and insufficient organization cap fail before project writes',async()=>{
 const fetcher=jest.fn().mockImplementation(async(url:string)=>response(receipt(url.includes('/projects/')?'project':'organization',100),url));
 expect(await provider(fetcher).synchronize(1000000)).toBe(1000000);expect(fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
 fetcher.mockClear();await expect(provider(fetcher).synchronize(1000001)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).not.toHaveBeenCalled();
 await expect(provider(fetcher).synchronize(2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(2);
});

test('an out-of-band project cap change fails the expected-baseline guard without a write',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',150),projectUrl));
 const cap=provider(fetcher);await expect(cap.synchronize(2000000,undefined,1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 expect(fetcher).toHaveBeenCalledTimes(2);expect(fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
 expect(cap.observation()).toMatchObject({thresholdMicros:1500000,enforcement:'enforcing'});
});

test('configured project baseline permits one update and an exact hard-limit GET supplies the receipt',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000)))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',200,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',200),projectUrl));
 const cap=provider(fetcher);expect(cap.observation()).toEqual({observedAtMs:null,thresholdMicros:null,enforcement:'unknown'});
 expect(await cap.synchronize(2000000)).toBe(2000000);
 expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET','POST','GET']);
 expect(cap.observation()).toEqual({observedAtMs:expect.any(Number),thresholdMicros:2000000,enforcement:'enforcing'});
 const copy=cap.observation();copy.enforcement='unknown';expect(cap.observation().enforcement).toBe('enforcing');
});

test('inactive hard-limit readback can apply configuration without automatically resuming the server',async()=>{
 const f=fixture(),fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000)))
  .mockResolvedValueOnce(response(receipt('project',99,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'},private:'synthetic-never-return'}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'},private:'synthetic-never-return'}),projectUrl));
 const cap=provider(fetcher),controller=new ManagedBudgetController({...f,project:cap,ownerIdentitySha256:f.actor.identitySha256});
 await controller.sync(f.actor);
 expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET','POST','GET']);
 expect(f.budget.applyProjectReceipt).toHaveBeenCalledTimes(1);expect(f.budget.setRunning).not.toHaveBeenCalled();expect(f.budget.failProvider).not.toHaveBeenCalled();
 expect(controller.snapshot().provider).toEqual({observedAtMs:expect.any(Number),thresholdMicros:1000000,enforcement:'inactive'});
 expect(JSON.stringify(controller.snapshot().provider)).not.toMatch(/synthetic-never-return|sk-admin|proj_synthetic/);
 expect(f.budget.snapshot().provider).toBeUndefined();
});

test('unchanged inactive configured cap is re-read without rewriting the provider setting',async()=>{
 const fetcher=jest.fn(async(url:string)=>response(receipt(url===organizationUrl?'organization':'project',100,{enforcement:{status:url===organizationUrl?'enforcing':'inactive'}}),url)),cap=provider(fetcher);
 expect(await cap.synchronize(1000000)).toBe(1000000);
 expect(fetcher.mock.calls.map((call:any)=>call[1].method)).toEqual(['GET','GET','GET']);
 expect(cap.observation().enforcement).toBe('inactive');
});

test('inactive organization is a configured ceiling rather than a requirement that traffic is currently blocked',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000,{enforcement:{status:'inactive'}})))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'}}),projectUrl)),cap=provider(fetcher);
 expect(await cap.synchronize(1000000)).toBe(1000000);
 expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET','GET']);
 expect(cap.observation()).toEqual({observedAtMs:expect.any(Number),thresholdMicros:1000000,enforcement:'inactive'});
});

test.each([
 {object:undefined},{object:'project.spend_alert'},{threshold_amount:0},{threshold_amount:1.5},
 {currency:'EUR'},{interval:'day'},{project_id:'proj_other'},{enforcement:{status:'unknown'}},{enforcement:undefined},
])('an inactive state cannot replace strict configured-hard-limit evidence: %p',async change=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000,{enforcement:{status:'inactive'}})))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'},...change}),projectUrl));
 await expect(provider(fetcher).synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);expect(fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});

test('only HTTP200 from the fixed hard-limit GET may supply configured authority',async()=>{
 const fetcher=jest.fn(async()=>withUrl(new Response(JSON.stringify(receipt('organization',1000,{enforcement:{status:'inactive'}})),{status:201}),organizationUrl));
 await expect(provider(fetcher).synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(1);
});

test('inactive organization still blocks targets above its amount, but permits reducing an oversized project cap',async()=>{
 const blocked=jest.fn().mockResolvedValueOnce(response(receipt('organization',1500,{enforcement:{status:'inactive'}})))
  .mockResolvedValueOnce(response(receipt('project',2000,{enforcement:{status:'inactive'}}),projectUrl));
 await expect(provider(blocked).synchronize(20000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(blocked.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
 const lower=jest.fn().mockResolvedValueOnce(response(receipt('organization',1500,{enforcement:{status:'inactive'}})))
  .mockResolvedValueOnce(response(receipt('project',2000,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',1000,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',1000,{enforcement:{status:'inactive'}}),projectUrl));
 expect(await provider(lower).synchronize(10000000)).toBe(10000000);expect(lower.mock.calls.filter(([,init])=>init.method==='POST')).toHaveLength(1);
});

test.each(['stale','backwards','month_rollover'])('configured readback freshness rejects %s before granting authority',async kind=>{
 let time=kind==='month_rollover'?Date.UTC(2026,10,30,23,59,59,999):Date.UTC(2026,10,15),projectReads=0;
 const fetcher=jest.fn(async(url:string)=>{
  if(url===projectUrl&&++projectReads===2)time+=kind==='stale'?8000:kind==='backwards'?-1:1;
  return response(receipt(url===projectUrl?'project':'organization',100,{enforcement:{status:'inactive'}}),url);
 });
 const cap=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:fetcher as unknown as typeof fetch,now:()=>time});
 await expect(cap.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher.mock.calls.every((call:any)=>call[1].method==='GET')).toBe(true);expect(cap.observation().enforcement).toBe('unknown');
});

test.each([404,401,403,500,503])('organization HTTP %s cannot be assumed to mean an optional cap and exposes no provider body',async status=>{
 const fetcher=jest.fn(async()=>withUrl(new Response(JSON.stringify({error:{code:status===404?'not_found':'synthetic-private-error',message:'synthetic-private-value'}}),{status}),organizationUrl)),cap=provider(fetcher);
 await expect(cap.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(fetcher).toHaveBeenCalledTimes(1);expect(cap.observation()).toEqual({observedAtMs:null,thresholdMicros:null,enforcement:'unknown'});
});

test('wrong project identity, unknown states, unsafe amounts and an inconsistent POST cannot grant authority',async()=>{
 for(const bad of [receipt('project',100,{project_id:'proj_other'}),receipt('project',100,{enforcement:{status:'pending'}}),receipt('project',Number.MAX_SAFE_INTEGER)]){
  const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(bad,projectUrl)),cap=provider(fetcher);
  await expect(cap.synchronize(2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(2);expect(cap.observation().enforcement).toBe('unknown');
 }
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',100),projectUrl)).mockResolvedValueOnce(response(receipt('project',199),projectUrl)),cap=provider(fetcher);
 await expect(cap.synchronize(2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(3);expect(cap.observation().enforcement).toBe('unknown');
});
test('project readback and enforcement must be exact; vendor errors and oversized bodies remain sanitized',async()=>{
 const mismatch=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',100),projectUrl)).mockResolvedValueOnce(response(receipt('project',200),projectUrl)).mockResolvedValueOnce(response(receipt('project',199),projectUrl));
 await expect(provider(mismatch).synchronize(2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 const pending=jest.fn(async()=>response(receipt('organization',1000,{enforcement:{status:'pending'}})));await expect(provider(pending).synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 const oversized=jest.fn(async()=>withUrl(new Response('x'.repeat(65537)),organizationUrl));await expect(provider(oversized).synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 const secret=jest.fn(async()=>{throw Error('private-provider-body');});await expect(provider(secret).synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(secret).toHaveBeenCalledTimes(1);
});

const linkedAlertId='synthetic-full-cap-alert';
const linkedListUrl='https://api.openai.com/v1/organization/projects/proj_synthetic/spend_alerts?limit=100';
const linkedAlertUrl='https://api.openai.com/v1/organization/projects/proj_synthetic/spend_alerts/'+linkedAlertId;
function linkedFixture(){
 let cap=200,alert=200,channel:any={type:'email',recipients:['owner@example.invalid'],subject_prefix:'PRIVATE_SUBJECT'},enforcement='enforcing',hasMore=false;
 const alertReceipt=()=>({id:linkedAlertId,object:'project.spend_alert',currency:'USD',interval:'month',threshold_amount:alert,notification_channel:channel});
 const fetcher=jest.fn(async(url:string,init:any)=>{
  if(url===organizationUrl)return response(receipt('organization',1000),url);
  if(url===projectUrl){
   if(init.method==='POST'){const amount=JSON.parse(init.body).threshold_amount;if(amount<alert)return withUrl(new Response('PRIVATE_PROVIDER_BODY',{status:400}),url);cap=amount;}
   return response(receipt('project',cap,{enforcement:{status:enforcement}}),url);
  }
  if(url===linkedListUrl)return response({object:'list',has_more:hasMore,data:[alertReceipt()]},url);
  if(url===linkedAlertUrl&&init.method==='POST'){const body=JSON.parse(init.body);if(body.threshold_amount>cap)return withUrl(new Response('PRIVATE_PROVIDER_BODY',{status:400}),url);alert=body.threshold_amount;if(body.notification_channel!==undefined)channel=body.notification_channel;return response(alertReceipt(),url);}
  throw Error('UNEXPECTED_TEST_ENDPOINT');
 });
 const project=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:fetcher as unknown as typeof fetch,capLinkedAlertId:linkedAlertId});
 return {fetcher,project,state:()=>({cap,alert,channel}),setCap:(value:number)=>{cap=value;},setAlert:(value:number)=>{alert=value;},setChannel:(value:any)=>{channel=value;},setEnforcement:(value:string)=>{enforcement=value;},setHasMore:(value:boolean)=>{hasMore=value;}};
}

test.each([100,300])('explicit cap-linked alert preserves recipients and orders a target of %s cents',async target=>{
 const f=linkedFixture(),channel=structuredClone(f.state().channel);
 expect(await f.project.synchronize(target*10000)).toBe(target*10000);
 expect(f.fetcher.mock.calls.filter(([,init])=>init.method==='POST').map(([url,init])=>[url,JSON.parse(init.body).threshold_amount]))
  .toEqual(target<200?[[linkedAlertUrl,target],[projectUrl,target]]:[[projectUrl,target],[linkedAlertUrl,target]]);
 expect(f.state()).toEqual({cap:target,alert:target,channel});
 expect(JSON.stringify(f.project.observation())).not.toMatch(/PRIVATE_SUBJECT|owner@|sk-admin/);
});

test('linked unchanged cap validates the exact alert inventory without writing',async()=>{
 const f=linkedFixture();expect(await f.project.synchronize(2000000)).toBe(2000000);expect(f.fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});

test.each(['different_threshold','zero_baseline','more_pages','different_identity','unknown_channel_field'])('linked policy ambiguity %s stops before any write',async mode=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;
 if(mode==='different_threshold')f.setAlert(100);
 if(mode==='zero_baseline'){f.setCap(0);f.setAlert(0);}
 if(mode==='more_pages')f.setHasMore(true);
 if(mode==='unknown_channel_field')f.setChannel({...f.state().channel,private_field:'PRIVATE_VALUE'});
 if(mode==='different_identity')f.fetcher.mockImplementation(async(url,init)=>url===linkedListUrl?response({object:'list',has_more:false,data:[{id:'other',object:'project.spend_alert',currency:'USD',interval:'month',threshold_amount:200,notification_channel:f.state().channel}]},url):original(url,init));
 await expect(f.project.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);expect(f.fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});

test('cap-only default does not auto-discover alerts or turn a floor rejection into success',async()=>{
 const f=linkedFixture(),cap=provider(f.fetcher);await expect(cap.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(f.fetcher.mock.calls.some(([url])=>url.includes('/spend_alerts'))).toBe(false);expect(f.state().cap).toBe(200);expect(f.state().alert).toBe(200);
});

test('known cap400 after alert decrease restores the alert and remains failed',async()=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;
 f.fetcher.mockImplementation(async(url,init)=>url===projectUrl&&init.method==='POST'?withUrl(new Response('PRIVATE_ERROR',{status:400}),url):original(url,init));
 await expect(f.project.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(f.fetcher.mock.calls.filter(([,init])=>init.method==='POST').map(([url,init])=>[url,JSON.parse(init.body).threshold_amount]))
  .toEqual([[linkedAlertUrl,100],[projectUrl,100],[linkedAlertUrl,200]]);
 expect(f.state().cap).toBe(200);expect(f.state().alert).toBe(200);
});

test('known alert400 after cap increase restores the cap without raising beyond baseline',async()=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;
 f.fetcher.mockImplementation(async(url,init)=>url===linkedAlertUrl&&init.method==='POST'?withUrl(new Response('PRIVATE_ERROR',{status:400}),url):original(url,init));
 await expect(f.project.synchronize(3000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(f.fetcher.mock.calls.filter(([,init])=>init.method==='POST').map(([url,init])=>[url,JSON.parse(init.body).threshold_amount]))
  .toEqual([[projectUrl,300],[linkedAlertUrl,300],[projectUrl,200]]);expect(f.state().cap).toBe(200);expect(f.state().alert).toBe(200);
});

test('failed alert rollback stays held and permanently fences further automatic writes',async()=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;
 f.fetcher.mockImplementation(async(url,init)=>{
  if(url===projectUrl&&init.method==='POST')return withUrl(new Response('PRIVATE_REJECTION',{status:400}),url);
  if(url===linkedAlertUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===200)return withUrl(new Response('PRIVATE_ROLLBACK_ERROR',{status:503}),url);
  return original(url,init);
 });
 await expect(f.project.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);expect(f.state().cap).toBe(200);expect(f.state().alert).toBe(100);
 const calls=f.fetcher.mock.calls.length;await expect(f.project.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.fetcher).toHaveBeenCalledTimes(calls);
});

test.each([503,'transport','malformed'])('uncertain cap lower %s never restores an alert over a possible late cap write',async failure=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;
 f.fetcher.mockImplementation(async(url,init)=>{if(url===projectUrl&&init.method==='POST'){if(failure==='transport')throw Error('PRIVATE_NATIVE');return withUrl(new Response('PRIVATE_BODY',{status:failure===503?503:200}),url);}return original(url,init);});
 await expect(f.project.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);expect(f.state().alert).toBe(100);expect(f.state().cap).toBe(200);
 const calls=f.fetcher.mock.calls.length;await expect(f.project.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.fetcher).toHaveBeenCalledTimes(calls);
 expect(f.fetcher.mock.calls.filter(([url,init])=>url===linkedAlertUrl&&init.method==='POST')).toHaveLength(1);
});

test.each(['cap','channel'])('concurrent %s change is retained without a rollback overwrite',async kind=>{
 const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;let changed=false;
 f.fetcher.mockImplementation(async(url,init)=>{const r=await original(url,init);if(!changed&&url===linkedAlertUrl&&init.method==='POST'){changed=true;if(kind==='cap')f.setCap(250);else f.setChannel({type:'email',recipients:['new-owner@example.invalid']});}return r;});
 await expect(f.project.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(f.fetcher.mock.calls.filter(([,init])=>init.method==='POST')).toHaveLength(1);if(kind==='cap')expect(f.state().cap).toBe(250);else expect(f.state().channel.recipients).toEqual(['new-owner@example.invalid']);
});

test('inactive configured linked cap succeeds without confusing blocking status with a missing hard limit',async()=>{
 const f=linkedFixture();f.setEnforcement('inactive');expect(await f.project.synchronize(1000000)).toBe(1000000);
 expect(f.fetcher.mock.calls.filter(([,init])=>init.method==='POST').map(([url,init])=>[url,JSON.parse(init.body).threshold_amount]))
  .toEqual([[linkedAlertUrl,100],[projectUrl,100]]);
 expect(f.state().cap).toBe(100);expect(f.state().alert).toBe(100);expect(f.project.observation()).toMatchObject({thresholdMicros:1000000,enforcement:'inactive'});
});

test('deadline after linked alert dispatch fences late work without continuing the cap mutation',async()=>{
 jest.useFakeTimers();try{
  const f=linkedFixture(),original=f.fetcher.getMockImplementation()!;let finish!:(r:Response)=>void;
  f.fetcher.mockImplementation(async(url,init)=>url===linkedAlertUrl&&init.method==='POST'?new Promise<Response>(resolve=>{finish=resolve;}):original(url,init));
  const pending=expect(f.project.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');await jest.advanceTimersByTimeAsync(0);expect(finish).toBeDefined();
  await jest.advanceTimersByTimeAsync(7000);await pending;
  finish(response({id:linkedAlertId,object:'project.spend_alert',currency:'USD',interval:'month',threshold_amount:100,notification_channel:f.state().channel},linkedAlertUrl));await jest.advanceTimersByTimeAsync(0);
  const count=f.fetcher.mock.calls.length;await expect(f.project.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.fetcher).toHaveBeenCalledTimes(count);expect(f.fetcher.mock.calls.some(([url,init])=>url===projectUrl&&init.method==='POST')).toBe(false);
 }finally{jest.useRealTimers();}
});
test('Gmail sends one fixed-recipient template and never exposes arbitrary fields or retries',async()=>{
 const fetcher=jest.fn(async()=>response({id:'synthetic-mail'},mailUrl)),token=jest.fn(async()=>'synthetic-oauth-token');
 const mail=new GmailBudgetAlerts({fetch:fetcher,token});await mail.send({id:'a'.repeat(64),code:'ai_stopped',at_ms:1000,recipient:'other@example.invalid',private:'do-not-send'} as any);
 const [url,init]=fetcher.mock.calls[0] as any;expect(url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');expect(init.method).toBe('POST');
 const mime=Buffer.from(JSON.parse(init.body).raw,'base64url').toString();expect(mime).toContain('To: support.dksoft@gmail.com');expect(mime).not.toContain('other@example.invalid');expect(mime).not.toContain('do-not-send');
 fetcher.mockRejectedValueOnce(Error('private-oauth-error'));await expect(mail.send({id:'b'.repeat(64),code:'ai_stopped',at_ms:1000})).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(2);
});
function fixture(){
 const base=adminBudgetFixture();
 let value:ReturnType<typeof adminBudgetFixture>={...base,usage:{...base.usage,free:{...base.usage.free,reserved:0},paid:{...base.usage.paid,reserved:0}},costs:{...base.costs,reservedMicros:0}};
 const steps:string[]=[],actor={identitySha256:'a'.repeat(64),accountId:'synthetic-owner-account',authenticatedAtMs:Date.now(),signal:new AbortController().signal,assertCurrent:jest.fn()};
 const budget={snapshot:jest.fn(()=>value),changeApplied:jest.fn(()=>false),plan:jest.fn(()=>{steps.push('plan');return {generation:'synthetic',revision:value.policy.revision,month:'2026-11',thresholdMicros:1000000,fingerprint:'c'.repeat(64),appliedThresholdMicros:null,reduction:false};}),
  setPolicy:jest.fn((_id:string,_revision:number,cap:number,buffer:number,fence:()=>void,totalMonthlyBudgetKrw:number)=>{fence();steps.push('policy-held');value={...value,policy:{revision:value.policy.revision+1,freeMonthlyBudgetKrw:cap,safetyBufferBps:buffer,totalMonthlyBudgetKrw},control:{...value.control,state:'held',reason:'policy_pending'}};}),
  setTrial:jest.fn((_change:unknown,_accountId:string,fence:()=>void)=>{fence();steps.push('trial-held');}),
  setRunning:jest.fn((_id:string,_revision:number,running:boolean,fence:()=>void)=>{fence();steps.push(running?'resume':'stop');value={...value,control:{...value.control,state:running?'running':'stopped',reason:running?'none':'manual_stop'}};}),
  beginProviderSync:jest.fn(()=>{steps.push('begin');}),failProviderSync:jest.fn(()=>{steps.push('provider-held');}),
  applyProjectReceipt:jest.fn((_p:any,_amount:number,fence:()=>void)=>{fence();steps.push('apply');}),failProvider:jest.fn(()=>{steps.push('provider-held');}),diagnose:jest.fn(),pendingAlerts:jest.fn(()=>[]),finishAlert:jest.fn()};
 const project={synchronize:jest.fn(async()=>{steps.push('provider');return 1000000;})},refreshInputs=jest.fn(async()=>{steps.push('refresh');});
 return {budget,project,refreshInputs,steps,actor,controller:new ManagedBudgetController({budget,project,refreshInputs,ownerIdentitySha256:actor.identitySha256})};
}

test('background sync never arms itself; successful owner resume arms it and stop disarms it',async()=>{
 const f=fixture(),alerts={send:jest.fn(async()=>{})};f.budget.pendingAlerts.mockReturnValue([{id:'d'.repeat(64),code:'ai_stopped',at_ms:1000}] as never);
 const controller=new ManagedBudgetController({...f,alerts,ownerIdentitySha256:f.actor.identitySha256});
 await controller.sync();expect(f.refreshInputs).not.toHaveBeenCalled();expect(f.project.synchronize).not.toHaveBeenCalled();expect(alerts.send).not.toHaveBeenCalled();
 await controller.control({expectedRevision:3,changeId:'synthetic-resume-arm-0001',action:'resume'},f.actor);
 await controller.sync();expect(f.project.synchronize).toHaveBeenCalledTimes(2);
 await controller.control({expectedRevision:3,changeId:'synthetic-stop-arm-000001',action:'stop'},f.actor);
 await controller.sync();expect(f.project.synchronize).toHaveBeenCalledTimes(2);
});

test('durable command replay performs no new sync or re-arm; collisions do not mutate',async()=>{
 const f=fixture();f.budget.changeApplied.mockReturnValue(true);
 await f.controller.control({expectedRevision:0,changeId:'synthetic-prior-resume01',action:'resume'},f.actor);
 await f.controller.updatePolicy({expectedRevision:0,changeId:'synthetic-prior-policy01',freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500},f.actor);
 await f.controller.trial({expectedRevision:0,changeId:'synthetic-prior-trial001',action:'start',budgetKrw:1000,durationMinutes:10},f.actor);
 await f.controller.sync();expect(f.project.synchronize).not.toHaveBeenCalled();expect(f.budget.setRunning).not.toHaveBeenCalled();expect(f.budget.setPolicy).not.toHaveBeenCalled();expect(f.budget.setTrial).not.toHaveBeenCalled();
 f.budget.changeApplied.mockImplementation(()=>{throw Error('collision');});
 await expect(f.controller.control({expectedRevision:3,changeId:'synthetic-prior-resume01',action:'resume'},f.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.project.synchronize).not.toHaveBeenCalled();
});

test.each(['policy','trial'])('an atomically rejected %s change does not silently disarm running automation',async kind=>{
 const f=fixture();await f.controller.control({expectedRevision:3,changeId:'synthetic-resume-reject1',action:'resume'},f.actor);
 if(kind==='policy'){
  f.budget.setPolicy.mockImplementationOnce(()=>{throw Error('atomic-policy-conflict');});
  await expect(f.controller.updatePolicy({expectedRevision:2,changeId:'synthetic-rejected-pol01',freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500},f.actor)).rejects.toThrow('OPERATIONS_CONFLICT');
 }else{
  f.budget.setTrial.mockImplementationOnce(()=>{throw Error('atomic-trial-conflict');});
  await expect(f.controller.trial({expectedRevision:2,changeId:'synthetic-rejected-tri01',action:'stop'},f.actor)).rejects.toThrow('OPERATIONS_CONFLICT');
 }
 expect(f.project.synchronize).toHaveBeenCalledTimes(1);await f.controller.sync();expect(f.project.synchronize).toHaveBeenCalledTimes(2);
});

test('trial readback restores prior automation before command expiry during mail; late mail cannot report success',async()=>{
 const f=fixture(),abort=new AbortController(),owner={...f.actor,signal:abort.signal};
 let finish!:()=>void;const alerts={send:jest.fn(()=>new Promise<void>(resolve=>{finish=resolve;}))};
 const controller=new ManagedBudgetController({...f,alerts,ownerIdentitySha256:f.actor.identitySha256});
 await controller.control({expectedRevision:3,changeId:'synthetic-running-mail01',action:'resume'},f.actor);
 f.budget.pendingAlerts.mockReturnValue([{id:'d'.repeat(64),code:'policy_changed',at_ms:1000},{id:'e'.repeat(64),code:'reconciliation_required',at_ms:1001}] as never);
 const trial=expect(controller.trial({expectedRevision:3,changeId:'synthetic-trial-mail-exp',action:'start',budgetKrw:1000,durationMinutes:10},owner)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 while(!finish)await Promise.resolve();expect(f.budget.applyProjectReceipt).toHaveBeenCalledTimes(2);
 abort.abort();await trial;
 expect(alerts.send).toHaveBeenCalledTimes(1);expect((alerts.send.mock.calls[0] as unknown as [unknown,AbortSignal])[1].aborted).toBe(true);
 expect(f.budget.finishAlert).toHaveBeenCalledWith('d'.repeat(64),false);expect(f.budget.finishAlert).toHaveBeenCalledTimes(1);
 expect(controller.snapshot().control.state).toBe('running');f.budget.pendingAlerts.mockReturnValue([]);await controller.sync();expect(f.project.synchronize).toHaveBeenCalledTimes(3);
 finish();await Promise.resolve();await Promise.resolve();expect(f.budget.finishAlert).toHaveBeenCalledTimes(1);
});

test('emergency stop during trial mail remains disarmed after the older command completes',async()=>{
 const f=fixture();let finish!:()=>void;const alerts={send:jest.fn(()=>new Promise<void>(resolve=>{finish=resolve;}))};
 const controller=new ManagedBudgetController({...f,alerts,ownerIdentitySha256:f.actor.identitySha256});
 await controller.control({expectedRevision:3,changeId:'synthetic-running-mail02',action:'resume'},f.actor);
 f.budget.pendingAlerts.mockReturnValue([{id:'d'.repeat(64),code:'policy_changed',at_ms:1000}] as never);
 const trial=controller.trial({expectedRevision:3,changeId:'synthetic-trial-mail-stop',action:'stop'},f.actor);
 while(!finish)await Promise.resolve();await controller.control({expectedRevision:3,changeId:'synthetic-stop-mail-0001',action:'stop'},f.actor);
 finish();await trial;await controller.sync();expect(controller.snapshot().control.state).toBe('stopped');expect(f.project.synchronize).toHaveBeenCalledTimes(2);
});

test('stale resume rejects before provider work and trial binds only the server actor account',async()=>{
 const f=fixture();await expect(f.controller.control({expectedRevision:2,changeId:'synthetic-stale-resume01',action:'resume'},f.actor)).rejects.toThrow('OPERATIONS_CONFLICT');expect(f.project.synchronize).not.toHaveBeenCalled();
 const change={expectedRevision:3,changeId:'synthetic-owner-trial001',action:'start' as const,budgetKrw:1000,durationMinutes:10};
 await expect(f.controller.trial(change,{...f.actor,accountId:undefined})).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.budget.setTrial).not.toHaveBeenCalled();
 await f.controller.trial({...change,accountId:'untrusted-payload-account'} as any,f.actor);
 expect(f.budget.setTrial).toHaveBeenCalledWith(expect.anything(),'synthetic-owner-account',expect.any(Function));
 expect(f.steps).toEqual(['trial-held','refresh','plan','begin','provider','apply']);
 await f.controller.sync();expect(f.project.synchronize).toHaveBeenCalledTimes(1);
});

test('policy and trial mutations wait for in-flight sync and never change its plan mid-request',async()=>{
 const f=fixture();let finish!:(amount:number)=>void;f.project.synchronize.mockImplementationOnce(()=>new Promise<number>(resolve=>{finish=resolve;}));
 const sync=f.controller.sync(f.actor);while(!finish)await Promise.resolve();
 const policy=f.controller.updatePolicy({expectedRevision:3,changeId:'synthetic-queued-policy1',freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500},f.actor);
 const trial=f.controller.trial({expectedRevision:4,changeId:'synthetic-queued-trial01',action:'stop'},f.actor);
 await Promise.resolve();expect(f.budget.setPolicy).not.toHaveBeenCalled();expect(f.budget.setTrial).not.toHaveBeenCalled();
 finish(1000000);await Promise.all([sync,policy,trial]);expect(f.project.synchronize).toHaveBeenCalledTimes(3);
 expect(f.steps.indexOf('apply')).toBeLessThan(f.steps.indexOf('policy-held'));expect(f.steps.indexOf('policy-held')).toBeLessThan(f.steps.indexOf('trial-held'));
});

test('redirects, wrong URLs, malformed lengths, invalid UTF-8 and absent organization caps fail closed',async()=>{
 const redirected=response(receipt('organization'));Object.defineProperty(redirected,'redirected',{value:true});
 const invalidUtf8=Buffer.concat([Buffer.from(JSON.stringify(receipt('organization')).slice(0,-1)+',"extra":"'),Buffer.from([0xc3,0x28]),Buffer.from('"}')]);
 const cases=[redirected,response(receipt('organization'),'https://example.invalid/spend_limit'),
  ...['-1','1e3','1.5','garbage','65537'].map(length=>withUrl(new Response('{}',{headers:{'content-length':length}}),organizationUrl)),
  withUrl(new Response(invalidUtf8),organizationUrl),response(receipt('organization',100,{threshold_amount:null}))];
 for(const reply of cases){const fetcher=jest.fn(async()=>reply);await expect(provider(fetcher).synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(1);}
});

test('a hung fetch times out without relying on abort and permanently fences late work',async()=>{
 jest.useFakeTimers();try{
  let finish!:(r:Response)=>void;const fetcher=jest.fn(()=>new Promise<Response>(r=>finish=r)),cap=provider(fetcher);
  const pending=expect(cap.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');await Promise.resolve();await jest.advanceTimersByTimeAsync(7000);await pending;
  await expect(cap.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');finish(response(receipt('organization',1000)));await Promise.resolve();await Promise.resolve();
  await expect(cap.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(1);
 }finally{jest.useRealTimers();}
});

test('a timed-out provider POST can never publish a late successful receipt or start another sync',async()=>{
 jest.useFakeTimers();try{
  const f=fixture();let finish!:(r:Response)=>void;
  const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',99),projectUrl)).mockImplementationOnce(()=>new Promise<Response>(r=>finish=r));
  const controller=new ManagedBudgetController({...f,project:provider(fetcher),ownerIdentitySha256:f.actor.identitySha256});
  const pending=expect(controller.sync(f.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');await jest.advanceTimersByTimeAsync(0);expect(fetcher).toHaveBeenCalledTimes(3);
  await jest.advanceTimersByTimeAsync(7000);await pending;expect(f.budget.failProviderSync).toHaveBeenCalledTimes(1);
  finish(response(receipt('project',100),projectUrl));await jest.advanceTimersByTimeAsync(0);
  await controller.sync();expect(f.budget.applyProjectReceipt).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(3);
 }finally{jest.useRealTimers();}
});

test('Gmail token acquisition shares the deadline and a late token never sends mail',async()=>{
 jest.useFakeTimers();try{
  let finish!:(token:string)=>void;const token=jest.fn(()=>new Promise<string>(r=>finish=r)),fetcher=jest.fn();
  const mail=new GmailBudgetAlerts({token,fetch:fetcher}),alert={id:'a'.repeat(64),code:'ai_stopped' as const,at_ms:1000};
  const pending=expect(mail.send(alert)).rejects.toThrow('OPERATIONS_UNAVAILABLE');await Promise.resolve();await jest.advanceTimersByTimeAsync(7000);await pending;
  finish('synthetic-late-token');await jest.advanceTimersByTimeAsync(0);await expect(mail.send(alert)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).not.toHaveBeenCalled();expect(token).toHaveBeenCalledTimes(1);
 }finally{jest.useRealTimers();}
});
test('snapshot is local; stop is immediate; policy holds before refresh and verified receipt',async()=>{
 const f=fixture();f.controller.snapshot();expect(f.project.synchronize).not.toHaveBeenCalled();await f.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'stop'},f.actor);expect(f.steps).toEqual(['stop']);
 f.steps.length=0;await f.controller.updatePolicy({expectedRevision:3,changeId:'synthetic-change-00002',freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500},f.actor);expect(f.steps).toEqual(['policy-held','refresh','plan','begin','provider','apply']);expect(f.actor.assertCurrent).toHaveBeenCalled();
});
test('failed refresh writes no provider; failed provider remains held; resume occurs only after receipt',async()=>{
 const failed=fixture();failed.refreshInputs.mockRejectedValueOnce(Error('unavailable'));await expect(failed.controller.sync(failed.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(failed.project.synchronize).not.toHaveBeenCalled();expect(failed.budget.diagnose).toHaveBeenCalledWith('infrastructure_stale');
 const f=fixture();await f.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'resume'},f.actor);expect(f.steps).toEqual(['refresh','plan','begin','provider','apply','resume']);
 const broken=fixture();broken.project.synchronize.mockRejectedValueOnce(Error('provider secret'));await expect(broken.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'resume'},broken.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(broken.budget.setRunning).not.toHaveBeenCalled();
});
test('syncs never overlap and actor revocation after await blocks receipt publication',async()=>{
 const f=fixture();let finish!:(n:number)=>void;f.project.synchronize.mockImplementationOnce(()=>new Promise<number>(r=>finish=r));
 const first=f.controller.sync(f.actor),second=f.controller.sync();while(!finish)await Promise.resolve();expect(f.project.synchronize).toHaveBeenCalledTimes(1);f.actor.assertCurrent.mockImplementation(()=>{throw Error('revoked');});finish(1000000);await expect(first).rejects.toThrow('OPERATIONS_UNAVAILABLE');await second;expect(f.budget.applyProjectReceipt).not.toHaveBeenCalled();expect(f.project.synchronize).toHaveBeenCalledTimes(1);
});

test('direct owner identity is checked before a command and again after provider POST',async()=>{
 const f=fixture();await expect(f.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'stop'},{...f.actor,identitySha256:'b'.repeat(64)})).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.budget.setRunning).not.toHaveBeenCalled();
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000))).mockResolvedValueOnce(response(receipt('project',99),projectUrl)).mockImplementationOnce(async()=>{f.actor.identitySha256='b'.repeat(64);return response(receipt('project',100),projectUrl);}).mockResolvedValueOnce(response(receipt('project',100),projectUrl));
 const controller=new ManagedBudgetController({...f,project:provider(fetcher),ownerIdentitySha256:'a'.repeat(64)});
 await expect(controller.control({expectedRevision:3,changeId:'synthetic-change-00002',action:'resume'},f.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(4);expect(f.budget.applyProjectReceipt).not.toHaveBeenCalled();expect(f.budget.setRunning).not.toHaveBeenCalled();
});

test('a stale sync failure cannot overwrite a durable stop or a newer policy hold',async()=>{
 const root=mkdtempSync(join(tmpdir(),'budget-controller-race-')),now=Date.UTC(2026,10,15);
 const budget=new ManagedAiBudget(join(root,'budget.sqlite'),root,
  {validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  {freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>({asOfMs:now,accounts:1,freeAvailable:3,freeReserved:0,paidAvailable:0,paidReserved:0,refundDebt:0,nextRenewalAtMs:null}),
  ()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),()=>now,undefined,{trialMonthlyBudgetKrw:0},undefined,
  ()=>({status:'available',currency:'usd',periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,total:0,days:[]}));
 let finish!:(value:number)=>void;const project={synchronize:jest.fn(()=>new Promise<number>(resolve=>finish=resolve))};
 const f=fixture(),controller=new ManagedBudgetController({budget,project,refreshInputs:async()=>{},ownerIdentitySha256:f.actor.identitySha256});
 try{
  const first=expect(controller.sync(f.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');while(!finish)await Promise.resolve();
  await controller.control({expectedRevision:budget.snapshot().policy.revision,changeId:'synthetic-stop-race-00001',action:'stop'},f.actor);
  finish(budget.plan().thresholdMicros);await first;expect(budget.snapshot().control).toMatchObject({state:'stopped',reason:'manual_stop'});expect(budget.pendingAlerts().some(a=>a.code==='provider_sync_failed')).toBe(false);
  await controller.sync();expect(project.synchronize).toHaveBeenCalledTimes(1);
 }finally{controller.close();budget.close();rmSync(root,{recursive:true,force:true});}
});

test('owner reconcile converges partial interrupted writes while normal sync stays strict and diagnostics never expose secrets',async()=>{
 const diagnostics:any[]=[],f1=linkedFixture();
 const cap1=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:f1.fetcher as unknown as typeof fetch,capLinkedAlertId:linkedAlertId,onDiagnostic:e=>diagnostics.push(e)});
 // Case (a): prior interrupted lower already lowered alert to 100 while cap stayed at 200
 f1.setAlert(100);
 await expect(cap1.synchronize(1000000,undefined,2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 const postsBefore=f1.fetcher.mock.calls.filter(([,init])=>init.method==='POST');
 expect(postsBefore).toHaveLength(0);
 // Owner reconcile converges via ManagedBudgetController.control(resume) when syncState === 'uncertain'
 const baseSnap=adminBudgetFixture();
 const uncertainSnap={...baseSnap,automation:{monthlyMaximumMicros:100000000,requiredMicros:1000000,shortfallMicros:0,syncState:'uncertain' as const,trial:{state:'none' as const,budgetMicros:0,remainingMicros:0,expiresAtMs:null,projectedMicros:0}},limits:{...baseSnap.limits,appliedServerLimitMicros:2000000,appliedProjectLimitMicros:2000000}};
 const fx=fixture();
 let snap:any=uncertainSnap;
 fx.budget.snapshot=jest.fn(()=>snap);
 fx.budget.plan=jest.fn(()=>({generation:'synthetic',revision:snap.policy.revision,month:'2026-11',thresholdMicros:1000000,fingerprint:'c'.repeat(64),appliedThresholdMicros:2000000,reduction:true})) as any;
 (fx.budget as any).clearUncertainSyncForOwner=jest.fn((_rev:number,fence:()=>void)=>{fence();snap={...snap,automation:{...snap.automation,syncState:'idle'}};});
 const ctrl1=new ManagedBudgetController({budget:fx.budget,project:cap1,refreshInputs:async()=>{},ownerIdentitySha256:fx.actor.identitySha256,onDiagnostic:e=>diagnostics.push(e)});
 f1.fetcher.mockClear();
 await ctrl1.control({expectedRevision:3,changeId:'synthetic-reconcile-a1',action:'resume'},fx.actor);
 expect((fx.budget as any).clearUncertainSyncForOwner).toHaveBeenCalledTimes(1);
 expect(f1.fetcher.mock.calls.filter(([,init])=>init.method==='POST').map(([u,init])=>[u,JSON.parse(init.body).threshold_amount])).toEqual([[projectUrl,100]]);
 expect(f1.state().cap).toBe(100);expect(f1.state().alert).toBe(100);
 // Case (b): prior interrupted lower already landed BOTH (cap = 100, alert = 100, expectedBaseline = 200) -> zero POSTs during reconcile
 const f2=linkedFixture();f2.setCap(100);f2.setAlert(100);
 const cap2=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:f2.fetcher as unknown as typeof fetch,capLinkedAlertId:linkedAlertId,onDiagnostic:e=>diagnostics.push(e)});
 await expect(cap2.synchronize(1000000,undefined,2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 const fx2=fixture();let snap2:any=uncertainSnap;
 fx2.budget.snapshot=jest.fn(()=>snap2);
 fx2.budget.plan=jest.fn(()=>({generation:'synthetic',revision:snap2.policy.revision,month:'2026-11',thresholdMicros:1000000,fingerprint:'c'.repeat(64),appliedThresholdMicros:2000000,reduction:true})) as any;
 (fx2.budget as any).clearUncertainSyncForOwner=jest.fn((_rev:number,fence:()=>void)=>{fence();snap2={...snap2,automation:{...snap2.automation,syncState:'idle'}};});
 const ctrl2=new ManagedBudgetController({budget:fx2.budget,project:cap2,refreshInputs:async()=>{},ownerIdentitySha256:fx2.actor.identitySha256,onDiagnostic:e=>diagnostics.push(e)});
 f2.fetcher.mockClear();
 await ctrl2.control({expectedRevision:3,changeId:'synthetic-reconcile-b1',action:'resume'},fx2.actor);
 expect(f2.fetcher.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
 // Diagnostics never leak keys, project ids, emails, or subject prefixes
 expect(diagnostics.length).toBeGreaterThanOrEqual(2);
 expect(JSON.stringify(diagnostics)).not.toMatch(/sk-admin|PRIVATE_SUBJECT|owner@|proj_synthetic/);
});

test('armed background sync skips while reservations or in-flight costs are active, while explicit owner sync still runs',async()=>{
 const f=fixture();
 await f.controller.control({expectedRevision:3,changeId:'synthetic-armed-skip-01',action:'resume'},f.actor);
 expect(f.project.synchronize).toHaveBeenCalledTimes(1);
 const idleSnap=f.budget.snapshot();
 for(const activeSnap of [
  {...idleSnap,usage:{...idleSnap.usage,free:{...idleSnap.usage.free,reserved:1}}},
  {...idleSnap,usage:{...idleSnap.usage,paid:{...idleSnap.usage.paid,reserved:1}}},
  {...idleSnap,costs:{...idleSnap.costs,reservedMicros:1}},
 ]){
  f.budget.snapshot.mockReturnValueOnce(activeSnap);
  await f.controller.sync();
  expect(f.project.synchronize).toHaveBeenCalledTimes(1);
 }
 f.budget.snapshot.mockReturnValue(activeSnapWithCost(idleSnap));
 await f.controller.sync(f.actor);
 expect(f.project.synchronize).toHaveBeenCalledTimes(2);
});
function activeSnapWithCost(snap:ReturnType<typeof adminBudgetFixture>){
 return {...snap,costs:{...snap.costs,reservedMicros:500000}};
}

test('spend_alert POST omits null subject_prefix and empty recipients, and 400 diagnostics capture schema tokens without secret message',async()=>{
 const fxNull=linkedFixture();
 fxNull.setChannel({type:'email',recipients:['owner@example.invalid'],subject_prefix:null});
 expect(await fxNull.project.synchronize(1000000)).toBe(1000000);
 const alertPost1=fxNull.fetcher.mock.calls.find(([url,init])=>url===linkedAlertUrl&&init.method==='POST');
 expect(alertPost1).toBeDefined();
 expect(JSON.parse(alertPost1![1].body).notification_channel).toEqual({type:'email',recipients:['owner@example.invalid']});

 const fxEmpty=linkedFixture();
 fxEmpty.setChannel({type:'email',recipients:[],subject_prefix:null});
 expect(await fxEmpty.project.synchronize(1000000)).toBe(1000000);
 const alertPost2=fxEmpty.fetcher.mock.calls.find(([url,init])=>url===linkedAlertUrl&&init.method==='POST');
 expect(alertPost2).toBeDefined();
 expect(JSON.parse(alertPost2![1].body)).toEqual({threshold_amount:100,currency:'USD',interval:'month',notification_channel:{type:'email',recipients:[]}});

 const diagnostics:any[]=[],fxErr=linkedFixture(),original=fxErr.fetcher.getMockImplementation()!;
 fxErr.fetcher.mockImplementation(async(url,init)=>url===linkedAlertUrl&&init.method==='POST'
  ?withUrl(new Response(JSON.stringify({error:{message:'PRIVATE_SECRET_VALUE',type:'invalid_request_error',code:'invalid_type',param:'notification_channel.subject_prefix'}}),{status:400}),url)
  :original(url,init));
 const capErr=new OpenAiProjectSpendCap({key:'sk-admin-synthetic-never-real',projectId:'proj_synthetic',fetch:fxErr.fetcher as unknown as typeof fetch,capLinkedAlertId:linkedAlertId,onDiagnostic:e=>diagnostics.push(e)});
 await expect(capErr.synchronize(1000000)).rejects.toThrow(/^OPERATIONS_UNAVAILABLE$/);
 expect(diagnostics.some(d=>d.stage==='provider_post_alert_failed'&&d.httpStatus===400&&d.errorType==='invalid_request_error'&&d.errorCode==='invalid_type'&&d.errorParam==='notification_channel.subject_prefix')).toBe(true);
 expect(JSON.stringify(diagnostics)).not.toContain('PRIVATE_SECRET_VALUE');
});
