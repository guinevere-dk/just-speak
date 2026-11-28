'use strict';
// Export-only. No network, environment access, retries or files on import.
// claimAttempt MUST durably claim each phase once, before returning its receipt.
const {createHash}=require('crypto');
const origin='https://api.openai.com/v1',model='gpt-5.6-terra';
const integer=n=>Number.isSafeInteger(n)&&n>=0;
class Stop extends Error{constructor(code){super(code);this.code=code;}}
const check=(ok,code)=>{if(!ok)throw new Stop(code);};
const errorClass=body=>['project_spend_limit_exceeded','organization_spend_limit_exceeded','rate_limit_exceeded','credit_balance_exhausted','organization_usage_limit_exceeded','insufficient_quota','invalid_api_key','permission_denied','insufficient_permissions','invalid_request_error','invalid_value'].includes(body?.error?.code)?body.error.code:'other';
const requestId=(value,keys)=>typeof value==='string'&&/^(req_[A-Za-z0-9_-]{1,156}|[a-f0-9-]{36})$/.test(value)&&!keys.some(key=>value.includes(key))?value:null;
/** Narrow diagnostic only; never returns the provider response body. */
function sanitizeCapErrorMessage({url,httpStatus,body,projectId,keys}={}){
 if(typeof projectId!=='string'||!/^proj_[A-Za-z0-9_-]{1,128}$/.test(projectId)||url!=='https://api.openai.com/v1/organization/projects/'+projectId+'/spend_limit'||httpStatus!==400||body?.error?.type!=='invalid_request_error'||body.error.param!=='threshold_amount'||!Array.isArray(keys)||keys.length!==2||keys.some(key=>typeof key!=='string'||!/^sk-[A-Za-z0-9_-]{8,512}$/.test(key)))return null;
 let message=body.error.message;
 if(typeof message!=='string'||message.length<1||message.length>320||! /^[\x20-\x7e]+$/.test(message))return null;
 for(const key of keys)message=message.split(key).join('[redacted]');
 message=message.replace(/\bBearer +[A-Za-z0-9._~+\/=-]+/gi,'Bearer [redacted]')
  .replace(/\bsk-[A-Za-z0-9_-]+/gi,'[redacted]')
  .replace(/\b(?:proj|org)[_-][A-Za-z0-9_-]+/gi,'[redacted]');
 // Unstructured locations/contact details or opaque credentials are not safe
 // diagnostic text. Reject rather than guessing which fragments to retain.
 if(/\b(?:[A-Za-z][A-Za-z0-9+.-]*:\/\/|https?:|file:|data:|www\.)/i.test(message)||/[^\s@]+@[^\s@]+/.test(message)
  ||/[\\]/.test(message)||/\S+\/\S+/.test(message)||/(?:^|[\s"'(])(?:\/|~\/|\.\.?\/|[A-Za-z]:\/|%[A-Za-z_]+%|\$[A-Za-z_]+)/.test(message)
  ||/\b[A-Za-z0-9_-]{40,}\b/.test(message)||/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(message))return null;
 return message.trim()||null;
}
function errorDiagnostics(body,keys){
 const e=body?.error,type=e?.type,param=e?.param,result={providerType:type==null?null:['invalid_request_error','authentication_error','permission_error','rate_limit_error','server_error','insufficient_quota'].includes(type)?type:'other',providerParam:param==null?null:['threshold_amount','currency','interval','project_id'].includes(param)?param:'other',messageClass:'unknown',minimumUsdCents:null};
 const message=e?.message;if(typeof message!=='string'||message.length>320||keys.some(key=>message.includes(key)))return result;
 // Only these complete, fixed USD/cents templates expose a numeric minimum.
 // Other numbers, currencies, suffixes and arbitrary provider text stay private.
 const minimum=/^(?:(?:The )?minimum (?:monthly )?(?:project )?spend limit is|(?:The )?(?:monthly )?(?:project )?spend limit(?: amount)? must be (?:at least|greater than or equal to)|threshold_amount must be (?:at least|greater than or equal to)) (?:USD ([0-9]{1,6}(?:\.[0-9]{2})?)|\$([0-9]{1,6}(?:\.[0-9]{2})?)|([0-9]{1,8}) cents)\.?$/i.exec(message);
 if(minimum){result.messageClass='minimum_limit';result.minimumUsdCents=minimum[3]?Number(minimum[3]):Math.round(Number(minimum[1]??minimum[2])*100);}
 else if(message==='Hard spend limit must be greater than or equal to every spend alert.')result.messageClass='spend_alert_floor';
 else if(/^(?:The )?(?:monthly )?(?:project )?spend limit(?: amount)? (?:cannot|must not) be (?:below|less than|lower than) (?:the )?current(?: monthly)? (?:tracked )?(?:spend|usage)\.?$/i.test(message))result.messageClass='below_current_usage';
 else if(/^(?:The )?(?:monthly )?project spend limit(?: amount)? (?:cannot|must not) (?:exceed|be (?:above|greater than|higher than)) (?:the )?organi[sz]ation(?:'s)?(?: monthly)? (?:spend )?limit\.?$/i.test(message))result.messageClass='above_organization_limit';
 return result;
}
function capDiagnostics(body,projectId,requestedAmount){
 const objectKind=body?.object==='project.spend_limit'?'project':body?.object==='organization.spend_limit'?'organization':body?.object==null?'missing':'other',present=body!=null&&Object.prototype.hasOwnProperty.call(body,'project_id'),state=body?.enforcement?.status,amount=body?.threshold_amount;
 return {objectKind,currencyIsUSD:body?.currency==='USD',intervalIsMonth:body?.interval==='month',thresholdIsSafeInteger:integer(amount),thresholdEqualsRequested:requestedAmount===null?null:amount===requestedAmount,thresholdUsdCents:['project','organization'].includes(objectKind)&&integer(amount)&&amount<=100000000?amount:null,projectIdPresent:present,projectMatches:present?body.project_id===projectId:null,enforcement:state==null?'missing':['inactive','enforcing'].includes(state)?state:'other'};
}

function payload(nonce,phase='normal'){
 check(typeof nonce==='string'&&/^[a-f0-9]{32}$/.test(nonce),'NONCE_INVALID');
 check(['normal','blocked'].includes(phase),'PHASE_INVALID');
 const input='Reply only OK. Nonpersonal budget trial '+nonce+'\n'+(phase==='normal'?'test '.repeat(6000):'');
 const bytes=Buffer.byteLength(input,'utf8');check(bytes+2048<=32768&&/^[\x00-\x7f]*$/.test(input),'INPUT_INVALID');
 // Conservative bound: every ASCII byte is one token plus framing; all input at 1.25x
 // standard $2/M input, and all 128 output tokens at $12/M. No tools.
 const reservedUsdMicros=Math.ceil(32768*2*1.25+128*12);check(reservedUsdMicros<100000,'RESERVE_INVALID');
 return {body:{model,input,reasoning:{effort:'none'},service_tier:'default',max_output_tokens:128,tools:[],store:false,stream:false},reservedUsdMicros,inputBytes:bytes};
}

async function run(options,phase){
 const out={scope:'provider-only',phase,result:'BLOCKED',reason:'NOT_STARTED',primaryReason:null,httpStatus:null,providerError:'unavailable',providerRequestId:null,requestSha256:null,reservedUsdMicros:null,inputBytes:null,usage:null,baselineUsdCents:null,finalUsdCents:null,baselineEnforcement:'unknown',finalEnforcement:'unknown',restoration:'NOT_REQUIRED',restorationVerified:false,attempts:{normal:0,blocked:0,lowerWrites:0,restoreWrites:0},stageReceipts:[],elapsedMs:0};
 let start=0,writeAttempted=false,uncertainWrite=false,claimed=false,windowEnd=Infinity,baseline;
 const now=()=>options.now?options.now():Date.now();
 async function json(url,init,kind,stage=kind,requestedAmount=null){
  const controller=new AbortController();let timer;
  const ms=kind==='generation'?Math.min(30000,windowEnd-now()):8000;
  check(ms>0,'TRIAL_WINDOW_EXPIRED');
  // Fixed control flow bounds the receipt count. No URL, key, body or arbitrary
  // provider string is retained. A received 4xx is distinct from no response,
  // but neither observation weakens the existing conservative cleanup guard.
  const diagnostic={stage,method:init.method,httpStatus:null,requestId:null,providerError:'unavailable',httpDisposition:'unknown',outcome:'pending',reason:null};out.stageReceipts.push(diagnostic);
  const work=Promise.resolve().then(async()=>{
   const r=await options.fetch(url,{...init,redirect:'error',signal:controller.signal});
   check(!controller.signal.aborted,'OPERATION_TIMEOUT');
   check(r.url===url&&!r.redirected,'RESPONSE_BOUNDARY_INVALID');
   diagnostic.httpStatus=Number.isInteger(r.status)&&r.status>=100&&r.status<=599?r.status:null;
   diagnostic.requestId=requestId(r.headers.get('x-request-id'),[options.adminKey,options.inferenceKey]);
   diagnostic.httpDisposition=r.status>=400&&r.status<500?'client_rejection':r.status>=500&&r.status<600?'server_error':r.status>=200&&r.status<300?'success':'unexpected_status';
   const length=r.headers.get('content-length');
   check(length===null||/^(0|[1-9][0-9]*)$/.test(length)&&Number(length)<=65536,'RESPONSE_BOUNDARY_INVALID');
   const reader=r.body?.getReader();check(reader,'RESPONSE_INVALID');let bytes=0;const chunks=[];
   try{for(;;){const p=await reader.read();check(!controller.signal.aborted,'OPERATION_TIMEOUT');if(p.done)break;bytes+=p.value.length;if(bytes>65536){void reader.cancel().catch(()=>{});throw new Stop('RESPONSE_TOO_LARGE');}chunks.push(p.value);}}
   finally{reader.releaseLock();}
   check(!controller.signal.aborted,'OPERATION_TIMEOUT');
   let body;try{body=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{throw new Stop('RESPONSE_INVALID');}
   diagnostic.providerError=r.status>=400?errorClass(body):'none';diagnostic.outcome='response_received';
   if(r.status>=400){
    Object.assign(diagnostic,errorDiagnostics(body,[options.adminKey,options.inferenceKey]));
    const safeMessage=sanitizeCapErrorMessage({url,httpStatus:r.status,body,projectId:options.projectId,keys:[options.adminKey,options.inferenceKey]});
    if(safeMessage!==null)diagnostic.sanitizedMessage=safeMessage;
   }
   else if(kind!=='generation')diagnostic.cap=capDiagnostics(body,options.projectId,requestedAmount);
   return {status:r.status,body,requestId:requestId(r.headers.get('x-request-id'),[options.adminKey,options.inferenceKey])};
  });
  try{return await Promise.race([work,new Promise((_resolve,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Stop('OPERATION_TIMEOUT'));},ms);})]);}
  catch(error){controller.abort();if(kind==='lower')uncertainWrite=true;diagnostic.reason=error instanceof Stop?error.code:'REQUEST_FAILED';diagnostic.outcome=diagnostic.httpStatus===null?'no_trusted_response':'response_incomplete';throw error instanceof Stop?error:new Stop('REQUEST_FAILED');}
  finally{clearTimeout(timer);}
 }
 const admin=()=>({Authorization:'Bearer '+options.adminKey,'Content-Type':'application/json'});
 const capUrl=()=>origin+'/organization/projects/'+options.projectId+'/spend_limit';
 function cap(r){
  const b=r.body;check(r.status===200&&b?.object==='project.spend_limit'&&(b.project_id===undefined||b.project_id===options.projectId)&&b.currency==='USD'&&b.interval==='month'&&integer(b.threshold_amount)&&['inactive','enforcing'].includes(b.enforcement?.status),'CAP_INVALID');
  return {amount:b.threshold_amount,enforcement:b.enforcement.status};
 }
 const readCap=async(stage)=>cap(await json(capUrl(),{method:'GET',headers:admin()},'read',stage));
 async function writeCap(amount,kind){out.attempts[kind==='lower'?'lowerWrites':'restoreWrites']++;return cap(await json(capUrl(),{method:'POST',headers:admin(),body:JSON.stringify({threshold_amount:amount,currency:'USD',interval:'month'})},kind,kind,amount));}
 function evidence(){
  // Explicit alternative eligibility proof: never fabricate a cost amount or
  // timestamp. The actual low-cap/enforcing read below is still mandatory.
  if(options.requireObservedBlockingState===true)return;
  const t=now(),date=new Date(t),e=options.trackedSpend;
  check(e&&['dashboard','organization_costs'].includes(e.source)&&e.projectId===options.projectId&&e.currency==='USD'&&e.monthStartMs===Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)&&integer(e.observedAtMs)&&e.observedAtMs<=t&&t-e.observedAtMs<=60000&&integer(e.incurredUsdMicros)&&e.incurredUsdMicros>=10000,'TRACKED_SPEND_NOT_PROVEN');
 }
 try{
  check(options&&typeof options.fetch==='function'&&typeof options.claimAttempt==='function'&&/^proj_[A-Za-z0-9_-]{1,128}$/.test(options.projectId)&&/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(options.adminKey)&&/^sk-(?!admin-)[A-Za-z0-9_-]{8,512}$/.test(options.inferenceKey)
   &&(options.requireObservedBlockingState===undefined||typeof options.requireObservedBlockingState==='boolean')
   &&(options.requireObservedBlockingState!==true||phase==='blocked'),'CONFIG_INVALID');
  start=now();check(integer(start),'CLOCK_INVALID');const p=payload(options.nonce,phase);out.reservedUsdMicros=p.reservedUsdMicros;out.inputBytes=p.inputBytes;
  const observedMode=options.requireObservedBlockingState===true;
  if(observedMode)out.blockingStateEvidence={basis:'provider_current_blocking_state',costStatus:'UNKNOWN',observedAtMs:null,thresholdUsdCents:null,enforcement:'unknown'};
  if(phase==='blocked')evidence();
  baseline=await readCap('baseline');out.baselineUsdCents=baseline.amount;out.baselineEnforcement=baseline.enforcement;check(baseline.amount===2000,'BASELINE_CHANGED');
  const requestSha256=createHash('sha256').update(JSON.stringify(p.body)).digest('hex');out.requestSha256=requestSha256;
  const receipt=await options.claimAttempt({phase,projectId:options.projectId,requestSha256,reservedUsdMicros:p.reservedUsdMicros,...(observedMode?{requireObservedBlockingState:true}:{})});
  check(receipt?.claimed===true&&receipt.phase===phase&&receipt.projectId===options.projectId&&receipt.requestSha256===requestSha256&&receipt.attempt===1&&integer(receipt.cumulativeReservedUsdMicros)&&receipt.cumulativeReservedUsdMicros>=p.reservedUsdMicros&&receipt.cumulativeReservedUsdMicros<=1000000&&(!observedMode||receipt.requireObservedBlockingState===true),'ATTEMPT_NOT_CLAIMED');claimed=true;
  if(phase==='blocked'){
   evidence();windowEnd=now()+600000;writeAttempted=true;uncertainWrite=true;
   const lowered=await writeCap(1,'lower');check(lowered.amount===1,'LOWER_NOT_CONFIRMED');uncertainWrite=false;
   let current=await readCap('lower_readback');check(current.amount===1,'LOWER_NOT_CONFIRMED');
   // Successful-state propagation checks only: never retry an HTTP/transport
   // error, and do not consume the sole inference attempt while still inactive.
   for(let poll=0;current.enforcement==='inactive'&&poll<4;poll++){
    await (options.wait||((ms)=>new Promise(resolve=>setTimeout(resolve,ms))))(15000);
    check(now()<windowEnd,'TRIAL_WINDOW_EXPIRED');current=await readCap('enforcement_poll');check(current.amount===1,'LOWER_NOT_CONFIRMED');
   }
   check(current.enforcement==='enforcing','ENFORCEMENT_NOT_OBSERVED');
   if(observedMode){const observedAtMs=now();check(integer(observedAtMs),'CLOCK_INVALID');out.blockingStateEvidence={basis:'provider_current_blocking_state',costStatus:'UNKNOWN',observedAtMs,thresholdUsdCents:current.amount,enforcement:current.enforcement};}
  }
  out.attempts[phase==='normal'?'normal':'blocked']++;
  const r=await json(origin+'/responses',{method:'POST',headers:{Authorization:'Bearer '+options.inferenceKey,'OpenAI-Project':options.projectId,'Content-Type':'application/json','X-Client-Request-Id':'captrial-'+phase+'-'+options.nonce},body:JSON.stringify(p.body)},'generation');
  out.httpStatus=r.status;out.providerRequestId=r.requestId;out.providerError=r.status>=400?errorClass(r.body):'none';
  if(r.status>=200&&r.status<300){
   const u=r.body?.usage,i=u?.input_tokens,o=u?.output_tokens,c=u?.input_tokens_details?.cached_tokens;
   check(integer(i)&&i>0&&i<=32768&&integer(o)&&o<=128&&(c===undefined||integer(c)&&c<=i),'USAGE_INVALID');
   check(r.body.model===model||typeof r.body.model==='string'&&r.body.model.startsWith(model+'-')&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(r.body.model.slice(model.length+1)),'MODEL_INVALID');
   out.usage={inputTokens:i,cachedInputTokens:c??null,outputTokens:o};
  }
  out.result=phase==='normal'&&r.status>=200&&r.status<300?'NORMAL_CALL_VERIFIED':phase==='blocked'&&r.status===429&&out.providerError==='project_spend_limit_exceeded'?'PROVIDER_BLOCK_OBSERVED':'NOT_PROVEN';
  out.reason=out.result;
 }catch(error){out.reason=error instanceof Stop?error.code:'REQUEST_FAILED';out.result=claimed?'NOT_PROVEN':'BLOCKED';}
 finally{
  out.primaryReason=out.reason;
  if(writeAttempted){
   out.restoration='UNVERIFIED';
   try{
    const current=await readCap('restore_inspect');out.finalUsdCents=current.amount;out.finalEnforcement=current.enforcement;
    if(current.amount!==1&&current.amount!==2000)out.restoration='CONCURRENT_CHANGE';
    else{
     if(current.amount===1)check((await writeCap(2000,'restore')).amount===2000,'RESTORE_INVALID');
     const final=await readCap('restore_verify');out.finalUsdCents=final.amount;out.finalEnforcement=final.enforcement;
     if(final.amount===2000&&!uncertainWrite){out.restoration='VERIFIED';out.restorationVerified=true;}
    }
   }catch{/* Never expose a key, body or native/network error. */}
   if(!out.restorationVerified){out.result='BLOCKED';out.reason=uncertainWrite?'LOWER_WRITE_UNCERTAIN':out.restoration==='CONCURRENT_CHANGE'?'CONCURRENT_CAP_CHANGE':'RESTORE_NOT_VERIFIED';}
   else if(out.result==='PROVIDER_BLOCK_OBSERVED')out.result='PROVIDER_CAP_BLOCK_VERIFIED';
  }
  try{out.elapsedMs=Math.max(0,now()-start);}catch{}
 }
 return out;
}

module.exports={runProviderWarmup:options=>run(options,'normal'),runProviderBlockTrial:options=>run(options,'blocked'),createTrialPayload:payload,sanitizeCapErrorMessage};
