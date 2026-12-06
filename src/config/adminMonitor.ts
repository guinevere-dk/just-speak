export const ADMIN_MONITOR_ACCESS='/api/v1/account/operations/access';
export const ADMIN_MONITOR_STATUS='/api/v1/account/operations/status';
export const ADMIN_MONITOR_STATUS_V2=ADMIN_MONITOR_STATUS+'?version=2';
export const ADMIN_BUDGET_POLICY='/api/v1/account/operations/budget-policy';
export const ADMIN_AI_CONTROL='/api/v1/account/operations/ai-control';
export const ADMIN_BUDGET_TRIAL='/api/v1/account/operations/budget-trial';
export type OperationDay={dateUtc:string;calls:number;success:number;failure:number;unknown:number;retries:number;latencyMs:number};
export type ProviderCosts={status:'unconfigured'|'available'|'stale'|'unavailable';currency:'usd';periodStartMs:number;periodEndMs:number;syncedAtMs:number|null;total:number|null;days:{dateUtc:string;amount:number}[]};
export type AdminMonitorView={version:1;generatedAtMs:number;collectionStartedAtMs:number;operationsUpdatedAtMs:number|null;operationsDegraded:boolean;days:OperationDay[];costs:ProviderCosts};
export const ADMIN_BUDGET_DEFAULTS={freeMonthlyBudgetKrw:200000,safetyBufferBps:2500} as const;
export type AdminBudgetPolicy={revision:number;freeMonthlyBudgetKrw:number;safetyBufferBps:number;totalMonthlyBudgetKrw?:number};
export type AdminBudgetReason='none'|'manual_stop'|'budget_exhausted'|'provider_unavailable'|'infrastructure_stale'|'reconciliation_required'|'not_configured'|'policy_pending';
export type AdminBudgetAlertCode='budget_80_percent'|'budget_100_percent'|'ai_stopped'|'provider_sync_failed'|'infrastructure_stale'|'policy_changed'|'reconciliation_required';
type BudgetBalance={used:number|null;remaining:number|null;reserved:number|null};
/** Aggregate disk observation only; never a storage mutation or email delivery receipt. */
export type AdminDiskObservation={diskCapacityGb:number|null;diskUsedGb:number|null;diskAlert:'disk_90_percent'|'none'|'unknown'};
export type AdminBudgetAutomation={monthlyMaximumMicros:number|null;requiredMicros:number|null;shortfallMicros:number|null;syncState:'idle'|'syncing'|'uncertain';
 trial:{state:'inactive'|'active'|'expired'|'stopped';budgetMicros:number|null;remainingMicros:number|null;expiresAtMs:number|null;projectedMicros:number|null}};
