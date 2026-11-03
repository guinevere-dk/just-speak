import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {join,resolve} from 'path';
import {assertAiBudgetSchema,validateAiBudgetPath} from './accountAiBudget';
import {AI_SETTLEMENT_GRACE_MS,AI_SETTLEMENT_REVIEW_MS} from './accountAiResults';
type Page={limit:number;after?:number};
const page=(p:Page)=>{if(!Number.isSafeInteger(p.limit)||p.limit<1||p.limit>100||p.after!==undefined&&(!Number.isSafeInteger(p.after)||p.after<0))throw Error('AI_OPERATIONS_PAGE_INVALID');};
const numeric=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
const ref=(v:unknown)=>'ais_'+createHash('sha256').update(JSON.stringify(v)).digest('hex');
/** Internal read-only capability, not an HTTP route. Caller must authorize the
 * operator and approved path outside this module. No key reads, constructors,
 * migration, purge, settlement, grants, refunds or provider calls. SQLite may
 * still create shared-memory sidecars while opening an existing WAL database. */
export function readAiBudgetPage(root:string,p:Page){
  page(p);const path=join(root,'ai-budget.sqlite');validateAiBudgetPath(path,root);
  const db=new Database(path,{readonly:true,fileMustExist:true});
  try{db.pragma('query_only=ON');assertAiBudgetSchema(db);
    const rows=db.prepare('SELECT rowid,attempt_ref,operation,created_ms,estimate_micros,reserved_micros,usage_state FROM ai_budget_attempts WHERE rowid>? ORDER BY rowid LIMIT ?').all(p.after??0,p.limit) as any[];
    return {rows:rows.map(r=>({reference:'aib_'+(/^[a-f0-9]{64}$/.test(r.attempt_ref)?r.attempt_ref:'invalid'),operation:['transcription','answer_generation'].includes(r.operation)?r.operation:'unknown',
      createdAtMs:numeric(r.created_ms),estimateMicros:numeric(r.estimate_micros),reservedMicros:numeric(r.reserved_micros),usageState:['unknown','observed','review'].includes(r.usage_state)?r.usage_state:'review'})),
      nextCursor:rows.length===p.limit?rows[rows.length-1].rowid as number:null};
  }finally{db.close();}
}
export function readAiSettlementPage(rootPath:string,p:Page){
  page(p);const root=resolve(rootPath),path=join(root,'account-ai.sqlite');
  if(rootPath!==root||realpathSync(root)!==root)throw Error('AI_OPERATIONS_PATH_INVALID');
  for(const suffix of ['','-wal','-shm','-journal']){try{const s=lstatSync(path+suffix);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)throw Error('AI_OPERATIONS_PATH_INVALID');}
    catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
  const db=new Database(path,{readonly:true,fileMustExist:true});
  try{db.pragma('query_only=ON');
    if(db.pragma('application_id',{simple:true})!==0x56415259||db.pragma('user_version',{simple:true})!==3)throw Error('NOT_ACCOUNT_RESULT_DATABASE');
    const rows=db.prepare('SELECT rowid,account_id,job_id,created_at,updated_at,decision,applied FROM ai_settlements WHERE rowid>? ORDER BY rowid LIMIT ?').all(p.after??0,p.limit) as any[];
    return {rows:rows.map(r=>({reference:ref([r.account_id,r.job_id]),createdAtMs:numeric(r.created_at),updatedAtMs:numeric(r.updated_at),
      decision:['open','commit','release','review'].includes(r.decision)?r.decision:'review',applied:r.applied===1})),
      nextCursor:rows.length===p.limit?rows[rows.length-1].rowid as number:null};
  }finally{db.close();}
}
export type AiReviewAlert={reference:string;ownerAlias:string;reason:'BUDGET_USAGE_REVIEW'|'BUDGET_USAGE_MISSING'|'SETTLEMENT_OVERDUE';delivery:'not_sent'};
/** Bounded alert proposal sink only. It returns review records to the approved
 * owner; no email/push/webhook or automatic account/financial mutation exists. */
export function proposeAiReviewAlerts(root:string,ownerAlias:string,now:number,p:{limit:number;budgetAfter?:number;settlementAfter?:number}){
  if(!/^owner_[A-Za-z0-9_-]{1,64}$/.test(ownerAlias)||!Number.isSafeInteger(now)||now<0||now>8640000000000000)throw Error('AI_OPERATIONS_APPROVAL_REQUIRED');
  const budget=readAiBudgetPage(root,{limit:p.limit,after:p.budgetAfter}),settlements=readAiSettlementPage(root,{limit:p.limit,after:p.settlementAfter}),alerts:AiReviewAlert[]=[];
  for(const r of budget.rows)if(r.usageState==='review'||r.usageState==='unknown'&&(r.createdAtMs===null||r.createdAtMs<=now-AI_SETTLEMENT_GRACE_MS))
    alerts.push({reference:r.reference,ownerAlias,reason:r.usageState==='review'?'BUDGET_USAGE_REVIEW':'BUDGET_USAGE_MISSING',delivery:'not_sent'});
  for(const r of settlements.rows)if(r.decision==='open'&&(r.updatedAtMs===null||r.updatedAtMs<=now-AI_SETTLEMENT_GRACE_MS)||r.decision==='review'&&(r.updatedAtMs===null||r.updatedAtMs<=now-AI_SETTLEMENT_REVIEW_MS)
    ||!r.applied&&['commit','release'].includes(r.decision))
    alerts.push({reference:r.reference,ownerAlias,reason:'SETTLEMENT_OVERDUE',delivery:'not_sent'});
  return {alerts,budgetNextCursor:budget.nextCursor,settlementNextCursor:settlements.nextCursor};
}
