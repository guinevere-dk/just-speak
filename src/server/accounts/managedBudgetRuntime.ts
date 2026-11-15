import {join} from 'path';
import {OAuth2Client} from 'google-auth-library';
import {ManagedAiBudget,validateManagedPolicy} from './managedAiBudget';
import type {ManagedPolicy,ManagedTariff,InfrastructureReceipt} from './managedAiBudget';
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
 let costs:ProviderCosts|null=null;
 // Callers supplying a tracker must bind both named surfaces BEFORE opening
 // stores. This covers this constructor only, not other stores/processes.
 const openBudget=()=>new ManagedAiBudget(join(options.root,'managed-ai-budget.sqlite'),options.root,options.config.tariff,options.config.policy,
  ()=>options.ledger.fundingSnapshot(),()=>options.infrastructure.read(),now,(account,job)=>options.ledger.reservationForCost(account,job),{trialMonthlyBudgetKrw:options.config.trialMonthlyBudgetKrw},
  accountId=>options.ledger.fundingSnapshot(new Set([accountId])),()=>costs);
 const budget=options.quiescence?options.quiescence.runSync('managed-budget-startup',openBudget):openBudget();
 const controller=new ManagedBudgetController({budget,project,ownerIdentitySha256:options.ownerIdentitySha256,alerts:new GmailBudgetAlerts({token:options.gmailToken,fetch:options.fetchImpl}),refreshInputs:async()=>{
  // Absence/failure is never converted into a zero invoice. The core decides
  // whether existing authority can be retained or a fresh receipt is required.
  costs=null;
  await options.infrastructure.refresh();if(!options.infrastructure.read())throw Error('INFRASTRUCTURE_UNAVAILABLE');
  if(options.providerCosts)try{costs=structuredClone(await options.providerCosts());}catch{/* UNKNOWN remains null. */}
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
 return {gate,controller,budget,start(){if(started||closed)return;started=true;tick();},
  close(){if(closed)return;closed=true;if(timer)clearTimeout(timer);controller.close();if(inFlight)void inFlight.finally(()=>budget.close());else budget.close();}};
}
