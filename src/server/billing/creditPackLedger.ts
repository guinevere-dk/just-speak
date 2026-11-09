import Database from 'better-sqlite3';
import {createCipheriv,createDecipheriv,createHash,randomBytes,CipherGCM} from 'crypto';
import {lstatSync,realpathSync,openSync,closeSync,constants,Stats} from 'fs';
import {basename,dirname,isAbsolute,resolve,parse} from 'path';
import {freeAllowancePeriod,AllowanceView} from '../../commerce/billing/allowancePolicy';
import {creditPack,CreditPackPurchase,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION} from '../../commerce/billing/creditPacks';
import type {BillingPrincipal} from './subscriptionService';
import type {SqliteAllowanceLedger} from './allowanceLedger';
import {purchaseReference} from './playPublisher';
import {checkpointPrivateStore} from '../accounts/privateStoreCleanup';
import {isPurchaseToken} from '../../commerce/billing/contracts';

const APP_ID=0x5643504b;
const SQL={
  credit_accounts:`CREATE TABLE credit_accounts(account_id TEXT PRIMARY KEY NOT NULL,enrolled_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0)`,
  credit_purchases:`CREATE TABLE credit_purchases(purchase_ref TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),product_id TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits IN(5,15,30)),created_at INTEGER NOT NULL,encrypted_token BLOB NOT NULL,consumed INTEGER NOT NULL CHECK(consumed IN(0,1)),contract TEXT NOT NULL)`,
  credit_revocations:`CREATE TABLE credit_revocations(purchase_ref TEXT PRIMARY KEY NOT NULL,revoked_at INTEGER NOT NULL)`,
  credit_jobs:`CREATE TABLE credit_jobs(account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),job_id TEXT NOT NULL,period_id TEXT NOT NULL,purchase_ref TEXT REFERENCES credit_purchases(purchase_ref),fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('reserved','committed','released')),result_id TEXT UNIQUE,result_sha256 TEXT,PRIMARY KEY(account_id,job_id),CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL)))`,
};
const RECOVERY_SQL=`CREATE TABLE credit_recoveries(purchase_ref TEXT PRIMARY KEY NOT NULL,encrypted_token BLOB NOT NULL,state TEXT NOT NULL CHECK(state IN('retry','pending','blocked','purchased','canceled')),reason TEXT NOT NULL,last_attempt INTEGER NOT NULL)`;
type RecoveryState='retry'|'pending'|'blocked'|'purchased'|'canceled';
type Job={account_id:string;job_id:string;period_id:string;purchase_ref:string|null;fingerprint:string;revision:number;state:'reserved'|'committed'|'released';result_id:string|null;result_sha256:string|null};
type Purchase={purchase_ref:string;account_id:string;product_id:string;credits:number;created_at:number;encrypted_token:Buffer;consumed:number};
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,160}$/.test(v);
export interface BillingDeletionInventory {
  scope:'credit-packs'|'allowances'|'subscriptions'; digest:string; rowCount:number;
  scopes:{scope:string;count:number;digest:string}[]; blockers:string[];
  transactions:{source:string;id:string;purchaseRef:string;document:string}[];
}
const deletionHash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Separate durable server DB. Old allowance/token stores stay intact. The first
 * authenticated enrollment imports free history once; paid history requires an
 * explicit migration decision. Purchase grant + encrypted consume retry + terms
 * receipt commit atomically before the external consume call. */
