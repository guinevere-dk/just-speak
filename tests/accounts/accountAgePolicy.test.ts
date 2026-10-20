import {eligibleAgeDeclaration,validAgeReceipt} from '../../src/config/accountAge';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'fs';import {join} from 'path';import {tmpdir} from 'os';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';import {principal as billingPrincipal} from '../helpers/billingFixtures';
const owner=()=>{const p=billingPrincipal();if(p.account.kind!=='signed_in')throw Error('fixture');return {...p,account:{...p.account,identity:{...p.account.identity,provider:'firebase' as const}}};};
test.each([undefined,{band:'under16',guardianPermission:true},{band:'16_18',guardianPermission:false},{band:'adult',guardianPermission:true}])('service cannot be enabled by absent/child/missing guardian/invalid age choice: %j',age=>{
 const root=mkdtempSync(join(tmpdir(),'verory-age-')),store=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>10000);
 try{const p=owner();expect(()=> (store.accept as any)(p,ACCOUNT_SERVICE_VERSION,true,age)).toThrow();expect(store.status(p).accepted).toBe(false);}finally{store.close();rmSync(root,{recursive:true,force:true});}
});

test('teen permission is self-declared, persists only for that account, and does not become adult on repeated acceptance',()=>{
 const root=mkdtempSync(join(tmpdir(),'verory-age-')),path=join(root,'account-service.sqlite');let store=new SqliteAccountServiceParticipation(path,root,()=>10000);try{
 const p=owner(),other={...p,account:{...p.account,identity:{...p.account.identity,accountId:'second'},session:{...p.account.session,accountId:'second'}}};
 store.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'16_18',guardianPermission:true});const receipt=store.status(p);expect(receipt).toMatchObject({accepted:true,ageDeclaration:{band:'16_18',guardianPermission:true,assurance:'self_declared'}});
 expect(store.status(other).accepted).toBe(false);expect(()=>store.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false})).toThrow();
 store.close();store=new SqliteAccountServiceParticipation(path,root,()=>10000);expect(store.status(p)).toEqual(receipt);store.deleteAccount(p.account.identity.accountId);
 const raw=new Database(path);try{expect(raw.prepare('SELECT count(*) n FROM account_age_declarations').get()).toEqual({n:0});}finally{raw.close();}
 }finally{store.close();rmSync(root,{recursive:true,force:true});}
});
test('schema 1 acceptance is preserved but cannot silently imply age or guardian permission after migration',()=>{
 const root=mkdtempSync(join(tmpdir(),'verory-age-')),path=join(root,'account-service.sqlite'),p=owner();let raw=new Database(path);
 raw.exec('CREATE TABLE account_service_acceptance (account_id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL CHECK(version>0), accepted_at_ms INTEGER NOT NULL CHECK(accepted_at_ms>=0))');
 raw.pragma('application_id=1447121744');raw.pragma('user_version=1');raw.prepare('INSERT INTO account_service_acceptance VALUES(?,?,?)').run(p.account.identity.accountId,1,5000);raw.close();
 let store:SqliteAccountServiceParticipation|undefined;try{store=new SqliteAccountServiceParticipation(path,root,()=>10000);expect(store.status(p)).toMatchObject({accepted:false,ageDeclaration:null});
 raw=new Database(path);expect(raw.prepare('SELECT * FROM account_service_acceptance').get()).toMatchObject({version:1,accepted_at_ms:5000});expect(raw.pragma('user_version',{simple:true})).toBe(3);raw.close();
 store.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});expect(store.status(p).accepted).toBe(true);
 }finally{store?.close();if(raw.open)raw.close();rmSync(root,{recursive:true,force:true});}
});
test('failure recording age rolls back service acceptance in the same transaction',()=>{
 const root=mkdtempSync(join(tmpdir(),'verory-age-')),path=join(root,'account-service.sqlite'),store=new SqliteAccountServiceParticipation(path,root,()=>10000),raw=new Database(path);try{
 raw.exec("CREATE TRIGGER synthetic_failure BEFORE INSERT ON account_age_declarations BEGIN SELECT RAISE(ABORT,'synthetic'); END");
 expect(()=>store.accept(owner(),ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false})).toThrow();expect(raw.prepare('SELECT count(*) n FROM account_service_acceptance').get()).toEqual({n:0});expect(raw.prepare('SELECT count(*) n FROM account_age_declarations').get()).toEqual({n:0});
 }finally{raw.close();store.close();rmSync(root,{recursive:true,force:true});}
});

