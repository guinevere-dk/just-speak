import {join} from 'path';
import {createHash,randomUUID} from 'crypto';
import {OAuth2Client} from 'google-auth-library';
import {ManagedAiBudget,validateManagedPolicy,managedBaselineApprovalDigest,managedProviderCostsDigest} from './managedAiBudget';
import type {ManagedPolicy,ManagedTariff,InfrastructureReceipt,ManagedBaselineApproval,ManagedBaselineActor} from './managedAiBudget';
import {VerifiedInputTokenCounter} from './accountInputTokenCounter';
import {createVerifiedFfmpegDecoder} from './verifiedFfmpegDecoder';
import {GmailBudgetAlerts,ManagedBudgetController,OpenAiProjectSpendCap} from '../admin/budgetConnections';
import type {SqliteCreditPackLedger} from '../billing/creditPackLedger';
import type {AccountCostGate} from './accountCostAuthority';
import {captureKstFreeAllowancePolicy} from '../../commerce/billing/kstFreeAllowancePolicy';
import type {ProviderCosts} from '../../config/adminMonitor';
import type {LocalMaintenanceQuiescence} from './maintenanceQuiescence';
import {runMaintenanceAsync} from './maintenanceWork';

export type ManagedBudgetConfiguration={policy:ManagedPolicy;tariff:ManagedTariff;cutoverAtMs:number;trialMonthlyBudgetKrw:number;ffmpeg:{executablePath:string;executableSha256:string};capLinkedAlertId?:string};
export type ManagedBaselinePrepareRequest={version:1;requestId:string;projectId:string;ownerIdentitySha256:string;
 generation:string;expectedRevision:number;requestedAtMs:number;expiresAtMs:number};
export type ManagedBaselinePreparation=Readonly<{version:1;receiptId:string;projectId:string;ownerIdentitySha256:string;
 generation:string;expectedRevision:number;utcMonth:string;expectedMonthlyMicros:number;minimumMonthlyMicros:number;
 providerObservationSha256:string;preparedAtMs:number;expiresAtMs:number}>;
export function managedBaselinePrepareDigest(value:ManagedBaselinePrepareRequest){return createHash('sha256').update(JSON.stringify([
 'managed-provider-baseline-prepare-v1',value.version,value.requestId,value.projectId,value.ownerIdentitySha256,value.generation,
 value.expectedRevision,value.requestedAtMs,value.expiresAtMs])).digest('hex');}
const preparationDigest=(value:ManagedBaselinePreparation)=>createHash('sha256').update(JSON.stringify([
 value.version,value.receiptId,value.projectId,value.ownerIdentitySha256,value.generation,value.expectedRevision,value.utcMonth,
 value.expectedMonthlyMicros,value.minimumMonthlyMicros,value.providerObservationSha256,value.preparedAtMs,value.expiresAtMs])).digest('hex');
