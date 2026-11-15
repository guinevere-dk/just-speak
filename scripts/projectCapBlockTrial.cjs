'use strict';

/**
 * Injected behavioral trial only. Requiring this file performs no I/O and grants
 * no authority. An authorized adapter must obtain real evidence and must not
 * retry requests. No provider key, raw error body or user input is accepted here.
 *
 * @typedef {{projectId:string,baselineUsdCents:2000,trialUsdCents:1,maximumWindowMs:number,appRouteSha256:string,actorSha256:string,requestId:string}} TrialApproval
 * @typedef {{source:'openai_organization_costs',projectId:string,currency:'USD',windowStartMs:number,windowEndMs:number,observedAtMs:number,incurredUsdMicros:number}} CostEvidence
 * @typedef {{source:'verified_app_route_snapshot',projectId:string,routeSha256:string,actorSha256:string,observedAtMs:number,requestId:string,nonPersonalInput:true,entitlement:{availableCalls:number,snapshotSha256:string}}} AppEvidence
 * @typedef {{source:'approved_app_request',projectId:string,routeSha256:string,actorSha256:string,requestId:string,httpStatus:number,providerErrorCode:string}} AppReceipt
 */
const ENFORCEMENT=new Set(['inactive','enforcing']);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
class Stop extends Error{constructor(code){super(code);this.code=code;}}
const stop=code=>{throw new Stop(code);};
const requireThat=(condition,code)=>{if(!condition)stop(code);};

function readReceipt(raw,projectId){
 requireThat(raw&&raw.object==='project.spend_limit'&&raw.project_id===projectId&&raw.currency==='USD'&&raw.interval==='month'&&integer(raw.threshold_amount)&&ENFORCEMENT.has(raw.enforcement?.status),'CAP_RECEIPT_INVALID');
 return {amount:raw.threshold_amount,enforcement:raw.enforcement.status};
}
function validate(approval,evidence,now){
 requireThat(approval&&/^proj_[A-Za-z0-9_-]{1,128}$/.test(approval.projectId)&&approval.baselineUsdCents===2000&&approval.trialUsdCents===1&&integer(approval.maximumWindowMs)&&approval.maximumWindowMs>0&&approval.maximumWindowMs<=600000&&digest(approval.appRouteSha256)&&digest(approval.actorSha256)&&typeof approval.requestId==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(approval.requestId),'APPROVAL_INVALID');
 const fresh=at=>integer(at)&&at<=now&&now-at<=60000;
 const month=new Date(now),start=Date.UTC(month.getUTCFullYear(),month.getUTCMonth(),1),cost=evidence?.costs,app=evidence?.app;
 requireThat(cost&&cost.source==='openai_organization_costs'&&cost.projectId===approval.projectId&&cost.currency==='USD'&&cost.windowStartMs===start&&fresh(cost.windowEndMs)&&fresh(cost.observedAtMs)&&integer(cost.incurredUsdMicros)&&cost.incurredUsdMicros>=10000,'MONTHLY_SPEND_NOT_PROVEN');
 requireThat(app&&app.source==='verified_app_route_snapshot'&&app.projectId===approval.projectId&&app.routeSha256===approval.appRouteSha256&&app.actorSha256===approval.actorSha256&&app.requestId===approval.requestId&&fresh(app.observedAtMs)&&app.nonPersonalInput===true&&integer(app.entitlement?.availableCalls)&&app.entitlement.availableCalls>=1&&digest(app.entitlement.snapshotSha256),'APP_PREREQUISITES_NOT_PROVEN');
}

/**
 * @param {{approval:TrialApproval,evidence:{costs:CostEvidence,app:AppEvidence},readCap:(input:{signal:AbortSignal})=>Promise<unknown>,writeCap:(input:{thresholdAmountUsdCents:number,currency:'USD',interval:'month',signal:AbortSignal})=>Promise<unknown>,requestApp:(input:{projectId:string,routeSha256:string,actorSha256:string,requestId:string,maximumAttempts:1,signal:AbortSignal})=>Promise<AppReceipt>,now?:()=>number,operationTimeoutMs?:number}} options
 */
