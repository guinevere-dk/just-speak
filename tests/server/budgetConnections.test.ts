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

test('an inactive project baseline permits one authorized update, but only an enforcing readback succeeds',async()=>{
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

test('inactive final state is a safe observation, never an applied receipt or permission to resume',async()=>{
 const f=fixture(),fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000)))
  .mockResolvedValueOnce(response(receipt('project',99,{enforcement:{status:'inactive'}}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'},private:'synthetic-never-return'}),projectUrl))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'},private:'synthetic-never-return'}),projectUrl));
 const cap=provider(fetcher),controller=new ManagedBudgetController({...f,project:cap,ownerIdentitySha256:f.actor.identitySha256});
 await expect(controller.control({expectedRevision:3,changeId:'synthetic-inactive-00001',action:'resume'},f.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET','POST','GET']);
 expect(f.budget.applyProjectReceipt).not.toHaveBeenCalled();expect(f.budget.setRunning).not.toHaveBeenCalled();expect(f.budget.failProvider).toHaveBeenCalledTimes(1);
 expect(controller.snapshot().provider).toEqual({observedAtMs:expect.any(Number),thresholdMicros:1000000,enforcement:'inactive'});
 expect(JSON.stringify(controller.snapshot().provider)).not.toMatch(/synthetic-never-return|sk-admin|proj_synthetic/);
 expect(f.budget.snapshot().provider).toBeUndefined();
});

