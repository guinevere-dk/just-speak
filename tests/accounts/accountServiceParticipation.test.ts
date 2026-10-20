import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {principal as billingPrincipal} from '../helpers/billingFixtures';
const principal=(id?:string)=>{const p=billingPrincipal(id);if(p.account.kind!=='signed_in')throw Error('fixture');return {...p,account:{...p.account,identity:{...p.account.identity,provider:'firebase' as const}}};};
let root:string,path:string,now:number,store:SqliteAccountServiceParticipation;
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-service-'));path=join(root,'account-service.sqlite');now=10000;store=new SqliteAccountServiceParticipation(path,root,()=>now);});
afterEach(()=>{store.close();rmSync(root,{recursive:true,force:true});});
test('acceptance survives reopen, is isolated by stable server account ID and expires with its session',()=>{
  const a=principal(),b=principal('second-account');expect(store.status(a).accepted).toBe(false);store.accept(a,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});expect(store.status(b).accepted).toBe(false);
  const first=store.status(a);now+=1000;store.accept(a,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});expect(store.status(a)).toEqual(first);store.close();store=new SqliteAccountServiceParticipation(path,root,()=>now);expect(store.status(a)).toEqual(first);
  expect(()=>store.status({...a,account:{...a.account,session:{...a.account.session,revoked:true}}} as any)).toThrow(expect.objectContaining({code:'AUTH_INVALID'}));
});
test('new notice version requires explicit new acceptance and refuses forged/declined consent',()=>{
  const a=principal();store.accept(a,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});store.close();store=new SqliteAccountServiceParticipation(path,root,()=>now,ACCOUNT_SERVICE_VERSION+1);
  expect(store.status(a)).toMatchObject({version:ACCOUNT_SERVICE_VERSION+1,accepted:false,acceptedAtMs:null,researchRequired:false});expect(()=>store.assertActive(a)).toThrow(expect.objectContaining({code:'ACCOUNT_SERVICE_CONSENT_REQUIRED'}));
  expect(()=>store.accept(a,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false})).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));expect(()=>store.accept(a,ACCOUNT_SERVICE_VERSION+1,false,{band:'19_plus',guardianPermission:false})).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));expect(()=>store.accept(a,ACCOUNT_SERVICE_VERSION+1,'true',{band:'19_plus',guardianPermission:false})).toThrow(expect.objectContaining({code:'INVALID_REQUEST'}));store.accept(a,ACCOUNT_SERVICE_VERSION+1,true,{band:'19_plus',guardianPermission:false});expect(store.status(a).accepted).toBe(true);
});
test('explicit path/schema guard preserves a foreign file',()=>{
  store.close();rmSync(path);writeFileSync(path,'synthetic foreign file');const before=readFileSync(path);
  expect(()=>new SqliteAccountServiceParticipation(path,root,()=>now)).toThrow();expect(readFileSync(path)).toEqual(before);
  expect(()=>new SqliteAccountServiceParticipation(join(root,'learning.sqlite'),root,()=>now)).toThrow('INVALID_ACCOUNT_SERVICE_PATH');
});
