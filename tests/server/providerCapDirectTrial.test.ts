export {};
const {runProviderWarmup,runProviderBlockTrial,createTrialPayload,sanitizeCapErrorMessage}=require('../../scripts/providerCapDirectTrial.cjs');
const now=Date.UTC(2026,10,15),project='proj_synthetic',capUrl='https://api.openai.com/v1/organization/projects/'+project+'/spend_limit',inferenceUrl='https://api.openai.com/v1/responses';
const reply=(url:string,value:unknown,status=200)=>{const r=new Response(JSON.stringify(value),{status,headers:{'x-request-id':'req_synthetic'}});Object.defineProperty(r,'url',{value:url});return r;};
const receipt=(amount:number)=>({object:'project.spend_limit',currency:'USD',interval:'month',threshold_amount:amount,enforcement:{status:amount===1?'enforcing':'inactive'}});
function fixture(){
 let amount=2000,total=0;const phases=new Set<string>();
 const fetcher=jest.fn(async(url:string,init:any)=>{
  if(url===capUrl){if(init.method==='POST')amount=JSON.parse(init.body).threshold_amount;return reply(url,receipt(amount));}
  return amount===1?reply(url,{error:{code:'project_spend_limit_exceeded',message:'NEVER_REPORT_PRIVATE'}},429):reply(url,{model:'gpt-5.6-terra',output:[{private:'NEVER_REPORT_GENERATED_TEXT'}],usage:{input_tokens:6000,output_tokens:2,input_tokens_details:{cached_tokens:0}}});
 });
 const claimAttempt=jest.fn(async(input:any)=>{if(phases.has(input.phase))return {claimed:false};phases.add(input.phase);total+=input.reservedUsdMicros;return {...input,claimed:true,attempt:1,cumulativeReservedUsdMicros:total};});
 return {projectId:project,adminKey:'sk-admin-synthetic-never-real',inferenceKey:'sk-proj-synthetic-never-real',nonce:'a'.repeat(32),fetch:fetcher,claimAttempt,now:()=>now,
  trackedSpend:{source:'dashboard',projectId:project,currency:'USD',monthStartMs:Date.UTC(2026,10,1),observedAtMs:now,incurredUsdMicros:10000},setCap:(n:number)=>{amount=n;},getCap:()=>amount};
}
test('explicit observed-blocking-state mode accepts no fabricated cost evidence and binds its claim',async()=>{
 const f=fixture();f.trackedSpend=undefined as any;
 const result=await runProviderBlockTrial({...f,requireObservedBlockingState:true});
 expect(result).toMatchObject({result:'PROVIDER_CAP_BLOCK_VERIFIED',attempts:{normal:0,blocked:1},blockingStateEvidence:{basis:'provider_current_blocking_state',costStatus:'UNKNOWN',observedAtMs:now,thresholdUsdCents:1,enforcement:'enforcing'}});
 expect(f.claimAttempt.mock.calls[0][0]).toMatchObject({requireObservedBlockingState:true,reservedUsdMicros:83456});
 expect(f.fetch.mock.calls.filter(([url])=>url===inferenceUrl)).toHaveLength(1);expect(JSON.stringify(result)).not.toContain('incurredUsdMicros');
});
test.each([undefined,false])('default/false mode %s still requires tracked spend before any request',async mode=>{
 const f=fixture();f.trackedSpend=undefined as any;
 expect((await runProviderBlockTrial({...f,requireObservedBlockingState:mode})).reason).toBe('TRACKED_SPEND_NOT_PROVEN');expect(f.fetch).not.toHaveBeenCalled();
});
test('observed-state mode refuses normal calls, invalid flags, missing receipt binding and excessive budget',async()=>{
 const normal=fixture();expect((await runProviderWarmup({...normal,requireObservedBlockingState:true})).reason).toBe('CONFIG_INVALID');expect(normal.fetch).not.toHaveBeenCalled();
 const invalid=fixture();expect((await runProviderBlockTrial({...invalid,requireObservedBlockingState:'true'})).reason).toBe('CONFIG_INVALID');expect(invalid.fetch).not.toHaveBeenCalled();
 for(const mutation of [{requireObservedBlockingState:undefined},{cumulativeReservedUsdMicros:1000001}]){
  const f=fixture();f.trackedSpend=undefined as any;f.claimAttempt.mockImplementationOnce(async(input:any)=>({...input,claimed:true,attempt:1,cumulativeReservedUsdMicros:83456,...mutation}));
  expect((await runProviderBlockTrial({...f,requireObservedBlockingState:true})).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(f.fetch.mock.calls.some(([,init])=>init.method==='POST')).toBe(false);
 }
});
test('observed-state mode never dispatches if1cent remains inactive through four polls',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!,wait=jest.fn(async()=>{});f.trackedSpend=undefined as any;
 f.fetch.mockImplementation(async(url,init)=>{const response=await original(url,init);if(url===capUrl){const raw=await response.json();raw.enforcement.status='inactive';return reply(url,raw);}return response;});
 const result=await runProviderBlockTrial({...f,requireObservedBlockingState:true,wait});
 expect(result).toMatchObject({reason:'ENFORCEMENT_NOT_OBSERVED',restorationVerified:true,attempts:{blocked:0},blockingStateEvidence:{observedAtMs:null,thresholdUsdCents:null,enforcement:'unknown',costStatus:'UNKNOWN'}});
 expect(wait).toHaveBeenCalledTimes(4);expect(f.fetch.mock.calls.some(([url])=>url===inferenceUrl)).toBe(false);
});
test('unexpected successful response in observed-state mode is NOT_PROVEN, reserved and restored',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.trackedSpend=undefined as any;
 f.fetch.mockImplementation(async(url,init)=>url===inferenceUrl?reply(url,{model:'gpt-5.6-terra',usage:{input_tokens:50,output_tokens:2}}):original(url,init));
 expect(await runProviderBlockTrial({...f,requireObservedBlockingState:true})).toMatchObject({result:'NOT_PROVEN',restorationVerified:true,attempts:{blocked:1},reservedUsdMicros:83456,blockingStateEvidence:{costStatus:'UNKNOWN',enforcement:'enforcing'}});
});
test('payload is fixed, nonpersonal, under byte and conservative cost bounds',()=>{
 const p=createTrialPayload('a'.repeat(32));expect(p.body).toMatchObject({model:'gpt-5.6-terra',reasoning:{effort:'none'},service_tier:'default',max_output_tokens:128,tools:[],store:false,stream:false});
 expect(p.inputBytes+2048).toBeLessThanOrEqual(32768);expect(p.body.input.startsWith('Reply only OK.')).toBe(true);expect(p.body.input.endsWith('test '.repeat(6000))).toBe(true);expect(p.reservedUsdMicros).toBe(83456);expect(p.reservedUsdMicros*2).toBeLessThan(1000000);
 const blocked=createTrialPayload('a'.repeat(32),'blocked');expect(blocked.inputBytes).toBeLessThan(128);expect(blocked.body.input).not.toContain('test test');
 expect(()=>createTrialPayload('private-user-text')).toThrow('NONCE_INVALID');
});
test('normal call is claimed once, sends explicit project and never changes a cap',async()=>{
 const f=fixture(),r=await runProviderWarmup(f);expect(r).toMatchObject({result:'NORMAL_CALL_VERIFIED',scope:'provider-only',httpStatus:200,baselineUsdCents:2000,usage:{inputTokens:6000,outputTokens:2},attempts:{normal:1,blocked:0,lowerWrites:0,restoreWrites:0}});
 const calls=f.fetch.mock.calls;expect(calls.map(([url,init])=>[url,init.method])).toEqual([[capUrl,'GET'],[inferenceUrl,'POST']]);
 expect(calls[1][1].headers['OpenAI-Project']).toBe(project);expect(calls.every(([,init])=>init.redirect==='error')).toBe(true);expect(f.claimAttempt).toHaveBeenCalledTimes(1);expect(JSON.stringify(r)).not.toMatch(/NEVER_REPORT|sk-admin|sk-proj/);
 const again=await runProviderWarmup(f);expect(again.reason).toBe('ATTEMPT_NOT_CLAIMED');expect(f.fetch.mock.calls.filter(([url])=>url===inferenceUrl)).toHaveLength(1);
 expect(r.requestSha256).toBe(f.claimAttempt.mock.calls[0][0].requestSha256);
});
test('one blocked call observes exact provider error and restores20 despite inactive receipts',async()=>{
 const f=fixture();await runProviderWarmup(f);const r=await runProviderBlockTrial(f);
 expect(r).toMatchObject({result:'PROVIDER_CAP_BLOCK_VERIFIED',providerError:'project_spend_limit_exceeded',httpStatus:429,restorationVerified:true,finalUsdCents:2000,attempts:{normal:0,blocked:1,lowerWrites:1,restoreWrites:1}});expect(f.getCap()).toBe(2000);
 expect(f.fetch.mock.calls.filter(([url])=>url===inferenceUrl)).toHaveLength(2);expect(JSON.stringify(r)).not.toContain('NEVER_REPORT_PRIVATE');
 const again=await runProviderBlockTrial(f);expect(again.reason).toBe('ATTEMPT_NOT_CLAIMED');expect(f.fetch.mock.calls.filter(([url])=>url===inferenceUrl)).toHaveLength(2);
});
test.each(['missing','low','stale','month','project'])('invalid %s tracked spend does not lower or generate',async kind=>{
 const f=fixture();if(kind==='missing')f.trackedSpend=undefined as any;if(kind==='low')f.trackedSpend.incurredUsdMicros=9999;if(kind==='stale')f.trackedSpend.observedAtMs=now-60001;if(kind==='month')f.trackedSpend.monthStartMs=Date.UTC(2026,9,1);if(kind==='project')f.trackedSpend.projectId='proj_other';
 const r=await runProviderBlockTrial(f);expect(r.reason).toBe('TRACKED_SPEND_NOT_PROVEN');expect(f.fetch).not.toHaveBeenCalled();expect(f.claimAttempt).not.toHaveBeenCalled();
});
test.each(['rate_limit_exceeded','organization_spend_limit_exceeded','credit_balance_exhausted','organization_usage_limit_exceeded','insufficient_quota','arbitrary-private-code'])('provider429 %s is not a project cap pass',async code=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===inferenceUrl?reply(url,{error:{code,message:'PRIVATE'}},429):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r.result).toBe('NOT_PROVEN');expect(r.restorationVerified).toBe(true);expect(JSON.stringify(r)).not.toContain('arbitrary-private-code');expect(f.getCap()).toBe(2000);
});
test('a successful response during low cap is inconclusive and still restored without retry',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===inferenceUrl?reply(url,{model:'gpt-5.6-terra',usage:{input_tokens:6000,output_tokens:2}}):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r).toMatchObject({result:'NOT_PROVEN',httpStatus:200,restorationVerified:true,attempts:{blocked:1}});expect(f.getCap()).toBe(2000);
});
test('wrong baseline, excessive cumulative reserve or wrong receipt binding prevent dispatch',async()=>{
 const changed=fixture();changed.setCap(2001);expect((await runProviderWarmup(changed)).reason).toBe('BASELINE_CHANGED');expect(changed.claimAttempt).not.toHaveBeenCalled();
 for(const replacement of [{cumulativeReservedUsdMicros:1000001},{projectId:'proj_other'},{requestSha256:'0'.repeat(64)}]){
  const f=fixture();f.claimAttempt.mockImplementationOnce(async(input:any)=>({...input,claimed:true,attempt:1,cumulativeReservedUsdMicros:83456,...replacement}));
  expect((await runProviderBlockTrial(f)).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(f.fetch).toHaveBeenCalledTimes(1);
 }
});
test('oversized, redirected or invalid responses remain sanitized',async()=>{
 for(const kind of ['oversized','redirected','invalid','throw']){
  const f=fixture();f.fetch.mockImplementationOnce(async()=>{if(kind==='throw')throw Error('SECRET_NATIVE_ERROR');const r=kind==='oversized'?new Response('x'.repeat(65537)):kind==='invalid'?new Response('{bad'):reply(capUrl,receipt(2000));Object.defineProperty(r,'url',{value:kind==='redirected'?'https://other.invalid':capUrl});return r;});
  const r=await runProviderWarmup(f);expect(r.result).toBe('BLOCKED');expect(JSON.stringify(r)).not.toContain('SECRET_NATIVE_ERROR');expect(f.fetch).toHaveBeenCalledTimes(1);
 }
});
test('concurrent changed cap is never overwritten during cleanup',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url===inferenceUrl){f.setCap(3000);return reply(url,{error:{code:'project_spend_limit_exceeded'}},429);}return original(url,init);});
 const r=await runProviderBlockTrial(f);expect(r).toMatchObject({result:'BLOCKED',reason:'CONCURRENT_CAP_CHANGE',restorationVerified:false,finalUsdCents:3000,attempts:{restoreWrites:0}});expect(f.getCap()).toBe(3000);
});
test('failed restoration and unknown late lowering never report verified success',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000)throw Error('PRIVATE_RESTORE');return original(url,init);});
 expect(await runProviderBlockTrial(f)).toMatchObject({result:'BLOCKED',reason:'RESTORE_NOT_VERIFIED',restorationVerified:false});
 jest.useFakeTimers();try{
  const slow=fixture(),normal=slow.fetch.getMockImplementation()!;slow.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1){slow.setCap(1);return new Promise<never>(()=>{});}return normal(url,init);});
  const pending=runProviderBlockTrial(slow);await jest.advanceTimersByTimeAsync(8000);expect(await pending).toMatchObject({result:'BLOCKED',reason:'LOWER_WRITE_UNCERTAIN',finalUsdCents:2000,restorationVerified:false,attempts:{blocked:0,restoreWrites:1}});
 }finally{jest.useRealTimers();}
});
test('generation timeout makes only one request and restores',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===inferenceUrl?new Promise<never>(()=>{}):original(url,init));
  const pending=runProviderBlockTrial(f);await jest.advanceTimersByTimeAsync(30000);expect(await pending).toMatchObject({result:'NOT_PROVEN',reason:'OPERATION_TIMEOUT',restorationVerified:true,attempts:{blocked:1}});expect(f.getCap()).toBe(2000);
 }finally{jest.useRealTimers();}
});

