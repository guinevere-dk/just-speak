import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {closeSync,constants,lstatSync,openSync,realpathSync} from 'fs';
import {dirname,resolve} from 'path';
import {kstFreeAllowancePeriod} from '../../commerce/billing/kstFreeAllowancePolicy';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import {captureAdminDiskObservation} from '../../config/adminMonitor';
import type {AdminBudgetSnapshot,AdminBudgetAlertCode,AdminDiskObservation} from '../../config/adminMonitor';
import type {BetaOperation} from '../betaStore';
import {AccountCostError} from './accountCostAuthority';
import type {CostMeasurement} from './accountCostAuthority';
import {isVerifiedTokenMeasurement} from './accountInputTokenCounter';
import {isVerifiedDecodedAsrMeasurement} from './accountAsrEvidence';

export type ManagedTariff={validFromMs:number;validUntilMs:number;fxKrwPerUsdMicros:number;
 inputMicrosPerMillion:number;outputMicrosPerMillion:number;asrMicrosPerMinute:number};
type FundingBuckets={paidRealAvailable:number;paidRealReserved:number;paidTestAvailable:number;paidTestReserved:number;paidUnknownAvailable:number;paidUnknownReserved:number};
export type BudgetLiability={asOfMs:number;accounts:number;freeAvailable:number;freeReserved:number;paidAvailable:number;paidReserved:number;refundDebt:number;nextRenewalAtMs:number|null}&Partial<FundingBuckets>;
export type ManagedFunding={trialMonthlyBudgetKrw:number};
export type ManagedPolicy={freeMonthlyBudgetKrw:number;safetyBufferBps:number;dailyLimitMicros:number;maxConcurrent:number};
export type InfrastructureReceipt={monthlyEstimateMicros:number;observedAtMs:number;expiresAtMs:number}&Partial<AdminDiskObservation>;
type Control={generation:string;revision:number;held:number;reason:string;changed:number;last_ms:number;policy:string;project_limit:number|null;project_at:number|null;project_month:string|null;desired_limit:number;server_at:number|null};
export type CostContext={accountId:string;jobId:string;pool:'free'|'paid';operation:BetaOperation;origin?:'real'|'test'|'unknown'};
export type CostReservationLookup=(accountId:string,jobId:string)=>{pool:'free'|'paid';reserved:boolean;origin?:'real'|'test'|'unknown'}|null;
const FUNDING_FIELDS=['paidRealAvailable','paidRealReserved','paidTestAvailable','paidTestReserved','paidUnknownAvailable','paidUnknownReserved'] as const;
const hasFunding=(l:BudgetLiability):l is BudgetLiability&FundingBuckets=>FUNDING_FIELDS.some(key=>Object.hasOwn(l,key));
const SHA=/^[a-f0-9]{64}$/, integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const boundedId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,160}$/.test(v);
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const safe=(n:bigint)=>{if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))throw new AccountCostError();return Number(n);};
const ceil=(a:number,b:number,d:number)=>{if(!integer(a)||!integer(b)||!integer(d)||d===0)throw new AccountCostError();return safe((BigInt(a)*BigInt(b)+BigInt(d)-1n)/BigInt(d));};
export const krwToMicros=(krw:number,fx:number)=>ceil(krw,1e12,fx);
function fail():never{throw new AccountCostError();}
const SQL={
 control:'CREATE TABLE control(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT NOT NULL,revision INTEGER NOT NULL,held INTEGER NOT NULL,reason TEXT NOT NULL,changed INTEGER NOT NULL,last_ms INTEGER NOT NULL,policy TEXT NOT NULL,project_limit INTEGER,project_at INTEGER,project_month TEXT,desired_limit INTEGER NOT NULL,server_at INTEGER)',
 attempts:"CREATE TABLE attempts(ref TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,amount INTEGER NOT NULL,at_ms INTEGER NOT NULL,kst_period TEXT NOT NULL,utc_month TEXT NOT NULL,utc_day TEXT NOT NULL,state TEXT NOT NULL,account_id TEXT NOT NULL,job_id TEXT NOT NULL,pool TEXT NOT NULL,operation TEXT NOT NULL,funding TEXT NOT NULL)",
 audit:'CREATE TABLE audit(change_id TEXT PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER NOT NULL)',
 alerts:'CREATE TABLE alerts(id TEXT PRIMARY KEY,code TEXT NOT NULL,at_ms INTEGER NOT NULL,delivery TEXT NOT NULL)',
};
export function validateManagedPolicy(p:ManagedPolicy){
 if(!p||!Object.values(p).every(integer)||Object.keys(p).sort().join(',')!=='dailyLimitMicros,freeMonthlyBudgetKrw,maxConcurrent,safetyBufferBps'||p.freeMonthlyBudgetKrw>1e9||p.safetyBufferBps>10000||p.maxConcurrent<1||p.maxConcurrent>16||p.dailyLimitMicros<1)fail();return {...p};
}
/** One durable writer shared by every AI route. No env default, in-memory fallback,
 * automatic resume or inference of cloud settings. All money is integer USD micros.
 * Completed/failed attempts retain their full upper-bound estimate, never a refund.
 */