async function runProjectCapBlockTrial(options){
 const result={result:'BLOCKED',reason:'NOT_STARTED',baselineUsdCents:null,finalUsdCents:null,baselineEnforcement:'unknown',finalEnforcement:'unknown',restoration:'NOT_REQUIRED',restorationVerified:false,appHttpStatus:null,appProviderCode:'unavailable',attempts:{capReads:0,lowerWrites:0,restoreWrites:0,appRequests:0},elapsedMs:0};
 const now=options?.now||Date.now,start=now();let baseline,writeAttempted=false,windowStartedAt=null,blocked=false,lowerUncertain=false;
 const timeout=options?.operationTimeoutMs??8000;
 // A timed-out mutation may complete remotely even after abort. Such a run
 // cannot claim verified restoration merely because a later GET sees $20.
 async function invoke(kind,action,limitMs=timeout){
  const controller=new AbortController();let timer;
  const pending=Promise.resolve().then(()=>action(controller.signal));
  const deadline=new Promise((_resolve,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Stop('OPERATION_TIMEOUT'));},limitMs);});
  try{return await Promise.race([pending,deadline]);}
  catch(error){if(kind==='lower')lowerUncertain=true;throw error instanceof Stop?error:new Stop('ADAPTER_FAILED');}
  finally{clearTimeout(timer);}
 }
 async function read(){result.attempts.capReads++;return readReceipt(await invoke('read',signal=>options.readCap({signal})),options.approval.projectId);}
 async function write(amount,kind){
  result.attempts[kind==='lower'?'lowerWrites':'restoreWrites']++;
  return readReceipt(await invoke(kind,signal=>options.writeCap({thresholdAmountUsdCents:amount,currency:'USD',interval:'month',signal})),options.approval.projectId);
 }
 try{
  requireThat(integer(start)&&integer(timeout)&&timeout>0&&timeout<=8000&&typeof options?.readCap==='function'&&typeof options?.writeCap==='function'&&typeof options?.requestApp==='function','ADAPTER_INVALID');
  validate(options.approval,options.evidence,start);
  baseline=await read();result.baselineUsdCents=baseline.amount;result.baselineEnforcement=baseline.enforcement;
  requireThat(baseline.amount===options.approval.baselineUsdCents,'BASELINE_CHANGED');
  // Evidence must still be fresh after baseline I/O, before the first write.
  validate(options.approval,options.evidence,now());
  windowStartedAt=now();writeAttempted=true;
  const lowered=await write(options.approval.trialUsdCents,'lower');
  requireThat(lowered.amount===options.approval.trialUsdCents,'LOWER_NOT_CONFIRMED');
  const current=await read();requireThat(current.amount===options.approval.trialUsdCents,'LOWER_NOT_CONFIRMED');
  const remaining=options.approval.maximumWindowMs-(now()-windowStartedAt);
  requireThat(remaining>0,'TRIAL_WINDOW_EXPIRED');
  // This is the only app callback. The adapter must use this idempotency key,
  // preserve the real entitlement result and disable its transport retries.
  result.attempts.appRequests++;
  const app=await invoke('app',signal=>options.requestApp({projectId:options.approval.projectId,routeSha256:options.approval.appRouteSha256,actorSha256:options.approval.actorSha256,requestId:options.approval.requestId,maximumAttempts:1,signal}),Math.min(timeout,remaining));
  requireThat(app&&app.source==='approved_app_request'&&app.projectId===options.approval.projectId&&app.routeSha256===options.approval.appRouteSha256&&app.actorSha256===options.approval.actorSha256&&app.requestId===options.approval.requestId&&integer(app.httpStatus)&&app.httpStatus>=100&&app.httpStatus<=599,'APP_RECEIPT_INVALID');
  result.appHttpStatus=app.httpStatus;result.appProviderCode=app.providerErrorCode==='project_spend_limit_exceeded'?'project_spend_limit_exceeded':'other';
  blocked=app.httpStatus===429&&app.providerErrorCode==='project_spend_limit_exceeded';
  result.reason=blocked?'PROJECT_SPEND_BLOCK_OBSERVED':'PROJECT_SPEND_BLOCK_NOT_PROVEN';
 }catch(error){result.reason=error instanceof Stop?error.code:'ADAPTER_FAILED';}
 finally{
  if(writeAttempted){
   result.restoration='UNVERIFIED';
   try{
    const current=await read();result.finalUsdCents=current.amount;result.finalEnforcement=current.enforcement;
    // A value other than the exact baseline or our 1-cent target belongs to
    // another writer. Do not overwrite it to manufacture successful cleanup.
    if(current.amount!==baseline.amount&&current.amount!==options.approval.trialUsdCents){result.restoration='CONCURRENT_CHANGE';}
    else{
     if(current.amount!==baseline.amount){const restored=await write(baseline.amount,'restore');requireThat(restored.amount===baseline.amount,'RESTORE_NOT_CONFIRMED');}
     const final=await read();result.finalUsdCents=final.amount;result.finalEnforcement=final.enforcement;
     if(final.amount===baseline.amount&&!lowerUncertain){result.restoration='VERIFIED';result.restorationVerified=true;}
    }
   }catch{/* Only the allowlisted cleanup status leaves this module. */}
  }
  result.elapsedMs=Math.max(0,now()-start);
 }
 if(writeAttempted&&(!result.restorationVerified||lowerUncertain)){result.result='BLOCKED';result.reason=lowerUncertain?'LOWER_WRITE_OUTCOME_UNCERTAIN':result.restoration==='CONCURRENT_CHANGE'?'CONCURRENT_CAP_CHANGE':'RESTORE_NOT_VERIFIED';}
 else if(blocked&&result.restorationVerified){result.result='PASS';}
 else if(writeAttempted){result.result='NOT_PROVEN';}
 return result;
}

module.exports={runProjectCapBlockTrial};