/** Parsing only. This function opens no file/socket and never enables a deployment. */
export function managedBudgetConfiguration(env:Readonly<Record<string,string|undefined>>):ManagedBudgetConfiguration|null{
 if(env.VERORY_MANAGED_AI_BUDGET_ENABLED===undefined||env.VERORY_MANAGED_AI_BUDGET_ENABLED==='0')return null;
 if(env.VERORY_MANAGED_AI_BUDGET_ENABLED!=='1')throw Error('MANAGED_BUDGET_CONFIG_INVALID');
 try{
  const raw=env.VERORY_MANAGED_AI_BUDGET_JSON;if(!raw||raw.length>8192)throw Error();
  const v=JSON.parse(raw) as ManagedBudgetConfiguration;
  if(Object.keys(v).filter(key=>key!=='capLinkedAlertId').sort().join(',')!=='cutoverAtMs,ffmpeg,policy,tariff,trialMonthlyBudgetKrw'||!v.ffmpeg||Object.keys(v.ffmpeg).sort().join(',')!=='executablePath,executableSha256'||typeof v.ffmpeg.executablePath!=='string'||v.ffmpeg.executablePath.length>1024||!/^[a-f0-9]{64}$/.test(v.ffmpeg.executableSha256)||!Number.isSafeInteger(v.trialMonthlyBudgetKrw)||v.trialMonthlyBudgetKrw<0||v.trialMonthlyBudgetKrw>v.policy.totalMonthlyBudgetKrw)throw Error();
  // Optional explicit binding to one existing full-cap alert. This parser never
  // discovers alerts or enables the runtime; its default remains absent/off.
  if(v.capLinkedAlertId!==undefined&&(typeof v.capLinkedAlertId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v.capLinkedAlertId)))throw Error();
  validateManagedPolicy(v.policy);captureKstFreeAllowancePolicy({kind:'kst-calendar-v1',cutoverAtMs:v.cutoverAtMs});
  if(!v.tariff||Object.keys(v.tariff).sort().join(',')!=='asrMicrosPerMinute,fxKrwPerUsdMicros,inputMicrosPerMillion,outputMicrosPerMillion,validFromMs,validUntilMs'||!Object.values(v.tariff).every(n=>Number.isSafeInteger(n)&&n>0)||v.tariff.validUntilMs<=v.tariff.validFromMs)throw Error();
  return structuredClone(v);
 }catch{throw Error('MANAGED_BUDGET_CONFIG_INVALID');}
}
export function gmailSendToken(serialized:string){
 try{
  if(serialized.length>16384)throw Error();const v=JSON.parse(serialized);
  if(Object.keys(v).sort().join(',')!=='clientId,clientSecret,refreshToken,scope'||v.scope!=='https://www.googleapis.com/auth/gmail.send'||[v.clientId,v.clientSecret,v.refreshToken].some(s=>typeof s!=='string'||s.length<8||s.length>4096||/[\s\x00-\x1f]/.test(s)))throw Error();
  const client=new OAuth2Client({clientId:v.clientId,clientSecret:v.clientSecret});client.setCredentials({refresh_token:v.refreshToken});
  return async()=>{try{const {token}=await client.getAccessToken();if(!token)throw Error();return token;}catch{throw Error('ALERT_AUTH_UNAVAILABLE');}};
 }catch{throw Error('ALERT_AUTH_CONFIG_INVALID');}
}
/** One runtime instance owns the shared writer. Starting its scheduler never
 * authorizes external writes: owner resume must first arm this process.
 * PUBLIC remains blocked by the separate release boundary until deployment review.
 */
