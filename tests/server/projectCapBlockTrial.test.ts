export {};
const {runProjectCapBlockTrial}=require('../../scripts/projectCapBlockTrial.cjs');
const trialNow=Date.UTC(2026,10,15,1),projectId='proj_synthetic',route='a'.repeat(64),actor='b'.repeat(64),requestId='synthetic-request-00001';
const cap=(amount:number,status='inactive')=>({object:'project.spend_limit',project_id:projectId,threshold_amount:amount,currency:'USD',interval:'month',enforcement:{status}});
function fixture(){
 let amount=2000;
 const approval={projectId,baselineUsdCents:2000,trialUsdCents:1,maximumWindowMs:600000,appRouteSha256:route,actorSha256:actor,requestId};
 const evidence={costs:{source:'openai_organization_costs',projectId,currency:'USD',windowStartMs:Date.UTC(2026,10,1),windowEndMs:trialNow,observedAtMs:trialNow,incurredUsdMicros:10000},app:{source:'verified_app_route_snapshot',projectId,routeSha256:route,actorSha256:actor,observedAtMs:trialNow,requestId,nonPersonalInput:true,entitlement:{availableCalls:3,snapshotSha256:'c'.repeat(64)}}};
 const readCap=jest.fn(async()=>cap(amount)),writeCap=jest.fn(async(input:any)=>{amount=input.thresholdAmountUsdCents;return cap(amount);});
 const requestApp=jest.fn(async()=>({source:'approved_app_request',projectId,routeSha256:route,actorSha256:actor,requestId,httpStatus:429,providerErrorCode:'project_spend_limit_exceeded'}));
 return {approval,evidence,readCap,writeCap,requestApp,now:()=>trialNow,setCap:(n:number)=>{amount=n;},getCap:()=>amount};
}

test('import exports a harness, makes no calls, and requires injected real evidence',()=>{
 expect(Object.keys(require('../../scripts/projectCapBlockTrial.cjs'))).toEqual(['runProjectCapBlockTrial']);
 const f=fixture();expect(f.readCap).not.toHaveBeenCalled();expect(f.writeCap).not.toHaveBeenCalled();expect(f.requestApp).not.toHaveBeenCalled();
});

test('one approved app request observes explicit project rejection and exact baseline restoration',async()=>{
 const f=fixture(),result=await runProjectCapBlockTrial(f);
 expect(result).toMatchObject({result:'PASS',reason:'PROJECT_SPEND_BLOCK_OBSERVED',baselineUsdCents:2000,finalUsdCents:2000,baselineEnforcement:'inactive',finalEnforcement:'inactive',restoration:'VERIFIED',restorationVerified:true,appHttpStatus:429,appProviderCode:'project_spend_limit_exceeded',attempts:{lowerWrites:1,restoreWrites:1,appRequests:1}});
 expect(f.writeCap.mock.calls.map(([input])=>input.thresholdAmountUsdCents)).toEqual([1,2000]);
 expect(f.requestApp).toHaveBeenCalledTimes(1);expect(f.requestApp).toHaveBeenCalledWith(expect.objectContaining({projectId,routeSha256:route,actorSha256:actor,requestId,maximumAttempts:1}));expect(f.getCap()).toBe(2000);
 expect(JSON.stringify(result)).not.toContain(projectId);expect(JSON.stringify(result)).not.toContain(requestId);
});

