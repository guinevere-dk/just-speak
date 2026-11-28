export {};
const {runProviderSpendLimitBlockTrial}=require('../../scripts/providerSpendLimitBlockTrial.cjs');
const projectId='proj_synthetic',alertId='D4pE1tsq0KPXpGlp6eLRem75',base='https://api.openai.com/v1/organization/projects/'+projectId;
const capUrl=base+'/spend_limit',listUrl=base+'/spend_alerts?limit=100',alertUrl=base+'/spend_alerts/'+alertId,responsesUrl='https://api.openai.com/v1/responses';
const start=Date.UTC(2026,10,15,8),monthStartMs=Date.UTC(2026,10,1);
const reply=(url:string,body:unknown,status=200)=>{const response=new Response(JSON.stringify(body),{status,headers:{'x-request-id':'req_synthetic'}});Object.defineProperty(response,'url',{value:url});return response;};
function fixture(){
 let cap=2000,amount=2000,time=start,channel:any={type:'email',recipients:[],subject_prefix:'PRIVATE_SUBJECT'},inventoryExtra=false,inferenceClaimed=false;
 let reserved=250368;const alertClaims=new Set<string>();
 const alert=()=>({object:'project.spend_alert',id:alertId,threshold_amount:amount,currency:'USD',interval:'month',notification_channel:channel});
 const fetcher=jest.fn(async(url:string,init:any)=>{
  if(url===capUrl){if(init.method==='POST')cap=JSON.parse(init.body).threshold_amount;return reply(url,{object:'project.spend_limit',project_id:projectId,threshold_amount:cap,currency:'USD',interval:'month',enforcement:{status:cap===1?'enforcing':'inactive'}});}
  if(url===listUrl)return reply(url,{object:'list',has_more:false,data:inventoryExtra?[alert(),alert()]:[alert()]});
  if(url===alertUrl){if(init.method==='POST'){const body=JSON.parse(init.body);amount=body.threshold_amount;channel=body.notification_channel;}return reply(url,alert());}
  if(url===responsesUrl)return reply(url,{error:{code:'project_spend_limit_exceeded',message:'PRIVATE_PROVIDER_MESSAGE'}},429);
  throw Error('UNAPPROVED_ENDPOINT');
 });
 const claimAttempt=jest.fn(async(input:any)=>{if(alertClaims.has(input.trialId))return {claimed:false};alertClaims.add(input.trialId);return {...input,claimed:true,attempt:1};});
 const claimInferenceAttempt=jest.fn(async(input:any)=>{if(inferenceClaimed)return {claimed:false};inferenceClaimed=true;reserved+=input.reservedUsdMicros;return {...input,claimed:true,attempt:1,cumulativeReservedUsdMicros:reserved};});
 return {projectId,adminKey:'sk-admin-synthetic-secret',inferenceKey:'sk-proj-synthetic-secret',expectedAlertId:alertId,trialId:'c'.repeat(32),fetch:fetcher,claimAttempt,claimInferenceAttempt,now:()=>time,wait:jest.fn(async(ms:number)=>{time+=ms;}),
  trackedSpend:{source:'dashboard',projectId,currency:'USD',monthStartMs,observedAtMs:start,incurredUsdMicros:10000},
  state:()=>({cap,amount,channel,reserved}),setCap:(value:number)=>{cap=value;},setAmount:(value:number)=>{amount=value;},setChannel:(value:any)=>{channel=value;},setExtra:()=>{inventoryExtra=true;},advance:(ms:number)=>{time+=ms;}};
}
test('one exact project429 is proven only after both cap and alert restored; no warmup or costs call',async()=>{
 const f=fixture(),result=await runProviderSpendLimitBlockTrial(f);
 expect(result).toMatchObject({result:'PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED',restorationVerified:true,finalCapUsdCents:2000,finalAlertUsdCents:2000,
  attempts:{modelRequests:1,normalRequests:0,costsRequests:0},blockTrial:{result:'PROVIDER_CAP_BLOCK_VERIFIED',httpStatus:429,providerError:'project_spend_limit_exceeded',attempts:{normal:0,blocked:1},restorationVerified:true}});
 const requests=f.fetch.mock.calls,posts=requests.filter(([,init])=>init.method==='POST');
 expect(posts.map(([url])=>url)).toEqual([alertUrl,capUrl,responsesUrl,capUrl,alertUrl]);
 const modelBody=JSON.parse(posts.find(([url])=>url===responsesUrl)![1].body);
 expect(modelBody.input.length).toBeLessThan(128);expect(modelBody.input).not.toContain('test test');expect(modelBody).toMatchObject({model:'gpt-5.6-terra',max_output_tokens:128,store:false,stream:false,tools:[]});
 expect(requests.every(([url,init])=>[capUrl,listUrl,alertUrl,responsesUrl].includes(url)&&init.redirect==='error')).toBe(true);
 expect(f.claimAttempt.mock.calls[0][0]).toMatchObject({phase:'spend-limit-block-with-alert',modelRequests:1,normalRequests:0,reservedUsdMicros:83456});
 expect(f.claimInferenceAttempt.mock.calls[0][0]).toMatchObject({phase:'blocked',reservedUsdMicros:83456});expect(f.state().reserved).toBe(333824);
 expect(JSON.stringify(result)).not.toContain('PRIVATE_PROVIDER_MESSAGE');expect(JSON.stringify(result)).not.toContain('PRIVATE_SUBJECT');
});
test.each(['missing','stale','low','project','month'])('invalid tracked spend %s stops before any network or alert change',async kind=>{
 const f=fixture();if(kind==='missing')f.trackedSpend=undefined as any;if(kind==='stale')f.trackedSpend.observedAtMs=start-60001;if(kind==='low')f.trackedSpend.incurredUsdMicros=9999;if(kind==='project')f.trackedSpend.projectId='proj_other';if(kind==='month')f.trackedSpend.monthStartMs=Date.UTC(2026,9,1);
 expect((await runProviderSpendLimitBlockTrial(f)).reason).toBe('TRACKED_SPEND_NOT_PROVEN');expect(f.fetch).not.toHaveBeenCalled();expect(f.claimAttempt).not.toHaveBeenCalled();
});
test('spend evidence becoming stale during durable outer claim stops before alert POST',async()=>{
 const f=fixture(),original=f.claimAttempt.getMockImplementation()!;f.claimAttempt.mockImplementationOnce(async input=>{const receipt=await original(input);f.advance(60001);return receipt;});
 expect((await runProviderSpendLimitBlockTrial(f)).reason).toBe('TRACKED_SPEND_NOT_PROVEN');expect(f.fetch.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});
test('global inference claim preserves sole request despite a new wrapper trialId',async()=>{
 const f=fixture();expect((await runProviderSpendLimitBlockTrial(f)).result).toBe('PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED');f.trialId='d'.repeat(32);
 const again=await runProviderSpendLimitBlockTrial(f);expect(again.blockTrial.reason).toBe('ATTEMPT_NOT_CLAIMED');expect(again.restorationVerified).toBe(true);
 expect(f.fetch.mock.calls.filter(([url])=>url===responsesUrl)).toHaveLength(1);expect(f.state().cap).toBe(2000);expect(f.state().amount).toBe(2000);
});
test('excess cumulative reserve refuses model/cap lower and restores the alert',async()=>{
 const f=fixture();f.claimInferenceAttempt.mockImplementationOnce(async input=>({...input,claimed:true,attempt:1,cumulativeReservedUsdMicros:1000001}));
 const result=await runProviderSpendLimitBlockTrial(f);expect(result.blockTrial.reason).toBe('ATTEMPT_NOT_CLAIMED');expect(result.restorationVerified).toBe(true);
 expect(f.fetch.mock.calls.filter(([url,init])=>url===responsesUrl||url===capUrl&&init.method==='POST')).toHaveLength(0);expect(f.state().amount).toBe(2000);
});
test.each([[429,'rate_limit_exceeded'],[429,'organization_spend_limit_exceeded'],[429,'insufficient_quota'],[500,'project_spend_limit_exceeded']])('HTTP%s/%s cannot pass the project block proof',async(status,code)=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===responsesUrl?reply(url,{error:{code,message:'PRIVATE'}},Number(status)):original(url,init));
 const result=await runProviderSpendLimitBlockTrial(f);expect(result.result).toBe('NOT_PROVEN');expect(result.restorationVerified).toBe(true);expect(result.attempts.modelRequests).toBe(1);expect(f.fetch.mock.calls.filter(([url])=>url===responsesUrl)).toHaveLength(1);
});
test('successful model response during low cap is inconclusive, never retried or output',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===responsesUrl?reply(url,{model:'gpt-5.6-terra',usage:{input_tokens:50,output_tokens:2},output:[{text:'PRIVATE_OUTPUT'}]}):original(url,init));
 const result=await runProviderSpendLimitBlockTrial(f);expect(result).toMatchObject({result:'NOT_PROVEN',restorationVerified:true,attempts:{modelRequests:1}});expect(JSON.stringify(result)).not.toContain('PRIVATE_OUTPUT');
});
test('inactive cap never consumes model attempt and both settings restore',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>{const response=await original(url,init);if(url===capUrl){const body=await response.json();body.enforcement.status='inactive';return reply(url,body);}return response;});
 const result=await runProviderSpendLimitBlockTrial(f);expect(result.blockTrial.reason).toBe('ENFORCEMENT_NOT_OBSERVED');expect(result.restorationVerified).toBe(true);expect(result.attempts.modelRequests).toBe(0);expect(f.wait).toHaveBeenCalledTimes(4);
});
test('model timeout consumes exactly one attempt and restores both settings',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===responsesUrl?new Promise<never>(()=>{}):original(url,init));
  const pending=runProviderSpendLimitBlockTrial(f);await jest.advanceTimersByTimeAsync(30000);const result=await pending;
  expect(result).toMatchObject({result:'NOT_PROVEN',restorationVerified:true,attempts:{modelRequests:1},blockTrial:{reason:'OPERATION_TIMEOUT'}});expect(f.state()).toMatchObject({cap:2000,amount:2000});
 }finally{jest.useRealTimers();}
});
test('uncertain cap lower never raises alert based on transient baseline20',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1?new Promise<never>(()=>{}):original(url,init));
  const pending=runProviderSpendLimitBlockTrial(f);await jest.advanceTimersByTimeAsync(8000);
  expect(await pending).toMatchObject({result:'BLOCKED',reason:'CAP_WRITE_UNCERTAIN',restorationVerified:false,attempts:{alertRestoreWrites:0,modelRequests:0}});expect(f.state().amount).toBe(1);
 }finally{jest.useRealTimers();}
});
test('failed cap restoration forbids alert restoration above currentcap',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000?reply(url,{error:{}},503):original(url,init));
 expect(await runProviderSpendLimitBlockTrial(f)).toMatchObject({result:'BLOCKED',reason:'CAP_NOT_RESTORED',attempts:{alertRestoreWrites:0,modelRequests:1}});expect(f.state()).toMatchObject({cap:1,amount:1});
});
test('concurrent channel changes are not overwritten',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{const response=await original(url,init);if(url===responsesUrl)f.setChannel({type:'email',recipients:[],subject_prefix:'PRIVATE_CONCURRENT'});return response;});
 const result=await runProviderSpendLimitBlockTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'CONCURRENT_ALERT_CHANGE',attempts:{alertRestoreWrites:0}});expect(JSON.stringify(result)).not.toContain('PRIVATE_CONCURRENT');
});
test('both keys are excluded from alert/cap/model request IDs and all output',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{const response=await original(url,init);response.headers.set('x-request-id','req_'+(url===responsesUrl?f.adminKey:f.inferenceKey));return response;});
 const result=await runProviderSpendLimitBlockTrial(f),text=JSON.stringify(result);expect(result.result).toBe('PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED');expect(text).not.toContain(f.adminKey);expect(text).not.toContain(f.inferenceKey);
 expect(result.stageReceipts.every((receipt:any)=>receipt.requestId===null)).toBe(true);
});
test('admin key cannot be reused as inference credential',async()=>{
 const f=fixture();f.inferenceKey=f.adminKey;expect((await runProviderSpendLimitBlockTrial(f)).reason).toBe('CONFIG_INVALID');expect(f.fetch).not.toHaveBeenCalled();
});
test('explicit observed-state mode needs no cost snapshot, preservesUNKNOWN and claims both boundaries',async()=>{
 const f=fixture();f.trackedSpend=undefined as any;
 const result=await runProviderSpendLimitBlockTrial({...f,requireObservedBlockingState:true});
 expect(result).toMatchObject({result:'PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED',restorationVerified:true,attempts:{modelRequests:1,normalRequests:0},eligibility:{basis:'provider_current_blocking_state',costStatus:'UNKNOWN',observedBlockingStateRequired:true},blockTrial:{blockingStateEvidence:{costStatus:'UNKNOWN',thresholdUsdCents:1,enforcement:'enforcing'}}});
 expect(f.claimAttempt.mock.calls[0][0].requireObservedBlockingState).toBe(true);expect(f.claimInferenceAttempt.mock.calls[0][0].requireObservedBlockingState).toBe(true);
 expect(f.state()).toMatchObject({cap:2000,amount:2000,reserved:333824});expect(JSON.stringify(result)).not.toContain('incurredUsdMicros');
});
test('observed-state wrapper never infers blocking from an inactive low cap',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.trackedSpend=undefined as any;
 f.fetch.mockImplementation(async(url,init)=>{const response=await original(url,init);if(url===capUrl){const raw=await response.json();raw.enforcement.status='inactive';return reply(url,raw);}return response;});
 const result=await runProviderSpendLimitBlockTrial({...f,requireObservedBlockingState:true});
 expect(result.blockTrial.reason).toBe('ENFORCEMENT_NOT_OBSERVED');expect(result.attempts.modelRequests).toBe(0);expect(result.restorationVerified).toBe(true);expect(f.wait).toHaveBeenCalledTimes(4);
});
test('invalid opt-in or outer claim missing mode cannot change an alert',async()=>{
 const f=fixture();expect((await runProviderSpendLimitBlockTrial({...f,requireObservedBlockingState:'true'})).reason).toBe('CONFIG_INVALID');expect(f.fetch).not.toHaveBeenCalled();
 const g=fixture();g.trackedSpend=undefined as any;g.claimAttempt.mockImplementationOnce(async input=>({...input,claimed:true,attempt:1,requireObservedBlockingState:undefined}));
 expect((await runProviderSpendLimitBlockTrial({...g,requireObservedBlockingState:true})).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(g.fetch.mock.calls.every(([,init])=>init.method==='GET')).toBe(true);
});