export type AdminCapacitySnapshot={freeDailyUsed:number;freeDailyLimit:number;globalDailyUsed:number;globalDailyLimit:number;globalConcurrencyLimit:number;accountRequestsPerMinute:number};
/** Aggregate amounts are integer USD micros (1e6/USD); no identities or provider payloads. */
export type AdminBudgetSnapshot={
 policy:AdminBudgetPolicy;periodStartMs:number;periodEndMs:number;observedAtMs:number;
 limits:{expectedRevenueMicros:number|null;freeBudgetMicros:number|null;infrastructureMicros:number|null;safetyReserveMicros:number|null;effectiveLimitMicros:number|null;appliedServerLimitMicros:number|null;appliedProjectLimitMicros:number|null;serverAppliedAtMs:number|null;projectAppliedAtMs:number|null;projectStatus:'applied'|'pending'|'unavailable'|'failed'};
 usage:{asrAttempts:number|null;generationAttempts:number|null;free:BudgetBalance;paid:BudgetBalance;paidReal?:BudgetBalance;paidTest?:BudgetBalance;paidUnknown?:BudgetBalance};
 costs:{estimatedMicros:number|null;reservedMicros:number|null;paidLiabilityMicros:number|null;fxKrwPerUsdMicros:number|null;testPurchaseProjectedMicros?:number|null};
 /** Observed API state is not an applied receipt or proof that requests are blocked. */
 provider?:{observedAtMs:number|null;thresholdMicros:number|null;enforcement:'inactive'|'enforcing'|'unknown'};
 automation?:AdminBudgetAutomation;
 capacity?:AdminCapacitySnapshot;
 infrastructure:{status:'fresh'|'stale'|'unavailable';monthlyEstimateMicros:number|null;observedAtMs:number|null;expiresAtMs:number|null}&Partial<AdminDiskObservation>;
 control:{state:'running'|'stopped'|'held'|'unavailable';reason:AdminBudgetReason;changedAtMs:number|null};
 alerts:{code:AdminBudgetAlertCode;delivery:'pending'|'sent'|'failed';occurredAtMs:number}[];
};
export type AdminMonitorViewV2=Omit<AdminMonitorView,'version'>&{version:2;budget:AdminBudgetSnapshot};
export type AdminBudgetPolicyChange={expectedRevision:number;changeId:string;freeMonthlyBudgetKrw:number;safetyBufferBps:number;totalMonthlyBudgetKrw:number};
export type AdminAiControlChange={expectedRevision:number;changeId:string;action:'stop'|'resume'};
export type AdminBudgetTrialChange={expectedRevision:number;changeId:string;action:'start'|'stop';budgetKrw?:number;durationMinutes?:number};
export class AdminOperationsError extends Error{
 constructor(readonly code:'OPERATIONS_REAUTH_REQUIRED'|'OPERATIONS_CONFLICT'|'OPERATIONS_UNAVAILABLE'){super(code);}
}
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const nullableInteger=(v:unknown):v is number|null=>v===null||integer(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const invalid=():never=>{throw Error('OPERATIONS_RESPONSE_INVALID');};
const pickNumbers=<T extends string>(value:unknown,names:readonly T[]):Record<T,number|null>=>{
 if(!record(value))return invalid();const out={} as Record<T,number|null>;
 for(const name of names){const n=value[name];if(!nullableInteger(n))return invalid();out[name]=n;}return out;
};
/** Reject inconsistent metrics instead of turning an unknown value into zero. */
export function captureAdminDiskObservation(value:unknown,fresh:boolean):AdminDiskObservation{
 if(!record(value))return invalid();
 const capacity=value.diskCapacityGb,used=value.diskUsedGb,alert=value.diskAlert;
 if(!nullableInteger(capacity)||!(used===null||typeof used==='number'&&Number.isFinite(used)&&used>=0&&used<=Number.MAX_SAFE_INTEGER)
  ||!['disk_90_percent','none','unknown'].includes(String(alert))||used!==null&&(capacity===null||capacity<=0||(used as number)>capacity)
  ||!fresh&&(capacity!==null||used!==null||alert!=='unknown')
  ||used===null&&alert!=='unknown'||used!==null&&alert!==((used as number)/capacity!>=0.9?'disk_90_percent':'none'))return invalid();
 return {diskCapacityGb:capacity,diskUsedGb:used as number|null,diskAlert:alert as AdminDiskObservation['diskAlert']};
}
export function captureAdminBudgetSnapshot(value:unknown,generatedAtMs:number):AdminBudgetSnapshot{
 const v=value as AdminBudgetSnapshot;
 if(!v||!integer(v.observedAtMs)||v.observedAtMs>generatedAtMs||!integer(v.periodStartMs)||!integer(v.periodEndMs)||v.periodStartMs>v.observedAtMs||v.periodEndMs<=v.periodStartMs||!v.policy||!integer(v.policy.revision)||!integer(v.policy.freeMonthlyBudgetKrw)||v.policy.freeMonthlyBudgetKrw>1e9||!integer(v.policy.safetyBufferBps)||v.policy.safetyBufferBps>10000)return invalid();
 if(Object.hasOwn(v.policy,'totalMonthlyBudgetKrw')&&(!integer(v.policy.totalMonthlyBudgetKrw)||v.policy.totalMonthlyBudgetKrw<1||v.policy.totalMonthlyBudgetKrw>1e9||v.policy.freeMonthlyBudgetKrw>v.policy.totalMonthlyBudgetKrw))return invalid();
 let automation:AdminBudgetAutomation|undefined;
 if(Object.hasOwn(v,'automation')){
  const a=v.automation,amounts=pickNumbers(a,['monthlyMaximumMicros','requiredMicros','shortfallMicros'] as const);
  if(!a||!['idle','syncing','uncertain'].includes(a.syncState)||v.policy.totalMonthlyBudgetKrw===undefined)return invalid();
  const trial=pickNumbers(a.trial,['budgetMicros','remainingMicros','expiresAtMs','projectedMicros'] as const);
  if(!a.trial||!['inactive','active','expired','stopped'].includes(a.trial.state)
   ||trial.remainingMicros!==null&&trial.budgetMicros!==null&&trial.remainingMicros>trial.budgetMicros
   ||trial.projectedMicros!==null&&trial.remainingMicros!==null&&trial.projectedMicros>trial.remainingMicros
   ||a.trial.state==='active'&&(trial.expiresAtMs===null||trial.expiresAtMs<=v.observedAtMs)
   ||a.trial.state==='inactive'&&trial.expiresAtMs!==null
   ||a.trial.state==='expired'&&(trial.expiresAtMs===null||trial.expiresAtMs>v.observedAtMs)
   ||a.trial.state!=='active'&&(trial.remainingMicros!==null&&trial.remainingMicros!==0||trial.projectedMicros!==null&&trial.projectedMicros!==0)
   ||amounts.monthlyMaximumMicros!==null&&amounts.requiredMicros!==null&&amounts.shortfallMicros!==null
     &&amounts.shortfallMicros!==Math.max(0,amounts.requiredMicros-amounts.monthlyMaximumMicros))return invalid();
  automation={...amounts,syncState:a.syncState,trial:{...trial,state:a.trial.state}};
 }
 const limits=pickNumbers(v.limits,['expectedRevenueMicros','freeBudgetMicros','infrastructureMicros','safetyReserveMicros','effectiveLimitMicros','appliedServerLimitMicros','appliedProjectLimitMicros','serverAppliedAtMs','projectAppliedAtMs'] as const);
 if(!['applied','pending','unavailable','failed'].includes(v.limits.projectStatus)||[limits.serverAppliedAtMs,limits.projectAppliedAtMs].some(n=>n!==null&&n>generatedAtMs))return invalid();
 const usage=pickNumbers(v.usage,['asrAttempts','generationAttempts'] as const),free=pickNumbers(v.usage.free,['used','remaining','reserved'] as const),paid=pickNumbers(v.usage.paid,['used','remaining','reserved'] as const);
 const sourceBalances:Partial<Pick<AdminBudgetSnapshot['usage'],'paidReal'|'paidTest'|'paidUnknown'>>={};
 for(const source of ['paidReal','paidTest','paidUnknown'] as const)if(Object.hasOwn(v.usage,source)){
  const balance=pickNumbers(v.usage[source],['used','remaining','reserved'] as const);
  if(balance.remaining!==null&&balance.reserved!==null&&balance.reserved>balance.remaining)return invalid();
  sourceBalances[source]=balance;
 }
 const costs:AdminBudgetSnapshot['costs']=pickNumbers(v.costs,['estimatedMicros','reservedMicros','paidLiabilityMicros','fxKrwPerUsdMicros'] as const);
 if(costs.fxKrwPerUsdMicros===0)return invalid();
 if(Object.hasOwn(v.costs,'testPurchaseProjectedMicros')){
  if(!nullableInteger(v.costs.testPurchaseProjectedMicros))return invalid();
  costs.testPurchaseProjectedMicros=v.costs.testPurchaseProjectedMicros;
 }
 let provider:AdminBudgetSnapshot['provider'];
 if(Object.hasOwn(v,'provider')){
  const amounts=pickNumbers(v.provider,['observedAtMs','thresholdMicros'] as const);
  if(!v.provider||!['inactive','enforcing','unknown'].includes(v.provider.enforcement)||amounts.observedAtMs!==null&&amounts.observedAtMs>generatedAtMs
   ||amounts.observedAtMs===null&&(amounts.thresholdMicros!==null||v.provider.enforcement!=='unknown')
   ||v.provider.enforcement!=='unknown'&&amounts.thresholdMicros===null)return invalid();
  provider={...amounts,enforcement:v.provider.enforcement};
 }
 const infrastructure=pickNumbers(v.infrastructure,['monthlyEstimateMicros','observedAtMs','expiresAtMs'] as const);
 if(!['fresh','stale','unavailable'].includes(v.infrastructure.status)||infrastructure.observedAtMs!==null&&infrastructure.observedAtMs>generatedAtMs||v.infrastructure.status==='fresh'&&(infrastructure.monthlyEstimateMicros===null||infrastructure.observedAtMs===null||infrastructure.expiresAtMs===null||infrastructure.expiresAtMs<=generatedAtMs))return invalid();
 const disk=['diskCapacityGb','diskUsedGb','diskAlert'].some(key=>Object.hasOwn(v.infrastructure,key))?captureAdminDiskObservation(v.infrastructure,v.infrastructure.status==='fresh'):undefined;
 let capacity:AdminCapacitySnapshot|undefined;
 if(Object.hasOwn(v,'capacity')&&v.capacity!==undefined){
  if(!record(v.capacity))return invalid();
  const c=v.capacity;
  if(![c.freeDailyUsed,c.freeDailyLimit,c.globalDailyUsed,c.globalDailyLimit,c.globalConcurrencyLimit,c.accountRequestsPerMinute].every(integer)
   ||(c.freeDailyLimit as number)<1||(c.globalDailyLimit as number)<1||(c.globalConcurrencyLimit as number)<1||(c.accountRequestsPerMinute as number)<1)return invalid();
  capacity={freeDailyUsed:c.freeDailyUsed as number,freeDailyLimit:c.freeDailyLimit as number,globalDailyUsed:c.globalDailyUsed as number,globalDailyLimit:c.globalDailyLimit as number,globalConcurrencyLimit:c.globalConcurrencyLimit as number,accountRequestsPerMinute:c.accountRequestsPerMinute as number};
 }
 if(!v.control||!['running','stopped','held','unavailable'].includes(v.control.state)||!['none','manual_stop','budget_exhausted','provider_unavailable','infrastructure_stale','reconciliation_required','not_configured','policy_pending'].includes(v.control.reason)||!nullableInteger(v.control.changedAtMs)||v.control.changedAtMs!==null&&v.control.changedAtMs>generatedAtMs||!Array.isArray(v.alerts)||v.alerts.length>20)return invalid();
 const alerts=v.alerts.map(a=>{if(!a||!['budget_80_percent','budget_100_percent','ai_stopped','provider_sync_failed','infrastructure_stale','policy_changed','reconciliation_required'].includes(a.code)||!['pending','sent','failed'].includes(a.delivery)||!integer(a.occurredAtMs)||a.occurredAtMs>generatedAtMs)return invalid();return {code:a.code,delivery:a.delivery,occurredAtMs:a.occurredAtMs};});
 return {policy:{revision:v.policy.revision,freeMonthlyBudgetKrw:v.policy.freeMonthlyBudgetKrw,safetyBufferBps:v.policy.safetyBufferBps,...(v.policy.totalMonthlyBudgetKrw!==undefined?{totalMonthlyBudgetKrw:v.policy.totalMonthlyBudgetKrw}:{})},periodStartMs:v.periodStartMs,periodEndMs:v.periodEndMs,observedAtMs:v.observedAtMs,limits:{...limits,projectStatus:v.limits.projectStatus},usage:{...usage,free,paid,...sourceBalances},costs,...(provider?{provider}:{}),...(automation?{automation}:{}),...(capacity?{capacity}:{}),infrastructure:{...infrastructure,...disk,status:v.infrastructure.status},control:{state:v.control.state,reason:v.control.reason,changedAtMs:v.control.changedAtMs},alerts};
}
export function captureAdminMonitorV2(value:unknown):AdminMonitorViewV2{
 const v=value as AdminMonitorViewV2;if(v?.version!==2)return invalid();
 const base=captureAdminMonitor({...v,version:1});return {...base,version:2,budget:captureAdminBudgetSnapshot(v.budget,base.generatedAtMs)};
}
export function captureAdminBudgetChange(value:unknown,kind:'policy'):AdminBudgetPolicyChange;
export function captureAdminBudgetChange(value:unknown,kind:'control'):AdminAiControlChange;
export function captureAdminBudgetChange(value:unknown,kind:'trial'):AdminBudgetTrialChange;
export function captureAdminBudgetChange(value:unknown,kind:'policy'|'control'|'trial'):AdminBudgetPolicyChange|AdminAiControlChange|AdminBudgetTrialChange{
 if(!record(value)||!integer(value.expectedRevision)||typeof value.changeId!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(value.changeId))throw Error('OPERATIONS_REQUEST_INVALID');
 const common={expectedRevision:value.expectedRevision,changeId:value.changeId};
 if(kind==='policy'){
  if(Object.keys(value).sort().join(',')!=='changeId,expectedRevision,freeMonthlyBudgetKrw,safetyBufferBps,totalMonthlyBudgetKrw'||!integer(value.totalMonthlyBudgetKrw)||value.totalMonthlyBudgetKrw<1||value.totalMonthlyBudgetKrw>1e9||!integer(value.freeMonthlyBudgetKrw)||value.freeMonthlyBudgetKrw>value.totalMonthlyBudgetKrw||!integer(value.safetyBufferBps)||value.safetyBufferBps>10000)throw Error('OPERATIONS_REQUEST_INVALID');
  return {...common,freeMonthlyBudgetKrw:value.freeMonthlyBudgetKrw,safetyBufferBps:value.safetyBufferBps,totalMonthlyBudgetKrw:value.totalMonthlyBudgetKrw};
 }
 if(kind==='trial'){
  if(value.action==='start'&&Object.keys(value).sort().join(',')==='action,budgetKrw,changeId,durationMinutes,expectedRevision'
   &&integer(value.budgetKrw)&&value.budgetKrw>=1&&value.budgetKrw<=1e9&&integer(value.durationMinutes)&&value.durationMinutes>=1&&value.durationMinutes<=60)return {...common,action:'start',budgetKrw:value.budgetKrw,durationMinutes:value.durationMinutes};
  if(value.action==='stop'&&Object.keys(value).sort().join(',')==='action,changeId,expectedRevision')return {...common,action:'stop'};
  throw Error('OPERATIONS_REQUEST_INVALID');
 }
 if(Object.keys(value).sort().join(',')!=='action,changeId,expectedRevision'||!['stop','resume'].includes(String(value.action)))throw Error('OPERATIONS_REQUEST_INVALID');
 return {...common,action:value.action as 'stop'|'resume'};
}
/** Project only the numeric read model; no credentials, identities or provider bodies reach UI state. */
export function captureAdminMonitor(value:unknown):AdminMonitorView{
 const v=value as AdminMonitorView,n=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
 const date=(x:unknown)=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const c=v?.costs;
 if(v?.version!==1||!n(v.generatedAtMs)||!n(v.collectionStartedAtMs)||v.collectionStartedAtMs>v.generatedAtMs||(v.operationsUpdatedAtMs!==null&&!n(v.operationsUpdatedAtMs))||typeof v.operationsDegraded!=='boolean'||!Array.isArray(v.days)||v.days.length>32||!c||!['unconfigured','available','stale','unavailable'].includes(c.status)||c.currency!=='usd'||!n(c.periodStartMs)||!n(c.periodEndMs)||c.periodStartMs>c.periodEndMs||c.periodEndMs>v.generatedAtMs||!(c.syncedAtMs===null||n(c.syncedAtMs)&&c.syncedAtMs<=v.generatedAtMs)||!(c.total===null||typeof c.total==='number'&&Number.isFinite(c.total)&&Math.abs(c.total)<=1e6)||!Array.isArray(c.days)||c.days.length>32)throw Error('OPERATIONS_RESPONSE_INVALID');
 if((c.status==='available'||c.status==='stale')!==(c.total!==null&&c.syncedAtMs!==null)||c.total===null&&c.days.length)throw Error('OPERATIONS_RESPONSE_INVALID');
 const days=v.days.map(d=>{if(!date(d.dateUtc)||![d.calls,d.success,d.failure,d.unknown,d.retries,d.latencyMs].every(n)||d.success+d.failure+d.unknown!==d.calls||d.retries>d.calls)throw Error('OPERATIONS_RESPONSE_INVALID');return {dateUtc:d.dateUtc,calls:d.calls,success:d.success,failure:d.failure,unknown:d.unknown,retries:d.retries,latencyMs:d.latencyMs};});
 const costsDays=c.days.map(d=>{if(!date(d.dateUtc)||typeof d.amount!=='number'||!Number.isFinite(d.amount)||Math.abs(d.amount)>1e6)throw Error('OPERATIONS_RESPONSE_INVALID');return {dateUtc:d.dateUtc,amount:d.amount};});
 if(new Set(days.map(d=>d.dateUtc)).size!==days.length||new Set(costsDays.map(d=>d.dateUtc)).size!==costsDays.length)throw Error('OPERATIONS_RESPONSE_INVALID');
 return {version:1,generatedAtMs:v.generatedAtMs,collectionStartedAtMs:v.collectionStartedAtMs,operationsUpdatedAtMs:v.operationsUpdatedAtMs,operationsDegraded:v.operationsDegraded,days,costs:{status:c.status,currency:'usd',periodStartMs:c.periodStartMs,periodEndMs:c.periodEndMs,syncedAtMs:c.syncedAtMs,total:c.total,days:costsDays}};
}
