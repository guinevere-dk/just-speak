import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {constants,closeSync,openSync,lstatSync,realpathSync} from 'fs';
import {dirname,resolve} from 'path';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import type {BetaOperation} from '../betaStore';
import type {GenerationBinding,MockTokenMeasurement,VerifiedTokenMeasurement} from './accountInputTokenCounter';
import type {ManagedAiBudget,CostContext} from './managedAiBudget';
import {MAX_ACCOUNT_ASR_SECONDS} from './accountAsrEvidence';
import type {AccountAsrMeasurement,AccountM4aParser} from './accountAsrEvidence';

export type CostPolicy={dailyMicros:number;monthlyMicros:number;perRequestMicros:number;maxConcurrent:number;
  validFromMs:number;validUntilMs:number;inputTokenMicros:number;outputTokenMicros:number;audioSecondMicros:number};
/** Trusted synthetic measurements only. This is NOT a decoder/token counter or provider tariff. */
export type SyntheticMeasurement={evidence:'SYNTHETIC_ONLY';model:string;complete:true;inputTokens:number;outputTokens:number;audioSeconds:number} & Partial<GenerationBinding>;
export type CostMeasurement=SyntheticMeasurement|MockTokenMeasurement|VerifiedTokenMeasurement|AccountAsrMeasurement;
export type CostApproval={generation:string;revision:number;approvalId:string;changeId:string};
type Control={generation:string;held:number;revision:number;last_ms:number;policy_hash:string};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const integer=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,160}$/.test(v);
const SHA=/^[a-f0-9]{64}$/;
const SQL={
  cost_control:'CREATE TABLE cost_control (id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT NOT NULL,held INTEGER NOT NULL CHECK(held IN(0,1)),revision INTEGER NOT NULL,last_ms INTEGER NOT NULL,policy_hash TEXT NOT NULL)',
  cost_attempts:"CREATE TABLE cost_attempts (ref TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),utc_day TEXT NOT NULL,utc_month TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN('pending','success','unknown')))",
  cost_audit:'CREATE TABLE cost_audit (change_id TEXT PRIMARY KEY,payload TEXT NOT NULL,result TEXT NOT NULL)',
};
export class AccountCostError extends Error {constructor(){super('SERVICE_NOT_READY');}}

/** Single, test-only Account writer. Liability is NEVER refunded by customer
 * refunds/deletion, failed delivery or a provider exception. Customer and cost
 * stores are NOT one atomic transaction. No runtime/environment activation. */
