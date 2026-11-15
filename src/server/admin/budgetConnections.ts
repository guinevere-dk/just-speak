import type {AdminBudgetAlertCode,AdminBudgetSnapshot,AdminBudgetPolicyChange,AdminAiControlChange} from '../../config/adminMonitor';
import {AdminBudgetCommandError} from './adminMonitor';
import type {AdminBudgetActor,AdminBudgetController} from './adminMonitor';
import type {ManagedAiBudget} from '../accounts/managedAiBudget';

const codes:readonly AdminBudgetAlertCode[]=['budget_80_percent','budget_100_percent','ai_stopped','provider_sync_failed','infrastructure_stale','policy_changed','reconciliation_required'];
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const unavailable=()=>new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');
const assertLive=(signal:AbortSignal)=>{if(signal.aborted)throw unavailable();};
/** Cancellation is not proof that a remote write stopped. Keep this instance unusable
 * after a deadline/cancellation, including when an injected transport ignores abort. */
class DeadlineTransport{
 private poisoned=false;private active=false;
 async run<T>(action:(signal:AbortSignal)=>Promise<T>,signal?:AbortSignal):Promise<T>{
  if(this.poisoned||this.active||signal?.aborted)throw unavailable();
  this.active=true;const controller=new AbortController();let rejectDeadline!:(reason:Error)=>void;
  const deadline=new Promise<never>((_resolve,reject)=>{rejectDeadline=reject;});
  const cancel=()=>{this.poisoned=true;controller.abort();rejectDeadline(unavailable());};
  const timer=setTimeout(cancel,7000);signal?.addEventListener('abort',cancel,{once:true});
  const work=Promise.resolve().then(()=>{assertLive(controller.signal);return action(controller.signal);}).finally(()=>{this.active=false;});
  try{return await Promise.race([work,deadline]);}catch{throw unavailable();}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 }
}
/** No provider error body reaches a caller; the enclosing operation owns its deadline. */
async function boundedJson(fetcher:typeof fetch,url:string,options:RequestInit,signal:AbortSignal):Promise<any>{
 assertLive(signal);const response=await fetcher(url,{...options,redirect:'error',signal});assertLive(signal);
 const length=response.headers.get('content-length');
 if(!response.ok||response.url!==url||response.redirected||length!==null&&(!/^(0|[1-9][0-9]*)$/.test(length)||!Number.isSafeInteger(Number(length))||Number(length)>65536)){
  void response.body?.cancel().catch(()=>{});throw unavailable();
 }
 const reader=response.body?.getReader();if(!reader)throw unavailable();const chunks:Uint8Array[]=[];let bytes=0;
 try{for(;;){const part=await reader.read();assertLive(signal);if(part.done)break;bytes+=part.value.length;if(bytes>65536){void reader.cancel().catch(()=>{});throw unavailable();}chunks.push(part.value);}}finally{reader.releaseLock();}
 assertLive(signal);return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}
