export {};
const {runProviderCapReductionTrial} = require('../../scripts/providerCapReductionTrial.cjs');
const projectId='proj_synthetic',capUrl='https://api.openai.com/v1/organization/projects/'+projectId+'/spend_limit';
const reply=(body:unknown,status=200,url=capUrl)=>{const r=new Response(JSON.stringify(body),{status,headers:{'x-request-id':'req_synthetic'}});Object.defineProperty(r,'url',{value:url});return r;};
const cap=(amount:number)=>({object:'project.spend_limit',project_id:projectId,currency:'USD',interval:'month',threshold_amount:amount,enforcement:{status:'inactive'}});
function fixture(){
 let amount=2000;const claims=new Set<string>();
 const fetcher=jest.fn(async(url:string,init:any)=>{if(url!==capUrl)throw Error('UNEXPECTED_ENDPOINT');if(init.method==='POST')amount=JSON.parse(init.body).threshold_amount;return reply(cap(amount));});
 const claimAttempt=jest.fn(async(input:any)=>{if(claims.has(input.trialId))return {claimed:false};claims.add(input.trialId);return {...input,claimed:true,attempt:1};});
 return {projectId,adminKey:'sk-admin-synthetic-secret-never-real',trialId:'a'.repeat(32),targetUsdCents:1,fetch:fetcher,claimAttempt,
  setCap:(n:number)=>{amount=n;},getCap:()=>amount};
}
test('one lower/readback/restore roundtrip has zero inference/costs calls and exact fixed endpoint',async()=>{
 const f=fixture(),result=await runProviderCapReductionTrial(f);
 expect(result).toMatchObject({result:'CAP_REDUCTION_ROUND_TRIP_PASS',lowerConfirmed:true,restorationVerified:true,finalUsdCents:2000,
  attempts:{capReads:5,lowerWrites:1,restoreWrites:1,modelRequests:0,costsRequests:0}});
 expect(f.fetch.mock.calls.map(([,init])=>init.method)).toEqual(['GET','GET','POST','GET','GET','POST','GET']);
 for(const [url,init] of f.fetch.mock.calls){expect(url).toBe(capUrl);expect(init.redirect).toBe('error');expect(init.signal).toBeInstanceOf(AbortSignal);}
 expect(f.claimAttempt.mock.calls[0][0]).toMatchObject({phase:'cap-reduction',modelRequests:0,baselineUsdCents:2000,targetUsdCents:1});
});
test.each([1,100,1999])('approved target %i can be attempted once; same claim is not replayed',async target=>{
 const f=fixture();f.targetUsdCents=target;expect((await runProviderCapReductionTrial(f)).result).toBe('CAP_REDUCTION_ROUND_TRIP_PASS');
 expect((await runProviderCapReductionTrial(f)).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(f.fetch.mock.calls.filter(([,init])=>init.method==='POST')).toHaveLength(2);
});
test.each([0,2000,2001,-1,1.5,'1',NaN])('invalid target %s produces no claim or network',async target=>{
 const f=fixture(),result=await runProviderCapReductionTrial({...f,targetUsdCents:target});expect(result.reason).toBe('CONFIG_INVALID');expect(f.fetch).not.toHaveBeenCalled();expect(f.claimAttempt).not.toHaveBeenCalled();
});
test('wrong baseline, admin key, project, trialId or receipt fails closed',async()=>{
 for(const change of [{adminKey:'sk-proj-synthetic'}, {projectId:'proj_bad/path'}, {trialId:'user-private-string'}]){const f=fixture();expect((await runProviderCapReductionTrial({...f,...change})).reason).toBe('CONFIG_INVALID');expect(f.fetch).not.toHaveBeenCalled();}
 const f=fixture();f.setCap(1999);expect((await runProviderCapReductionTrial(f)).reason).toBe('BASELINE_CHANGED');expect(f.claimAttempt).not.toHaveBeenCalled();
 const g=fixture();g.claimAttempt.mockImplementationOnce(async(input:any)=>({...input,claimed:true,attempt:1,targetUsdCents:2}));expect((await runProviderCapReductionTrial(g)).reason).toBe('ATTEMPT_NOT_CLAIMED');expect(g.fetch).toHaveBeenCalledTimes(1);
});
test('concurrent change while durable claim is written prevents lower POST',async()=>{
 const f=fixture();f.claimAttempt.mockImplementationOnce(async(input:any)=>{f.setCap(2500);return {...input,claimed:true,attempt:1};});
 const result=await runProviderCapReductionTrial(f);expect(result.reason).toBe('BASELINE_CHANGED');expect(result.attempts.lowerWrites).toBe(0);expect(f.getCap()).toBe(2500);
});
test('minimum HTTP400 keeps safe parameter/message evidence, makes no models call and does not overwrite20',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>init.method==='POST'?reply({error:{type:'invalid_request_error',param:'threshold_amount',message:'The minimum spend limit is USD 1.00.'}},400):original(url,init));
 const result=await runProviderCapReductionTrial(f);
 expect(result).toMatchObject({result:'BLOCKED',reason:'LOWER_WRITE_UNCERTAIN',primaryReason:'CAP_HTTP_REJECTED',finalUsdCents:2000,restorationVerified:false,attempts:{lowerWrites:1,restoreWrites:0,modelRequests:0}});
 expect(result.stageReceipts.find((r:any)=>r.stage==='lower')).toMatchObject({httpStatus:400,providerType:'invalid_request_error',providerParam:'threshold_amount',safeMessage:'The minimum spend limit is USD 1.00.'});
});
test('unexpected later cap is never overwritten; operator reconciliation required',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;let lowReads=0;
 f.fetch.mockImplementation(async(url,init)=>{if(init.method==='GET'&&f.getCap()===1&&++lowReads===2)f.setCap(1000);return original(url,init);});
 const result=await runProviderCapReductionTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'CONCURRENT_CAP_CHANGE',finalUsdCents:1000,attempts:{restoreWrites:0}});expect(f.getCap()).toBe(1000);
});
test('already restored20 is only read; no extra restore POST',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;let lowReads=0;
 f.fetch.mockImplementation(async(url,init)=>{if(init.method==='GET'&&f.getCap()===1&&++lowReads===2)f.setCap(2000);return original(url,init);});
 expect(await runProviderCapReductionTrial(f)).toMatchObject({result:'CAP_REDUCTION_ROUND_TRIP_PASS',restorationVerified:true,attempts:{restoreWrites:0}});
});
test('restore HTTP failure remains blocked without retry',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>init.method==='POST'&&JSON.parse(init.body).threshold_amount===2000?reply({error:{message:'PRIVATE_RESTORE'}},503):original(url,init));
 const result=await runProviderCapReductionTrial(f);expect(result).toMatchObject({reason:'RESTORE_NOT_VERIFIED',restorationVerified:false,attempts:{restoreWrites:1}});expect(JSON.stringify(result)).not.toContain('PRIVATE_RESTORE');
});
test('lower timeout may already have applied; restore20 but keep original uncertainty',async()=>{
 jest.useFakeTimers();try{
  const f=fixture(),original=f.fetch.getMockImplementation()!;
  f.fetch.mockImplementation(async(url,init)=>{if(init.method==='POST'&&JSON.parse(init.body).threshold_amount===1){f.setCap(1);return new Promise<never>(()=>{});}return original(url,init);});
  const pending=runProviderCapReductionTrial(f);await jest.advanceTimersByTimeAsync(8000);
  expect(await pending).toMatchObject({reason:'LOWER_WRITE_UNCERTAIN',primaryReason:'OPERATION_TIMEOUT',finalUsdCents:2000,restorationVerified:false,attempts:{lowerWrites:1,restoreWrites:1}});
 }finally{jest.useRealTimers();}
});
test.each(['redirect','oversized','malformed','wrong-project'])('%s baseline response is rejected before claim',async kind=>{
 const f=fixture();f.fetch.mockImplementationOnce(async()=>{if(kind==='oversized'){const r=new Response('x'.repeat(65537));Object.defineProperty(r,'url',{value:capUrl});return r;}if(kind==='malformed'){const r=new Response('{');Object.defineProperty(r,'url',{value:capUrl});return r;}return reply({...cap(2000),...(kind==='wrong-project'?{project_id:'proj_other'}:{})},200,kind==='redirect'?'https://example.invalid':capUrl);});
 expect((await runProviderCapReductionTrial(f)).result).toBe('BLOCKED');expect(f.claimAttempt).not.toHaveBeenCalled();expect(f.fetch).toHaveBeenCalledTimes(1);
});
test('bad successful lower schema or amount cannot claim successful restoration',async()=>{
 for(const lowerBody of [{},cap(2000)]){
  const f=fixture(),original=f.fetch.getMockImplementation()!;f.fetch.mockImplementation(async(url,init)=>init.method==='POST'?reply(lowerBody):original(url,init));
  expect(await runProviderCapReductionTrial(f)).toMatchObject({reason:'LOWER_WRITE_UNCERTAIN',restorationVerified:false,finalUsdCents:2000});
 }
});
test('no secret body, error or request-id escapes; known secrets redacted in constrained400 text',async()=>{
 const f=fixture(),original=f.fetch.getMockImplementation()!;
 f.fetch.mockImplementation(async(url,init)=>{if(init.method!=='POST')return original(url,init);const r=reply({error:{type:'invalid_request_error',param:'threshold_amount',message:'The minimum spend limit is USD 1.00. '+f.adminKey,other:'PRIVATE_BODY'}},400);r.headers.set('x-request-id','req_'+f.adminKey);return r;});
 const result=await runProviderCapReductionTrial(f),text=JSON.stringify(result);expect(text).not.toContain(f.adminKey);expect(text).not.toContain('PRIVATE_BODY');expect(text).toContain('[redacted]');expect(result.stageReceipts.find((r:any)=>r.stage==='lower').requestId).toBeNull();
 const g=fixture();g.fetch.mockRejectedValueOnce(Error('PRIVATE_NETWORK'));expect(JSON.stringify(await runProviderCapReductionTrial(g))).not.toContain('PRIVATE_NETWORK');
});