test.each(['spend','month','freshness','project','route','actor','entitlement','personal','request','maximum'])('invalid %s evidence prevents every mutation and app call',async kind=>{
 const f=fixture();
 if(kind==='spend')f.evidence.costs.incurredUsdMicros=9999;
 if(kind==='month')f.evidence.costs.windowStartMs=Date.UTC(2026,9,1);
 if(kind==='freshness')f.evidence.costs.observedAtMs=trialNow-60001;
 if(kind==='project')f.evidence.costs.projectId='proj_other';
 if(kind==='route')f.evidence.app.routeSha256='d'.repeat(64);
 if(kind==='actor')f.evidence.app.actorSha256='d'.repeat(64);
 if(kind==='entitlement')f.evidence.app.entitlement.availableCalls=0;
 if(kind==='personal')f.evidence.app.nonPersonalInput=false;
 if(kind==='request')f.evidence.app.requestId='another-request-0001';
 if(kind==='maximum')f.approval.maximumWindowMs=600001;
 const result=await runProjectCapBlockTrial(f);expect(result.result).toBe('BLOCKED');expect(result.restoration).toBe('NOT_REQUIRED');expect(f.writeCap).not.toHaveBeenCalled();expect(f.requestApp).not.toHaveBeenCalled();
});

test.each([[429,'rate_limit_exceeded'],[429,'insufficient_quota'],[200,'project_spend_limit_exceeded'],[500,'project_spend_limit_exceeded']])('HTTP %s / %s cannot pass the behavioral trial',async(status,code)=>{
 const f=fixture();f.requestApp.mockResolvedValueOnce({source:'approved_app_request',projectId,routeSha256:route,actorSha256:actor,requestId,httpStatus:status as number,providerErrorCode:code as string});
 const result=await runProjectCapBlockTrial(f);expect(result.result).toBe('NOT_PROVEN');expect(result.restorationVerified).toBe(true);expect(f.getCap()).toBe(2000);expect(f.requestApp).toHaveBeenCalledTimes(1);
});

test('mismatched app receipt and thrown adapter secrets are sanitized while restoring',async()=>{
 const mismatched=fixture();mismatched.requestApp.mockResolvedValueOnce({source:'approved_app_request',projectId:'proj_other',routeSha256:route,actorSha256:actor,requestId,httpStatus:429,providerErrorCode:'project_spend_limit_exceeded'});
 expect(await runProjectCapBlockTrial(mismatched)).toMatchObject({result:'NOT_PROVEN',reason:'APP_RECEIPT_INVALID',restorationVerified:true});
 const f=fixture();f.requestApp.mockRejectedValueOnce(Error('sk-synthetic-secret /home/private raw-provider-body'));
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'NOT_PROVEN',reason:'ADAPTER_FAILED',restorationVerified:true});expect(JSON.stringify(result)).not.toMatch(/sk-synthetic|private|raw-provider/);
});

test('changed baseline or malformed enforcement never reaches the lower write',async()=>{
 const f=fixture();f.setCap(1999);expect(await runProjectCapBlockTrial(f)).toMatchObject({result:'BLOCKED',reason:'BASELINE_CHANGED'});expect(f.writeCap).not.toHaveBeenCalled();
 const broken=fixture();broken.readCap.mockResolvedValueOnce(cap(2000,'pending'));expect(await runProjectCapBlockTrial(broken)).toMatchObject({result:'BLOCKED',reason:'CAP_RECEIPT_INVALID'});expect(broken.writeCap).not.toHaveBeenCalled();
});

test('evidence that becomes stale during baseline I/O is rejected before mutation',async()=>{
 const f=fixture();let time=trialNow;f.now=()=>time;f.readCap.mockImplementationOnce(async()=>{time+=60001;return cap(2000);});
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'MONTHLY_SPEND_NOT_PROVEN',restoration:'NOT_REQUIRED'});expect(f.writeCap).not.toHaveBeenCalled();expect(f.requestApp).not.toHaveBeenCalled();
});

test('readback failure after lowering still restores without dispatching the app',async()=>{
 const f=fixture();f.readCap.mockResolvedValueOnce(cap(2000)).mockRejectedValueOnce(Error('private-read-error'));
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'NOT_PROVEN',reason:'ADAPTER_FAILED',restorationVerified:true,attempts:{lowerWrites:1,restoreWrites:1,appRequests:0}});expect(f.getCap()).toBe(2000);expect(f.requestApp).not.toHaveBeenCalled();
});

