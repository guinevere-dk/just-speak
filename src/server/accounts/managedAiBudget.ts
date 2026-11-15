import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {closeSync,constants,lstatSync,openSync,realpathSync} from 'fs';
import {dirname,resolve} from 'path';
import {kstFreeAllowancePeriod} from '../../commerce/billing/kstFreeAllowancePolicy';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import {captureAdminDiskObservation} from '../../config/adminMonitor';
import type {AdminBudgetSnapshot,AdminBudgetAlertCode,AdminDiskObservation,AdminBudgetTrialChange,ProviderCosts} from '../../config/adminMonitor';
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
export type ManagedPolicy={totalMonthlyBudgetKrw:number;freeMonthlyBudgetKrw:number;safetyBufferBps:number;dailyLimitMicros:number;maxConcurrent:number};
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
export class ManagedBudgetMigrationRequiredError extends Error {readonly code='MANAGED_BUDGET_MIGRATION_REQUIRED';constructor(){super('MANAGED_BUDGET_MIGRATION_REQUIRED');}}
type TrialRow={id:string;account_id:string;started:number;expires:number;utc_month:string;budget_krw:number;state:'active'|'stopped'};
type SyncRow={state:'idle'|'syncing'|'uncertain';plan_sha:string|null;started:number|null};

const V2_SQL={
 control:'CREATE TABLE control(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT NOT NULL,revision INTEGER NOT NULL,held INTEGER NOT NULL,reason TEXT NOT NULL,changed INTEGER NOT NULL,last_ms INTEGER NOT NULL,policy TEXT NOT NULL,project_limit INTEGER,project_at INTEGER,project_month TEXT,desired_limit INTEGER NOT NULL,server_at INTEGER)',
 attempts:"CREATE TABLE attempts(ref TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,amount INTEGER NOT NULL,at_ms INTEGER NOT NULL,kst_period TEXT NOT NULL,utc_month TEXT NOT NULL,utc_day TEXT NOT NULL,state TEXT NOT NULL,account_id TEXT NOT NULL,job_id TEXT NOT NULL,pool TEXT NOT NULL,operation TEXT NOT NULL,funding TEXT NOT NULL)",
 audit:'CREATE TABLE audit(change_id TEXT PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER NOT NULL)',
 alerts:'CREATE TABLE alerts(id TEXT PRIMARY KEY,code TEXT NOT NULL,at_ms INTEGER NOT NULL,delivery TEXT NOT NULL)',
 sync_journal:"CREATE TABLE sync_journal(id INTEGER PRIMARY KEY CHECK(id=1),state TEXT NOT NULL,plan_sha TEXT,started INTEGER)",
 trial_sessions:"CREATE TABLE trial_sessions(id TEXT PRIMARY KEY,account_id TEXT NOT NULL,started INTEGER NOT NULL,expires INTEGER NOT NULL,utc_month TEXT NOT NULL,budget_krw INTEGER NOT NULL,state TEXT NOT NULL)",
};
const ERASURE_SQL={
 settled_totals:"CREATE TABLE settled_totals(kst_period TEXT NOT NULL,utc_month TEXT NOT NULL,utc_day TEXT NOT NULL,pool TEXT NOT NULL,operation TEXT NOT NULL,funding TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),attempt_count INTEGER NOT NULL CHECK(attempt_count>=0),PRIMARY KEY(kst_period,utc_month,utc_day,pool,operation,funding))",
 signup_windows:"CREATE TABLE signup_windows(expires_ms INTEGER PRIMARY KEY,account_count INTEGER NOT NULL CHECK(account_count>0))",
 erasure_receipts:"CREATE TABLE erasure_receipts(operation_id TEXT PRIMARY KEY,source_digest TEXT NOT NULL,receipt_sha256 TEXT NOT NULL,removed_rows INTEGER NOT NULL,archived_micros INTEGER NOT NULL)",
};
const SQL={...V2_SQL,...ERASURE_SQL};
export type ManagedBudgetErasureReceipt={sourceDigest:string;receiptSha256:string;removedRows:number;archivedMicros:number};
export function validateManagedPolicy(p:ManagedPolicy){
 if(!p||!Object.values(p).every(integer)||Object.keys(p).sort().join(',')!=='dailyLimitMicros,freeMonthlyBudgetKrw,maxConcurrent,safetyBufferBps,totalMonthlyBudgetKrw'||p.totalMonthlyBudgetKrw<1||p.totalMonthlyBudgetKrw>1e9||p.freeMonthlyBudgetKrw>p.totalMonthlyBudgetKrw||p.safetyBufferBps>10000||p.maxConcurrent<1||p.maxConcurrent>16||p.dailyLimitMicros<1)fail();return {...p};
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
  private readonly now=Date.now,private readonly reservationForCost?:CostReservationLookup,funding:ManagedFunding={trialMonthlyBudgetKrw:0},
  private readonly trialLiability?:(accountId:string)=>BudgetLiability,private readonly providerCosts?:()=>ProviderCosts|null){
  validateManagedPolicy(initial);
  if(!funding||Object.keys(funding).join(',')!=='trialMonthlyBudgetKrw'||!integer(funding.trialMonthlyBudgetKrw)||funding.trialMonthlyBudgetKrw>initial.totalMonthlyBudgetKrw)fail();
  this.funding=Object.freeze({...funding});
  if(!tariff||!Object.values(tariff).every(n=>integer(n)&&n>0)||Object.keys(tariff).sort().join(',')!=='asrMicrosPerMinute,fxKrwPerUsdMicros,inputMicrosPerMillion,outputMicrosPerMillion,validFromMs,validUntilMs'||tariff.validUntilMs<=tariff.validFromMs)fail();
  this.tariff=Object.freeze({...tariff});
  if(resolve(path)!==path||resolve(root)!==root||dirname(path)!==root||realpathSync(root)!==root||lstatSync(root).isSymbolicLink())fail();
  this.files(false);if(!lstatSync(path,{throwIfNoEntry:false}))closeSync(openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_RDWR,0o600));
  this.db=new Database(path,{fileMustExist:true,timeout:250});
  try{this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');this.db.transaction(()=>{
   const rows=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
   if(this.db.pragma('application_id',{simple:true})===1447252790&&this.db.pragma('user_version',{simple:true})===1)throw new ManagedBudgetMigrationRequiredError();
   if(!rows.length&&this.db.pragma('application_id',{simple:true})===0&&this.db.pragma('user_version',{simple:true})===0){
    Object.values(SQL).forEach(sql=>this.db.exec(sql));this.db.exec('PRAGMA application_id=1447252790;PRAGMA user_version=3;');
    this.db.prepare("INSERT INTO control VALUES(1,?,0,1,'reconciliation_required',?,?,?,NULL,NULL,NULL,0,NULL)").run(this.generation,this.now(),this.now(),JSON.stringify(initial));
    this.db.prepare("INSERT INTO sync_journal VALUES(1,'idle',NULL,NULL)").run();
   }else {
    const version=this.db.pragma('user_version',{simple:true}),expected=version===2?V2_SQL:SQL;
    if(this.db.pragma('application_id',{simple:true})!==1447252790||![2,3].includes(Number(version))||rows.length!==Object.keys(expected).length
     ||rows.some(r=>r.type!=='table'||!Object.hasOwn(expected,r.name)||r.sql!==(expected as Record<string,string>)[r.name]))fail();
    // Exact v2 sources only; SQLite DDL and version change share the transaction.
    if(version===2){Object.values(ERASURE_SQL).forEach(sql=>this.db.exec(sql));this.db.pragma('user_version=3');}
   }
   if(this.db.pragma('integrity_check',{simple:true})!=='ok')fail();
   // Reopening a restored or restarted DB always invalidates any applied receipt.
   this.db.prepare("UPDATE control SET generation=?,held=1,reason='reconciliation_required',revision=revision+1,project_at=NULL,project_month=NULL,changed=? WHERE id=1").run(this.generation,this.now());
   this.db.prepare("UPDATE sync_journal SET state='uncertain' WHERE state='syncing'").run();
   this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
   this.readControl();this.syncState();this.alert('reconciliation_required');
  }).immediate();}catch(error){this.db.close();if(error instanceof ManagedBudgetMigrationRequiredError)throw error;fail();}
 }
 private files(required=true){for(const suffix of ['','-wal','-shm','-journal']){const s=lstatSync(this.path+suffix,{throwIfNoEntry:false});if(required&&!suffix&&!s||s&&(!s.isFile()||s.isSymbolicLink()||s.nlink!==1))fail();}}
 private readControl(){
  if(this.poisoned)fail();this.files();const c=this.db.prepare('SELECT * FROM control WHERE id=1').get() as Control,n=this.now();
  if(!c||c.generation!==this.generation||!integer(c.revision)||![0,1].includes(c.held)||!integer(n)||!integer(c.last_ms)||n<c.last_ms){this.poisoned=true;fail();}
  const policy=validateManagedPolicy(JSON.parse(c.policy));if(policy.totalMonthlyBudgetKrw<this.funding.trialMonthlyBudgetKrw)fail();return c;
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
 private settledSum(column:'amount'|'attempt_count',where:string,...args:(string|number)[]){const value=(this.db.prepare(`SELECT COALESCE(SUM(${column}),0) n FROM settled_totals WHERE ${where}`).get(...args) as {n:number}).n;if(!integer(value))fail();return value;}
 private usage(){const n=this.now(),period=this.period(n),iso=new Date(n).toISOString();
  const sum=(where:string,...args:any[])=>{const n=Number((this.db.prepare('SELECT COALESCE(SUM(amount),0) n FROM attempts WHERE '+where).get(...args) as {n:number}).n);if(!integer(n))fail();return n;};
  const both=(where:string,...args:(string|number)[])=>safe(BigInt(sum(where,...args))+BigInt(this.settledSum('amount',where,...args)));
  return {period,month:iso.slice(0,7),day:iso.slice(0,10),monthly:both('utc_month=?',iso.slice(0,7)),carry:sum("utc_month!=? AND state!='success'",iso.slice(0,7)),daily:both('utc_day=?',iso.slice(0,10)),free:both("kst_period=? AND pool='free'",period.key),trial:both("utc_month=? AND funding='test'",iso.slice(0,7)),pending:sum("state='pending'"),unsettled:Number((this.db.prepare("SELECT COUNT(*) n FROM attempts WHERE state!='success'").get() as {n:number}).n)};
 }
 private validateInputs(l:BudgetLiability){const n=this.now();if(!l||!integer(l.asOfMs)||l.asOfMs>n||n-l.asOfMs>5000||[l.accounts,l.freeAvailable,l.freeReserved,l.paidAvailable,l.paidReserved,l.refundDebt].some(v=>!integer(v))||l.nextRenewalAtMs!==null&&(!integer(l.nextRenewalAtMs)||l.nextRenewalAtMs<=l.asOfMs))fail();
  if(hasFunding(l)&&(FUNDING_FIELDS.some(key=>!integer(l[key]))
   ||BigInt(l.paidRealAvailable)+BigInt(l.paidTestAvailable)+BigInt(l.paidUnknownAvailable)!==BigInt(l.paidAvailable)
   ||BigInt(l.paidRealReserved)+BigInt(l.paidTestReserved)+BigInt(l.paidUnknownReserved)!==BigInt(l.paidReserved)))fail();return l;}
 private inputs(){return this.validateInputs(this.liability());}
 // Terra cache writes may cost 1.25x uncached input. Do not assume a cache discount.
 workflowMaximum(){return safe(BigInt(ceil(185,this.tariff.asrMicrosPerMinute,60))+BigInt(ceil(32768,this.tariff.inputMicrosPerMillion,800000))+BigInt(ceil(1200,this.tariff.outputMicrosPerMillion,1e6)));}
 /** A matching live customer hold is the only evidence that a charged stage is
  * already part of its remaining workflow estimate. The charge itself never moves
  * or disappears from attempts, including failures and previous UTC months. */
 private coveredReservations(unit:number,l:BudgetLiability,accountFilter?:string){
  const covered={free:0n,real:0n,test:0n};
  if(!this.reservationForCost)return covered;
  const jobs=new Map<string,{account:string;job:string;pool:'free'|'paid';funding:'free'|'real'|'test';amount:bigint}>();
  const rows=this.db.prepare('SELECT account_id,job_id,pool,operation,state,amount,funding FROM attempts').all() as {account_id:string;job_id:string;pool:'free'|'paid';operation:string;state:string;amount:number;funding:'free'|'real'|'test'}[];
  for(const row of rows){
   if(accountFilter!==undefined&&row.account_id!==accountFilter)continue;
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
 private syncState(){const row=this.db.prepare('SELECT state,plan_sha,started FROM sync_journal WHERE id=1').get() as SyncRow;
  if(!row||!['idle','syncing','uncertain'].includes(row.state)||row.state!=='idle'&&(!SHA.test(row.plan_sha??'')||!integer(row.started)))fail();return row;}
 private trial(){const rows=this.db.prepare("SELECT * FROM trial_sessions WHERE state='active' ORDER BY started DESC").all() as TrialRow[];
  if(rows.length>1)fail();const row=rows[0]??this.db.prepare('SELECT * FROM trial_sessions ORDER BY started DESC,rowid DESC LIMIT 1').get() as TrialRow|undefined;
  if(row&&(!boundedId(row.account_id)||!/^[A-Za-z0-9_-]{16,128}$/.test(row.id)||!integer(row.started)||!integer(row.expires)||row.expires<=row.started||row.expires-row.started>3600000||!integer(row.budget_krw)||row.budget_krw<1||!['active','stopped'].includes(row.state)||!/^\d{4}-\d{2}$/.test(row.utc_month)))fail();
  const active=!!row&&row.state==='active'&&row.started<=this.now()&&this.now()<row.expires&&row.utc_month===new Date(this.now()).toISOString().slice(0,7);
  return {row,active,state:!row?'inactive' as const:row.state==='stopped'?'stopped' as const:active?'active' as const:'expired' as const};}
 private costsObservation(month:string,monthly:number){
  let v:ProviderCosts|null|undefined;try{v=this.providerCosts?.();}catch{return {fresh:false,unreconciled:false};}
  const start=Date.parse(month+'-01T00:00:00.000Z'),n=this.now();
  if(!v||v.status!=='available'||v.currency!=='usd'||v.periodStartMs!==start||!integer(v.periodEndMs)||v.periodEndMs<start||v.periodEndMs>n||!integer(v.syncedAtMs)||v.syncedAtMs<v.periodEndMs||v.syncedAtMs>n||n-v.syncedAtMs>900000||typeof v.total!=='number'||!Number.isFinite(v.total)||v.total<0||v.total>Number.MAX_SAFE_INTEGER/1e6)return {fresh:false,unreconciled:false};
  const total=Math.ceil(v.total*1e6);return {fresh:true,unreconciled:total>monthly};
 }
 private calculate(c:Control){const p=validateManagedPolicy(JSON.parse(c.policy)),u=this.usage(),l=this.inputs(),unit=this.workflowMaximum();
  const toCap=(krw:number)=>safe(BigInt(krw)*1000000000000n/BigInt(this.tariff.fxKrwPerUsdMicros));
  const maximum=toCap(p.totalMonthlyBudgetKrw),freeCap=toCap(p.freeMonthlyBudgetKrw),freeBase=safe(BigInt(freeCap)*10000n/BigInt(10000+p.safetyBufferBps));
  const trialMonthlyCap=toCap(this.funding.trialMonthlyBudgetKrw),trialMonthlyBase=safe(BigInt(trialMonthlyCap)*10000n/BigInt(10000+p.safetyBufferBps));
  const covered=this.coveredReservations(unit,l);
  const freeLiability=safe((BigInt(l.freeAvailable)+BigInt(l.freeReserved))*BigInt(unit)-covered.free),paidLiability=safe((hasFunding(l)?BigInt(l.paidRealAvailable)+BigInt(l.paidRealReserved):BigInt(l.paidAvailable)+BigInt(l.paidReserved))*BigInt(unit)-covered.real);
  const freeRemaining=Math.max(0,Math.min(freeLiability,freeBase-u.free));
  const t=this.trial();let trialCap=0,trialBase=0,trialSpent=0,trialRemaining=0,trialLiability=0;
  if(t.row){trialCap=toCap(t.row.budget_krw);trialBase=safe(BigInt(trialCap)*10000n/BigInt(10000+p.safetyBufferBps));
   trialSpent=Number((this.db.prepare("SELECT COALESCE(SUM(amount),0) n FROM attempts WHERE funding='test' AND account_id=? AND at_ms>=?").get(t.row.account_id,t.row.started) as {n:number}).n);if(!integer(trialSpent))fail();}
  if(t.active){
   if(!this.trialLiability||!t.row||t.row.budget_krw>this.funding.trialMonthlyBudgetKrw)fail();
   const own=this.validateInputs(this.trialLiability(t.row.account_id));if(!hasFunding(own))fail();
   const ownCovered=this.coveredReservations(unit,own,t.row.account_id);
   trialLiability=safe((BigInt(own.paidTestAvailable)+BigInt(own.paidTestReserved))*BigInt(unit)-ownCovered.test);
   trialRemaining=Math.max(0,Math.min(trialLiability,trialBase-trialSpent,trialMonthlyBase-u.trial));
  }
  const floor=safe(BigInt(u.monthly)+BigInt(u.carry));
  const future=ceil(safe(BigInt(freeRemaining)+BigInt(trialRemaining)+BigInt(paidLiability)),10000+p.safetyBufferBps,10000);
  const required=safe(BigInt(floor)+BigInt(future)),ceiling=Math.floor(maximum/10000)*10000;
  let target=Math.min(ceiling,Math.max(10000,ceil(required,1,10000)*10000));
  const observation=this.costsObservation(u.month,u.monthly);
  const reduction=c.project_limit!==null&&target<c.project_limit;
  const reductionBlocked=reduction&&!observation.fresh;
  if(reductionBlocked&&c.project_limit!==null&&c.project_limit<=ceiling)target=c.project_limit;
  const projected=hasFunding(l)?(((BigInt(l.paidTestAvailable)+BigInt(l.paidTestReserved))*BigInt(unit)-covered.test)*BigInt(10000+p.safetyBufferBps)+9999n)/10000n:null;
  const testPurchaseProjectedMicros=projected!==null&&projected<=BigInt(Number.MAX_SAFE_INTEGER)?Number(projected):null;
  return {p,u,l,unit,freeCap,freeBase,trialCap,trialBase,trialMonthlyBase,trialSpent,trialRemaining,trialLiability,t,paidLiability,freeLiability,target,required,maximum,ceiling,floor,observation,reductionBlocked,testPurchaseProjectedMicros,buffer:future-freeRemaining-trialRemaining-paidLiability};
 }
 /** Plans retain cost floors; they never authorize a provider write by themselves. */
 plan(){return this.activeTariff(()=>this.tx(()=>{const c=this.readControl(),v=this.calculate(c);
  if(v.ceiling<10000||v.floor>v.ceiling||v.observation.unreconciled||v.reductionBlocked&&c.project_limit!>v.ceiling||c.project_month!==v.u.month&&!v.observation.fresh)fail();
  const {asOfMs,...balances}=v.l;
  const fingerprint=hash([v.u.month,v.p,balances,v.u.monthly,v.u.carry,v.required,v.target,v.t.row??null,v.t.active,v.trialRemaining]);
  return {generation:c.generation,revision:c.revision,month:v.u.month,thresholdMicros:v.target,fingerprint,appliedThresholdMicros:c.project_limit,reduction:c.project_limit!==null&&v.target<c.project_limit};
 }));}
 beginProviderSync(plan:ReturnType<ManagedAiBudget['plan']>){this.tx(()=>{const fresh=this.plan(),state=this.syncState();
  if(state.state!=='idle'||hash(plan)!==hash(fresh))fail();
  this.db.prepare("UPDATE sync_journal SET state='syncing',plan_sha=?,started=? WHERE id=1").run(hash(plan),this.now());
 });}
 failProviderSync(plan:ReturnType<ManagedAiBudget['plan']>){this.tx(()=>{const c=this.readControl(),state=this.syncState();
  if(state.state==='syncing'&&state.plan_sha===hash(plan))this.db.prepare("UPDATE sync_journal SET state='uncertain' WHERE id=1").run();
  if(c.reason!=='manual_stop')this.db.prepare("UPDATE control SET held=1,reason='provider_unavailable',project_at=NULL,changed=? WHERE id=1").run(this.now());
  if(c.reason!=='manual_stop')this.alert('provider_sync_failed');
 });}
 applyProjectReceipt(plan:ReturnType<ManagedAiBudget['plan']>,actualMicros:number,assertCurrent:()=>void){this.activeTariff(()=>this.tx(()=>{const c=this.readControl(),fresh=this.plan(),state=this.syncState();
  if(state.state!=='syncing'||state.plan_sha!==hash(plan)||hash(plan)!==hash(fresh)||actualMicros!==plan.thresholdMicros)fail();
  assertCurrent();this.db.prepare('UPDATE control SET project_limit=?,project_at=?,project_month=?,desired_limit=?,server_at=? WHERE id=1').run(actualMicros,this.now(),fresh.month,actualMicros,this.now());
  this.db.prepare("UPDATE sync_journal SET state='idle',plan_sha=NULL,started=NULL WHERE id=1").run();
 }));}
 private alert(code:AdminBudgetAlertCode,incident?:string){const id=hash([code,this.period(this.now()).key,...(incident?[incident]:[])]);this.db.prepare("INSERT OR IGNORE INTO alerts VALUES(?,?,?,'pending')").run(id,code,this.now());}
 failProvider(expectedRevision?:number){this.diagnose('provider_sync_failed',expectedRevision);}
 changeApplied(changeId:string,payload:unknown){return this.tx(()=>{this.readControl();if(!/^[A-Za-z0-9_-]{16,128}$/.test(changeId))fail();const row=this.db.prepare('SELECT payload FROM audit WHERE change_id=?').get(changeId) as {payload:string}|undefined;if(!row)return false;if(row.payload!==hash([this.generation,payload]))fail();return true;});}
 change(changeId:string,expectedRevision:number,payload:unknown,assertCurrent:()=>void,patch:()=>void){return this.tx(()=>{const c=this.readControl(),digest=hash([this.generation,payload]),prior=this.db.prepare('SELECT * FROM audit WHERE change_id=?').get(changeId) as any;
  if(!/^[A-Za-z0-9_-]{16,128}$/.test(changeId)||!integer(expectedRevision))fail();
  if(prior){if(prior.payload!==digest)fail();return;}
  if(c.revision!==expectedRevision)fail();assertCurrent();patch();this.db.prepare('UPDATE control SET revision=revision+1,changed=?,last_ms=? WHERE id=1').run(this.now(),this.now());this.db.prepare('INSERT INTO audit VALUES(?,?,?)').run(changeId,digest,c.revision+1);
 });}
 setPolicy(changeId:string,revision:number,freeMonthlyBudgetKrw:number,safetyBufferBps:number,assertCurrent:()=>void,totalMonthlyBudgetKrw:number){
  this.change(changeId,revision,[freeMonthlyBudgetKrw,safetyBufferBps,totalMonthlyBudgetKrw],assertCurrent,()=>{
   const control=this.readControl(),previous=validateManagedPolicy(JSON.parse(control.policy));
   const policy=validateManagedPolicy({...previous,freeMonthlyBudgetKrw,safetyBufferBps,totalMonthlyBudgetKrw});
   if(policy.totalMonthlyBudgetKrw<this.funding.trialMonthlyBudgetKrw)fail();
   const maximum=safe(BigInt(totalMonthlyBudgetKrw)*1000000000000n/BigInt(this.tariff.fxKrwPerUsdMicros)),u=this.usage();
   if(u.monthly+u.carry>Math.floor(maximum/10000)*10000)fail();
   this.db.prepare("UPDATE control SET policy=?,held=1,reason='policy_pending',project_at=NULL,desired_limit=0 WHERE id=1").run(JSON.stringify(policy));this.alert('policy_changed');
  });
 }
 setTrial(change:AdminBudgetTrialChange,accountId:string,assertCurrent:()=>void){
  if(!boundedId(accountId)||!change||!['start','stop'].includes(change.action))fail();
  this.change(change.changeId,change.expectedRevision,[change.action,change.action==='start'?change.budgetKrw:null,change.action==='start'?change.durationMinutes:null,accountId],assertCurrent,()=>{
   const c=this.readControl(),p=validateManagedPolicy(JSON.parse(c.policy)),t=this.trial();
   if(change.action==='stop'){
    if(t.row&&t.row.account_id!==accountId)fail();
    this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
   }else{
    if(t.active||!integer(change.budgetKrw)||change.budgetKrw<1||change.budgetKrw>this.funding.trialMonthlyBudgetKrw||change.budgetKrw>p.totalMonthlyBudgetKrw||!integer(change.durationMinutes)||change.durationMinutes<1||change.durationMinutes>60||!this.trialLiability)fail();
    const own=this.validateInputs(this.trialLiability(accountId));if(!hasFunding(own))fail();
    this.db.prepare("UPDATE trial_sessions SET state='stopped' WHERE state='active'").run();
    this.db.prepare("INSERT INTO trial_sessions VALUES(?,?,?,?,?,?,'active')").run(change.changeId,accountId,this.now(),Math.min(this.now()+change.durationMinutes*60000,Date.UTC(new Date(this.now()).getUTCFullYear(),new Date(this.now()).getUTCMonth()+1,1)),new Date(this.now()).toISOString().slice(0,7),change.budgetKrw);
   }
   this.db.prepare('UPDATE control SET project_at=NULL WHERE id=1').run();
  });
 }
 setRunning(changeId:string,revision:number,running:boolean,assertCurrent:()=>void){const change=()=>this.change(changeId,revision,[running],assertCurrent,()=>{const c=this.readControl();if(running)this.ready(c,true);this.db.prepare('UPDATE control SET held=?,reason=? WHERE id=1').run(running?0:1,running?'none':'manual_stop');if(!running)this.alert('ai_stopped');});if(running)this.activeTariff(change);else change();}
 private ready(c:Control,resuming=false){const v=this.calculate(c),infra=this.infrastructure();
  if(this.syncState().state!=='idle'||!this.tariffCurrent()||v.observation.unreconciled||resuming&&!v.observation.fresh||v.floor>v.ceiling||!resuming&&c.held||c.project_month!==v.u.month||c.project_limit===null||c.project_at===null||this.now()-c.project_at>900000||c.project_at>this.now()||c.project_limit>v.ceiling||!infra||![infra.monthlyEstimateMicros,infra.observedAtMs,infra.expiresAtMs].every(integer)||infra.observedAtMs>this.now()||infra.expiresAtMs<=this.now()||resuming&&v.u.unsettled>0||this.db.prepare("SELECT 1 FROM attempts WHERE state='unknown' LIMIT 1").get())fail();return v;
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
  const realProtection=Math.min(v.paidLiability,Math.max(0,v.ceiling-v.floor));
  if(v.u.daily+amount>v.p.dailyLimitMicros||v.floor+amount>Math.min(c.project_limit!,v.ceiling)
   ||funding!=='real'&&v.floor+amount+realProtection>Math.min(c.project_limit!,v.ceiling)
   ||funding==='free'&&v.u.free+amount>v.freeBase||funding==='test'&&(!v.t.active||v.t.row?.account_id!==context.accountId||v.trialSpent+amount>v.trialBase||v.u.trial+amount>v.trialMonthlyBase)){this.alert('budget_100_percent');return false;}
  if(context.pool==='free'&&!this.db.prepare("SELECT 1 FROM attempts WHERE account_id=? AND pool='free' LIMIT 1").get(context.accountId)){
   const live=(this.db.prepare("SELECT COUNT(*) n FROM (SELECT account_id,MIN(at_ms) first_ms FROM attempts WHERE pool='free' GROUP BY account_id HAVING first_ms>? AND first_ms<=?)").get(n-3600000,n) as {n:number}).n;
   const erased=(this.db.prepare('SELECT COALESCE(SUM(account_count),0) n FROM signup_windows WHERE expires_ms>?').get(n) as {n:number}).n;
   if(!integer(live)||!integer(erased))fail();const newAccounts=safe(BigInt(live)+BigInt(erased));
   if(!integer(newAccounts)||newAccounts>=20)fail();
  }
  this.db.prepare("INSERT INTO attempts VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?,?)").run(ref,fingerprint,amount,n,v.u.period.key,v.u.month,v.u.day,context.accountId,context.jobId,context.pool,context.operation,funding);
  this.db.prepare('UPDATE control SET last_ms=? WHERE id=1').run(n);if(context.pool==='free'&&(v.u.free+amount)*100>=v.freeBase*80)this.alert((v.u.free+amount)>=v.freeBase?'budget_100_percent':'budget_80_percent');
  return true;
 }));if(!accepted)fail();}
 finish(ref:string,outcome:'success'|'unknown'){this.tx(()=>{this.readControl();if(!SHA.test(ref)||!['success','unknown'].includes(outcome))fail();const row=this.db.prepare('SELECT state FROM attempts WHERE ref=?').get(ref) as any;if(!row)fail();if(row.state==='pending')this.db.prepare('UPDATE attempts SET state=? WHERE ref=?').run(outcome,ref);if(outcome==='unknown'||row.state==='unknown'){this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',changed=? WHERE id=1").run(this.now());this.alert('reconciliation_required');}});}
 private erasureRows(accountId:string){
  if(!boundedId(accountId))fail();
  const attempts=this.db.prepare('SELECT * FROM attempts WHERE account_id=? ORDER BY ref').all(accountId) as {ref:string;fingerprint:string;amount:number;at_ms:number;kst_period:string;utc_month:string;utc_day:string;state:string;account_id:string;job_id:string;pool:string;operation:BetaOperation;funding:string}[];
  for(const row of attempts){
   if(!integer(row.amount)||row.amount<1||!integer(row.at_ms)||row.at_ms>this.now()||!SHA.test(row.fingerprint)||!['pending','success','unknown'].includes(row.state)
    ||!['free','paid'].includes(row.pool)||!['free','real','test'].includes(row.funding)||(row.pool==='free')!==(row.funding==='free')
    ||this.reference(accountId,row.job_id,row.operation)!==row.ref||row.kst_period!==this.period(row.at_ms).key||row.utc_month!==new Date(row.at_ms).toISOString().slice(0,7)||row.utc_day!==new Date(row.at_ms).toISOString().slice(0,10))fail();
  }
  const trials=this.db.prepare('SELECT * FROM trial_sessions WHERE account_id=? ORDER BY id').all(accountId) as TrialRow[];
  const audit=this.db.prepare('SELECT * FROM audit WHERE change_id IN (SELECT id FROM trial_sessions WHERE account_id=?) ORDER BY change_id').all(accountId);
  return {attempts,trials,audit};
 }
 /** Maintenance dry-run: no provider calls, identity fields, raw records or erasure. */
 deletionInventory(accountId:string){return this.tx(()=>{
  const c=this.readControl(),rows=this.erasureRows(accountId),blockers:string[]=[];
  if(rows.attempts.some(r=>r.state==='pending'))blockers.push('managed-budget-pending');
  if(rows.attempts.some(r=>r.state==='unknown'))blockers.push('managed-budget-unknown');
  if(rows.trials.some(r=>r.state==='active'&&r.expires>this.now()))blockers.push('managed-budget-active-trial');
  if(!c.held)blockers.push('managed-budget-maintenance-hold-required');
  if(this.syncState().state!=='idle')blockers.push('managed-budget-provider-sync-unresolved');
  return {scope:'managed-ai-budget' as const,count:rows.attempts.length+rows.trials.length+rows.audit.length,digest:hash([accountId,rows]),blockers};
 });}
 private readErasure(operationId:string,expectedDigest:string):ManagedBudgetErasureReceipt{
  if(!boundedId(operationId)||operationId.length<16||!SHA.test(expectedDigest))fail();
  const row=this.db.prepare('SELECT * FROM erasure_receipts WHERE operation_id=?').get(operationId) as {source_digest:string;receipt_sha256:string;removed_rows:number;archived_micros:number}|undefined;
  if(!row||row.source_digest!==expectedDigest||!integer(row.removed_rows)||!integer(row.archived_micros)||row.receipt_sha256!==hash(['managed-budget-erasure-v1',operationId,expectedDigest,row.removed_rows,row.archived_micros]))fail();
  return {sourceDigest:row.source_digest,receiptSha256:row.receipt_sha256,removedRows:row.removed_rows,archivedMicros:row.archived_micros};
 }
 verifyErasure(operationId:string,expectedDigest:string){return this.tx(()=>{this.readControl();return this.readErasure(operationId,expectedDigest);});}
 /** Exact inventory under the operator's exclusive writer lease. Numerical costs
  * and rate windows survive; account/job/ref/fingerprint/trial rows do not. The
  * opaque receipt is for the erasure journal, not a persistent account tombstone. */
 eraseAccount(accountId:string,expectedDigest:string,operationId:string):ManagedBudgetErasureReceipt{return this.tx(()=>{
  this.readControl();if(!boundedId(operationId)||operationId.length<16||!SHA.test(expectedDigest))fail();
  const inventory=this.deletionInventory(accountId);
  if(this.db.prepare('SELECT 1 FROM erasure_receipts WHERE operation_id=?').get(operationId)){
   if(inventory.count!==0)fail();return this.readErasure(operationId,expectedDigest);
  }
  if(inventory.blockers.length||inventory.digest!==expectedDigest)fail();
  const rows=this.erasureRows(accountId),total=safe(rows.attempts.reduce((sum,r)=>sum+BigInt(r.amount),0n));
  const groups=this.db.prepare('SELECT kst_period,utc_month,utc_day,pool,operation,funding,SUM(amount) amount,COUNT(*) attempt_count FROM attempts WHERE account_id=? GROUP BY kst_period,utc_month,utc_day,pool,operation,funding').all(accountId) as {kst_period:string;utc_month:string;utc_day:string;pool:string;operation:string;funding:string;amount:number;attempt_count:number}[];
  for(const group of groups){
   const keys=[group.kst_period,group.utc_month,group.utc_day,group.pool,group.operation,group.funding];
   const old=this.db.prepare('SELECT amount,attempt_count FROM settled_totals WHERE kst_period=? AND utc_month=? AND utc_day=? AND pool=? AND operation=? AND funding=?').get(...keys) as {amount:number;attempt_count:number}|undefined;
   if(!integer(group.amount)||!integer(group.attempt_count)||old&&(!integer(old.amount)||!integer(old.attempt_count)))fail();
   const amount=safe(BigInt(group.amount)+BigInt(old?.amount??0)),count=safe(BigInt(group.attempt_count)+BigInt(old?.attempt_count??0));
   this.db.prepare('INSERT OR REPLACE INTO settled_totals VALUES(?,?,?,?,?,?,?,?)').run(...keys,amount,count);
  }
  const first=rows.attempts.filter(r=>r.pool==='free').reduce((min,r)=>Math.min(min,r.at_ms),Infinity);
  if(first>this.now()-3600000&&first<=this.now()){
   // Round expiry up to a minute: no per-account timestamp, at most 59.999 s
   // extra protection. Deletion can never free a signup slot early.
   const expiry=Math.ceil((first+3600000)/60000)*60000;
   const old=(this.db.prepare('SELECT account_count FROM signup_windows WHERE expires_ms=?').get(expiry) as {account_count:number}|undefined)?.account_count??0;
   if(!integer(old))fail();this.db.prepare('INSERT OR REPLACE INTO signup_windows VALUES(?,?)').run(expiry,safe(BigInt(old)+1n));
  }
  this.db.prepare('DELETE FROM audit WHERE change_id IN (SELECT id FROM trial_sessions WHERE account_id=?)').run(accountId);
  this.db.prepare('DELETE FROM trial_sessions WHERE account_id=?').run(accountId);
  this.db.prepare('DELETE FROM attempts WHERE account_id=?').run(accountId);
  const receipt=hash(['managed-budget-erasure-v1',operationId,expectedDigest,inventory.count,total]);
  this.db.prepare('INSERT INTO erasure_receipts VALUES(?,?,?,?,?)').run(operationId,expectedDigest,receipt,inventory.count,total);
  this.db.prepare("UPDATE control SET held=1,reason='reconciliation_required',revision=revision+1,project_at=NULL,changed=?,last_ms=? WHERE id=1").run(this.now(),this.now());
  return this.readErasure(operationId,expectedDigest);
 });}
 pendingAlerts(){return this.tx(()=>{this.readControl();return this.db.prepare("SELECT id,code,at_ms FROM alerts WHERE delivery='pending' ORDER BY at_ms LIMIT 20").all() as {id:string;code:AdminBudgetAlertCode;at_ms:number}[];});}
 finishAlert(id:string,sent:boolean){this.tx(()=>{this.readControl();this.db.prepare("UPDATE alerts SET delivery=? WHERE id=? AND delivery='pending'").run(sent?'sent':'failed',id);});}
 snapshot():AdminBudgetSnapshot{return this.tx(()=>{const c=this.readControl(),v=this.calculate(c),n=this.now(),infra=this.infrastructure(),fresh=!!infra&&infra.observedAtMs<=n&&infra.expiresAtMs>n,currentTariff=this.tariffCurrent();
  let disk:AdminDiskObservation={diskCapacityGb:null,diskUsedGb:null,diskAlert:'unknown'};
  if(fresh)try{disk=captureAdminDiskObservation(infra,true);}catch{/* Optional display metrics do not authorize spending. */}
  const count=(op:string)=>safe(BigInt((this.db.prepare('SELECT COUNT(*) n FROM attempts WHERE kst_period=? AND operation=?').get(v.u.period.key,op) as {n:number}).n)+BigInt(this.settledSum('attempt_count','kst_period=? AND operation=?',v.u.period.key,op)));
  const used=(pool:'paid'|'free')=>safe(BigInt((this.db.prepare("SELECT COUNT(*) n FROM (SELECT DISTINCT account_id,job_id FROM attempts WHERE kst_period=? AND pool=? AND operation='answer_generation' AND state='success')").get(v.u.period.key,pool) as {n:number}).n)+BigInt(this.settledSum('attempt_count',"kst_period=? AND pool=? AND operation='answer_generation'",v.u.period.key,pool)));
  const paidUsed=used('paid'),freeUsed=used('free');
  let ready=false;try{this.ready(c);ready=true;}catch{}
  return {policy:{revision:c.revision,totalMonthlyBudgetKrw:v.p.totalMonthlyBudgetKrw,freeMonthlyBudgetKrw:v.p.freeMonthlyBudgetKrw,safetyBufferBps:v.p.safetyBufferBps},periodStartMs:v.u.period.start,periodEndMs:v.u.period.end,observedAtMs:n,
   limits:{expectedRevenueMicros:null,freeBudgetMicros:currentTariff?v.freeCap:null,infrastructureMicros:infra?.monthlyEstimateMicros??null,safetyReserveMicros:currentTariff?v.buffer:null,effectiveLimitMicros:currentTariff?v.target:null,appliedServerLimitMicros:c.project_limit,appliedProjectLimitMicros:c.project_limit,serverAppliedAtMs:c.server_at,projectAppliedAtMs:c.project_at,projectStatus:currentTariff&&c.project_at!==null&&c.project_at<=n&&n-c.project_at<=900000&&c.project_month===v.u.month&&c.project_limit!==null&&c.project_limit>=v.target?'applied':'pending'},
   usage:{asrAttempts:count('transcription'),generationAttempts:count('answer_generation'),free:{used:freeUsed,remaining:v.l.freeAvailable,reserved:v.l.freeReserved},paid:{used:paidUsed,remaining:v.l.paidAvailable,reserved:v.l.paidReserved},...(hasFunding(v.l)?{paidReal:{used:null,remaining:v.l.paidRealAvailable+v.l.paidRealReserved,reserved:v.l.paidRealReserved},paidTest:{used:null,remaining:v.l.paidTestAvailable+v.l.paidTestReserved,reserved:v.l.paidTestReserved},paidUnknown:{used:null,remaining:v.l.paidUnknownAvailable+v.l.paidUnknownReserved,reserved:v.l.paidUnknownReserved}}:{})},
   automation:{monthlyMaximumMicros:currentTariff?v.ceiling:null,requiredMicros:currentTariff?v.required:null,shortfallMicros:currentTariff?Math.max(0,v.required-v.ceiling):null,syncState:this.syncState().state,
    trial:{state:v.t.state,budgetMicros:currentTariff?v.trialCap:null,remainingMicros:currentTariff&&v.t.active?ceil(Math.max(0,Math.min(v.trialBase-v.trialSpent,v.trialMonthlyBase-v.u.trial)),10000+v.p.safetyBufferBps,10000):currentTariff?0:null,expiresAtMs:v.t.row?.expires??null,projectedMicros:currentTariff?ceil(v.trialRemaining,10000+v.p.safetyBufferBps,10000):null}},
   costs:{estimatedMicros:v.u.monthly,reservedMicros:v.u.pending,paidLiabilityMicros:currentTariff?v.paidLiability:null,fxKrwPerUsdMicros:currentTariff?this.tariff.fxKrwPerUsdMicros:null,testPurchaseProjectedMicros:currentTariff?v.testPurchaseProjectedMicros:null},infrastructure:{status:!infra?'unavailable':fresh?'fresh':'stale',monthlyEstimateMicros:infra?.monthlyEstimateMicros??null,observedAtMs:infra?.observedAtMs??null,expiresAtMs:infra?.expiresAtMs??null,...disk},
   control:{state:ready?'running':c.reason==='manual_stop'?'stopped':'held',reason:ready?'none':c.reason==='manual_stop'?'manual_stop':!currentTariff?'reconciliation_required':!fresh?'infrastructure_stale':c.reason==='none'?'provider_unavailable':c.reason as AdminBudgetSnapshot['control']['reason'],changedAtMs:c.changed},
   alerts:(this.db.prepare('SELECT code,delivery,at_ms FROM alerts ORDER BY at_ms DESC LIMIT 20').all() as any[]).map(a=>({code:a.code,delivery:a.delivery,occurredAtMs:a.at_ms}))};
 });}
 close(){this.db.close();this.poisoned=true;}
}
