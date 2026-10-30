import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {existsSync,lstatSync,readFileSync,realpathSync,Stats} from 'fs';
import {isAbsolute,join,parse,resolve} from 'path';
import {SqliteAccountAiResults,AI_SETTLEMENT_GRACE_MS,AI_SETTLEMENT_REVIEW_MS} from '../src/server/accounts/accountAiResults';
import {SqliteAccountStore} from '../src/server/accounts/sqliteAccountStore';
import {AccountAiSettlement} from '../src/server/accounts/accountAiSettlement';
import {SqliteCreditPackLedger} from '../src/server/billing/creditPackLedger';
import {SqliteAllowanceLedger} from '../src/server/billing/allowanceLedger';

type Environment=Readonly<Record<string,string|undefined>>;
type Diagnostic={reference:string;ageMs:number;deadlineAtMs:number;state:string;reason:string;applied:boolean;outcome:string|null;reviewDeadlineAtMs?:number;overdue?:boolean};
const safeErrors=new Set(['RECONCILIATION_USAGE_INVALID','RECONCILIATION_EXECUTION_REQUIRED','RECONCILIATION_ROOT_INVALID','RECONCILIATION_STORE_REQUIRED','RECONCILIATION_STORE_INVALID','RECONCILIATION_KEY_INVALID','RECONCILIATION_CONFIGURATION_INVALID','RECONCILIATION_REVIEW_NOT_FOUND']);
function fail(code:string):never{throw Error(code);}
function privateMode(stat:Stats,directory=false){
  // NTFS permissions are not represented by mode bits. Production is the existing
  // POSIX account runtime; Windows execution is only covered by synthetic tests.
  return process.platform!=='win32'&&((stat.mode&0o777)!==(directory?0o700:0o600)||typeof process.getuid==='function'&&stat.uid!==process.getuid());
}
function existingRoot(value:string){
  if(!isAbsolute(value)||resolve(value)===parse(resolve(value)).root)fail('RECONCILIATION_ROOT_INVALID');
  const path=resolve(value);try{const stat=lstatSync(path);if(!stat.isDirectory()||stat.isSymbolicLink()||realpathSync(path)!==path||privateMode(stat,true))fail('RECONCILIATION_ROOT_INVALID');}
  catch{fail('RECONCILIATION_ROOT_INVALID');}return path;
}
function existingFile(path:string,code='RECONCILIATION_STORE_REQUIRED'){
  try{const stat=lstatSync(path);if(!isAbsolute(path)||!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||realpathSync(path)!==resolve(path)||privateMode(stat))fail(code);return stat;}
  catch{fail(code);}
}
function existingDatabase(path:string){
  existingFile(path);
  for(const suffix of ['-wal','-shm','-journal']){try{lstatSync(path+suffix);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')continue;fail('RECONCILIATION_STORE_INVALID');}existingFile(path+suffix,'RECONCILIATION_STORE_INVALID');}
}
function readKey(path:string|undefined){
  if(!path||!isAbsolute(path))fail('RECONCILIATION_KEY_INVALID');
  const stat=existingFile(path,'RECONCILIATION_KEY_INVALID');if(stat.size>128)fail('RECONCILIATION_KEY_INVALID');
  const raw=readFileSync(path);try{const hex=raw.toString('utf8').trim();if(!/^[a-f0-9]{64}$/.test(hex))fail('RECONCILIATION_KEY_INVALID');const key=Buffer.from(hex,'hex');if(key.every(value=>value===key[0])){key.fill(0);fail('RECONCILIATION_KEY_INVALID');}return key;}finally{raw.fill(0);}
}
function argumentsFor(args:readonly string[]){
  let root:string|undefined,reference:string|undefined,list=false,execute=false;
  for(let i=0;i<args.length;i++){
    const value=args[i];
    if(value==='--root'&&!root&&args[i+1]&&!args[i+1].startsWith('--'))root=args[++i];
    else if(value==='--resolve'&&!reference&&/^ais_[a-f0-9]{64}$/.test(args[i+1]??''))reference=args[++i];
    else if(value==='--list'&&!list)list=true;
    else if(value==='--execute'&&!execute)execute=true;
    else fail('RECONCILIATION_USAGE_INVALID');
  }
  if(!root||list===!!reference||list&&execute)fail('RECONCILIATION_USAGE_INVALID');
  if(reference&&!execute)fail('RECONCILIATION_EXECUTION_REQUIRED');
  return {root,reference,list};
}
/** Read-only SQL: no result-store constructor, migration, purge or key access. */
function readDiagnostics(path:string,now:number):Diagnostic[]{
  const db=new Database(path,{readonly:true,fileMustExist:true});
  try{
    if(db.pragma('application_id',{simple:true})!==0x56415259||db.pragma('user_version',{simple:true})!==3)fail('RECONCILIATION_STORE_INVALID');
    const rows=db.prepare('SELECT account_id,job_id,created_at,updated_at,decision,reason,applied,outcome FROM ai_settlements ORDER BY created_at,account_id,job_id').all() as {account_id:string;job_id:string;created_at:number;updated_at:number;decision:string;reason:string;applied:number;outcome:string|null}[];
    return rows.map(row=>{
      if(!/^[A-Za-z0-9_:-]{1,160}$/.test(row.account_id)||!/^[A-Za-z0-9_:-]{1,160}$/.test(row.job_id)||!Number.isSafeInteger(row.created_at)||row.created_at<0||!Number.isSafeInteger(row.updated_at)||row.updated_at<0||!['open','commit','release','review'].includes(row.decision)||!/^[A-Z_]{1,80}$/.test(row.reason)||![0,1].includes(row.applied)||row.outcome!==null&&!['committed','released','missing'].includes(row.outcome))fail('RECONCILIATION_STORE_INVALID');
      return {reference:'ais_'+createHash('sha256').update(JSON.stringify([row.account_id,row.job_id])).digest('hex'),ageMs:Math.max(0,now-row.created_at),deadlineAtMs:(row.decision==='open'?row.updated_at:row.created_at)+AI_SETTLEMENT_GRACE_MS,state:row.decision,reason:row.reason,applied:row.applied===1,outcome:row.outcome,
        ...(row.decision==='review'?{reviewDeadlineAtMs:row.updated_at+AI_SETTLEMENT_REVIEW_MS,overdue:now>=row.updated_at+AI_SETTLEMENT_REVIEW_MS}:{})};
    });
  }finally{db.close();}
}

/** Explicit local operator capability. Never mounted as an HTTP route; no network
 * client, dotenv loading, environment mutation, or new store creation. */
export function runAccountAiReconciliation(args:readonly string[],env:Environment=process.env,now:()=>number=Date.now){
  const stores:{close():void}[]=[],keys:Buffer[]=[];
  try{
    const command=argumentsFor(args),root=existingRoot(command.root),resultsPath=join(root,'account-ai.sqlite'),time=now();
    if(!Number.isSafeInteger(time)||time<0)fail('RECONCILIATION_CONFIGURATION_INVALID');
    existingDatabase(resultsPath);const diagnostics=readDiagnostics(resultsPath,time);
    if(command.list)return {mode:'list' as const,settlements:diagnostics};
    const target=diagnostics.find(row=>row.reference===command.reference);
    if(!target)fail('RECONCILIATION_REVIEW_NOT_FOUND');
    if(target.applied&&['committed','released','missing'].includes(target.outcome??''))return {mode:'resolve' as const,reference:command.reference!,outcome:target.outcome!,replayed:true};
    if(target.state!=='review')fail('RECONCILIATION_REVIEW_NOT_FOUND');
    const mode=env.VERORY_BILLING_MODEL,ttl=Number(env.VERORY_AI_RESULT_TTL_MS);
    if(!['credit-packs','subscription'].includes(mode??'')||!Number.isSafeInteger(ttl)||ttl<1||ttl>86400000)fail('RECONCILIATION_CONFIGURATION_INVALID');
    if(mode!=='credit-packs'&&existsSync(join(root,'credit-packs.sqlite')))fail('RECONCILIATION_CONFIGURATION_INVALID');
    const accountsPath=join(root,'accounts.sqlite'),ledgerPath=join(root,mode==='credit-packs'?'credit-packs.sqlite':'allowances.sqlite');
    // Check every required database and secret before any writable constructor.
    existingDatabase(accountsPath);existingDatabase(ledgerPath);
    const resultKey=readKey(env.VERORY_AI_RESULT_KEY_FILE);keys.push(resultKey);
    const creditKey=mode==='credit-packs'?readKey(env.VERORY_SUBSCRIPTION_KEY_FILE):undefined;if(creditKey)keys.push(creditKey);
    const accounts=new SqliteAccountStore(accountsPath,root,now);stores.push(accounts);
    const allowances=mode==='credit-packs'?new SqliteCreditPackLedger(ledgerPath,root,creditKey!,now):new SqliteAllowanceLedger(ledgerPath,root,now);stores.push(allowances);
    const results=new SqliteAccountAiResults(resultsPath,root,resultKey,ttl,now);stores.push(results);
    const job=results.reviewJob(command.reference!);if(!job)fail('RECONCILIATION_REVIEW_NOT_FOUND');
    const settlement=new AccountAiSettlement({results,allowances,isAccountActive:accountId=>accounts.isAccountActive(accountId)});
    const outcome=settlement.resolveReview(job.accountId,job.jobId);
    return {mode:'resolve' as const,reference:command.reference!,outcome,replayed:false};
  }catch(error){const code=error instanceof Error?error.message:'';throw Error(safeErrors.has(code)?code:'ACCOUNT_AI_RECONCILIATION_FAILED');}
  finally{let closeFailed=false;try{for(const store of stores.reverse()){try{store.close();}catch{closeFailed=true;}}}finally{for(const key of keys)key.fill(0);}if(closeFailed)throw Error('ACCOUNT_AI_RECONCILIATION_FAILED');}
}

if(require.main===module){
  try{process.stdout.write(JSON.stringify(runAccountAiReconciliation(process.argv.slice(2)))+'\n');}
  catch(error){const code=error instanceof Error?error.message:'';process.stderr.write(JSON.stringify({error:safeErrors.has(code)?code:'ACCOUNT_AI_RECONCILIATION_FAILED'})+'\n');process.exitCode=1;}
}