test('request-id cannot echo keys and an admin key cannot be used for inference',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url!==inferenceUrl)return original(url,init);const r=reply(url,{model:'gpt-5.6-terra',usage:{input_tokens:6000,output_tokens:2}});r.headers.set('x-request-id','req_'+f.inferenceKey);return r;});
 const result=await runProviderWarmup(f);expect(result.providerRequestId).toBeNull();expect(JSON.stringify(result)).not.toContain(f.inferenceKey);
 const invalid=fixture();invalid.inferenceKey=invalid.adminKey;expect((await runProviderWarmup(invalid)).reason).toBe('CONFIG_INVALID');expect(invalid.fetch).not.toHaveBeenCalled();
});
test.each(['http','amount','shape'])('unacknowledged lower %s outcome stays uncertain even after20 readback',async kind=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1)return reply(url,kind==='amount'?receipt(2000):{},kind==='http'?503:200);return original(url,init);});
 const r=await runProviderBlockTrial(f);expect(r).toMatchObject({result:'BLOCKED',reason:'LOWER_WRITE_UNCERTAIN',restorationVerified:false,finalUsdCents:2000,attempts:{blocked:0}});
});
test('four successful inactive polls consume no inference request and restore20',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!,wait=jest.fn(async(_ms:number)=>{});
 f.fetch.mockImplementation(async(url,init)=>{const r=await original(url,init);if(url===capUrl&&f.getCap()===1)return reply(url,{...receipt(1),enforcement:{status:'inactive'}});return r;});
 const r=await runProviderBlockTrial({...f,wait});expect(r).toMatchObject({result:'NOT_PROVEN',reason:'ENFORCEMENT_NOT_OBSERVED',restorationVerified:true,attempts:{blocked:0,restoreWrites:1}});expect(wait).toHaveBeenCalledTimes(4);expect(wait.mock.calls.every(([ms])=>ms===15000)).toBe(true);expect(f.fetch.mock.calls.filter(([url])=>url===inferenceUrl)).toHaveLength(0);
});
test('propagation read error stops polling without retry or inference',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!,wait=jest.fn(async(_ms:number)=>{});let lowReads=0;
 f.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='GET'&&f.getCap()===1){lowReads++;if(lowReads===1)return reply(url,{...receipt(1),enforcement:{status:'inactive'}});if(lowReads===2)return reply(url,{error:{code:'rate_limit_exceeded'}},429);}return original(url,init);});
 const r=await runProviderBlockTrial({...f,wait});expect(r).toMatchObject({reason:'CAP_INVALID',restorationVerified:true,attempts:{blocked:0}});expect(wait).toHaveBeenCalledTimes(1);expect(f.getCap()).toBe(2000);
});
test('one successful propagation poll permits the sole blocked request',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!,wait=jest.fn(async(_ms:number)=>{});let lowReads=0;
 f.fetch.mockImplementation(async(url,init)=>{if(url===capUrl&&init.method==='GET'&&f.getCap()===1&&lowReads++===0)return reply(url,{...receipt(1),enforcement:{status:'inactive'}});return original(url,init);});
 const r=await runProviderBlockTrial({...f,wait});expect(r).toMatchObject({result:'PROVIDER_CAP_BLOCK_VERIFIED',restorationVerified:true,attempts:{blocked:1}});expect(wait).toHaveBeenCalledTimes(1);
});

