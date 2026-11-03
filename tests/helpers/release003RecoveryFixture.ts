import Database from 'better-sqlite3';
import {createHash,createHmac} from 'crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,renameSync,lstatSync,readdirSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {SqliteAccountAiBudget,assertAiBudgetSchema} from '../../src/server/accounts/accountAiBudget';
import {syntheticBudgetConfig} from './aiBudgetFixtures';
import {SnapshotMoney,validateSnapshotMoney} from './release002SnapshotMoney';
import {captureRecoveryGeneration,recoveryManifestSha256,RecoveryGeneration,RecoveryScope,RecoveryEntry,RecoveryGenerationPorts,RecoveryDryRunPorts,IndependentRecoveryHead,RecoveryWriterGate} from '../../src/server/accounts/recoveryGeneration';
const hash=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
/** Fresh synthetic paths only. Independent-head port is modeled by a separately
 * persisted/HMAC-checked file, NOT an off-device storage or live attestation. */
export class Recovery003Fixture {
 readonly root=mkdtempSync(join(tmpdir(),'release003-recovery-'));
 readonly source=join(this.root,'source');readonly output=join(this.root,'generations');readonly independent=join(this.root,'independent-model');
 readonly money:SnapshotMoney;readonly budget:SqliteAccountAiBudget;readonly scopes:RecoveryScope[];readonly gate=new RecoveryWriterGate();
 now=1800000000000;closed=false;faultAt=-1;copied=0;badKeys=false;
 boundary={purchase:hash('p1'),refund:hash('r1'),deletion:hash('d1')};
 private locks:Database.Database[]=[];private fakeAttestationKey=Buffer.alloc(32,44);
 constructor(){for(const p of [this.source,this.output,this.independent])mkdirSync(p,{mode:0o700});this.money=new SnapshotMoney(this.source);this.money.seed();this.money.refund();this.budget=new SqliteAccountAiBudget(join(this.source,'ai-budget.sqlite'),this.source,syntheticBudgetConfig(this.now),()=>this.now);for(const job of ['budget-one','budget-two'])this.budget.reserve('synthetic-budget-owner',job,'answer_generation','a'.repeat(64),{model:'gpt-5.6-terra',inputBytes:100,maxOutputTokens:1200});this.scopes=readdirSync(this.source).filter(n=>n.endsWith('.sqlite')).sort().map(n=>{const scope=n.slice(0,-7);const e=this.inspect(this.source,scope);return {scope,file:n,schema:e.schema,keyGeneration:e.keyGeneration};});}
 inspect(root:string,scope:string):RecoveryEntry {
  const file=join(root,scope+'.sqlite'),db=new Database(file,{readonly:true,fileMustExist:true});
  try{if(db.pragma('integrity_check',{simple:true})!=='ok'||(db.pragma('foreign_key_check') as unknown[]).length)throw Error('FIXTURE_INTEGRITY');
   const schema=db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all() as {name:string;type:string;sql:string}[];
   const logical=schema.filter(s=>s.type==='table').map(s=>({name:s.name,rows:db.prepare('SELECT * FROM '+quote(s.name)).all().map(r=>JSON.stringify(r)).sort()}));
   return {scope,file:scope+'.sqlite',schema:{applicationId:Number(db.pragma('application_id',{simple:true})),version:Number(db.pragma('user_version',{simple:true})),schemaSha256:hash(JSON.stringify(schema))},keyGeneration:scope==='account-ai'?'fake-results-g1':scope==='subscriptions'||scope==='credit-packs'?'fake-billing-g1':null,bytes:lstatSync(file).size,sha256:hash(readFileSync(file)),logicalSha256:hash(JSON.stringify(logical))};
  }finally{db.close();}
 }
 async validate(root:string) {
  validateSnapshotMoney(root);
  const budget=new Database(join(root,'ai-budget.sqlite'),{readonly:true,fileMustExist:true});
  try{assertAiBudgetSchema(budget);const day=budget.prepare('SELECT reserved_micros FROM ai_budget_days').get() as {reserved_micros:number};const total=budget.prepare('SELECT SUM(reserved_micros) n,COUNT(*) count FROM ai_budget_attempts').get() as {n:number;count:number};if(day?.reserved_micros!==40||total.n!==40||total.count!==2)throw Error('FIXTURE_BUDGET_INVARIANT');}finally{budget.close();}
  // Actual authenticated decryptions, without invoking constructors/purge in the
  // backup's read-only check. Key-generation labels alone cannot pass this gate.
  const {createDecipheriv}=require('crypto');
  const decrypt=(key:Buffer,body:Buffer,aad:string)=>{const d=createDecipheriv('aes-256-gcm',key,body.subarray(0,12));d.setAAD(Buffer.from(aad));d.setAuthTag(body.subarray(12,28));return Buffer.concat([d.update(body.subarray(28)),d.final()]);};
  const credits=new Database(join(root,'credit-packs.sqlite'),{readonly:true,fileMustExist:true});
  const results=new Database(join(root,'account-ai.sqlite'),{readonly:true,fileMustExist:true});
  try{
   const c=credits.prepare('SELECT purchase_ref,account_id,encrypted_token FROM credit_purchases LIMIT 1').get() as {purchase_ref:string;account_id:string;encrypted_token:Buffer};
   if(!c)throw Error('FIXTURE_KEY_CHALLENGE_MISSING');decrypt(Buffer.alloc(32,this.badKeys?99:111),c.encrypted_token,JSON.stringify([c.purchase_ref,c.account_id]));
   const a=results.prepare("SELECT account_id,job_id,operation,result_id,payload FROM ai_stages WHERE state='retained' LIMIT 1").get() as {account_id:string;job_id:string;operation:string;result_id:string;payload:Buffer};
   if(!a)throw Error('FIXTURE_KEY_CHALLENGE_MISSING');decrypt(Buffer.alloc(32,this.badKeys?99:112),a.payload,JSON.stringify([a.account_id,a.job_id,a.operation,a.result_id]));
  }catch{throw Error('FIXTURE_KEY_CHALLENGE_FAILED');}finally{credits.close();results.close();}
 }
 ports:RecoveryGenerationPorts={
  acquireFence:async()=>{this.gate.hold();this.gate.assertLocallyDrained();
   try{for(const s of this.scopes){const d=new Database(join(this.source,s.file));this.locks.push(d);d.pragma('busy_timeout=0');d.exec('BEGIN IMMEDIATE');}}
   catch(e){this.unlock();throw e;}
   return {id:'synthetic-fence',assertDrained:async()=>this.gate.assertLocallyDrained(),release:async()=>this.unlock()};},
  currentWatermarks:async()=>({...this.boundary}),
  inspect:async s=>this.inspect(this.source,s.scope),
  backup:async(s,g)=>{const dir=join(this.output,g);if(this.copied===0)mkdirSync(dir,{mode:0o700});const db=new Database(join(this.source,s.file),{readonly:true,fileMustExist:true});try{await db.backup(join(dir,s.file));}finally{db.close();}
   const copy=new Database(join(dir,s.file));copy.pragma('journal_mode=DELETE');copy.close();if(this.copied++===this.faultAt)throw Error('FIXTURE_CAPTURE_INTERRUPTED');return this.inspect(dir,s.scope);},
  validateKeysAndInvariants:async g=>this.validate(g===null?this.source:join(this.output,g)),
  publishComplete:async m=>{const dir=join(this.output,m.generation);writeFileSync(join(dir,'manifest.partial'),JSON.stringify(m),{flag:'wx'});renameSync(join(dir,'manifest.partial'),join(dir,'manifest.json'));}
 };
 private unlock(){for(const d of this.locks.reverse()){if(d.inTransaction)d.exec('ROLLBACK');d.close();}this.locks=[];}
 async capture(){return captureRecoveryGeneration({generation:'synthetic-g1',sourceSha:'99264144dc11151c1d41b6f6f5123fc3cea3e2a6',approvalId:'synthetic-owner-approval',scopes:this.scopes,now:()=>this.now},this.ports);}
 attest(m:RecoveryGeneration,change:Partial<IndependentRecoveryHead>={}) {
  const h:IndependentRecoveryHead={generation:m.generation,manifestSha256:recoveryManifestSha256(m),sourceSha:m.sourceSha,watermarks:{...m.watermarks},keyGenerations:Object.fromEntries(m.entries.map(e=>[e.scope,e.keyGeneration])),verifiedAtMs:this.now,expiresAtMs:this.now+60000,objectVersion:'synthetic-object-v1',receivedSha256:recoveryManifestSha256(m),...change};
  const body=JSON.stringify(h);writeFileSync(join(this.independent,'head.json'),JSON.stringify({body,mac:createHmac('sha256',this.fakeAttestationKey).update(body).digest('hex')}));
 }
 readHead(){const {body,mac}=JSON.parse(readFileSync(join(this.independent,'head.json'),'utf8'));if(createHmac('sha256',this.fakeAttestationKey).update(body).digest('hex')!==mac)throw Error('FIXTURE_ATTESTATION_TAMPERED');return JSON.parse(body) as IndependentRecoveryHead;}
 dry(m:RecoveryGeneration):RecoveryDryRunPorts{return {independentHead:async()=>this.readHead(),inspectSnapshot:async e=>this.inspect(join(this.output,m.generation),e.scope),validateKeysAndInvariants:async()=>this.validate(join(this.output,m.generation)),assertRuntimeFenced:async()=>this.gate.assertLocallyDrained()};}
 closeSource(){if(!this.closed){this.budget.close();this.money.close();this.closed=true;}}
 dispose(){this.unlock();this.closeSource();this.fakeAttestationKey.fill(0);if(!resolve(this.root).startsWith(resolve(tmpdir())+sep)||!this.root.split(/[\\/]/).at(-1)?.startsWith('release003-recovery-'))throw Error('UNSAFE_FIXTURE_CLEANUP');rmSync(this.root,{recursive:true,force:true});}
}