export class SqliteAccountCostAuthority {
  private readonly db:Database.Database;
  private readonly policy:Readonly<CostPolicy>;
  private poisoned=false;
  readonly generation=randomUUID();
  constructor(private readonly path:string,root:string,policy:CostPolicy,
    private readonly approve:(request:CostApproval)=>boolean,private readonly now=Date.now){
    if(process.env.NODE_ENV!=='test')throw new AccountCostError();
    const keys=['dailyMicros','monthlyMicros','perRequestMicros','maxConcurrent','validFromMs','validUntilMs','inputTokenMicros','outputTokenMicros','audioSecondMicros'];
    if(!policy||Object.keys(policy).sort().join(',')!==keys.sort().join(',')||keys.some(k=>!integer(policy[k as keyof CostPolicy],1))
      ||policy.dailyMicros>policy.monthlyMicros||policy.perRequestMicros>policy.dailyMicros||policy.maxConcurrent>100
      ||policy.validUntilMs<=policy.validFromMs||policy.validUntilMs>8640000000000000)throw new AccountCostError();
    this.policy=Object.freeze({...policy});
    if(resolve(path)!==path||resolve(root)!==root||dirname(path)!==root||realpathSync(root)!==root||lstatSync(root).isSymbolicLink())throw new AccountCostError();
    this.files(false);
    if(!lstatSync(path,{throwIfNoEntry:false}))closeSync(openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_RDWR,0o600));
    this.db=new Database(path,{fileMustExist:true,timeout:250});
    try{
      this.db.pragma('synchronous=FULL');
      this.db.transaction(()=>{
        const rows=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
        if(!rows.length&&this.db.pragma('application_id',{simple:true})===0&&this.db.pragma('user_version',{simple:true})===0){
          Object.values(SQL).forEach(sql=>this.db.exec(sql));
          this.db.exec('PRAGMA application_id=1447252787; PRAGMA user_version=1');
          this.db.prepare('INSERT INTO cost_control VALUES(1,?,1,0,0,?)').run(this.generation,hash(this.policy));
        }else if(this.db.pragma('application_id',{simple:true})!==1447252787||this.db.pragma('user_version',{simple:true})!==1||rows.length!==3
          ||rows.some(r=>r.type!=='table'||r.sql!==(SQL as Record<string,string>)[r.name]))throw new AccountCostError();
        if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw new AccountCostError();
        this.db.prepare('UPDATE cost_control SET generation=?,held=1,revision=revision+1 WHERE id=1').run(this.generation);
        this.control();
      }).immediate();
    }catch{this.db.close();throw new AccountCostError();}
  }
  private files(required=true){
    for(const suffix of ['','-wal','-shm','-journal']){
      const stat=lstatSync(this.path+suffix,{throwIfNoEntry:false});
      if((required&&!suffix&&!stat)||(stat&&(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)))throw new AccountCostError();
    }
  }
  private control(){
    if(this.poisoned)throw new AccountCostError();this.files();
    const c=this.db.prepare('SELECT * FROM cost_control WHERE id=1').get() as Control;
    if(!c||c.generation!==this.generation||c.policy_hash!==hash(this.policy)||![0,1].includes(c.held)||!integer(c.revision)||!integer(c.last_ms))throw new AccountCostError();
    return c;
  }
  private transaction<T>(work:()=>T):T{try{return this.db.transaction(work).immediate();}catch{this.poisoned=true;throw new AccountCostError();}}
  private clock(c:Control){const n=this.now();if(!integer(n)||n<c.last_ms||n<this.policy.validFromMs||n>=this.policy.validUntilMs)throw new AccountCostError();return n;}
  private hold(){this.db.prepare('UPDATE cost_control SET held=1,revision=revision+1 WHERE id=1').run();}
  private usage(n:number){
    const date=new Date(n).toISOString(),day=date.slice(0,10),month=date.slice(0,7);
    const daily=(this.db.prepare('SELECT COALESCE(SUM(amount),0) n FROM cost_attempts WHERE utc_day=?').get(day) as {n:number}).n;
    const monthly=(this.db.prepare('SELECT COALESCE(SUM(amount),0) n FROM cost_attempts WHERE utc_month=?').get(month) as {n:number}).n;
    const pending=(this.db.prepare("SELECT COUNT(*) n FROM cost_attempts WHERE state!='success'").get() as {n:number}).n;
    if(!integer(daily)||!integer(monthly))throw new AccountCostError();return {day,month,daily,monthly,pending};
  }
  snapshot(){return this.transaction(()=>{const c=this.control();return {...this.usage(this.clock(c)),held:!!c.held,revision:c.revision,generation:c.generation};});}
  resume(request:CostApproval){
    const accepted=this.transaction(()=>{
      const c=this.control(),n=this.clock(c),u=this.usage(n);
      if(!request||!id(request.approvalId)||!id(request.changeId)||request.generation!==c.generation)return false;
      const payload=JSON.stringify(request),prior=this.db.prepare('SELECT payload,result FROM cost_audit WHERE change_id=?').get(request.changeId) as {payload:string;result:string}|undefined;
      if(prior)return prior.payload===payload&&!c.held&&JSON.parse(prior.result).revision===c.revision;
      if(request.revision!==c.revision||!c.held||u.pending||u.daily>=this.policy.dailyMicros||u.monthly>=this.policy.monthlyMicros||!this.approve(Object.freeze({...request})))return false;
      this.db.prepare('UPDATE cost_control SET held=0,revision=revision+1,last_ms=? WHERE id=1').run(n);
      this.db.prepare('INSERT INTO cost_audit VALUES(?,?,?)').run(request.changeId,payload,JSON.stringify({generation:c.generation,revision:c.revision+1}));return true;
    });if(!accepted)throw new AccountCostError();
  }
  quote(operation:BetaOperation,measurement:CostMeasurement|undefined){
    if(process.env.NODE_ENV!=='test'||!measurement||measurement.complete!==true)throw new AccountCostError();
    let amount:number;
    if(operation==='transcription'){
      if(!['MOCK_ASR_TIMELINE','M4A_CONTAINER_TIMELINE'].includes(measurement.evidence)||measurement.model!==PRODUCT_AI_MODELS.transcription
        ||measurement.inputTokens!==0||measurement.outputTokens!==0||!Number.isFinite(measurement.audioSeconds)
        ||measurement.audioSeconds<=0||measurement.audioSeconds>MAX_ACCOUNT_ASR_SECONDS)throw new AccountCostError();
      amount=MAX_ACCOUNT_ASR_SECONDS*this.policy.audioSecondMicros;
    }else if(operation==='answer_generation'){
      if(!['SYNTHETIC_ONLY','MOCK_INPUT_TOKENS'].includes(measurement.evidence)||measurement.model!==PRODUCT_AI_MODELS.answerGeneration||!integer(measurement.inputTokens,1)||measurement.outputTokens!==1200||measurement.audioSeconds!==0)throw new AccountCostError();
      amount=measurement.inputTokens*this.policy.inputTokenMicros+measurement.outputTokens*this.policy.outputTokenMicros;
    }else throw new AccountCostError();
    if(!integer(amount,1)||amount>this.policy.perRequestMicros)throw new AccountCostError();return amount;
  }
  reference(account:string,job:string,operation:BetaOperation){if(!id(account)||!id(job)||!['transcription','answer_generation'].includes(operation))throw new AccountCostError();return hash([account,job,operation]);}
  reserve(ref:string,fingerprint:string,amount:number){
    if(!SHA.test(ref)||!SHA.test(fingerprint)||!integer(amount,1)||amount>this.policy.perRequestMicros)throw new AccountCostError();
    const accepted=this.transaction(()=>{
      const c=this.control(),n=this.clock(c),u=this.usage(n);
      const prior=this.db.prepare('SELECT fingerprint,amount FROM cost_attempts WHERE ref=?').get(ref) as {fingerprint:string;amount:number}|undefined;
      if(prior){if(prior.fingerprint!==fingerprint||prior.amount!==amount)this.hold();return false;}
      if(c.held)return false;
      if(this.db.prepare("SELECT 1 FROM cost_attempts WHERE state='unknown' OR (state='pending' AND utc_day!=?) LIMIT 1").get(u.day)
        ||amount>this.policy.dailyMicros-u.daily||amount>this.policy.monthlyMicros-u.monthly){this.hold();return false;}
      if(u.pending>=this.policy.maxConcurrent)return false;
      this.db.prepare("INSERT INTO cost_attempts VALUES(?,?,?,?,?,'pending')").run(ref,fingerprint,amount,u.day,u.month);
      this.db.prepare('UPDATE cost_control SET last_ms=? WHERE id=1').run(n);return true;
    });if(!accepted)throw new AccountCostError();
  }
  finish(ref:string,outcome:'success'|'unknown'){
    if(!SHA.test(ref)||!['success','unknown'].includes(outcome))throw new AccountCostError();
    this.transaction(()=>{
      this.control();const row=this.db.prepare('SELECT state FROM cost_attempts WHERE ref=?').get(ref) as {state:string}|undefined;
      if(!row)throw new AccountCostError();
      if(row.state==='pending')this.db.prepare('UPDATE cost_attempts SET state=? WHERE ref=?').run(outcome,ref);
      if(outcome==='unknown'||row.state==='unknown')this.hold();
    });
  }
  close(){this.db.close();this.poisoned=true;}
}
export type AccountCostGate<T extends SqliteAccountCostAuthority|ManagedAiBudget=SqliteAccountCostAuthority>={authority:T;asrParser?:AccountM4aParser;
 context?:(accountId:string,jobId:string,operation:BetaOperation)=>CostContext;
 measure(operation:BetaOperation,input:any,signal?:AbortSignal):SyntheticMeasurement|MockTokenMeasurement|VerifiedTokenMeasurement|undefined|Promise<SyntheticMeasurement|MockTokenMeasurement|VerifiedTokenMeasurement|undefined>};
export type AnyAccountCostGate=AccountCostGate<SqliteAccountCostAuthority|ManagedAiBudget>;