export class SqliteCreditPackLedger {
  readonly model='credit-packs' as const;
  private readonly db:Database.Database;private readonly key:Buffer;
  constructor(path:string,rootPath:string,encryptionKey:Buffer,private readonly now:()=>number=Date.now,private readonly legacy?:SqliteAllowanceLedger,private readonly allowExpiredPaidHistory=false){
    const root=resolve(rootPath),file=resolve(path);
    const privateMode=(s:Stats)=>process.platform!=='win32'&&((s.mode&0o077)!==0||typeof process.getuid==='function'&&s.uid!==process.getuid());
    const unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink!==1||privateMode(s);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
    if(!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='credit-packs.sqlite'||dirname(file)!==root||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_CREDIT_PACK_PATH');
    if(privateMode(lstatSync(root)))throw Error('INVALID_CREDIT_PACK_PATH');
    if(!Buffer.isBuffer(encryptionKey)||encryptionKey.length!==32)throw Error('BILLING_KEY_REQUIRED');
    try{const fd=openSync(file,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);closeSync(fd);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
    if(unsafe(file))throw Error('INVALID_CREDIT_PACK_PATH');this.key=Buffer.from(encryptionKey);this.db=new Database(file);
    try{this.db.pragma('busy_timeout=5000');this.db.pragma('foreign_keys=ON');this.db.transaction(()=>{
      const rows=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
      const app=this.db.pragma('application_id',{simple:true}),version=this.db.pragma('user_version',{simple:true});
      if(app===0&&version===0&&!rows.length){Object.values(SQL).forEach(s=>this.db.exec(s));this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=1');}
      else {const expected:Record<string,string>=version===2?{...SQL,credit_recoveries:RECOVERY_SQL}:SQL;
        if(app!==APP_ID||![1,2].includes(Number(version))||rows.length!==Object.keys(expected).length||!rows.every(r=>r.type==='table'&&Object.hasOwn(expected,r.name)&&r.sql.replace(/\s+/g,' ').trim()===expected[r.name].replace(/\s+/g,' ').trim()))throw Error('NOT_CREDIT_PACK_DATABASE');}
      if(this.db.pragma('integrity_check',{simple:true})!=='ok'||(this.db.pragma('foreign_key_check') as unknown[]).length)throw Error('CREDIT_PACK_INTEGRITY_FAILED');
      if(this.db.pragma('user_version',{simple:true})===1){this.db.exec(RECOVERY_SQL);this.db.pragma('user_version=2');}
    }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');}
    catch(e){this.db.close();this.key.fill(0);throw e;}
  }
  private time(){const n=this.now();if(!Number.isSafeInteger(n)||n<0)throw Error('ALLOWANCE_CLOCK_INVALID');return n;}
  private account(p:BillingPrincipal){const a=p.account,n=this.time();if(a.kind!=='signed_in'||!validId(a.identity.accountId)||!a.identity.subject||!['firebase','google'].includes(a.identity.provider)||!validId(a.session.sessionId)||a.session.accountId!==a.identity.accountId||a.session.revoked!==false||!Number.isSafeInteger(a.session.expiresAtMs)||a.session.expiresAtMs<=n)throw Error('ACCOUNT_REQUIRED');return a.identity.accountId;}
  private owner(account:string){const r=this.db.prepare('SELECT * FROM credit_accounts WHERE account_id=?').get(account) as {enrolled_at:number;revision:number}|undefined;if(!r)throw Error('ACCOUNT_REQUIRED');return r;}
  private job(account:string,id:string){return this.db.prepare('SELECT * FROM credit_jobs WHERE account_id=? AND job_id=?').get(account,id) as Job|undefined;}
  private count(sql:string,...args:unknown[]){return (this.db.prepare(sql).get(...args) as {n:number}).n;}
  private crypt(token:string,ref:string,account:string){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,iv);cipher.setAAD(Buffer.from(JSON.stringify([ref,account])));return Buffer.concat([iv,...this.encryptParts(cipher,token)]);}
  private encryptParts(cipher:CipherGCM,token:string){const body=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);return [cipher.getAuthTag(),body];}
  private decrypt(r:Purchase){try{const d=createDecipheriv('aes-256-gcm',this.key,r.encrypted_token.subarray(0,12));d.setAAD(Buffer.from(JSON.stringify([r.purchase_ref,r.account_id])));d.setAuthTag(r.encrypted_token.subarray(12,28));return Buffer.concat([d.update(r.encrypted_token.subarray(28)),d.final()]).toString('utf8');}catch{throw Error('BILLING_STORAGE_UNAVAILABLE');}}
  enroll(p:BillingPrincipal){const account=this.account(p);if(this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account))return;
    const source=this.legacy?.creditMigration(p,this.allowExpiredPaidHistory);
    this.db.transaction(()=>{if(this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account))return;
      this.db.prepare('INSERT INTO credit_accounts VALUES(?,?,0)').run(account,source?.enrolledAtMs??this.time());
      for(const j of source?.jobs??[])this.db.prepare('INSERT INTO credit_jobs VALUES(?,?,?,?,?,?,?,?,?)').run(account,j.job_id,j.period_id,null,j.fingerprint,0,j.state,j.result_id,j.result_sha256);
    }).immediate();
  }
  private balances(account:string){const period=freeAllowancePeriod(this.owner(account).enrolled_at,this.time());
    const freeUsed=this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='committed'",account,period.periodId);
    const freeReserved=this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NULL AND period_id=? AND state='reserved'",account,period.periodId);
    const purchased=this.count('SELECT COALESCE(SUM(credits),0) n FROM credit_purchases WHERE account_id=? AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)',account);
    const paidUsed=this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='committed'",account);
    const paidReserved=this.count("SELECT COUNT(*) n FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='reserved' AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations)",account);
    return {period,purchased,free:Math.max(0,3-freeUsed),paid:Math.max(0,purchased-paidUsed),debt:Math.max(0,paidUsed-purchased),freeReserved,paidReserved};
  }
  status(p:BillingPrincipal):AllowanceView{return this.db.transaction(():AllowanceView=>{const b=this.balances(this.account(p)),remaining=b.free+b.paid,available=Math.max(0,b.free-b.freeReserved)+Math.max(0,b.paid-b.paidReserved);return {model:this.model,plan:b.paid>0?'paid':'free',total:3+b.purchased,remaining,renewsAtMs:b.period.expiresAtMs,exhausted:available===0,freeRemaining:b.free,purchasedRemaining:b.paid,reserved:b.freeReserved+b.paidReserved,available,refundDebt:b.debt};}).immediate();}
  grant(p:BillingPrincipal,token:string,productId:string,contract:string){return this.grantForAccount(this.account(p),token,productId,contract);}
  /** Server-resolved active identity only; never invent a session or enroll here. */
  grantForAccount(account:string,token:string,productId:string,contract:string){if(!validId(account)||!isPurchaseToken(token))throw Error('ACCOUNT_REQUIRED');const ref=purchaseReference(token),pack=creditPack(productId);if(!pack||typeof contract!=='string'||contract.length>16384)throw Error('PURCHASE_PRODUCT_MISMATCH');
    return this.db.transaction(()=>{this.owner(account);if(this.purchaseBlocked(ref))throw Error('PURCHASE_REVOKED');const old=this.db.prepare('SELECT * FROM credit_purchases WHERE purchase_ref=?').get(ref) as Purchase|undefined;
      if(old){if(old.account_id!==account)throw Error('PURCHASE_ACCOUNT_MISMATCH');if(old.product_id!==productId)throw Error('PURCHASE_PRODUCT_MISMATCH');return false;}
      this.db.prepare('INSERT INTO credit_purchases VALUES(?,?,?,?,?,?,0,?)').run(ref,account,productId,pack.credits,this.time(),this.crypt(token,ref,account),contract);return true;
    }).immediate();
  }
  boundOwner(token:string){return (this.db.prepare('SELECT account_id FROM credit_purchases WHERE purchase_ref=?').get(purchaseReference(token)) as {account_id:string}|undefined)?.account_id??null;}
  isEnrolled(account:string){return !!this.db.prepare('SELECT 1 FROM credit_accounts WHERE account_id=?').get(account);}
  discoverPurchase(token:string){if(!isPurchaseToken(token))throw Error('INVALID_PURCHASE_TOKEN');const ref=purchaseReference(token);
    this.db.transaction(()=>{
      // A deleted/refunded token must never reintroduce encrypted personal input.
      if(this.purchaseBlocked(ref))return;
      this.db.prepare("INSERT OR IGNORE INTO credit_recoveries VALUES(?,?,'retry','DISCOVERED',0)").run(ref,this.crypt(token,ref,'recovery-inbox'));
    }).immediate();
  }
  recordRecovery(ref:string,state:RecoveryState,reason:string){if(!/^[A-Z_]{1,80}$/.test(reason))throw Error('INVALID_RECOVERY_REASON');
    if(this.purchaseBlocked(ref)){state='canceled';reason='PURCHASE_REVOKED';}
    // Monotonic queue position prevents unresolved entries starving later purchases.
    this.db.prepare('UPDATE credit_recoveries SET state=?,reason=?,last_attempt=(SELECT COALESCE(MAX(last_attempt),0)+1 FROM credit_recoveries) WHERE purchase_ref=?').run(state,reason,ref);
  }
  pendingRecoveries(){return (this.db.prepare("SELECT purchase_ref,encrypted_token FROM credit_recoveries WHERE state IN('retry','pending','blocked') ORDER BY last_attempt,purchase_ref LIMIT 100").all() as Pick<Purchase,'purchase_ref'|'encrypted_token'>[]).map(r=>({purchaseRef:r.purchase_ref,token:this.decrypt({...r,account_id:'recovery-inbox'} as Purchase)}));}
  recoveryDiagnostics(){return this.db.prepare('SELECT purchase_ref AS purchaseRef,state,reason FROM credit_recoveries ORDER BY last_attempt,purchase_ref').all() as {purchaseRef:string;state:RecoveryState;reason:string}[];}
  hasPurchase(ref:string){return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE purchase_ref=?').get(ref);}
  isConsumed(ref:string){return (this.db.prepare('SELECT consumed FROM credit_purchases WHERE purchase_ref=?').get(ref) as {consumed:number}|undefined)?.consumed===1;}
  activePaidAccountCount(){return this.count("SELECT COUNT(*) n FROM credit_accounts a WHERE (SELECT COALESCE(SUM(credits),0) FROM credit_purchases p WHERE p.account_id=a.account_id AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations))>(SELECT COUNT(*) FROM credit_jobs j WHERE j.account_id=a.account_id AND j.purchase_ref IS NOT NULL AND j.state='committed')");}
  purchaseBlocked(ref:string,_period?:string){return !!this.db.prepare('SELECT 1 FROM credit_revocations WHERE purchase_ref=?').get(ref);}
  consumed(ref:string){this.db.prepare('UPDATE credit_purchases SET consumed=1 WHERE purchase_ref=?').run(ref);}
  pendingConsumptions(undiscoveredOnly=false){return (this.db.prepare(`SELECT * FROM credit_purchases WHERE consumed=0 AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations) ${undiscoveredOnly?'AND purchase_ref NOT IN(SELECT purchase_ref FROM credit_recoveries)':''} ORDER BY created_at,purchase_ref LIMIT 100`).all() as Purchase[]).map(r=>({purchaseRef:r.purchase_ref,accountId:r.account_id,productId:r.product_id,token:this.decrypt(r)}));}
  purchases(p:BillingPrincipal):CreditPackPurchase[]{return (this.db.prepare('SELECT * FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p)) as Purchase[]).map(r=>({purchaseRef:r.purchase_ref,productId:r.product_id,state:this.purchaseBlocked(r.purchase_ref)?'canceled':'purchased',consumptionPending:r.consumed===0&&!this.purchaseBlocked(r.purchase_ref)}));}
  receipts(p:BillingPrincipal){return this.db.prepare('SELECT purchase_ref AS purchaseRef,product_id AS productId,credits,created_at AS purchasedAtMs,contract FROM credit_purchases WHERE account_id=? ORDER BY created_at DESC LIMIT 100').all(this.account(p));}
  revokePurchase(ref:string,_period?:string){if(!/^play_[a-f0-9]{64}$/.test(ref))throw Error('ALLOWANCE_EVIDENCE_INVALID');this.db.transaction(()=>{this.db.prepare('INSERT OR IGNORE INTO credit_revocations VALUES(?,?)').run(ref,this.time());this.db.prepare("UPDATE credit_jobs SET state='released' WHERE purchase_ref=? AND state='reserved'").run(ref);this.recordRecovery(ref,'canceled','PURCHASE_REVOKED');}).immediate();}
  reserve(p:BillingPrincipal,jobId:string,fingerprint:string){if(!validId(jobId)||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error('INVALID_ALLOWANCE_JOB');return this.db.transaction(()=>{
    const account=this.account(p),old=this.job(account,jobId);if(old){if(old.fingerprint!==fingerprint)throw Error('IDEMPOTENCY_CONFLICT');return {kind:'replay' as const,state:old.state,resultId:old.result_id};}
    const b=this.balances(account);let ref:string|null=null,period=b.period.periodId;
    if(b.free-b.freeReserved<=0){if(b.paid-b.paidReserved<=0)throw Error('ALLOWANCE_EXHAUSTED');const r=this.db.prepare("SELECT p.purchase_ref FROM credit_purchases p WHERE p.account_id=? AND p.purchase_ref NOT IN(SELECT purchase_ref FROM credit_revocations) AND p.credits>(SELECT COUNT(*) FROM credit_jobs j WHERE j.purchase_ref=p.purchase_ref AND j.state!='released') ORDER BY p.created_at,p.purchase_ref LIMIT 1").get(account) as {purchase_ref:string}|undefined;if(!r)throw Error('ALLOWANCE_EXHAUSTED');ref=r.purchase_ref;period='pack:'+ref;}
    this.db.prepare('INSERT INTO credit_jobs VALUES(?,?,?,?,?,?,\'reserved\',NULL,NULL)').run(account,jobId,period,ref,fingerprint,this.owner(account).revision);return {kind:'admitted' as const,state:'reserved' as const,resultId:null};
  }).immediate();}
  jobInfo(p:BillingPrincipal,jobId:string){const j=this.job(this.account(p),jobId);return j?{...j,purchaseRef:j.purchase_ref}:null;}
  /** Internal reconciliation only: callers first persist an immutable result-store decision. */
  jobForSettlement(accountId:string,jobId:string){
    if(!validId(accountId)||!validId(jobId))throw Error('INVALID_ALLOWANCE_JOB');
    const j=this.job(accountId,jobId);return j?{...j,accountId,jobId,purchaseRef:j.purchase_ref}:null;
  }
  reservedJobs(after?:string,limit=100){
    if(!Number.isSafeInteger(limit)||limit<1||limit>100||after!==undefined&&!/^[A-Za-z0-9_:-]{1,160}\|[A-Za-z0-9_:-]{1,160}$/.test(after))throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.prepare("SELECT account_id AS accountId,job_id AS jobId FROM credit_jobs WHERE state='reserved' AND (account_id || '|' || job_id)>? ORDER BY account_id || '|' || job_id LIMIT ?").all(after??'',limit) as {accountId:string;jobId:string}[];
  }
  /** No session fabrication and no new credit: settle the original reservation once.
   * A tombstone/revision fence wins over a late successful result. Existing terminal
   * states are immutable even when two workers replay opposite decisions. */
  settleJob(accountId:string,jobId:string,decision:'commit'|'release',resultId?:string,sha256?:string):'committed'|'released'|'missing'{
    if(!validId(accountId)||!validId(jobId)||!['commit','release'].includes(decision))throw Error('INVALID_ALLOWANCE_JOB');
    return this.db.transaction(()=>{
      const j=this.job(accountId,jobId);if(!j)return 'missing';
      if(j.state==='released')return 'released';
      if(decision==='commit'&&(!/^res_[a-f0-9]{32}$/.test(resultId??'')||!/^[a-f0-9]{64}$/.test(sha256??'')))throw Error('INVALID_RESULT_RECEIPT');
      if(j.state==='committed'){
        if(decision==='commit'&&(j.result_id!==resultId||j.result_sha256!==sha256))throw Error('RESULT_IDEMPOTENCY_CONFLICT');
        return 'committed';
      }
      const revoked=j.purchase_ref!==null&&this.purchaseBlocked(j.purchase_ref);
      if(decision==='release'||revoked||j.revision!==this.owner(accountId).revision){
        this.db.prepare("UPDATE credit_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(accountId,jobId);return 'released';
      }
      this.db.prepare("UPDATE credit_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=? AND state='reserved'").run(resultId,sha256,accountId,jobId);return 'committed';
    }).immediate();
  }
  assertReserved(p:BillingPrincipal,jobId:string){const account=this.account(p),j=this.job(account,jobId);if(!j||j.state!=='reserved'||j.revision!==this.owner(account).revision||j.purchase_ref&&this.purchaseBlocked(j.purchase_ref))throw Error('ALLOWANCE_ADMISSION_STALE');}
  complete(p:BillingPrincipal,jobId:string,resultId:string,sha256:string){if(!/^res_[a-f0-9]{32}$/.test(resultId)||!/^[a-f0-9]{64}$/.test(sha256))throw Error('INVALID_RESULT_RECEIPT');return this.db.transaction(()=>{const account=this.account(p),j=this.job(account,jobId);if(!j)throw Error('UNKNOWN_JOB');if(j.state==='committed'){if(j.result_id!==resultId||j.result_sha256!==sha256)throw Error('RESULT_IDEMPOTENCY_CONFLICT');return {resultId};}this.assertReserved(p,jobId);this.db.prepare("UPDATE credit_jobs SET state='committed',result_id=?,result_sha256=? WHERE account_id=? AND job_id=?").run(resultId,sha256,account,jobId);return {resultId};}).immediate();}
  releaseUndispatched(account:string,jobId:string){this.db.prepare("UPDATE credit_jobs SET state='released' WHERE account_id=? AND job_id=? AND state='reserved'").run(account,jobId);}
  invalidateAccount(account:string){if(!validId(account))throw Error('ACCOUNT_REQUIRED');this.db.prepare('UPDATE credit_accounts SET revision=revision+1 WHERE account_id=?').run(account);}
  withholdPaid(_p:BillingPrincipal){} withholdAccount(_account:string){}
  hasRemainingPaid(account:string){return this.isEnrolled(account)&&this.balances(account).paid>0;}
  hasPaidRecords(account:string){return !!this.db.prepare('SELECT 1 FROM credit_purchases WHERE account_id=? LIMIT 1').get(account);}
  /** Internal operator inventory. Hashes cover exact source rows, including ciphertext;
   * raw tokens, contract text, account subjects and AI receipts never leave this method.
   * A purchase timestamp is evidence of purchase, never proof of contract closure. */
  deletionInventory(account:string):BillingDeletionInventory {
    if(!validId(account))throw Error('ACCOUNT_REQUIRED');
    return this.db.transaction(():BillingDeletionInventory=>{
      const accounts=this.db.prepare('SELECT * FROM credit_accounts WHERE account_id=?').all(account);
      const purchases=this.db.prepare('SELECT * FROM credit_purchases WHERE account_id=? ORDER BY purchase_ref').all(account) as (Purchase&{contract:string})[];
      const jobs=this.db.prepare('SELECT * FROM credit_jobs WHERE account_id=? ORDER BY job_id').all(account) as Job[];
      const recoveries=this.db.prepare('SELECT * FROM credit_recoveries WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?) ORDER BY purchase_ref').all(account) as {purchase_ref:string;state:RecoveryState}[];
      // The inbox has no owner until a verified grant. An unattributed row cannot
      // safely be declared unrelated to this deletion, even if canceled.
      const unattributed=this.db.prepare('SELECT * FROM credit_recoveries WHERE purchase_ref NOT IN(SELECT purchase_ref FROM credit_purchases) ORDER BY purchase_ref').all();
      const revocations=this.db.prepare('SELECT * FROM credit_revocations WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?) ORDER BY purchase_ref').all(account) as {purchase_ref:string}[];
      const groups=[['credit_accounts',accounts],['credit_purchases',purchases],['credit_jobs',jobs],['credit_recoveries',recoveries],['credit_revocations',revocations],['credit_recoveries_unattributed',unattributed]] as const;
      const scopes=groups.map(([scope,rows])=>({scope,count:rows.length,digest:deletionHash(rows)}));
      const blockers:string[]=[];
      if(jobs.some(j=>j.state==='reserved'))blockers.push('CREDIT_JOBS_PENDING');
      if(purchases.some(p=>p.consumed!==1))blockers.push('CREDIT_CONSUMPTION_PENDING');
      if(recoveries.some(r=>!['purchased','canceled'].includes(r.state)))blockers.push('CREDIT_RECOVERY_PENDING');
      if(unattributed.length)blockers.push('CREDIT_RECOVERY_OWNER_UNRESOLVED');
      const purchased=purchases.filter(p=>!revocations.some(r=>r.purchase_ref===p.purchase_ref)).reduce((sum,p)=>sum+p.credits,0);
      const used=jobs.filter(j=>j.purchase_ref!==null&&j.state==='committed').length;
      if(purchased>used)blockers.push('CREDIT_PURCHASED_BALANCE_REMAINING');
      if(used>purchased)blockers.push('CREDIT_REFUND_DEBT_UNRESOLVED');
      const transactions:BillingDeletionInventory['transactions']=[];
      for(const p of purchases){
        let contract:Record<string,unknown>;
        try{contract=JSON.parse(p.contract) as Record<string,unknown>;}catch{blockers.push('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');continue;}
        // Only a recognized server contract may supply retained contract facts.
        // Unknown/old formats need review, never a guessed replacement receipt.
        if(!contract||typeof contract!=='object'||Array.isArray(contract)||Object.keys(contract).sort().join(',')!=='catalogPriceKrw,credits,orderId,productId,purchaseCompletionTime,recordedAtMs,terms,version'
          ||contract.version!==CREDIT_PACK_TERMS_VERSION||JSON.stringify(contract.terms)!==JSON.stringify(CREDIT_PACK_TERMS)
          ||contract.productId!==p.product_id||contract.credits!==p.credits||!Number.isSafeInteger(contract.catalogPriceKrw)||(contract.catalogPriceKrw as number)<=0
          ||typeof contract.orderId!=='string'||!/^GPA\.\d{4}-\d{4}-\d{4}-\d{5}(?:\.\.\d+)?$/.test(contract.orderId)
          ||typeof contract.purchaseCompletionTime!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(contract.purchaseCompletionTime)
          ||!Number.isSafeInteger(Date.parse(contract.purchaseCompletionTime))||Date.parse(contract.purchaseCompletionTime)<0
          ||!Number.isSafeInteger(contract.recordedAtMs)||(contract.recordedAtMs as number)<Date.parse(contract.purchaseCompletionTime)
          ||(contract.recordedAtMs as number)>p.created_at||p.created_at>this.time()){
          blockers.push('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');continue;
        }
        transactions.push({source:'credit_purchases',id:deletionHash(['credit_purchases',p.purchase_ref]),purchaseRef:p.purchase_ref,
          document:JSON.stringify({purchaseRef:p.purchase_ref,productId:p.product_id,credits:p.credits,purchasedAtMs:p.created_at,consumed:p.consumed===1,
            revoked:revocations.some(r=>r.purchase_ref===p.purchase_ref),committedUses:jobs.filter(j=>j.purchase_ref===p.purchase_ref&&j.state==='committed').length,
            contractSha256:deletionHash(p.contract),termsVersion:contract.version,termsSha256:deletionHash(contract.terms),catalogPriceKrw:contract.catalogPriceKrw,
            orderId:contract.orderId,purchaseCompletionTime:contract.purchaseCompletionTime,recordedAtMs:contract.recordedAtMs})});
      }
      return {scope:'credit-packs',digest:deletionHash(scopes),rowCount:accounts.length+purchases.length+jobs.length+recoveries.length,scopes,blockers:[...new Set(blockers)],transactions};
    }).immediate();
  }
  /** Archive verification and durable cross-store journaling are coordinator duties.
   * This guard prevents a stale archive snapshot from erasing newer source records. */
  eraseRetainedAccount(account:string,expectedDigest:string){
    if(!validId(account)||!/^[a-f0-9]{64}$/.test(expectedDigest))throw Error('ACCOUNT_DELETION_INVENTORY_INVALID');
    this.db.transaction(()=>{
      const inventory=this.deletionInventory(account);if(inventory.rowCount===0)return;
      if(inventory.digest!==expectedDigest)throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
      if(inventory.blockers.length)throw Error('ACCOUNT_DELETION_UNRESOLVED_BILLING');
      const refs=this.db.prepare('SELECT purchase_ref FROM credit_purchases WHERE account_id=?').all(account) as {purchase_ref:string}[];
      for(const row of refs)this.db.prepare('INSERT OR IGNORE INTO credit_revocations VALUES(?,?)').run(row.purchase_ref,this.time());
      this.db.prepare('DELETE FROM credit_recoveries WHERE purchase_ref IN(SELECT purchase_ref FROM credit_purchases WHERE account_id=?)').run(account);
      this.db.prepare('DELETE FROM credit_jobs WHERE account_id=?').run(account);
      this.db.prepare('DELETE FROM credit_purchases WHERE account_id=?').run(account);
      this.db.prepare('DELETE FROM credit_accounts WHERE account_id=?').run(account);
    }).immediate();checkpointPrivateStore(this.db);
  }
  deleteFreeAccount(account:string){if(!validId(account))throw Error('ACCOUNT_REQUIRED');this.db.transaction(()=>{if(this.hasPaidRecords(account))throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED');this.db.prepare('DELETE FROM credit_jobs WHERE account_id=?').run(account);this.db.prepare('DELETE FROM credit_accounts WHERE account_id=?').run(account);}).immediate();checkpointPrivateStore(this.db);}
  close(){this.db.close();this.key.fill(0);}
}