test.each([400,401,403,429])('lower HTTP%s receipt survives cleanup without relaxing the uncertainty guard',async status=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===1?reply(url,{error:{code:status===429?'rate_limit_exceeded':'permission_denied',message:'PRIVATE_BODY '+f.adminKey}},status):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r).toMatchObject({result:'BLOCKED',reason:'LOWER_WRITE_UNCERTAIN',primaryReason:'CAP_INVALID',finalUsdCents:2000,restorationVerified:false,attempts:{blocked:0,restoreWrites:0}});
 expect(r.stageReceipts.find((s:any)=>s.stage==='lower')).toEqual({stage:'lower',method:'POST',httpStatus:status,requestId:'req_synthetic',providerError:status===429?'rate_limit_exceeded':'permission_denied',httpDisposition:'client_rejection',outcome:'response_received',reason:null,providerType:null,providerParam:null,messageClass:'unknown',minimumUsdCents:null});
 expect(r.stageReceipts.map((s:any)=>s.stage)).toEqual(['baseline','lower','restore_inspect','restore_verify']);expect(JSON.stringify(r)).not.toMatch(/PRIVATE_BODY|sk-admin|sk-proj/);
});
test('lower transport failure and invalid response retain different primary reasons and safe receipts',async()=>{
 for(const mode of ['transport','json']){
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>{
   if(url!==capUrl||init.method!=='POST'||JSON.parse(init.body).threshold_amount!==1)return original(url,init);
   if(mode==='transport')throw Error('PRIVATE_NATIVE '+f.adminKey);
   const r=new Response('{PRIVATE_MALFORMED',{status:503,headers:{'x-request-id':'req_synthetic'}});Object.defineProperty(r,'url',{value:url});return r;
  });
  const r=await runProviderBlockTrial(f);expect(r.reason).toBe('LOWER_WRITE_UNCERTAIN');expect(r.primaryReason).toBe(mode==='transport'?'REQUEST_FAILED':'RESPONSE_INVALID');
  expect(r.stageReceipts.find((s:any)=>s.stage==='lower')).toMatchObject({httpStatus:mode==='transport'?null:503,httpDisposition:mode==='transport'?'unknown':'server_error',outcome:mode==='transport'?'no_trusted_response':'response_incomplete',reason:r.primaryReason});expect(JSON.stringify(r)).not.toMatch(/PRIVATE_|sk-admin|sk-proj/);
 }
});
test('restoration failure retains primary block observation separately from cleanup failure',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000?reply(url,{error:{code:'PRIVATE_OTHER'}},503):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r).toMatchObject({result:'BLOCKED',reason:'RESTORE_NOT_VERIFIED',primaryReason:'PROVIDER_BLOCK_OBSERVED',restorationVerified:false});
 expect(r.stageReceipts.find((s:any)=>s.stage==='restore')).toMatchObject({method:'POST',httpStatus:503,httpDisposition:'server_error',providerError:'other'});expect(JSON.stringify(r)).not.toContain('PRIVATE_OTHER');
});
test.each([
 ['The minimum spend limit is USD 1.00.','minimum_limit',100],
 ['The minimum monthly project spend limit is 100 cents.','minimum_limit',100],
 ['threshold_amount must be at least 25 cents.','minimum_limit',25],
 ['The project spend limit amount must be at least $5.00.','minimum_limit',500],
 ['Hard spend limit must be greater than or equal to every spend alert.','spend_alert_floor',null],
 ['Hard spend limit must be greater than or equal to every spend alert','unknown',null],
 ['Hard spend limit must be greater than or equal to every spend alert. 2000','unknown',null],
 ['Hard spend limit must be greater than or equal to every spend alert.\n','unknown',null],
 ['The project spend limit cannot be below current usage.','below_current_usage',null],
 ["The project spend limit cannot exceed the organization's spend limit.",'above_organization_limit',null],
 ['The minimum spend limit is EUR 1.00.','unknown',null],
 ['The minimum spend limit is USD 1.00. PRIVATE_SUFFIX','unknown',null],
 ['Threshold amount must be at least 100.','unknown',null],
 ['The minimum spend limit is USD 1234567.00.','unknown',null],
])('bounded error template %s is classified without copying text',async(message,messageClass,minimumUsdCents)=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{error:{type:'invalid_request_error',param:'threshold_amount',message,code:'invalid_value'}},400):original(url,init));
 const r=await runProviderBlockTrial(f),diagnostic=r.stageReceipts.find((s:any)=>s.stage==='lower');expect(diagnostic).toMatchObject({providerType:'invalid_request_error',providerParam:'threshold_amount',messageClass,minimumUsdCents});expect(r).toMatchObject({reason:'LOWER_WRITE_UNCERTAIN',restorationVerified:false,attempts:{blocked:0}});
});
test('unknown error type/parameter and secret-bearing message stay redacted',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{error:{type:'PRIVATE_TYPE',param:'PRIVATE_PARAM',message:'The minimum spend limit is USD 1.00. '+f.adminKey}},400):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r.stageReceipts.find((s:any)=>s.stage==='lower')).toMatchObject({providerType:'other',providerParam:'other',messageClass:'unknown',minimumUsdCents:null});expect(JSON.stringify(r)).not.toMatch(/PRIVATE_|sk-admin|sk-proj/);
});
test('spend-alert floor with a secret suffix stays unknown and never infers an amount',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{error:{type:'invalid_request_error',param:'threshold_amount',message:'Hard spend limit must be greater than or equal to every spend alert. '+f.adminKey}},400):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r.stageReceipts.find((s:any)=>s.stage==='lower')).toMatchObject({messageClass:'unknown',minimumUsdCents:null});expect(JSON.stringify(r)).not.toContain(f.adminKey);expect(r).toMatchObject({result:'BLOCKED',restorationVerified:false,attempts:{blocked:0}});
});
test.each([
 [{object:'organization.spend_limit'}, {objectKind:'organization'}],
 [{object:'PRIVATE_OBJECT'}, {objectKind:'other',thresholdUsdCents:null}],
 [{currency:'PRIVATE_CURRENCY'}, {currencyIsUSD:false}],
 [{interval:'PRIVATE_INTERVAL'}, {intervalIsMonth:false}],
 [{threshold_amount:2000}, {thresholdEqualsRequested:false,thresholdUsdCents:2000}],
 [{threshold_amount:9007199254740992}, {thresholdIsSafeInteger:false,thresholdUsdCents:null}],
 [{project_id:'proj_private_other'}, {projectIdPresent:true,projectMatches:false}],
 [{enforcement:{status:'PRIVATE_STATE'}}, {enforcement:'other'}],
])('2xx cap mismatch records only structural fields: %p',async(change,expected)=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{...receipt(1),...change}):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r.stageReceipts.find((s:any)=>s.stage==='lower').cap).toMatchObject(expected);expect(r).toMatchObject({result:'BLOCKED',restorationVerified:false,attempts:{blocked:0}});expect(JSON.stringify(r)).not.toMatch(/PRIVATE_|proj_private_other/);
});