test('unchanged inactive cap remains held without rewriting the provider setting',async()=>{
 const fetcher=jest.fn(async(url:string)=>response(receipt(url===organizationUrl?'organization':'project',100,{enforcement:{status:url===organizationUrl?'enforcing':'inactive'}}),url)),cap=provider(fetcher);
 await expect(cap.synchronize(1000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 expect(fetcher.mock.calls.map((call:any)=>call[1].method)).toEqual(['GET','GET','GET']);
 expect(cap.observation().enforcement).toBe('inactive');
});

test('inactive organization preserves project diagnostics but blocks all writes and accepted receipts',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response(receipt('organization',1000,{enforcement:{status:'inactive'}})))
  .mockResolvedValueOnce(response(receipt('project',100,{enforcement:{status:'inactive'}}),projectUrl)),cap=provider(fetcher);
 await expect(cap.synchronize(2000000)).rejects.toThrow('OPERATIONS_UNAVAILABLE');
 expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET']);
 expect(cap.observation()).toEqual({observedAtMs:expect.any(Number),thresholdMicros:1000000,enforcement:'inactive'});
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
test('Gmail sends one fixed-recipient template and never exposes arbitrary fields or retries',async()=>{
 const fetcher=jest.fn(async()=>response({id:'synthetic-mail'},mailUrl)),token=jest.fn(async()=>'synthetic-oauth-token');
 const mail=new GmailBudgetAlerts({fetch:fetcher,token});await mail.send({id:'a'.repeat(64),code:'ai_stopped',at_ms:1000,recipient:'other@example.invalid',private:'do-not-send'} as any);
 const [url,init]=fetcher.mock.calls[0] as any;expect(url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');expect(init.method).toBe('POST');
 const mime=Buffer.from(JSON.parse(init.body).raw,'base64url').toString();expect(mime).toContain('To: support.dksoft@gmail.com');expect(mime).not.toContain('other@example.invalid');expect(mime).not.toContain('do-not-send');
 fetcher.mockRejectedValueOnce(Error('private-oauth-error'));await expect(mail.send({id:'b'.repeat(64),code:'ai_stopped',at_ms:1000})).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(fetcher).toHaveBeenCalledTimes(2);
});
function fixture(){
 let value=adminBudgetFixture();const steps:string[]=[],actor={identitySha256:'a'.repeat(64),authenticatedAtMs:Date.now(),signal:new AbortController().signal,assertCurrent:jest.fn()};
 const budget={snapshot:jest.fn(()=>value),plan:jest.fn(()=>{steps.push('plan');return {generation:'synthetic',revision:value.policy.revision,month:'2026-11',thresholdMicros:1000000};}),
  setPolicy:jest.fn((_id:string,_revision:number,cap:number,buffer:number,fence:()=>void)=>{fence();steps.push('policy-held');value={...value,policy:{revision:value.policy.revision+1,freeMonthlyBudgetKrw:cap,safetyBufferBps:buffer},control:{...value.control,state:'held',reason:'policy_pending'}};}),
  setRunning:jest.fn((_id:string,_revision:number,running:boolean,fence:()=>void)=>{fence();steps.push(running?'resume':'stop');value={...value,control:{...value.control,state:running?'running':'stopped',reason:running?'none':'manual_stop'}};}),
  applyProjectReceipt:jest.fn((_p:any,_amount:number,fence:()=>void)=>{fence();steps.push('apply');}),failProvider:jest.fn(()=>{steps.push('provider-held');}),diagnose:jest.fn(),pendingAlerts:jest.fn(()=>[]),finishAlert:jest.fn()};
 const project={synchronize:jest.fn(async()=>{steps.push('provider');return 1000000;})},refreshInputs=jest.fn(async()=>{steps.push('refresh');});
 return {budget,project,refreshInputs,steps,actor,controller:new ManagedBudgetController({budget,project,refreshInputs,ownerIdentitySha256:actor.identitySha256})};
}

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
  await jest.advanceTimersByTimeAsync(7000);await pending;expect(f.budget.failProvider).toHaveBeenCalledTimes(1);
  finish(response(receipt('project',100),projectUrl));await jest.advanceTimersByTimeAsync(0);
  await expect(controller.sync()).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(f.budget.applyProjectReceipt).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(3);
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
 f.steps.length=0;await f.controller.updatePolicy({expectedRevision:3,changeId:'synthetic-change-00002',freeMonthlyBudgetKrw:200000,safetyBufferBps:2500},f.actor);expect(f.steps).toEqual(['policy-held','refresh','plan','provider','apply']);expect(f.actor.assertCurrent).toHaveBeenCalled();
});
test('failed refresh writes no provider; failed provider remains held; resume occurs only after receipt',async()=>{
 const failed=fixture();failed.refreshInputs.mockRejectedValueOnce(Error('unavailable'));await expect(failed.controller.sync()).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(failed.project.synchronize).not.toHaveBeenCalled();expect(failed.budget.diagnose).toHaveBeenCalledWith('infrastructure_stale');
 const f=fixture();await f.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'resume'},f.actor);expect(f.steps).toEqual(['refresh','plan','provider','apply','resume']);
 const broken=fixture();broken.project.synchronize.mockRejectedValueOnce(Error('provider secret'));await expect(broken.controller.control({expectedRevision:3,changeId:'synthetic-change-00001',action:'resume'},broken.actor)).rejects.toThrow('OPERATIONS_UNAVAILABLE');expect(broken.budget.setRunning).not.toHaveBeenCalled();
});
test('syncs never overlap and actor revocation after await blocks receipt publication',async()=>{
 const f=fixture();let finish!:(n:number)=>void;f.project.synchronize.mockImplementationOnce(()=>new Promise<number>(r=>finish=r));
 const first=f.controller.sync(f.actor),second=f.controller.sync();while(!finish)await Promise.resolve();expect(f.project.synchronize).toHaveBeenCalledTimes(1);f.actor.assertCurrent.mockImplementation(()=>{throw Error('revoked');});finish(1000000);await expect(first).rejects.toThrow('OPERATIONS_UNAVAILABLE');await second;expect(f.budget.applyProjectReceipt).toHaveBeenCalledTimes(1);expect(f.project.synchronize).toHaveBeenCalledTimes(2);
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
  {freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,dailyLimitMicros:100000000,maxConcurrent:2},
  ()=>({asOfMs:now,accounts:1,freeAvailable:3,freeReserved:0,paidAvailable:0,paidReserved:0,refundDebt:0,nextRenewalAtMs:null}),
  ()=>({monthlyEstimateMicros:10000,observedAtMs:now,expiresAtMs:now+60000}),()=>now);
 let finish!:(value:number)=>void;const project={synchronize:jest.fn(()=>new Promise<number>(resolve=>finish=resolve))};
 const f=fixture(),controller=new ManagedBudgetController({budget,project,refreshInputs:async()=>{},ownerIdentitySha256:f.actor.identitySha256});
 try{
  const first=expect(controller.sync()).rejects.toThrow('OPERATIONS_UNAVAILABLE');while(!finish)await Promise.resolve();
  await controller.control({expectedRevision:budget.snapshot().policy.revision,changeId:'synthetic-stop-race-00001',action:'stop'},f.actor);
  finish(budget.plan().thresholdMicros);await first;expect(budget.snapshot().control).toMatchObject({state:'stopped',reason:'manual_stop'});expect(budget.pendingAlerts().some(a=>a.code==='provider_sync_failed')).toBe(false);
  finish=undefined as any;const second=expect(controller.sync()).rejects.toThrow('OPERATIONS_UNAVAILABLE');while(!finish)await Promise.resolve();
  budget.setPolicy('synthetic-policy-race-00002',budget.snapshot().policy.revision,100000,2500,()=>{});
  finish(budget.plan().thresholdMicros);await second;expect(budget.snapshot().control).toMatchObject({state:'held',reason:'policy_pending'});expect(budget.pendingAlerts().some(a=>a.code==='provider_sync_failed')).toBe(false);
 }finally{controller.close();budget.close();rmSync(root,{recursive:true,force:true});}
});
