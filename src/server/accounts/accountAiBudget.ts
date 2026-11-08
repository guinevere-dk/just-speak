import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import type {BetaOperation} from '../betaStore';
import type {PublicCostMeter} from './publicCostEnvelope';
import {FencedPublicCostAuthority} from './publicCostAuthority';
type PublicBudgetAuthority={reserve(ref:string,amount:number):boolean;finish(ref:string,outcome:unknown):void};
export type AiDispatchEnvelope={model:string;inputBytes:number;maxOutputTokens:number};
type Policy={model:string;maxInputBytes:number;maxOutputTokens:number;estimateMicros:number;upperBoundMicros:number};
export type AccountAiBudgetConfig={approvalId:string;ownerAlias:string;currency:string;validFromMs:number;validUntilMs:number;
  perRequestCapMicros:number;dailyCapMicros:number;operations:Record<'transcription'|'answer_generation',Policy>};
const DAY=86400000,MAX_TIME=8640000000000000;
export const AI_BUDGET_APP_ID=0x56414247;
const integer=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min;
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const exact=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.sort().join(',');
/** Prices are never inferred. Owner approval must cover conservative total
 * liability of the bounded envelope, including ASR encoding/duration and every
 * token class. Configuration is not a provider invoice or a verified tariff. */
export function validateAccountAiBudgetConfig(value:unknown):AccountAiBudgetConfig {
  const c=value as AccountAiBudgetConfig;
  if(!exact(c,['approvalId','ownerAlias','currency','validFromMs','validUntilMs','perRequestCapMicros','dailyCapMicros','operations'])
    ||!/^approval_[a-zA-Z0-9_-]{1,80}$/.test(c.approvalId)||!/^owner_[a-zA-Z0-9_-]{1,64}$/.test(c.ownerAlias)||!/^[A-Z]{3}$/.test(c.currency)
    ||!integer(c.validFromMs)||!integer(c.validUntilMs,1)||c.validUntilMs>MAX_TIME||c.validUntilMs<=c.validFromMs
    ||!integer(c.perRequestCapMicros,1)||!integer(c.dailyCapMicros,c.perRequestCapMicros)
    ||!exact(c.operations,['transcription','answer_generation']))throw Error('AI_BUDGET_CONFIGURATION_REQUIRED');
  for(const operation of ['transcription','answer_generation'] as const){
    const p=c.operations[operation],model=operation==='transcription'?PRODUCT_AI_MODELS.transcription:PRODUCT_AI_MODELS.answerGeneration;
    if(!exact(p,['model','maxInputBytes','maxOutputTokens','estimateMicros','upperBoundMicros'])
      ||p.model!==model||!integer(p.maxInputBytes,1)||p.maxInputBytes>16*1024*1024
      ||!integer(p.maxOutputTokens)||p.maxOutputTokens!==(operation==='transcription'?0:1200)
      ||!integer(p.estimateMicros)||!integer(p.upperBoundMicros,1)||p.estimateMicros>p.upperBoundMicros
      ||p.upperBoundMicros>c.perRequestCapMicros)throw Error('AI_BUDGET_CONFIGURATION_REQUIRED');
  }
  return JSON.parse(JSON.stringify(c));
}
export function accountAiBudgetConfigFromEnv(env:Readonly<Record<string,string|undefined>>){
  const raw=env.VERORY_ACCOUNT_AI_BUDGET_JSON;
  if(typeof raw!=='string'||raw.length>8192)throw Error('AI_BUDGET_CONFIGURATION_REQUIRED');
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw Error('AI_BUDGET_CONFIGURATION_REQUIRED');}
  return validateAccountAiBudgetConfig(parsed);
}
export function validateAiBudgetPath(path:string,rootPath:string){
  const file=resolve(path),root=resolve(rootPath);
  const unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink!==1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw Error('AI_BUDGET_PATH_INVALID');return false;}};
  if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||realpathSync(root)!==root
    ||basename(file)!=='ai-budget.sqlite'||dirname(file)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('AI_BUDGET_PATH_INVALID');
}
export const AI_BUDGET_SQL={
  ai_budget_clock:"CREATE TABLE ai_budget_clock (singleton INTEGER PRIMARY KEY CHECK(singleton=1),last_ms INTEGER NOT NULL,currency TEXT NOT NULL)",
  ai_budget_days:"CREATE TABLE ai_budget_days (utc_day INTEGER PRIMARY KEY,reserved_micros INTEGER NOT NULL CHECK(reserved_micros>=0))",
  ai_budget_attempts:"CREATE TABLE ai_budget_attempts (attempt_ref TEXT PRIMARY KEY,utc_day INTEGER NOT NULL,operation TEXT NOT NULL,model TEXT NOT NULL,fingerprint TEXT NOT NULL,policy_hash TEXT NOT NULL,created_ms INTEGER NOT NULL,estimate_micros INTEGER NOT NULL,reserved_micros INTEGER NOT NULL,usage_state TEXT NOT NULL CHECK(usage_state IN('unknown','observed','review')),usage_json TEXT,usage_hash TEXT)",
};
export function assertAiBudgetSchema(db:Database.Database){
  const rows=db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
  if(db.pragma('application_id',{simple:true})!==AI_BUDGET_APP_ID||db.pragma('user_version',{simple:true})!==1
    ||rows.length!==3||rows.some(r=>r.type!=='table'||!Object.hasOwn(AI_BUDGET_SQL,r.name)||r.sql.replace(/\s+/g,' ').trim()!==AI_BUDGET_SQL[r.name as keyof typeof AI_BUDGET_SQL].replace(/\s+/g,' ').trim()))throw Error('NOT_AI_BUDGET_DATABASE');
}
type Usage={inputTokens:number|null;outputTokens:number|null;cachedInputTokens:number|null;cacheWriteTokens:number|null;reasoningTokens:number|null;audioDurationSec:number|null};
/** Reservations are never refunded. Crashes, uncertain provider results,
 * deletion/refund and 24h/7d allowance settlement cannot reopen possibly spent
 * budget. Every writer uses the same DB; restore needs its generation watermark. */