function safeMessageInput(message:string){
 const f=fixture();return {url:capUrl,httpStatus:400,projectId:project,keys:[f.adminKey,f.inferenceKey],body:{error:{type:'invalid_request_error',param:'threshold_amount',message}}};
}
test('narrow sanitized diagnostic retains an unrecognized actionable human reason',async()=>{
 const message='Cannot reduce threshold_amount because the billing period is being finalized.';
 expect(sanitizeCapErrorMessage(safeMessageInput(message))).toBe(message);
 const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>url===capUrl&&init.method==='POST'?reply(url,{...safeMessageInput(message).body,private:'NEVER_DUMP_BODY'},400):original(url,init));
 const r=await runProviderBlockTrial(f);expect(r.stageReceipts.find((s:any)=>s.stage==='lower')).toMatchObject({messageClass:'unknown',minimumUsdCents:null,sanitizedMessage:message});expect(JSON.stringify(r)).not.toContain('NEVER_DUMP_BODY');expect(r).toMatchObject({reason:'LOWER_WRITE_UNCERTAIN',restorationVerified:false,attempts:{blocked:0}});
});
test('exported diagnostic function runs alone without module state or network',()=>{
 const standalone=require('vm').runInNewContext('('+sanitizeCapErrorMessage.toString()+')',Object.create(null));
 expect(standalone(safeMessageInput('A readable validation reason.'))).toBe('A readable validation reason.');
});
test('known keys, credential patterns and project/org ids are removed from a bounded message',()=>{
 const f=fixture(),message='Invalid threshold for '+f.adminKey+' '+f.inferenceKey+' sk-unlistedsecret123 Bearer opaquecredential123 proj_example123 org-example123 org_example456.';
 const safe=sanitizeCapErrorMessage(safeMessageInput(message));expect(safe).not.toBeNull();expect(safe).not.toMatch(/sk-|opaquecredential|proj_example|org-example|org_example/);expect(safe).toContain('[redacted]');
});
test.each([
 'Use https://example.invalid/diagnostic',
 'See www.example.invalid',
 'Contact owner@example.invalid',
 'File C:\\Users\\Private\\secret.txt',
 'File C:/Users/Private/secret.txt',
 'File /home/private/secret',
 'File ../private/secret',
 'File private/secret.txt',
 'File ~/private/secret',
 'File %USERPROFILE%/secret',
 'File $HOME/secret',
 'Bearer token\nNext line',
 'Tab\tsecret',
 'Non ASCII \uac00',
 'Unknown opaque '+ 'a'.repeat(48),
 'JWT eyJhbGciOiJub25lIn0.eyJzZWNyZXQiOiJ4In0.signature',
 'x'.repeat(321),
])('unsafe diagnostic is rejected: %s',message=>{
 expect(sanitizeCapErrorMessage(safeMessageInput(message))).toBeNull();
});
test.each(['origin','endpoint','status','type','param','keys'])('diagnostic helper refuses outside-scope %s',kind=>{
 const input=safeMessageInput('A readable validation reason.');
 if(kind==='origin')input.url='https://example.invalid/spend_limit';
 if(kind==='endpoint')input.url=inferenceUrl;
 if(kind==='status')input.httpStatus=503;
 if(kind==='type')input.body.error.type='server_error';
 if(kind==='param')input.body.error.param='api_key';
 if(kind==='keys')input.keys=[];
 expect(sanitizeCapErrorMessage(input)).toBeNull();
});