export class ManagedAiBudget {
 readonly kind='managed-ai-budget-v1' as const;
 readonly generation=randomUUID();
 private readonly db:Database.Database;
 private readonly tariff:Readonly<ManagedTariff>;
 private readonly funding:Readonly<ManagedFunding>;
 private poisoned=false;
 constructor(private readonly path:string,root:string,tariff:ManagedTariff,initial:ManagedPolicy,
  private readonly liability:()=>BudgetLiability,private readonly infrastructure:()=>InfrastructureReceipt|null,
  private readonly now=Date.now,private readonly reservationForCost?:CostReservationLookup,funding:ManagedFunding={trialMonthlyBudgetKrw:0}){
  validateManagedPolicy(initial);
  if(!funding||Object.keys(funding).join(',')!=='trialMonthlyBudgetKrw'||!integer(funding.trialMonthlyBudgetKrw)||funding.trialMonthlyBudgetKrw>initial.freeMonthlyBudgetKrw)fail();
  this.funding=Object.freeze({...funding});
  if(!tariff||!Object.values(tariff).every(n=>integer(n)&&n>0)||Object.keys(tariff).sort().join(',')!=='asrMicrosPerMinute,fxKrwPerUsdMicros,inputMicrosPerMillion,outputMicrosPerMillion,validFromMs,validUntilMs'||tariff.validUntilMs<=tariff.validFromMs)fail();
  this.tariff=Object.freeze({...tariff});
  if(resolve(path)!==path||resolve(root)!==root||dirname(path)!==root||realpathSync(root)!==root||lstatSync(root).isSymbolicLink())fail();
  this.files(false);if(!lstatSync(path,{throwIfNoEntry:false}))closeSync(openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_RDWR,0o600));
  this.db=new Database(path,{fileMustExist:true,timeout:250});
  try{this.db.pragma('synchronous=FULL');this.db.transaction(()=>{
   const rows=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
   if(!rows.length&&this.db.pragma('application_id',{simple:true})===0&&this.db.pragma('user_version',{simple:true})===0){
    Object.values(SQL).forEach(sql=>this.db.exec(sql));this.db.exec('PRAGMA application_id=1447252790;PRAGMA user_version=1;');
    this.db.prepare("INSERT INTO control VALUES(1,?,0,1,'reconciliation_required',?,?,?,NULL,NULL,NULL,0,NULL)").run(this.generation,this.now(),this.now(),JSON.stringify(initial));
   }else if(this.db.pragma('application_id',{simple:true})!==1447252790||this.db.pragma('user_version',{simple:true})!==1||rows.length!==Object.keys(SQL).length
    ||rows.some(r=>r.type!=='table'||!Object.hasOwn(SQL,r.name)||r.sql!==(SQL as Record<string,string>)[r.name]))fail();
   if(this.db.pragma('integrity_check',{simple:true})!=='ok')fail();
   // Reopening a restored or restarted DB always invalidates any applied receipt.
   this.db.prepare("UPDATE control SET generation=?,held=1,reason='reconciliation_required',revision=revision+1,project_at=NULL,project_month=NULL,changed=? WHERE id=1").run(this.generation,this.now());
   this.readControl();this.alert('reconciliation_required');
  }).immediate();}catch{this.db.close();fail();}
 }
 private files(required=true){for(const suffix of ['','-wal','-shm','-journal']){const s=lstatSync(this.path+suffix,{throwIfNoEntry:false});if(required&&!suffix&&!s||s&&(!s.isFile()||s.isSymbolicLink()||s.nlink!==1))fail();}}
 private readControl(){
  if(this.poisoned)fail();this.files();const c=this.db.prepare('SELECT * FROM control WHERE id=1').get() as Control,n=this.now();
  if(!c||c.generation!==this.generation||!integer(c.revision)||![0,1].includes(c.held)||!integer(n)||!integer(c.last_ms)||n<c.last_ms){this.poisoned=true;fail();}
  const policy=validateManagedPolicy(JSON.parse(c.policy));if(policy.freeMonthlyBudgetKrw<this.funding.trialMonthlyBudgetKrw)fail();return c;
 }
 private tx<T>(fn:()=>T){try{return this.db.transaction(fn).immediate();}catch(e){if(!(e instanceof AccountCostError))this.poisoned=true;throw new AccountCostError();}}
 private tariffCurrent(){const n=this.now();return n>=this.tariff.validFromMs&&n<this.tariff.validUntilMs;}
 /** Diagnostic access does not authorize spend; corrupt/rolled-back control still fails. */
 diagnose(code:'reconciliation_required'|'infrastructure_stale'|'provider_sync_failed',expectedRevision?:number){this.tx(()=>{
  const c=this.readControl();if(expectedRevision!==undefined&&c.revision!==expectedRevision)return;
  if(!this.tariffCurrent())code='reconciliation_required';
  const reason=code==='provider_sync_failed'?'provider_unavailable':code;
  if(c.reason!=='manual_stop'&&(c.held!==1||c.reason!==reason))this.db.prepare('UPDATE control SET held=1,reason=?,changed=?,last_ms=? WHERE id=1').run(reason,this.now(),this.now());
  else this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(this.now());
  this.alert(code,!this.tariffCurrent()?'tariff:'+this.tariff.validFromMs+':'+this.tariff.validUntilMs:undefined);
 });}
 private activeTariff<T>(work:()=>T):T{
  if(!this.tariffCurrent()){this.diagnose('reconciliation_required');fail();}
  try{return work();}catch(error){
   if(!this.tariffCurrent())this.diagnose('reconciliation_required');
   else {const infra=this.infrastructure();if(!infra||![infra.monthlyEstimateMicros,infra.observedAtMs,infra.expiresAtMs].every(integer)||infra.observedAtMs>this.now()||infra.expiresAtMs<=this.now())this.diagnose('infrastructure_stale');}
   throw error;
  }
 }
 private period(n:number){const p=kstFreeAllowancePeriod(n);return {key:String(p.startsAtMs),start:p.startsAtMs,end:p.expiresAtMs};}
 private usage(){const n=this.now(),period=this.period(n),iso=new Date(n).toISOString();
  const sum=(where:string,...args:any[])=>{const n=Number((this.db.prepare('SELECT COALESCE(SUM(amount),0) n FROM attempts WHERE '+where).get(...args) as {n:number}).n);if(!integer(n))fail();return n;};
  return {period,month:iso.slice(0,7),day:iso.slice(0,10),monthly:sum('utc_month=?',iso.slice(0,7)),daily:sum('utc_day=?',iso.slice(0,10)),free:sum("kst_period=? AND pool='free'",period.key),trial:sum("kst_period=? AND funding='test'",period.key),pending:sum("state='pending'"),unsettled:Number((this.db.prepare("SELECT COUNT(*) n FROM attempts WHERE state!='success'").get() as {n:number}).n)};
 }
 private inputs(){const l=this.liability(),n=this.now();if(!l||!integer(l.asOfMs)||l.asOfMs>n||n-l.asOfMs>5000||[l.accounts,l.freeAvailable,l.freeReserved,l.paidAvailable,l.paidReserved,l.refundDebt].some(v=>!integer(v))||l.nextRenewalAtMs!==null&&(!integer(l.nextRenewalAtMs)||l.nextRenewalAtMs<=l.asOfMs))fail();
  if(hasFunding(l)&&(FUNDING_FIELDS.some(key=>!integer(l[key]))
   ||BigInt(l.paidRealAvailable)+BigInt(l.paidTestAvailable)+BigInt(l.paidUnknownAvailable)!==BigInt(l.paidAvailable)
   ||BigInt(l.paidRealReserved)+BigInt(l.paidTestReserved)+BigInt(l.paidUnknownReserved)!==BigInt(l.paidReserved)))fail();return l;}
 // Terra cache writes may cost 1.25x uncached input. Do not assume a cache discount.
 workflowMaximum(){return safe(BigInt(ceil(185,this.tariff.asrMicrosPerMinute,60))+BigInt(ceil(32768,this.tariff.inputMicrosPerMillion,800000))+BigInt(ceil(1200,this.tariff.outputMicrosPerMillion,1e6)));}
 /** A matching live customer hold is the only evidence that a charged stage is
  * already part of its remaining workflow estimate. The charge itself never moves
  * or disappears from attempts, including failures and previous UTC months. */
 private coveredReservations(unit:number,l:BudgetLiability){
  const covered={free:0n,real:0n,test:0n};
  if(!this.reservationForCost)return covered;
  const jobs=new Map<string,{account:string;job:string;pool:'free'|'paid';funding:'free'|'real'|'test';amount:bigint}>();
  const rows=this.db.prepare('SELECT account_id,job_id,pool,operation,state,amount,funding FROM attempts').all() as {account_id:string;job_id:string;pool:'free'|'paid';operation:string;state:string;amount:number;funding:'free'|'real'|'test'}[];
  for(const row of rows){
   if(!boundedId(row.account_id)||!boundedId(row.job_id)||!['free','paid'].includes(row.pool)||!['transcription','answer_generation'].includes(row.operation)||!['pending','success','unknown'].includes(row.state)||!integer(row.amount)||row.amount<1||!['free','real','test'].includes(row.funding)||(row.pool==='free')!==(row.funding==='free'))fail();
   const key=JSON.stringify([row.account_id,row.job_id,row.pool,row.funding]),job=jobs.get(key)??{account:row.account_id,job:row.job_id,pool:row.pool,funding:row.funding,amount:0n};
   job.amount+=BigInt(row.amount);jobs.set(key,job);
  }
  for(const job of jobs.values()){
   const reservation=this.reservationForCost(job.account,job.job);
   if(reservation!==null&&(!reservation||!['free','paid'].includes(reservation.pool)||typeof reservation.reserved!=='boolean'))fail();
   if(reservation?.reserved&&reservation.pool===job.pool){
    if(job.funding==='free')covered.free+=job.amount>BigInt(unit)?BigInt(unit):job.amount;
    else if(job.funding==='real'&&(reservation.origin==='real'||!hasFunding(l)&&reservation.origin===undefined))covered.real+=job.amount>BigInt(unit)?BigInt(unit):job.amount;
    else if(job.funding==='test'&&reservation.origin==='test')covered.test+=job.amount>BigInt(unit)?BigInt(unit):job.amount;
   }
  }
  // A snapshot cannot lose available credits just because a concurrent hold was
  // observed by the lookup. Subtraction is capped to its reserved portion only.
  const freeCap=BigInt(l.freeReserved)*BigInt(unit),paidCap=BigInt(hasFunding(l)?l.paidRealReserved:l.paidReserved)*BigInt(unit),testCap=BigInt(hasFunding(l)?l.paidTestReserved:0)*BigInt(unit);
  return {free:covered.free>freeCap?freeCap:covered.free,real:covered.real>paidCap?paidCap:covered.real,test:covered.test>testCap?testCap:covered.test};
 }
 private calculate(c:Control){const p=validateManagedPolicy(JSON.parse(c.policy)),u=this.usage(),l=this.inputs(),unit=this.workflowMaximum();
  const freeCap=krwToMicros(p.freeMonthlyBudgetKrw,this.tariff.fxKrwPerUsdMicros),companyBase=safe(BigInt(freeCap)*10000n/BigInt(10000+p.safetyBufferBps));
  const trialCap=krwToMicros(this.funding.trialMonthlyBudgetKrw,this.tariff.fxKrwPerUsdMicros),trialBase=safe(BigInt(trialCap)*10000n/BigInt(10000+p.safetyBufferBps)),freeBase=companyBase-trialBase;
  const covered=this.coveredReservations(unit,l);
  const freeLiability=safe((BigInt(l.freeAvailable)+BigInt(l.freeReserved))*BigInt(unit)-covered.free),paidLiability=safe((hasFunding(l)?BigInt(l.paidRealAvailable)+BigInt(l.paidRealReserved):BigInt(l.paidAvailable)+BigInt(l.paidReserved))*BigInt(unit)-covered.real);
  const freeRemaining=Math.max(0,Math.min(freeLiability,freeBase-u.free));
  const trialRemaining=Math.max(0,trialBase-u.trial);
  const companyRemaining=Math.max(0,Math.min(freeRemaining+trialRemaining,companyBase-u.free-u.trial));
  const future=ceil(safe(BigInt(companyRemaining)+BigInt(paidLiability)),10000+p.safetyBufferBps,10000);
  const required=safe(BigInt(u.monthly)+BigInt(future));
  const target=Math.max(u.monthly,required,c.project_month===u.month?c.desired_limit:0);
  // Display-only estimate: unknown origins never become test funding, and test
  // entitlements never contribute to the live provider/server target above.
  const projected=hasFunding(l)?(((BigInt(l.paidTestAvailable)+BigInt(l.paidTestReserved))*BigInt(unit)-covered.test)*BigInt(10000+p.safetyBufferBps)+9999n)/10000n:null;
  const testPurchaseProjectedMicros=projected!==null&&projected<=BigInt(Number.MAX_SAFE_INTEGER)?Number(projected):null;
  return {p,u,l,unit,freeCap,freeBase,companyBase,trialBase,paidLiability,freeLiability,target,testPurchaseProjectedMicros,buffer:future-companyRemaining-paidLiability};
 }
 /** Planning does not mutate a provider. Receiver must synchronize + read back. */
 plan(){return this.activeTariff(()=>this.tx(()=>{const c=this.readControl(),v=this.calculate(c);return {generation:c.generation,revision:c.revision,month:v.u.month,thresholdMicros:Math.max(10000,safe(BigInt(ceil(v.target,1,10000))*10000n))};}));}
 applyProjectReceipt(plan:ReturnType<ManagedAiBudget['plan']>,actualMicros:number,assertCurrent:()=>void){this.activeTariff(()=>this.tx(()=>{const c=this.readControl(),fresh=this.plan();if(plan.generation!==c.generation||plan.revision!==c.revision||plan.month!==fresh.month||actualMicros!==plan.thresholdMicros||fresh.thresholdMicros>actualMicros)fail();assertCurrent();this.db.prepare('UPDATE control SET project_limit=?,project_at=?,project_month=?,desired_limit=?,server_at=? WHERE id=1').run(actualMicros,this.now(),fresh.month,actualMicros,this.now());}));}
 private alert(code:AdminBudgetAlertCode,incident?:string){const id=hash([code,this.period(this.now()).key,...(incident?[incident]:[])]);this.db.prepare("INSERT OR IGNORE INTO alerts VALUES(?,?,?,'pending')").run(id,code,this.now());}
 failProvider(expectedRevision?:number){this.diagnose('provider_sync_failed',expectedRevision);}
 change(changeId:string,expectedRevision:number,payload:unknown,assertCurrent:()=>void,patch:()=>void){return this.tx(()=>{const c=this.readControl(),digest=hash([this.generation,payload]),prior=this.db.prepare('SELECT * FROM audit WHERE change_id=?').get(changeId) as any;
  if(!/^[A-Za-z0-9_-]{16,128}$/.test(changeId)||!integer(expectedRevision))fail();
  if(prior){if(prior.payload!==digest)fail();return;}
  if(c.revision!==expectedRevision)fail();assertCurrent();patch();this.db.prepare('UPDATE control SET revision=revision+1,changed=?,last_ms=? WHERE id=1').run(this.now(),this.now());this.db.prepare('INSERT INTO audit VALUES(?,?,?)').run(changeId,digest,c.revision+1);
 });}
 setPolicy(changeId:string,revision:number,freeMonthlyBudgetKrw:number,safetyBufferBps:number,assertCurrent:()=>void){
  this.change(changeId,revision,[freeMonthlyBudgetKrw,safetyBufferBps],assertCurrent,()=>{
   const control=this.readControl();
   const previous=validateManagedPolicy(JSON.parse(control.policy));
   const policy=validateManagedPolicy({...previous,freeMonthlyBudgetKrw,safetyBufferBps});
   if(policy.freeMonthlyBudgetKrw<this.funding.trialMonthlyBudgetKrw)fail();
   // An explicit policy reduction can lower the provider cap. The planner still
   // includes month-to-date charges, in-flight reservations and funded balances.
   const reducesPolicy=policy.freeMonthlyBudgetKrw<previous.freeMonthlyBudgetKrw||
    policy.safetyBufferBps<previous.safetyBufferBps;
   this.db.prepare("UPDATE control SET policy=?,held=1,reason='policy_pending',project_at=NULL,desired_limit=? WHERE id=1")
    .run(JSON.stringify(policy),reducesPolicy?0:control.desired_limit);
   this.alert('policy_changed');
  });
 }
 setRunning(changeId:string,revision:number,running:boolean,assertCurrent:()=>void){const change=()=>this.change(changeId,revision,[running],assertCurrent,()=>{const c=this.readControl();if(running)this.ready(c,true);this.db.prepare('UPDATE control SET held=?,reason=? WHERE id=1').run(running?0:1,running?'none':'manual_stop');if(!running)this.alert('ai_stopped');});if(running)this.activeTariff(change);else change();}
 private ready(c:Control,resuming=false){const v=this.calculate(c),infra=this.infrastructure();
  if(!this.tariffCurrent()||!resuming&&c.held||c.project_month!==v.u.month||c.project_limit===null||c.project_at===null||this.now()-c.project_at>900000||c.project_at>this.now()||v.target>c.project_limit||!infra||![infra.monthlyEstimateMicros,infra.observedAtMs,infra.expiresAtMs].every(integer)||infra.observedAtMs>this.now()||infra.expiresAtMs<=this.now()||resuming&&v.u.unsettled>0||this.db.prepare("SELECT 1 FROM attempts WHERE state='unknown' LIMIT 1").get())fail();return v;
 }
 quote(operation:BetaOperation,m:CostMeasurement|undefined){return this.activeTariff(()=>{this.readControl();if(!m||!m.complete)fail();let amount:number;
  if(operation==='transcription'){if(!isVerifiedDecodedAsrMeasurement(m)||m.model!==PRODUCT_AI_MODELS.transcription||m.audioSeconds<=0||m.audioSeconds>185||m.inputTokens!==0||m.outputTokens!==0)fail();amount=ceil(185,this.tariff.asrMicrosPerMinute,60);}
  else if(operation==='answer_generation'){if(!isVerifiedTokenMeasurement(m)||m.model!==PRODUCT_AI_MODELS.answerGeneration||!integer(m.inputTokens)||m.inputTokens<1||m.inputTokens>32768||m.outputTokens!==1200||m.audioSeconds!==0)fail();amount=safe(BigInt(ceil(m.inputTokens,this.tariff.inputMicrosPerMillion,800000))+BigInt(ceil(1200,this.tariff.outputMicrosPerMillion,1e6)));}
  else return fail();return amount;});
 }
 reference(account:string,job:string,operation:BetaOperation){if(!boundedId(account)||!boundedId(job)||!['transcription','answer_generation'].includes(operation))fail();return hash([account,job,operation]);}
 reserve(ref:string,fingerprint:string,amount:number,context?:CostContext){const accepted=this.activeTariff(()=>this.tx(()=>{const c=this.readControl(),v=this.ready(c),n=this.now();
  if(!context)fail();
  const captured={accountId:context.accountId,jobId:context.jobId,pool:context.pool,operation:context.operation,origin:context.origin};
  if(!boundedId(captured.accountId)||!boundedId(captured.jobId)||!['free','paid'].includes(captured.pool)||!['transcription','answer_generation'].includes(captured.operation)||this.reference(captured.accountId,captured.jobId,captured.operation)!==ref||!SHA.test(ref)||!SHA.test(fingerprint)||!integer(amount)||amount<1||amount>v.unit)fail();
  context=captured;
  let funding:'free'|'real'|'test'=context.pool==='free'?'free':'real';
  const reservation=this.reservationForCost?.(context.accountId,context.jobId);
  if(context.pool==='free'){
   if(context.origin!==undefined||hasFunding(v.l)&&this.reservationForCost&&(!reservation||reservation.pool!=='free'||reservation.reserved!==true)){
    this.alert('reconciliation_required');return false;
   }
  }else{
   if(hasFunding(v.l)||context.origin!==undefined||reservation?.origin!==undefined){
    if(!reservation||reservation.pool!=='paid'||reservation.reserved!==true||!['real','test'].includes(reservation.origin??'')
      ||hasFunding(v.l)&&context.origin!==reservation.origin||context.origin!==undefined&&context.origin!==reservation.origin){this.alert('reconciliation_required');return false;}
    funding=reservation.origin as 'real'|'test';
   }
  }
  if(this.db.prepare('SELECT 1 FROM attempts WHERE ref=?').get(ref)||v.u.unsettled>=v.p.maxConcurrent)fail();
  if(v.u.daily+amount>v.p.dailyLimitMicros||v.u.monthly+amount>c.project_limit!
   ||funding==='free'&&v.u.free+amount>v.freeBase||funding==='test'&&v.u.trial+amount>v.trialBase
   ||funding!=='real'&&v.u.free+v.u.trial+amount>v.companyBase){this.alert('budget_100_percent');return false;}
  if(context.pool==='free'&&!this.db.prepare("SELECT 1 FROM attempts WHERE account_id=? AND pool='free' LIMIT 1").get(context.accountId)){
   const newAccounts=(this.db.prepare("SELECT COUNT(*) n FROM (SELECT account_id,MIN(at_ms) first_ms FROM attempts WHERE pool='free' GROUP BY account_id HAVING first_ms>? AND first_ms<=?)").get(n-3600000,n) as {n:number}).n;
   if(!integer(newAccounts)||newAccounts>=20)fail();
  }
  this.db.prepare("INSERT INTO attempts VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?,?)").run(ref,fingerprint,amount,n,v.u.period.key,v.u.month,v.u.day,context.accountId,context.jobId,context.pool,context.operation,funding);
  this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(n);if(context.pool==='free'&&(v.u.free+amount)*100>=v.freeBase*80)this.alert((v.u.free+amount)>=v.freeBase?'budget_100_percent':'budget_80_percent');
  return true;
 }));if(!accepted)fail();}
 finish(ref:string,outcome:'success'|'unknown'){this.tx(()=>{this.readControl();if(!SHA.test(ref)||!['success','unknown'].includes(outcome))fail();const row=this.db.prepare('SELECT state FROM attempts WHERE ref=?').get(ref) as any;if(!row)fail();if(row.state==='pending')this.db.prepare('UPDATE attempts SET state=? WHERE ref=?').run(outcome,ref);if(outcome==='unknown'||row.state==='unknown'){this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',changed=? WHERE id=1").run(this.now());this.alert('reconciliation_required');}});}
 pendingAlerts(){return this.tx(()=>{this.readControl();return this.db.prepare("SELECT id,code,at_ms FROM alerts WHERE delivery='pending' ORDER BY at_ms LIMIT 20").all() as {id:string;code:AdminBudgetAlertCode;at_ms:number}[];});}
 finishAlert(id:string,sent:boolean){this.tx(()=>{this.readControl();this.db.prepare("UPDATE alerts SET delivery=? WHERE id=? AND delivery='pending'").run(sent?'sent':'failed',id);});}
 snapshot():AdminBudgetSnapshot{return this.tx(()=>{const c=this.readControl(),v=this.calculate(c),n=this.now(),infra=this.infrastructure(),fresh=!!infra&&infra.observedAtMs<=n&&infra.expiresAtMs>n,currentTariff=this.tariffCurrent();
  let disk:AdminDiskObservation={diskCapacityGb:null,diskUsedGb:null,diskAlert:'unknown'};
  if(fresh)try{disk=captureAdminDiskObservation(infra,true);}catch{/* Optional display metrics do not authorize spending. */}
  const count=(op:string)=>Number((this.db.prepare('SELECT COUNT(*) n FROM attempts WHERE kst_period=? AND operation=?').get(v.u.period.key,op) as any).n);
  const paidUsed=Number((this.db.prepare("SELECT COUNT(*) n FROM (SELECT DISTINCT account_id,job_id FROM attempts WHERE kst_period=? AND pool='paid' AND operation='answer_generation' AND state='success')").get(v.u.period.key) as any).n);
  const freeUsed=Number((this.db.prepare("SELECT COUNT(*) n FROM (SELECT DISTINCT account_id,job_id FROM attempts WHERE kst_period=? AND pool='free' AND operation='answer_generation' AND state='success')").get(v.u.period.key) as any).n);
  let ready=false;try{this.ready(c);ready=true;}catch{}
  return {policy:{revision:c.revision,freeMonthlyBudgetKrw:v.p.freeMonthlyBudgetKrw,safetyBufferBps:v.p.safetyBufferBps},periodStartMs:v.u.period.start,periodEndMs:v.u.period.end,observedAtMs:n,
   limits:{expectedRevenueMicros:null,freeBudgetMicros:currentTariff?v.freeCap:null,infrastructureMicros:infra?.monthlyEstimateMicros??null,safetyReserveMicros:currentTariff?v.buffer:null,effectiveLimitMicros:currentTariff?v.target:null,appliedServerLimitMicros:c.project_limit,appliedProjectLimitMicros:c.project_limit,serverAppliedAtMs:c.server_at,projectAppliedAtMs:c.project_at,projectStatus:currentTariff&&c.project_at!==null&&c.project_at<=n&&n-c.project_at<=900000&&c.project_month===v.u.month&&c.project_limit!==null&&c.project_limit>=v.target?'applied':'pending'},
   usage:{asrAttempts:count('transcription'),generationAttempts:count('answer_generation'),free:{used:freeUsed,remaining:v.l.freeAvailable,reserved:v.l.freeReserved},paid:{used:paidUsed,remaining:v.l.paidAvailable,reserved:v.l.paidReserved}},
   costs:{estimatedMicros:v.u.monthly,reservedMicros:v.u.pending,paidLiabilityMicros:currentTariff?v.paidLiability:null,fxKrwPerUsdMicros:currentTariff?this.tariff.fxKrwPerUsdMicros:null,testPurchaseProjectedMicros:currentTariff?v.testPurchaseProjectedMicros:null},infrastructure:{status:!infra?'unavailable':fresh?'fresh':'stale',monthlyEstimateMicros:infra?.monthlyEstimateMicros??null,observedAtMs:infra?.observedAtMs??null,expiresAtMs:infra?.expiresAtMs??null,...disk},
   control:{state:ready?'running':c.reason==='manual_stop'?'stopped':'held',reason:ready?'none':c.reason==='manual_stop'?'manual_stop':!currentTariff?'reconciliation_required':!fresh?'infrastructure_stale':c.reason==='none'?'provider_unavailable':c.reason as AdminBudgetSnapshot['control']['reason'],changedAtMs:c.changed},
   alerts:(this.db.prepare('SELECT code,delivery,at_ms FROM alerts ORDER BY at_ms DESC LIMIT 20').all() as any[]).map(a=>({code:a.code,delivery:a.delivery,occurredAtMs:a.at_ms}))};
 });}
 close(){this.db.close();this.poisoned=true;}
}
