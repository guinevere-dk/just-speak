import {ACCOUNT_AGE_POLICY_VERSION,eligibleAgeDeclaration,validAgeReceipt,AccountAgeReceipt} from '../../config/accountAge';
import {checkpointPrivateStore} from './privateStoreCleanup';
import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {lstatSync,realpathSync} from 'fs';
import {basename,dirname,isAbsolute,parse,resolve} from 'path';
import {GatewayError} from '../../ai/contracts/gatewayError';
import {ACCOUNT_SERVICE_VERSION,AccountServiceView} from '../../config/accountService';
import type {BillingPrincipal} from '../billing/subscriptionService';
const APP_ID=0x56415350;
const LEGACY_AGE_SQL="CREATE TABLE account_age_declarations (account_id TEXT PRIMARY KEY NOT NULL REFERENCES account_service_acceptance(account_id) ON DELETE CASCADE, band TEXT NOT NULL CHECK(band IN('14_18','19_plus')), guardian_permission INTEGER NOT NULL CHECK(guardian_permission IN(0,1)), policy_version INTEGER NOT NULL CHECK(policy_version>0), recorded_at_ms INTEGER NOT NULL CHECK(recorded_at_ms>=0), CHECK((band='14_18' AND guardian_permission=1) OR (band='19_plus' AND guardian_permission=0)))";
const AGE_SQL="CREATE TABLE account_age_declarations (account_id TEXT PRIMARY KEY NOT NULL REFERENCES account_service_acceptance(account_id) ON DELETE CASCADE, band TEXT NOT NULL CHECK(band IN('14_18','16_18','19_plus')), guardian_permission INTEGER NOT NULL CHECK(guardian_permission IN(0,1)), policy_version INTEGER NOT NULL CHECK(policy_version>0), recorded_at_ms INTEGER NOT NULL CHECK(recorded_at_ms>=0), CHECK((band IN('14_18','16_18') AND guardian_permission=1) OR (band='19_plus' AND guardian_permission=0)))";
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
      this.db.pragma('busy_timeout=5000');this.db.pragma('foreign_keys=ON');
      this.db.transaction(()=>{
        const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
        const app=this.db.pragma('application_id',{simple:true}),schema=this.db.pragma('user_version',{simple:true});
        if(app===0&&schema===0&&!objects.length){this.db.exec(SQL);this.db.exec(AGE_SQL);this.db.pragma(`application_id=${APP_ID}`);this.db.pragma('user_version=3');}
        else {
          const expected=schema===1?{account_service_acceptance:SQL}:{account_service_acceptance:SQL,account_age_declarations:schema===2?LEGACY_AGE_SQL:AGE_SQL};
          if(app!==APP_ID||![1,2,3].includes(schema as number)||objects.length!==Object.keys(expected).length||objects.some(o=>o.type!=='table'||!Object.hasOwn(expected,o.name)||o.sql!==expected[o.name as keyof typeof expected]))throw Error('NOT_ACCOUNT_SERVICE_DATABASE');
          if(schema===1){this.db.exec(AGE_SQL);this.db.pragma('user_version=3');}
          if(schema===2){
            // Preserve the original self-declarations verbatim. A 14–18 receipt cannot prove 16+.
            this.db.exec('ALTER TABLE account_age_declarations RENAME TO account_age_declarations_legacy');
            this.db.exec(AGE_SQL);
            this.db.exec('INSERT INTO account_age_declarations SELECT * FROM account_age_declarations_legacy');
            this.db.exec('DROP TABLE account_age_declarations_legacy');
            this.db.pragma('user_version=3');
          }
        }
        if((this.db.pragma('foreign_key_check') as unknown[]).length)throw Error('ACCOUNT_SERVICE_INTEGRITY_FAILED');
        if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('ACCOUNT_SERVICE_INTEGRITY_FAILED');
      }).immediate();
      this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');this.db.pragma('secure_delete=ON');
    }catch(error){this.db.close();throw error;}
  }
  private account(p:BillingPrincipal){
    const n=this.now(),a=p.account;
    if(!Number.isSafeInteger(n)||n<0||a.kind!=='signed_in'||a.identity.provider!=='firebase'||!a.identity.subject
      ||!/^[A-Za-z0-9_:-]{1,160}$/.test(a.identity.accountId)||a.session.accountId!==a.identity.accountId||a.session.revoked!==false
      ||!Number.isSafeInteger(a.session.expiresAtMs)||a.session.expiresAtMs<=n)throw new GatewayError('AUTH_INVALID');
    return a.identity.accountId;
  }
  private age(owner:string):AccountAgeReceipt|null{
    const row=this.db.prepare('SELECT band,guardian_permission,policy_version,recorded_at_ms FROM account_age_declarations WHERE account_id=?').get(owner) as {band:AccountAgeReceipt['band'];guardian_permission:number;policy_version:number;recorded_at_ms:number}|undefined;
    if(!row)return null;const value={band:row.band,guardianPermission:row.guardian_permission===1,assurance:'self_declared' as const,policyVersion:row.policy_version,recordedAtMs:row.recorded_at_ms};
    return validAgeReceipt(value,this.now())?value:null;
  }
  status(p:BillingPrincipal):AccountServiceView{
    const owner=this.account(p),row=this.db.prepare('SELECT version,accepted_at_ms FROM account_service_acceptance WHERE account_id=?').get(owner) as {version:number;accepted_at_ms:number}|undefined;
    const age=this.age(owner),accepted=row?.version===this.version&&!!age;
    return {version:this.version,accepted,acceptedAtMs:accepted?row!.accepted_at_ms:null,researchRequired:false,ageDeclaration:accepted?age:null};
  }
  accept(p:BillingPrincipal,version:number,accepted:unknown,declaration?:unknown):AccountServiceView{
    if(version!==this.version||accepted!==true||!eligibleAgeDeclaration(declaration))throw new GatewayError('INVALID_REQUEST');
    const owner=this.account(p),now=this.now(),choice={band:declaration.band,guardianPermission:declaration.guardianPermission};
    return this.db.transaction(()=>{
      const prior=this.db.prepare('SELECT version,accepted_at_ms FROM account_service_acceptance WHERE account_id=?').get(owner) as {version:number;accepted_at_ms:number}|undefined,age=this.age(owner);
      if(prior?.version===this.version&&age){if(age.band!==choice.band||age.guardianPermission!==choice.guardianPermission)throw new GatewayError('INVALID_REQUEST');return this.status(p);}
      this.db.prepare('INSERT INTO account_service_acceptance VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET version=excluded.version,accepted_at_ms=excluded.accepted_at_ms').run(owner,this.version,prior?.version===this.version?prior.accepted_at_ms:now);
      this.db.prepare('INSERT INTO account_age_declarations VALUES(?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET band=excluded.band,guardian_permission=excluded.guardian_permission,policy_version=excluded.policy_version,recorded_at_ms=excluded.recorded_at_ms').run(owner,choice.band,choice.guardianPermission?1:0,ACCOUNT_AGE_POLICY_VERSION,now);
      return this.status(p);
    }).immediate();
  }
  updateAge(p:BillingPrincipal,version:number,expectedRecordedAtMs:number,confirmed:unknown,declaration:unknown):AccountServiceView{
    if(version!==this.version||confirmed!==true||!Number.isSafeInteger(expectedRecordedAtMs)||expectedRecordedAtMs<0||!eligibleAgeDeclaration(declaration))throw new GatewayError('INVALID_REQUEST');
    const owner=this.account(p),choice={band:declaration.band,guardianPermission:declaration.guardianPermission};
    return this.db.transaction(()=>{
      const prior=this.status(p),age=prior.ageDeclaration;if(!prior.accepted||!age)throw new GatewayError('ACCOUNT_SERVICE_CONSENT_REQUIRED');
      if(age.band===choice.band&&age.guardianPermission===choice.guardianPermission)return prior;
      if(age.recordedAtMs!==expectedRecordedAtMs)throw new GatewayError('INVALID_REQUEST');
      this.db.prepare('UPDATE account_age_declarations SET band=?,guardian_permission=?,policy_version=?,recorded_at_ms=? WHERE account_id=?').run(choice.band,choice.guardianPermission?1:0,ACCOUNT_AGE_POLICY_VERSION,this.now(),owner);
      return this.status(p);
    }).immediate();
  }
  assertActive(p:BillingPrincipal){if(!this.status(p).accepted)throw new GatewayError('ACCOUNT_SERVICE_CONSENT_REQUIRED');}
  /** A stable, read-only scope proof; never returns age declarations or account IDs. */
  deletionInventory(accountId:string){
    if(typeof accountId!=='string'||!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))throw Error('ACCOUNT_REQUIRED');
    return this.db.transaction(()=>{
      const scope='account-service',tables={
        account_service_acceptance:this.db.prepare('SELECT * FROM account_service_acceptance WHERE account_id=? ORDER BY account_id').all(accountId),
        account_age_declarations:this.db.prepare('SELECT * FROM account_age_declarations WHERE account_id=? ORDER BY account_id').all(accountId),
      };
      return {scope,count:Object.values(tables).reduce((n,rows)=>n+rows.length,0),digest:createHash('sha256').update(JSON.stringify({scope,tables})).digest('hex'),blockers:[] as string[]};
    }).deferred();
  }
  deleteAccount(accountId:string){if(!/^[A-Za-z0-9_:-]{1,160}$/.test(accountId))throw Error('ACCOUNT_REQUIRED');const removed=this.db.prepare('DELETE FROM account_service_acceptance WHERE account_id=?').run(accountId).changes;checkpointPrivateStore(this.db);return removed;}
  close(){this.db.close();}
}