const legacyAgeSql="CREATE TABLE account_age_declarations (account_id TEXT PRIMARY KEY NOT NULL REFERENCES account_service_acceptance(account_id) ON DELETE CASCADE, band TEXT NOT NULL CHECK(band IN('14_18','19_plus')), guardian_permission INTEGER NOT NULL CHECK(guardian_permission IN(0,1)), policy_version INTEGER NOT NULL CHECK(policy_version>0), recorded_at_ms INTEGER NOT NULL CHECK(recorded_at_ms>=0), CHECK((band='14_18' AND guardian_permission=1) OR (band='19_plus' AND guardian_permission=0)))";
function legacyStore(path:string,accountId:string,band:'14_18'|'19_plus'){
 const db=new Database(path);
 db.exec('CREATE TABLE account_service_acceptance (account_id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL CHECK(version>0), accepted_at_ms INTEGER NOT NULL CHECK(accepted_at_ms>=0))');
 db.exec(legacyAgeSql);db.pragma('application_id=1447121744');db.pragma('user_version=2');
 db.prepare('INSERT INTO account_service_acceptance VALUES(?,?,?)').run(accountId,ACCOUNT_SERVICE_VERSION,5000);
 db.prepare('INSERT INTO account_age_declarations VALUES(?,?,?,?,?)').run(accountId,band,band==='14_18'?1:0,1,6000);db.close();
}
test.each(['14_18','19_plus'] as const)('schema 2 migration preserves %s evidence verbatim; old broad teen band requires new confirmation',band=>{
 const root=mkdtempSync(join(tmpdir(),'opic-age16-')),path=join(root,'account-service.sqlite'),p=owner();legacyStore(path,p.account.identity.accountId,band);
 let store:SqliteAccountServiceParticipation|undefined;
 try{
  store=new SqliteAccountServiceParticipation(path,root,()=>10000);
  const raw=new Database(path);try{expect(raw.pragma('user_version',{simple:true})).toBe(3);expect(raw.prepare('SELECT * FROM account_age_declarations').get()).toMatchObject({band,policy_version:1,recorded_at_ms:6000});expect(raw.prepare('SELECT accepted_at_ms FROM account_service_acceptance').get()).toEqual({accepted_at_ms:5000});}finally{raw.close();}
  if(band==='14_18'){
   expect(store.status(p)).toMatchObject({accepted:false,ageDeclaration:null});expect(()=>store!.assertActive(p)).toThrow(expect.objectContaining({code:'ACCOUNT_SERVICE_CONSENT_REQUIRED'}));
   expect(()=>store!.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'14_18',guardianPermission:true})).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));
   expect(store.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'16_18',guardianPermission:true})).toMatchObject({accepted:true,acceptedAtMs:5000,ageDeclaration:{band:'16_18',policyVersion:2,recordedAtMs:10000}});
  }else expect(store.status(p)).toMatchObject({accepted:true,acceptedAtMs:5000,ageDeclaration:{band:'19_plus',policyVersion:1,recordedAtMs:6000}});
  const final=store.status(p);store.close();store=new SqliteAccountServiceParticipation(path,root,()=>10000);expect(store.status(p)).toEqual(final);
 }finally{store?.close();rmSync(root,{recursive:true,force:true});}
});
test('interrupted schema 2 migration rolls back every row and schema; retry is safe',()=>{
 const root=mkdtempSync(join(tmpdir(),'opic-age16-')),path=join(root,'account-service.sqlite'),p=owner();legacyStore(path,p.account.identity.accountId,'14_18');
 const original=Database.prototype.exec;
 const spy=jest.spyOn(Database.prototype,'exec').mockImplementation(function(this:Database.Database,sql:string){if(sql==='DROP TABLE account_age_declarations_legacy')throw Error('synthetic migration cut');return original.call(this,sql);});
 let store:SqliteAccountServiceParticipation|undefined;
 try{
  expect(()=>new SqliteAccountServiceParticipation(path,root,()=>10000)).toThrow('synthetic migration cut');spy.mockRestore();
  const raw=new Database(path);try{expect(raw.pragma('user_version',{simple:true})).toBe(2);expect(raw.prepare('SELECT * FROM account_age_declarations').get()).toMatchObject({band:'14_18',policy_version:1,recorded_at_ms:6000});expect(raw.prepare('SELECT accepted_at_ms FROM account_service_acceptance').get()).toEqual({accepted_at_ms:5000});expect(raw.prepare("SELECT name FROM sqlite_master WHERE name='account_age_declarations_legacy'").get()).toBeUndefined();}finally{raw.close();}
  store=new SqliteAccountServiceParticipation(path,root,()=>10000);expect(store.status(p).accepted).toBe(false);
 }finally{spy.mockRestore();store?.close();rmSync(root,{recursive:true,force:true});}
});

test('16+ policy rejects obsolete or underage choices and forged new-band receipts under policy 1',()=>{
 for(const band of ['under14','under16','14_18'])expect(eligibleAgeDeclaration({band,guardianPermission:true})).toBe(false);
 const receipt={band:'16_18',guardianPermission:true,assurance:'self_declared',recordedAtMs:5000};
 expect(validAgeReceipt({...receipt,policyVersion:1},10000)).toBe(false);
 expect(validAgeReceipt({...receipt,policyVersion:2},10000)).toBe(true);
 expect(validAgeReceipt({...receipt,policyVersion:99},10000)).toBe(false);
 expect(validAgeReceipt({...receipt,policyVersion:2,recordedAtMs:10001},10000)).toBe(false);
});