export class SqliteAccountAiBudget {
  private readonly db:Database.Database;private readonly config:AccountAiBudgetConfig;
  private readonly publicReservations=new Map<string,number>();
  constructor(path:string,root:string,config:AccountAiBudgetConfig,private readonly now=Date.now,private readonly publicGate?:PublicBudgetAuthority,private readonly publicMeter?:PublicCostMeter){
    if(publicMeter&&!(publicGate instanceof FencedPublicCostAuthority))throw Error('PUBLIC_BUDGET_REQUIRED');
    this.config=validateAccountAiBudgetConfig(config);validateAiBudgetPath(path,root);this.db=new Database(path);
    try{this.db.pragma('busy_timeout=5000');this.db.transaction(()=>{
      const rows=this.db.prepare("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
      if(!rows.length&&this.db.pragma('application_id',{simple:true})===0&&this.db.pragma('user_version',{simple:true})===0){
        Object.values(AI_BUDGET_SQL).forEach(s=>this.db.exec(s));this.db.pragma('application_id='+AI_BUDGET_APP_ID);this.db.pragma('user_version=1');
        this.db.prepare('INSERT INTO ai_budget_clock VALUES(1,0,?)').run(this.config.currency);
      }
      assertAiBudgetSchema(this.db);
      if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('AI_BUDGET_INTEGRITY_FAILED');
      const clock=this.db.prepare('SELECT * FROM ai_budget_clock WHERE singleton=1').get() as {currency:string}|undefined;
      if(clock?.currency!==this.config.currency)throw Error('AI_BUDGET_CURRENCY_CONFLICT');
    }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');}catch(e){this.db.close();throw e;}
  }
  private ref(account:string,job:string,operation:BetaOperation){
    if(!/^[A-Za-z0-9_:-]{1,160}$/.test(account)||!/^[A-Za-z0-9_:-]{1,128}$/.test(job)||!['transcription','answer_generation'].includes(operation))throw Error('AI_BUDGET_INPUT_INVALID');
    return hash([account,job,operation]);
  }
  get publicBound(){return !!this.publicMeter&&this.publicGate instanceof FencedPublicCostAuthority;}
  /** False means replay, and forbids another dispatch. */
  reserve(account:string,job:string,operation:BetaOperation,fingerprint:string,envelope:AiDispatchEnvelope):boolean {
    const ref=this.ref(account,job,operation),p=this.config.operations[operation as keyof AccountAiBudgetConfig['operations']];
    if(!/^[a-f0-9]{64}$/.test(fingerprint)||!envelope||envelope.model!==p.model||!integer(envelope.inputBytes,1)||envelope.inputBytes>p.maxInputBytes
      ||!integer(envelope.maxOutputTokens)||envelope.maxOutputTokens!==p.maxOutputTokens)throw Error('AI_BUDGET_ENVELOPE_DENIED');
    const charge=this.publicMeter?this.publicMeter.maximumCharge(envelope):p.upperBoundMicros;
    if(charge>p.upperBoundMicros)throw Error('AI_BUDGET_ENVELOPE_DENIED');
    const reserved=this.db.transaction(()=>{
      if(this.db.prepare("SELECT 1 FROM ai_budget_attempts WHERE usage_state='review' LIMIT 1").get())throw Error('AI_BUDGET_REVIEW_REQUIRED');
      const n=this.now(),clock=this.db.prepare('SELECT last_ms FROM ai_budget_clock WHERE singleton=1').get() as {last_ms:number};
      if(!integer(n)||n>MAX_TIME||n<clock.last_ms||n<this.config.validFromMs||n>=this.config.validUntilMs)throw Error('AI_BUDGET_CLOCK_OR_APPROVAL_INVALID');
      const prior=this.db.prepare('SELECT fingerprint FROM ai_budget_attempts WHERE attempt_ref=?').get(ref) as {fingerprint:string}|undefined;
      if(prior){if(prior.fingerprint!==fingerprint)throw Error('AI_BUDGET_IDEMPOTENCY_CONFLICT');return false;}
      const day=Math.floor(n/DAY),row=this.db.prepare('SELECT reserved_micros FROM ai_budget_days WHERE utc_day=?').get(day) as {reserved_micros:number}|undefined;
      const spent=row?.reserved_micros??0;
      if(!integer(spent)||spent>this.config.dailyCapMicros||p.upperBoundMicros>this.config.dailyCapMicros-spent)throw Error('AI_BUDGET_DAILY_EXCEEDED');
      this.db.prepare('INSERT INTO ai_budget_days VALUES(?,?) ON CONFLICT(utc_day) DO UPDATE SET reserved_micros=excluded.reserved_micros').run(day,spent+p.upperBoundMicros);
      this.db.prepare("INSERT INTO ai_budget_attempts VALUES(?,?,?,?,?,?,?,?,?,'unknown',NULL,NULL)").run(ref,day,operation,p.model,fingerprint,hash(this.config),n,p.estimateMicros,p.upperBoundMicros);
      this.db.prepare('UPDATE ai_budget_clock SET last_ms=? WHERE singleton=1').run(n);return true;
    }).immediate();
    // Separate durable stores deliberately over-reserve on interruption/denial;
    // never compensate by replaying a potentially dispatched provider request.
    if(reserved&&this.publicMeter)this.publicReservations.set(ref,charge);
    return reserved&&(!this.publicGate||(this.publicMeter
      ?(this.publicGate as FencedPublicCostAuthority).reserveEnvelope(ref,charge,envelope)
      :this.publicGate.reserve(ref,charge)));
  }
  /** Server telemetry only: client costTrace/output is never usage authority.
   * Usage is separate from estimates, and neither is an actual paid invoice. */
  observe(account:string,job:string,operation:BetaOperation,event:unknown){
    const ref=this.ref(account,job,operation),v=event as any;if(!v||v.event!=='beta_upstream_attempt')return;
    const p=this.config.operations[operation as keyof AccountAiBudgetConfig['operations']];
    let invalid=v.operation!==operation||v.modelId!==p.model||v.upstreamMode!=='live'||v.usageIntegrity==='invalid';
    if(this.publicMeter&&v.outcome==='success')try{this.publicMeter.assertSuccessfulUsage(v,this.publicReservations.get(ref));}catch{invalid=true;}
    const numeric=(x:unknown,seconds=false)=>{if(x===undefined||x===null)return null;if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>Number.MAX_SAFE_INTEGER||!seconds&&!Number.isSafeInteger(x)){invalid=true;return null;}return x;};
    const u=v.usage??{},usage:Usage={inputTokens:numeric(u.inputTokens),outputTokens:numeric(u.outputTokens),cachedInputTokens:numeric(u.cachedInputTokens),
      cacheWriteTokens:numeric(u.cacheWriteTokens),reasoningTokens:numeric(u.reasoningTokens),
      audioDurationSec:v.providerUsageType==='duration'&&v.audioDurationSource==='provider_usage'?numeric(u.audioDurationSec,true):null};
    if(usage.inputTokens!==null&&((usage.cachedInputTokens??0)>usage.inputTokens||(usage.cacheWriteTokens??0)>usage.inputTokens-(usage.cachedInputTokens??0))||usage.outputTokens!==null&&(usage.reasoningTokens??0)>usage.outputTokens
      ||operation!=='transcription'&&usage.outputTokens!==null&&usage.outputTokens>p.maxOutputTokens)invalid=true;
    const json=JSON.stringify(usage),digest=hash(usage),state=invalid?'review':Object.values(usage).some(x=>x!==null)?'observed':'unknown';
    this.db.transaction(()=>{
      const r=this.db.prepare('SELECT usage_hash,usage_state FROM ai_budget_attempts WHERE attempt_ref=?').get(ref) as {usage_hash:string|null;usage_state:string}|undefined;
      if(!r)throw Error('AI_BUDGET_ATTEMPT_REQUIRED');
      if(r.usage_hash&&r.usage_hash!==digest){this.db.prepare("UPDATE ai_budget_attempts SET usage_state='review' WHERE attempt_ref=?").run(ref);return;}
      this.db.prepare('UPDATE ai_budget_attempts SET usage_json=?,usage_hash=?,usage_state=? WHERE attempt_ref=?').run(json,digest,r.usage_state==='review'?'review':state,ref);
    }).immediate();
    this.publicGate?.finish(ref,invalid?'unknown':v.outcome??'unknown');
  }
  close(){this.db.close();}
}
