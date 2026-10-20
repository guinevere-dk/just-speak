export const ADMIN_MONITOR_ACCESS='/api/v1/account/operations/access';
export const ADMIN_MONITOR_STATUS='/api/v1/account/operations/status';
export type OperationDay={dateUtc:string;calls:number;success:number;failure:number;unknown:number;retries:number;latencyMs:number};
export type ProviderCosts={status:'unconfigured'|'available'|'stale'|'unavailable';currency:'usd';periodStartMs:number;periodEndMs:number;syncedAtMs:number|null;total:number|null;days:{dateUtc:string;amount:number}[]};
export type AdminMonitorView={version:1;generatedAtMs:number;collectionStartedAtMs:number;operationsUpdatedAtMs:number|null;operationsDegraded:boolean;days:OperationDay[];costs:ProviderCosts};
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