export class OpenAiProjectSpendCap{
 private readonly origin='https://api.openai.com/v1/organization';
 private readonly transport=new DeadlineTransport();
 private observed:NonNullable<AdminBudgetSnapshot['provider']>={observedAtMs:null,thresholdMicros:null,enforcement:'unknown'};
 constructor(private readonly config:{key:string;projectId:string;fetch:typeof fetch;now?:()=>number}){
  if(!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(config.key)||!/^proj_[A-Za-z0-9_-]{1,128}$/.test(config.projectId)||typeof config.fetch!=='function'||config.now!==undefined&&typeof config.now!=='function')throw unavailable();
 }
 /** A sanitized observation is diagnostic only; it never grants spending authority. */
 observation():NonNullable<AdminBudgetSnapshot['provider']>{return {...this.observed};}
 private receipt(raw:any,kind:'project'|'organization'){
  if(!raw||raw.object!==kind+'.spend_limit'||raw.currency!=='USD'||raw.interval!=='month'||!integer(raw.threshold_amount)||!integer(raw.threshold_amount*10000)||!['inactive','enforcing'].includes(raw.enforcement?.status)||kind==='project'&&raw.project_id!==undefined&&raw.project_id!==this.config.projectId)throw unavailable();
  return {amountCents:raw.threshold_amount as number,enforcement:raw.enforcement.status as 'inactive'|'enforcing'};
 }
 private observe(receipt:{amountCents:number;enforcement:'inactive'|'enforcing'}){
  const observedAtMs=(this.config.now??Date.now)();if(!integer(observedAtMs))throw unavailable();
  this.observed={observedAtMs,thresholdMicros:receipt.amountCents*10000,enforcement:receipt.enforcement};
 }
 async synchronize(thresholdMicros:number,signal?:AbortSignal):Promise<number>{
  if(!integer(thresholdMicros)||thresholdMicros<10000||thresholdMicros%10000!==0)throw unavailable();
  return this.transport.run(async boundedSignal=>{
  this.observed={observedAtMs:null,thresholdMicros:null,enforcement:'unknown'};
  const cents=thresholdMicros/10000,headers={Authorization:'Bearer '+this.config.key};
  const organization=this.receipt(await boundedJson(this.config.fetch,this.origin+'/spend_limit',{method:'GET',headers},boundedSignal),'organization');
  // This is a ceiling check, not proof of the organization's remaining balance.
  // The documented API does not define a 404 as an absent/optional cap. Any
  // organization read error remains fail-closed; no organization setting is changed.
  const url=this.origin+'/projects/'+this.config.projectId+'/spend_limit';
  const current=this.receipt(await boundedJson(this.config.fetch,url,{method:'GET',headers},boundedSignal),'project');
  assertLive(boundedSignal);this.observe(current);
  // Keep project diagnostics visible even when the organization gate blocks a
  // write. Observing an inactive cap never grants spending authority.
  if(organization.enforcement!=='enforcing'||cents>organization.amountCents)throw unavailable();
  if(current.amountCents!==cents){
   // A valid inactive baseline can be updated. Do not mistake either the write
   // response or this observation for proof that the requested cap is enforced.
   this.observed={observedAtMs:null,thresholdMicros:null,enforcement:'unknown'};
   const updated=this.receipt(await boundedJson(this.config.fetch,url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({threshold_amount:cents,currency:'USD',interval:'month'})},boundedSignal),'project');
   if(updated.amountCents!==cents)throw unavailable();
  }
  this.observed={observedAtMs:null,thresholdMicros:null,enforcement:'unknown'};
  const confirmed=this.receipt(await boundedJson(this.config.fetch,url,{method:'GET',headers},boundedSignal),'project');
  assertLive(boundedSignal);this.observe(confirmed);
  if(confirmed.amountCents!==cents||confirmed.enforcement!=='enforcing')throw unavailable();return thresholdMicros;
  },signal);
 }
}
const labels:Record<AdminBudgetAlertCode,string>={budget_80_percent:'예산 80% 사용',budget_100_percent:'예산 한도 도달',ai_stopped:'AI 요청 중단',provider_sync_failed:'공급자 예산 연결 확인 필요',infrastructure_stale:'서버 비용 갱신 필요',policy_changed:'예산 정책 변경',reconciliation_required:'사용량 대조 필요'};
export class GmailBudgetAlerts{
 private readonly transport=new DeadlineTransport();
 constructor(private readonly config:{token:()=>Promise<string>;fetch:typeof fetch}){if(typeof config.token!=='function'||typeof config.fetch!=='function')throw unavailable();}
 async send(alert:{id:string;code:AdminBudgetAlertCode;at_ms:number},signal?:AbortSignal):Promise<void>{
  if(!/^[a-f0-9]{64}$/.test(alert.id)||!codes.includes(alert.code)||!integer(alert.at_ms)||signal?.aborted)throw unavailable();
  return this.transport.run(async boundedSignal=>{
  let token:string;try{token=await this.config.token();}catch{throw unavailable();}
  assertLive(boundedSignal);if(typeof token!=='string'||token.length<8||token.length>16384||/[\s\x00-\x1f\x7f]/.test(token))throw unavailable();
  const subject=Buffer.from('[매일 오픽] '+labels[alert.code]).toString('base64');
  const body=Buffer.from(labels[alert.code]+'\n발생 시각: '+new Date(alert.at_ms).toISOString()+'\n앱의 운영 현황에서 예산과 AI 상태를 확인해 주세요.').toString('base64');
  const mime=['To: support.dksoft@gmail.com','Subject: =?UTF-8?B?'+subject+'?=','Message-ID: <budget-'+alert.id+'@dksoft.invalid>','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',body].join('\r\n');
  const result=await boundedJson(this.config.fetch,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw:Buffer.from(mime).toString('base64url')})},boundedSignal);
  if(!result||typeof result.id!=='string'||!result.id||result.id.length>256)throw unavailable();
  },signal);
 }
}
type BudgetStore=Pick<ManagedAiBudget,'snapshot'|'setPolicy'|'setRunning'|'plan'|'applyProjectReceipt'|'failProvider'|'diagnose'|'pendingAlerts'|'finishAlert'>;
/** Runtime schedules sync explicitly. Construction and snapshots never invoke a provider. */
export class ManagedBudgetController implements AdminBudgetController{
 private lane:Promise<void>=Promise.resolve();private closed=false;private readonly abort=new AbortController();
 constructor(private readonly config:{budget:BudgetStore;project:Pick<OpenAiProjectSpendCap,'synchronize'>&Partial<Pick<OpenAiProjectSpendCap,'observation'>>;alerts?:Pick<GmailBudgetAlerts,'send'>;refreshInputs:()=>Promise<void>;ownerIdentitySha256?:string}){if(config.ownerIdentitySha256!==undefined&&!/^[a-f0-9]{64}$/.test(config.ownerIdentitySha256))throw unavailable();}
 snapshot():AdminBudgetSnapshot{if(this.closed)throw unavailable();const snapshot=this.config.budget.snapshot();return this.config.project.observation?{...snapshot,provider:this.config.project.observation()}:snapshot;}
 private assert(actor?:AdminBudgetActor){if(this.closed||this.abort.signal.aborted||actor?.signal.aborted||actor&&this.config.ownerIdentitySha256!==undefined&&actor.identitySha256!==this.config.ownerIdentitySha256)throw unavailable();actor?.assertCurrent();}
 private async deliver(){
  if(!this.config.alerts)return;
  for(const alert of this.config.budget.pendingAlerts()){
   this.assert();let sent=false;try{await this.config.alerts.send(alert,this.abort.signal);sent=true;}catch{/* One bounded attempt; no automatic retry. */}
   this.config.budget.finishAlert(alert.id,sent);
  }
 }
 sync(actor?:AdminBudgetActor):Promise<void>{
  const work=this.lane.then(async()=>{
   this.assert(actor);
   let plan:ReturnType<BudgetStore['plan']>|undefined,refreshing=true;
   try{
    await this.config.refreshInputs();refreshing=false;this.assert(actor);
    plan=this.config.budget.plan();
    const stop=()=>linked.abort(),linked=new AbortController();this.abort.signal.addEventListener('abort',stop,{once:true});actor?.signal.addEventListener('abort',stop,{once:true});
    try{const actual=await this.config.project.synchronize(plan.thresholdMicros,linked.signal);this.assert(actor);this.config.budget.applyProjectReceipt(plan,actual,()=>this.assert(actor));}
    finally{this.abort.signal.removeEventListener('abort',stop);actor?.signal.removeEventListener('abort',stop);}
   }catch{try{if(refreshing)this.config.budget.diagnose('infrastructure_stale');else this.config.budget.failProvider(plan?.revision);}finally{await this.deliver();}throw unavailable();}
   await this.deliver();
  });this.lane=work.catch(()=>{});return work;
 }
 private command(work:()=>void,revision:number){try{work();}catch{let current:number|undefined;try{current=this.config.budget.snapshot().policy.revision;}catch{}throw new AdminBudgetCommandError(current!==undefined&&current!==revision?'OPERATIONS_CONFLICT':'OPERATIONS_UNAVAILABLE');}}
 async updatePolicy(change:AdminBudgetPolicyChange,actor:AdminBudgetActor){
  this.assert(actor);this.command(()=>this.config.budget.setPolicy(change.changeId,change.expectedRevision,change.freeMonthlyBudgetKrw,change.safetyBufferBps,()=>this.assert(actor)),change.expectedRevision);
  await this.sync(actor);this.assert(actor);return this.snapshot();
 }
 async control(change:AdminAiControlChange,actor:AdminBudgetActor){
  this.assert(actor);
  if(change.action==='resume')await this.sync(actor);
  this.assert(actor);this.command(()=>this.config.budget.setRunning(change.changeId,change.expectedRevision,change.action==='resume',()=>this.assert(actor)),change.expectedRevision);
  return this.snapshot();
 }
 close(){this.closed=true;this.abort.abort();}
}
