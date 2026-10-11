import Database from 'better-sqlite3';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import {GatewayError} from '../../ai/contracts/gatewayError';
import {ACCOUNT_SERVICE_VERSION,AccountServiceView} from '../../config/accountService';
import type {BillingPrincipal} from '../billing/subscriptionService';
const APP_ID=0x56415350;
const SQL='CREATE TABLE account_service_acceptance (account_id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL CHECK(version>0), accepted_at_ms INTEGER NOT NULL CHECK(accepted_at_ms>=0))';
/** Explicit independent store. Never reads/migrates a learning, beta or account database.
 * Inputs are verified server principals. Acceptance grants no credits or research consent. */
export class SqliteAccountServiceParticipation {
  private readonly db:Database.Database;
  constructor(path:string,rootPath:string,private readonly now:()=>number=Date.now,private readonly version=ACCOUNT_SERVICE_VERSION){
    const root=resolve(rootPath),file=resolve(path);
    const unsafe=(p:string)=>{try{const s=lstatSync(p);return !s.isFile()||s.isSymbolicLink()||s.nlink>1;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return false;}};
    if(!Number.isSafeInteger(version)||version<1||!isAbsolute(path)||!isAbsolute(rootPath)||root===parse(root).root||basename(file)!=='account-service.sqlite'||dirname(file)!==root
      ||realpathSync(root)!==root||['','-wal','-shm','-journal'].some(s=>unsafe(file+s)))throw Error('INVALID_ACCOUNT_SERVICE_PATH');
    this.db=new Database(file);
    try{
      this.db.pragma('busy_timeout=5000');
      this.db.transaction(()=>{
        const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
        const app=this.db.pragma('application_id',{simple:true}),schema=this.db.pragma('user_version',{simple:true});
        if(app===0&&schema===0&&!objects.length){this.db.exec(SQL);this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=1');}
        else if(app!==APP_ID||schema!==1||objects.length!==1||objects[0].name!=='account_service_acceptance'||objects[0].type!=='table'||objects[0].sql!==SQL)throw Error('NOT_ACCOUNT_SERVICE_DATABASE');
        if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('ACCOUNT_SERVICE_INTEGRITY_FAILED');
      }).immediate();
      this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');
    }catch(error){this.db.close();throw error;}
  }
  private account(p:BillingPrincipal){
    const n=this.now(),a=p.account;
    if(!Number.isSafeInteger(n)||n<0||a.kind!=='signed_in'||a.identity.provider!=='firebase'||!a.identity.subject
      ||!/^[A-Za-z0-9_:-]{1,160}$/.test(a.identity.accountId)||a.session.accountId!==a.identity.accountId||a.session.revoked!==false
      ||!Number.isSafeInteger(a.session.expiresAtMs)||a.session.expiresAtMs<=n)throw new GatewayError('AUTH_INVALID');
    return a.identity.accountId;
  }
  status(p:BillingPrincipal):AccountServiceView{
    const row=this.db.prepare('SELECT version,accepted_at_ms FROM account_service_acceptance WHERE account_id=?').get(this.account(p)) as {version:number;accepted_at_ms:number}|undefined;
    const accepted=row?.version===this.version;
    return {version:this.version,accepted,acceptedAtMs:accepted?row!.accepted_at_ms:null,researchRequired:false};
  }
  accept(p:BillingPrincipal,version:number,accepted:unknown):AccountServiceView{
    if(version!==this.version||accepted!==true)throw new GatewayError('INVALID_REQUEST');
    const owner=this.account(p),now=this.now();
    this.db.prepare('INSERT INTO account_service_acceptance VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET version=excluded.version,accepted_at_ms=excluded.accepted_at_ms WHERE version!=excluded.version').run(owner,this.version,now);
    return this.status(p);
  }
  assertActive(p:BillingPrincipal){if(!this.status(p).accepted)throw new GatewayError('ACCOUNT_SERVICE_CONSENT_REQUIRED');}
  close(){this.db.close();}
}