export function openManagedBudgetRuntime(options:{root:string;config:ManagedBudgetConfiguration;ledger:SqliteCreditPackLedger;
 projectId:string;adminKey:string;inferenceKey:string;ownerIdentitySha256:string;fetchImpl:typeof fetch;
 infrastructure:{read():InfrastructureReceipt|null;refresh():Promise<unknown>};gmailToken:()=>Promise<string>;
 providerCosts?:()=>Promise<ProviderCosts>;now?:()=>number;quiescence?:LocalMaintenanceQuiescence}){
 if(!/^[a-f0-9]{64}$/.test(options.ownerIdentitySha256))throw Error('MANAGED_BUDGET_OWNER_REQUIRED');
 const now=options.now??Date.now,project=new OpenAiProjectSpendCap({key:options.adminKey,projectId:options.projectId,fetch:options.fetchImpl,now,capLinkedAlertId:options.config.capLinkedAlertId});
 const counter=new VerifiedInputTokenCounter({credential:options.inferenceKey,projectId:options.projectId,fetchImpl:options.fetchImpl});
 const parser=createVerifiedFfmpegDecoder(options.config.ffmpeg);
 let costs:ProviderCosts|null=null,costsEpoch=0;
 type Prepared={receipt:ManagedBaselinePreparation;epoch:number;committedApprovalSha256?:string};
 let prepared:Prepared|undefined,preparing=false;
 const owner=options.ownerIdentitySha256,projectId=options.projectId,tariffUntilMs=options.config.tariff.validUntilMs;
 const integer=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
 const unavailable=()=>Error('MANAGED_BASELINE_PREPARATION_UNAVAILABLE');
 const invalidateCosts=()=>{costs=null;prepared=undefined;return ++costsEpoch;};
 const immutableCosts=(value:ProviderCosts)=>{const result=structuredClone(value);managedProviderCostsDigest(result);
  result.days.forEach(day=>Object.freeze(day));Object.freeze(result.days);return Object.freeze(result);};
 const assertOperator=(actor:ManagedBaselineActor,digest:string)=>{
  if(closed||actor?.identitySha256!==owner||typeof actor.assertCurrent!=='function')throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');
  let result:unknown;try{result=actor.assertCurrent(digest);}catch{throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');}
  if(result!==undefined){if(result&&typeof (result as {then?:unknown}).then==='function')void Promise.resolve(result).catch(()=>{});throw Error('MANAGED_BASELINE_OPERATOR_REQUIRED');}
 };
 // Callers supplying a tracker must bind both named surfaces BEFORE opening
 // stores. This covers this constructor only, not other stores/processes.
 const openBudget=()=>new ManagedAiBudget(join(options.root,'managed-ai-budget.sqlite'),options.root,options.config.tariff,options.config.policy,
  ()=>options.ledger.fundingSnapshot(),()=>options.infrastructure.read(),now,(account,job)=>options.ledger.reservationForCost(account,job),{trialMonthlyBudgetKrw:options.config.trialMonthlyBudgetKrw},
  accountId=>options.ledger.fundingSnapshot(new Set([accountId])),()=>costs,{projectId:options.projectId,ownerIdentitySha256:options.ownerIdentitySha256});
 const budget=options.quiescence?options.quiescence.runSync('managed-budget-startup',openBudget):openBudget();
 const controller=new ManagedBudgetController({budget,project,ownerIdentitySha256:options.ownerIdentitySha256,alerts:new GmailBudgetAlerts({token:options.gmailToken,fetch:options.fetchImpl}),refreshInputs:async()=>{
  // Absence/failure is never converted into a zero invoice. The core decides
  // whether existing authority can be retained or a fresh receipt is required.
  const epoch=invalidateCosts();
  await options.infrastructure.refresh();if(!options.infrastructure.read())throw Error('INFRASTRUCTURE_UNAVAILABLE');
  if(epoch!==costsEpoch)throw unavailable();
  let observed:ProviderCosts|undefined;
  if(options.providerCosts)try{observed=structuredClone(await options.providerCosts());}catch{/* UNKNOWN remains null. */}
  if(epoch!==costsEpoch)throw unavailable();
  if(observed)costs=observed;
 }});
 const gate:AccountCostGate<ManagedAiBudget>={authority:budget,asrParser:parser,
  context:(accountId,jobId,operation)=>{const r=options.ledger.reservationForCost(accountId,jobId);if(!r?.reserved)throw Error('COST_RESERVATION_REQUIRED');return {accountId,jobId,operation,pool:r.pool,...(r.origin?{origin:r.origin}:{})};},
  measure:(operation,input,signal)=>operation==='answer_generation'?counter.measure(input,signal):undefined};
 let timer:ReturnType<typeof setTimeout>|undefined,closed=false,started=false,inFlight:Promise<void>|undefined;
 const schedule=()=>{if(!closed){timer=setTimeout(tick,60000);timer.unref();}};
 const tick=()=>{if(closed)return;
  // A closed admission skips the tick; it does not downgrade to untracked work.
  if(options.quiescence&&!options.quiescence.isAdmitting()){schedule();return;}
  let work:Promise<void>;
  try{work=options.quiescence?runMaintenanceAsync(options.quiescence,'managed-budget-sync',()=>controller.sync()):controller.sync();}
  catch{schedule();return;}
  inFlight=work.catch(()=>{/* Sanitized state/alert retained by controller; no secret logging. */}).finally(()=>{inFlight=undefined;schedule();});
 };
 /** Trusted local read/prepare only. The exact request is authorized before
  * Costs is read and after the await. One immutable observation is retained in
  * this process; the receipt is not authorization to change money or resume. */
 const prepareProviderBaseline=async(request:ManagedBaselinePrepareRequest,actor:ManagedBaselineActor)=>{
  const work=async()=>{
   if(!request||typeof request!=='object')throw unavailable();
   const requested=structuredClone(request),digest=managedBaselinePrepareDigest(requested);
   assertOperator(actor,digest);
   if(!requested||Object.keys(requested).sort().join(',')!=='expectedRevision,expiresAtMs,generation,ownerIdentitySha256,projectId,requestId,requestedAtMs,version'
    ||requested.version!==1||!/^[A-Za-z0-9_-]{16,128}$/.test(requested.requestId)||requested.projectId!==projectId||requested.ownerIdentitySha256!==owner
    ||requested.generation!==budget.generation||![requested.expectedRevision,requested.requestedAtMs,requested.expiresAtMs].every(integer)
    ||requested.expiresAtMs<=requested.requestedAtMs||requested.expiresAtMs>requested.requestedAtMs+300000||!options.providerCosts||preparing)throw unavailable();
   const checkRequest=()=>{const at=now(),snapshot=budget.snapshot();
    if(closed||!integer(at)||at<requested.requestedAtMs||at>=requested.expiresAtMs||at>=tariffUntilMs
     ||snapshot.policy.revision!==requested.expectedRevision||snapshot.control.state==='running')throw unavailable();return{at,snapshot};};
   checkRequest();preparing=true;const epoch=invalidateCosts();
   try{
    let observation:ProviderCosts;try{observation=immutableCosts(await options.providerCosts());}catch{throw Error('MANAGED_COSTS_READER_UNAVAILABLE');}
    assertOperator(actor,digest);const {at,snapshot}=checkRequest();
    if(epoch!==costsEpoch)throw unavailable();
    const utcMonth=new Date(at).toISOString().slice(0,7),monthStart=Date.parse(utcMonth+'-01T00:00:00.000Z');
    if(observation.periodStartMs!==monthStart||observation.syncedAtMs!>at||observation.periodEndMs>at||!integer(snapshot.costs.estimatedMicros))throw unavailable();
    const monthEnd=Date.UTC(new Date(at).getUTCFullYear(),new Date(at).getUTCMonth()+1,1);
    const expiresAtMs=Math.min(at+300000,requested.expiresAtMs,observation.syncedAtMs!+900000,observation.periodEndMs+900000,monthEnd,tariffUntilMs);
    if(expiresAtMs<=at)throw unavailable();
    const receipt:ManagedBaselinePreparation=Object.freeze({version:1,receiptId:randomUUID(),projectId,ownerIdentitySha256:owner,
     generation:budget.generation,expectedRevision:requested.expectedRevision,utcMonth,expectedMonthlyMicros:snapshot.costs.estimatedMicros,
     minimumMonthlyMicros:Math.max(snapshot.costs.estimatedMicros,Math.ceil(observation.total!*1e6)),
     providerObservationSha256:managedProviderCostsDigest(observation),preparedAtMs:at,expiresAtMs});
    costs=observation;prepared={receipt,epoch};return receipt;
   }finally{preparing=false;}
  };
  return options.quiescence?runMaintenanceAsync(options.quiescence,'managed-budget-sync',work):work();
 };
 /** Commit consumes the exact prepared observation without another Costs read.
  * New observations, another preparation, restart or expiry invalidate it. No
  * old cache is restored on failure, and no public operator route is added. */
 const reconcileProviderBaseline=async(approval:ManagedBaselineApproval,actor:ManagedBaselineActor,preparation:ManagedBaselinePreparation)=>{
  const work=async()=>{
   if(!approval||typeof approval!=='object')throw unavailable();
   const approved=structuredClone(approval),digest=managedBaselineApprovalDigest(approved);
   assertOperator(actor,digest);const entry=prepared;
   const check=()=>{
    const at=now(),snapshot=budget.snapshot(),receipt=entry?.receipt;
    if(!entry||prepared!==entry||entry.epoch!==costsEpoch||!receipt||!preparation
     ||Object.keys(preparation).sort().join(',')!==Object.keys(receipt).sort().join(',')||preparationDigest(preparation)!==preparationDigest(receipt)
     ||!integer(at)||at<receipt.preparedAtMs||at>=receipt.expiresAtMs||at>=tariffUntilMs||new Date(at).toISOString().slice(0,7)!==receipt.utcMonth
     ||approved.projectId!==projectId||approved.ownerIdentitySha256!==owner||approved.generation!==budget.generation
     ||approved.expectedRevision!==receipt.expectedRevision||approved.expectedMonthlyMicros!==receipt.expectedMonthlyMicros
     ||approved.utcMonth!==receipt.utcMonth||approved.providerObservationSha256!==receipt.providerObservationSha256
     ||approved.minimumMonthlyMicros<receipt.minimumMonthlyMicros||approved.approvedAtMs<receipt.preparedAtMs||approved.expiresAtMs>receipt.expiresAtMs
     ||entry.committedApprovalSha256&&entry.committedApprovalSha256!==digest
     ||snapshot.policy.revision!==receipt.expectedRevision+(entry.committedApprovalSha256?1:0)||snapshot.control.state==='running'
     ||!costs||managedProviderCostsDigest(costs)!==receipt.providerObservationSha256)throw unavailable();
   };
   try{check();
    const result=budget.reconcileProviderBaseline(approved,{identitySha256:actor.identitySha256,assertCurrent:current=>{assertOperator(actor,current);check();}});
    entry!.committedApprovalSha256=digest;return result;
   }catch(error){if(prepared===entry)prepared=undefined;throw error;}
  };
  return options.quiescence?runMaintenanceAsync(options.quiescence,'managed-budget-sync',work):work();
 };
 return {gate,controller,budget,prepareProviderBaseline,reconcileProviderBaseline,start(){if(started||closed)return;started=true;tick();},
  close(){if(closed)return;closed=true;prepared=undefined;++costsEpoch;if(timer)clearTimeout(timer);controller.close();if(inFlight)void inFlight.finally(()=>budget.close());else budget.close();}};
}