test('a successful restoration POST is insufficient without exact baseline GET readback',async()=>{
 const f=fixture();f.writeCap.mockImplementationOnce(async(input:any)=>{f.setCap(input.thresholdAmountUsdCents);return cap(f.getCap());}).mockResolvedValueOnce(cap(2000));
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'RESTORE_NOT_VERIFIED',restorationVerified:false,finalUsdCents:1});
});

test('concurrent unexpected amount is recorded without a blind restore overwrite',async()=>{
 const f=fixture();f.requestApp.mockImplementationOnce(async()=>{f.setCap(3000);return {source:'approved_app_request',projectId,routeSha256:route,actorSha256:actor,requestId,httpStatus:429,providerErrorCode:'project_spend_limit_exceeded'};});
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'CONCURRENT_CAP_CHANGE',restoration:'CONCURRENT_CHANGE',restorationVerified:false,finalUsdCents:3000});expect(f.writeCap).toHaveBeenCalledTimes(1);expect(f.getCap()).toBe(3000);
});

test('a failed restore can never produce PASS even after the expected rejection',async()=>{
 const f=fixture();f.writeCap.mockImplementationOnce(async(input:any)=>{f.setCap(input.thresholdAmountUsdCents);return cap(f.getCap());}).mockRejectedValueOnce(Error('private-restore-error'));
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'BLOCKED',reason:'RESTORE_NOT_VERIFIED',restorationVerified:false,attempts:{lowerWrites:1,restoreWrites:1,appRequests:1}});expect(JSON.stringify(result)).not.toContain('private-restore-error');
});

test('app timeout aborts one attempt and restores without retry',async()=>{
 jest.useFakeTimers();try{
  const f=fixture();let signal:AbortSignal|undefined;f.requestApp.mockImplementationOnce((input?:any)=>{signal=input.signal;return new Promise<never>(()=>{});});
  const pending=runProjectCapBlockTrial(f);await jest.advanceTimersByTimeAsync(8000);const result=await pending;
  expect(result).toMatchObject({result:'NOT_PROVEN',reason:'OPERATION_TIMEOUT',restorationVerified:true});expect(signal?.aborted).toBe(true);expect(f.requestApp).toHaveBeenCalledTimes(1);expect(f.getCap()).toBe(2000);
 }finally{jest.useRealTimers();}
});

test('lower-write timeout still attempts restoration but cannot certify an unknown late write outcome',async()=>{
 jest.useFakeTimers();try{
  const f=fixture();let signal:AbortSignal|undefined;
  f.writeCap.mockImplementationOnce(async(input:any)=>{f.setCap(input.thresholdAmountUsdCents);signal=input.signal;return new Promise<never>(()=>{});});
  const pending=runProjectCapBlockTrial(f);await jest.advanceTimersByTimeAsync(8000);const result=await pending;
  expect(result).toMatchObject({result:'BLOCKED',reason:'LOWER_WRITE_OUTCOME_UNCERTAIN',restorationVerified:false,finalUsdCents:2000,attempts:{lowerWrites:1,restoreWrites:1,appRequests:0}});expect(signal?.aborted).toBe(true);expect(f.getCap()).toBe(2000);expect(f.requestApp).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});

test('expired trial window prevents the app request and restores immediately',async()=>{
 const f=fixture();let time=trialNow;f.now=()=>time;f.writeCap.mockImplementationOnce(async(input:any)=>{f.setCap(input.thresholdAmountUsdCents);time+=600001;return cap(f.getCap());});
 const result=await runProjectCapBlockTrial(f);expect(result).toMatchObject({result:'NOT_PROVEN',reason:'TRIAL_WINDOW_EXPIRED',restorationVerified:true});expect(f.requestApp).not.toHaveBeenCalled();expect(f.getCap()).toBe(2000);
});
