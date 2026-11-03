import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {principal} from '../helpers/billingFixtures';
import {execFileSync} from 'child_process';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import Database from 'better-sqlite3';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {checkpointPrivateStore} from '../../src/server/accounts/privateStoreCleanup';

const live='6065f6f70f7ed2fc2fa522e65d90dfdcb5315044';
const key=Buffer.alloc(32,73),fingerprint='7'.repeat(64),ttl=3600000;
const answer={schema_version:'1.0',status:'ready',answer:'Synthetic rollback compatibility answer.'};
function liveConstructor():typeof SqliteAccountAiResults {
  // Exactly the pinned live source, loaded in memory; no checkout, install or network.
  const source=execFileSync('git',['-C',resolve(__dirname,'../..'),'show',live+':src/server/accounts/accountAiResults.ts'],{encoding:'utf8'});
  const javascript=transpileModule(source,{compilerOptions:{module:ModuleKind.CommonJS,target:ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  const dependencies=(name:string)=>{
    if(name==='./privateStoreCleanup')return {checkpointPrivateStore};
    if(!['better-sqlite3','crypto','fs','path'].includes(name))throw Error('UNEXPECTED_LIVE_IMPORT');
    return require(name);
  };
  new Function('require','module','exports',javascript)(dependencies,module,module.exports);
  return (module.exports as {SqliteAccountAiResults:typeof SqliteAccountAiResults}).SqliteAccountAiResults;
}

test('exact live v2 upgrades with retained evidence; old binary rejects v3 unchanged and opens a quiescent v2 snapshot',()=>{
  const root=mkdtempSync(join(tmpdir(),'just-speak-ai-rollback-')),snapshot=join(root,'snapshot');mkdirSync(snapshot);
  const file=join(root,'account-ai.sqlite'),Legacy=liveConstructor();let now=1800000000000;
  let current:SqliteAccountAiResults|undefined;
  try{
    const old=new Legacy(file,root,key,ttl,()=>now);
    old.claim('synthetic-owner','synthetic-job','synthetic-session','answer_generation','answer_generation',fingerprint);
    const receipt=old.retain('synthetic-owner','synthetic-job','answer_generation',answer);old.close();
    // This is a synthetic, closed-writer snapshot; no operational database is read.
    copyFileSync(file,join(snapshot,'account-ai.sqlite'));
    now+=ttl+1;current=new SqliteAccountAiResults(file,root,key,ttl,()=>now);
    expect(current.settleDecision('synthetic-owner','synthetic-job')).toMatchObject({decision:'commit',...receipt});
    expect(()=>current!.recover('synthetic-owner','synthetic-job','answer_generation')).toThrow('ACCOUNT_RESULT_EXPIRED');
    current.close();current=undefined;
    const inspect=()=>{const db=new Database(file,{readonly:true});try{return {version:db.pragma('user_version',{simple:true}),objects:db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all(),settlements:db.prepare('SELECT * FROM ai_settlements').all(),stages:db.prepare('SELECT * FROM ai_stages').all()};}finally{db.close();}};
    const before=inspect();expect(before.version).toBe(3);
    expect(()=>new Legacy(file,root,key,ttl,()=>now)).toThrow('NOT_ACCOUNT_RESULT_DATABASE');expect(inspect()).toEqual(before);
    current=new SqliteAccountAiResults(file,root,key,ttl,()=>now);
    expect(current.settleDecision('synthetic-owner','synthetic-job')).toMatchObject({decision:'commit',...receipt});
    const restored=new Legacy(join(snapshot,'account-ai.sqlite'),snapshot,key,ttl,()=>1800000000000);
    try{expect(restored.recover('synthetic-owner','synthetic-job','answer_generation')).toMatchObject({output:answer,...receipt});}
    finally{restored.close();}
  }finally{
    current?.close();
    if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-ai-rollback-'))throw Error('UNSAFE_TEST_CLEANUP');
    rmSync(root,{recursive:true,force:true});
  }
});


function liveCreditConstructor():typeof SqliteCreditPackLedger {
  const source=execFileSync('git',['-C',resolve(__dirname,'../..'),'show',live+':src/server/billing/creditPackLedger.ts'],{encoding:'utf8'});
  const javascript=transpileModule(source,{compilerOptions:{module:ModuleKind.CommonJS,target:ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  const dependencies=(name:string)=>{
    if(name==='../accounts/privateStoreCleanup')return {checkpointPrivateStore};
    if(name==='../../commerce/billing/allowancePolicy')return require('../../src/commerce/billing/allowancePolicy');
    if(name==='../../commerce/billing/creditPacks')return require('../../src/commerce/billing/creditPacks');
    if(name==='./playPublisher')return require('../../src/server/billing/playPublisher');
    if(!['better-sqlite3','crypto','fs','path'].includes(name))throw Error('UNEXPECTED_LIVE_IMPORT');
    return require(name);
  };
  new Function('require','module','exports',javascript)(dependencies,module,module.exports);
  return (module.exports as {SqliteCreditPackLedger:typeof SqliteCreditPackLedger}).SqliteCreditPackLedger;
}

test('exact live credit v1 preserves balances on v2 upgrade and old binary rejects the recovery journal without mutation',()=>{
  const root=mkdtempSync(join(tmpdir(),'just-speak-credit-rollback-')),file=join(root,'credit-packs.sqlite');
  const Legacy=liveCreditConstructor(),now=1800000000000,p=principal('synthetic-credit-rollback');
  if(p.account.kind==='signed_in')p.account.session.expiresAtMs=now+60000;
  let current:SqliteCreditPackLedger|undefined;
  try{
    const old=new Legacy(file,root,key,()=>now);old.enroll(p);old.grant(p,'synthetic-v1-upgrade-purchase',CREDIT_PACKS[0].productId,'{}');
    old.reserve(p,'synthetic-committed',fingerprint);old.complete(p,'synthetic-committed','res_'+'7'.repeat(32),fingerprint);
    old.reserve(p,'synthetic-reserved',fingerprint);const balance=old.status(p),consumptions=old.pendingConsumptions();old.close();
    current=new SqliteCreditPackLedger(file,root,key,()=>now);
    expect(current.status(p)).toEqual(balance);expect(current.pendingConsumptions()).toEqual(consumptions);
    expect(current.jobForSettlement('synthetic-credit-rollback','synthetic-committed')?.state).toBe('committed');
    expect(current.jobForSettlement('synthetic-credit-rollback','synthetic-reserved')?.state).toBe('reserved');
    current.discoverPurchase('synthetic-new-recovery-inbox');const pending=current.pendingRecoveries();expect(pending).toHaveLength(1);
    current.close();current=undefined;
    const inspect=()=>{const db=new Database(file,{readonly:true});try{return {version:db.pragma('user_version',{simple:true}),objects:db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all(),jobs:db.prepare('SELECT * FROM credit_jobs ORDER BY account_id,job_id').all(),purchases:db.prepare('SELECT * FROM credit_purchases ORDER BY purchase_ref').all(),recoveries:db.prepare('SELECT * FROM credit_recoveries ORDER BY purchase_ref').all()};}finally{db.close();}};
    const before=inspect();expect(before.version).toBe(2);
    expect(()=>new Legacy(file,root,key,()=>now)).toThrow('NOT_CREDIT_PACK_DATABASE');expect(inspect()).toEqual(before);
    current=new SqliteCreditPackLedger(file,root,key,()=>now);
    expect(current.pendingRecoveries()).toEqual(pending);expect(current.status(p)).toEqual(balance);
    expect(current.pendingConsumptions()).toEqual(consumptions);
  }finally{
    current?.close();
    if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-credit-rollback-'))throw Error('UNSAFE_TEST_CLEANUP');
    rmSync(root,{recursive:true,force:true});
  }
});

test.each([false,true])('credit v1 migration DDL interruption is atomic; empty=%s and retry retains refunds/consumption',empty=>{
 const root=mkdtempSync(join(tmpdir(),'just-speak-credit-rollback-')),file=join(root,'credit-packs.sqlite'),Legacy=liveCreditConstructor(),now=1800000000000,p=principal('migration-owner');
 if(p.account.kind==='signed_in')p.account.session.expiresAtMs=now+60000;
 let store:SqliteCreditPackLedger|undefined;
 try {
  const old=new Legacy(file,root,key,()=>now);
  if(!empty){old.enroll(p);old.grant(p,'synthetic-migration-refund',CREDIT_PACKS[0].productId,'{}');for(let i=0;i<5;i++){old.reserve(p,'spent-'+i,fingerprint);old.complete(p,'spent-'+i,'res_'+String(i).repeat(32),fingerprint);}old.revokePurchase(require('../../src/server/billing/playPublisher').purchaseReference('synthetic-migration-refund'));}
  const before=empty?undefined:old.status(p);old.close();
  const exec=Database.prototype.exec;
  const spy=jest.spyOn(Database.prototype,'exec').mockImplementation(function(this:Database.Database,sql:string){const result=exec.call(this,sql);if(sql.includes('CREATE TABLE credit_recoveries'))throw Error('SYNTHETIC_MIGRATION_CRASH');return result;});
  try{expect(()=>new SqliteCreditPackLedger(file,root,key,()=>now)).toThrow('SYNTHETIC_MIGRATION_CRASH');}finally{spy.mockRestore();}
  const db=new Database(file,{readonly:true});try{expect(db.pragma('user_version',{simple:true})).toBe(1);expect(db.prepare("SELECT name FROM sqlite_master WHERE name='credit_recoveries'").get()).toBeUndefined();}finally{db.close();}
  store=new SqliteCreditPackLedger(file,root,key,()=>now);if(!empty){expect(store.status(p)).toEqual(before);expect(before!.refundDebt).toBeGreaterThan(0);expect(()=>store!.grant(p,'synthetic-migration-refund',CREDIT_PACKS[0].productId,'{}')).toThrow('PURCHASE_REVOKED');}
 }finally{store?.close();if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-credit-rollback-'))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});}
});

test.each([false,true])('AI v2 migration DDL interruption is atomic; empty=%s and forward retry retains final receipt',empty=>{
 const root=mkdtempSync(join(tmpdir(),'just-speak-ai-rollback-')),file=join(root,'account-ai.sqlite'),Legacy=liveConstructor(),now=1800000000000;
 let store:SqliteAccountAiResults|undefined;
 try {
  const old=new Legacy(file,root,key,ttl,()=>now);let receipt:{resultId:string;sha256:string}|undefined;
  if(!empty){old.claim('migration-owner','migration-job','session','answer_generation','answer_generation',fingerprint);receipt=old.retain('migration-owner','migration-job','answer_generation',answer);}old.close();
  const exec=Database.prototype.exec;
  const spy=jest.spyOn(Database.prototype,'exec').mockImplementation(function(this:Database.Database,sql:string){const result=exec.call(this,sql);if(sql.includes('CREATE TABLE ai_settlements'))throw Error('SYNTHETIC_MIGRATION_CRASH');return result;});
  try{expect(()=>new SqliteAccountAiResults(file,root,key,ttl,()=>now)).toThrow('SYNTHETIC_MIGRATION_CRASH');}finally{spy.mockRestore();}
  const db=new Database(file,{readonly:true});try{expect(db.pragma('user_version',{simple:true})).toBe(2);expect(db.prepare("SELECT name FROM sqlite_master WHERE name='ai_settlements'").get()).toBeUndefined();}finally{db.close();}
  store=new SqliteAccountAiResults(file,root,key,ttl,()=>now);if(!empty){expect(store.settleDecision('migration-owner','migration-job')).toMatchObject({decision:'commit',...receipt});expect(store.settleDecision('migration-owner','migration-job')).toMatchObject({decision:'commit',...receipt});}
 }finally{store?.close();if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-ai-rollback-'))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});}
});
