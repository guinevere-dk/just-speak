import Database from 'better-sqlite3';
import {createDecipheriv,createHash,createHmac,randomBytes} from 'crypto';
import {readFileSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {SnapshotLab} from '../helpers/snapshotLab';
import {principal,binding} from '../helpers/billingFixtures';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {APPROVED_MONTHLY_SUBSCRIPTION} from '../../src/commerce/billing/approvedProduct';
import type {SubscriptionView} from '../../src/commerce/billing/contracts';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import {SqliteStatutoryRetention} from '../../src/server/billing/statutoryRetention';

const now=Date.UTC(2026,9,30),ttl=86400000;
const account='va_00000000-0000-0000-0000-000000000041',job='synthetic-key-job';
const purchaseToken='SYNTHETIC_KEY_PURCHASE_TOKEN',recoveryToken='SYNTHETIC_KEY_RECOVERY_TOKEN',subscriptionToken='SYNTHETIC_KEY_SUBSCRIPTION_TOKEN';
const privateAnswer='SYNTHETIC_PRIVATE_KEY_ANSWER',privateReport='SYNTHETIC_PRIVATE_KEY_REPORT',privateLegal='SYNTHETIC_PRIVATE_KEY_LEGAL';
const legalId='d'.repeat(64);
type StoreName='credit-packs'|'subscriptions'|'subscription-sales'|'account-ai'|'ai-reports'|'legal-records';
type KeyFamily='billing'|'result'|'report'|'legal';
type Keys=Record<KeyFamily,Buffer>;
const stores:StoreName[]=['credit-packs','subscriptions','subscription-sales','account-ai','ai-reports','legal-records'];
const family:Record<StoreName,KeyFamily>={'credit-packs':'billing',subscriptions:'billing','subscription-sales':'billing','account-ai':'result','ai-reports':'report','legal-records':'legal'};
const wrongKeyError:Record<StoreName,string>={'credit-packs':'BILLING_STORAGE_UNAVAILABLE',subscriptions:'BILLING_TOKEN_UNAVAILABLE','subscription-sales':'SALES_DATABASE_INVALID','account-ai':'ACCOUNT_RESULT_UNAVAILABLE','ai-reports':'AI_REPORT_KEY_MISMATCH','legal-records':'RETENTION_KEY_MISMATCH'};
const ciphertextError:Record<StoreName,string>={...wrongKeyError,'subscription-sales':'SALES_EVIDENCE_UNAVAILABLE','ai-reports':'AI_REPORT_EVIDENCE_UNAVAILABLE','legal-records':'RETENTION_EVIDENCE_UNAVAILABLE'};
type ReadTrace={constructed:StoreName[];read:StoreName[]};
let lab:SnapshotLab,keys:Keys,reportId:string,expected:Record<StoreName,unknown>;
const p=()=>{const value=principal(account);if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+3600000;return value;};

// Every success/failure restore uses the real constructor AND the public read
// API. Some constructors reject the wrong key; tampered payload tests separately
// prove that a successful constructor alone is insufficient for every store.
function readEvidence(root:string,name:StoreName,key:Buffer,trace?:ReadTrace):unknown {
  let opened:{close():void}|undefined;
  const ready=<T extends {close():void}>(store:T)=>{opened=store;trace?.constructed.push(name);trace?.read.push(name);return store;};
  try{
    switch(name){
      case 'credit-packs': {const s=ready(new SqliteCreditPackLedger(join(root,name+'.sqlite'),root,key,()=>now));return {purchases:s.pendingConsumptions(),recoveries:s.pendingRecoveries()};}
      case 'subscriptions':return ready(new SqliteSubscriptionStore(join(root,name+'.sqlite'),root,key,()=>now)).tokensForAccount(account);
      case 'subscription-sales':return ready(new SubscriptionSales(join(root,name+'.sqlite'),root,key,()=>now)).list(account);
      case 'account-ai':return ready(new SqliteAccountAiResults(join(root,name+'.sqlite'),root,key,ttl,()=>now)).recover(account,job,'answer_generation');
      case 'ai-reports':return ready(new SqliteAiReports(join(root,name+'.sqlite'),root,key,ttl,()=>now)).readForReview(reportId);
      case 'legal-records':return ready(new SqliteStatutoryRetention(join(root,name+'.sqlite'),root,key,()=>now)).readForAccount(account,legalId);
    }
  }finally{opened?.close();}
}

type CipherRow=Record<string,any>;
type CipherCase={label:string;store:StoreName;table:string;column:string;aad:(row:CipherRow)=>unknown[];plaintext:()=>unknown;json?:boolean};
const cipherCases:CipherCase[]=[
  {label:'credit purchase token',store:'credit-packs',table:'credit_purchases',column:'encrypted_token',aad:r=>[r.purchase_ref,r.account_id],plaintext:()=>purchaseToken},
  {label:'credit recovery inbox token',store:'credit-packs',table:'credit_recoveries',column:'encrypted_token',aad:r=>[r.purchase_ref,'recovery-inbox'],plaintext:()=>recoveryToken},
  {label:'subscription token',store:'subscriptions',table:'billing_subscriptions',column:'encrypted_token',aad:r=>[r.account_id,r.purchase_ref],plaintext:()=>subscriptionToken},
  {label:'subscription sale contract',store:'subscription-sales',table:'sale_records',column:'payload',aad:r=>[r.id,r.owner,r.retain_until],plaintext:()=>(expected['subscription-sales'] as unknown[])[0],json:true},
  {label:'AI result',store:'account-ai',table:'ai_stages',column:'payload',aad:r=>[r.account_id,r.job_id,r.operation,r.result_id],plaintext:()=>({schema_version:'1.0',status:'ready',answer:privateAnswer}),json:true},
  {label:'AI report',store:'ai-reports',table:'ai_reports',column:'payload',aad:r=>[r.id,r.owner,r.received,r.expires],plaintext:()=>({requestId:'airq_'+'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:privateReport}),json:true},
  {label:'legal retention record',store:'legal-records',table:'statutory_records',column:'payload',aad:r=>[r.record_id,r.owner_ref,r.category,r.event_at,r.start_at,r.expires_at,r.policy_version],plaintext:()=>({id:legalId,accountId:account,category:'contract',occurredAtMs:now-1000,retentionStartAtMs:now,document:privateLegal}),json:true},
];

function visitCipherRows(root:string,visit:(test:CipherCase,row:CipherRow)=>void){
  for(const test of cipherCases){
    const db=new Database(join(root,test.store+'.sqlite'),{readonly:true,fileMustExist:true});
    try{
      const rows=db.prepare('SELECT * FROM '+test.table).all() as CipherRow[];
      // An empty database must never count as key or ciphertext recovery proof.
      expect(rows).toHaveLength(1);
      const row=rows[0];expect(Buffer.isBuffer(row[test.column])).toBe(true);expect(row[test.column].length).toBeGreaterThan(28);
      visit(test,row);
    }finally{db.close();}
  }
}

// SnapshotLab holds write locks across the complete set. Production constructors
// and TTL-triggering read APIs write, so only this test-only, read-only decrypt
// validation runs under that fence. Actual APIs run on the isolated restore.
function validateReadonly(root:string){
  visitCipherRows(root,(test,row)=>{
    const baseKey=keys[family[test.store]],key=test.store==='subscription-sales'?createHmac('sha256',baseKey).update('maeil-opic-subscription-sales-v1').digest():baseKey;
    try{
      const payload=row[test.column] as Buffer,decipher=createDecipheriv('aes-256-gcm',key,payload.subarray(0,12));
      decipher.setAuthTag(payload.subarray(12,28));decipher.setAAD(Buffer.from(JSON.stringify(test.aad(row))));
      const text=Buffer.concat([decipher.update(payload.subarray(28)),decipher.final()]).toString('utf8');
      expect(test.json?JSON.parse(text):text).toEqual(test.plaintext());
      if(test.store==='account-ai')expect(createHash('sha256').update(text).digest('hex')).toBe(row.sha256);
      if(test.column==='encrypted_token')expect(purchaseReference(text)).toBe(row.purchase_ref);
    }finally{if(key!==baseKey)key.fill(0);}
  });
}

function validateActualReads(root:string,trace?:ReadTrace){
  for(const name of stores)expect(readEvidence(root,name,keys[family[name]],trace)).toEqual(expected[name]);
}

beforeEach(()=>{
  lab=new SnapshotLab();keys={billing:randomBytes(32),result:randomBytes(32),report:randomBytes(32),legal:randomBytes(32)};
  const opened:{close():void}[]=[];
  try{
    const credits=new SqliteCreditPackLedger(join(lab.source,'credit-packs.sqlite'),lab.source,keys.billing,()=>now);opened.push(credits);
    credits.enroll(p());credits.grant(p(),purchaseToken,CREDIT_PACKS[0].productId,'{}');credits.discoverPurchase(recoveryToken);
    const subscriptions=new SqliteSubscriptionStore(join(lab.source,'subscriptions.sqlite'),lab.source,keys.billing,()=>now);opened.push(subscriptions);
    subscriptions.registerAccount(account);
    const view:SubscriptionView={purchaseRef:purchaseReference(subscriptionToken),productId:APPROVED_MONTHLY_SUBSCRIPTION.productId,basePlanId:APPROVED_MONTHLY_SUBSCRIPTION.basePlanId,state:'active',eligible:true,acknowledgementPending:true,verifiedAtMs:now,expiresAtMs:now+ttl,allowancePeriodKey:'b'.repeat(64)};
    expect(subscriptions.publish(subscriptions.begin(account,subscriptionToken),subscriptionToken,binding,view)).toBe(true);
    // Optional/legacy sales store is explicitly populated, never inferred to be
    // enabled in today's production runtime merely because its key is shared.
    const sales=new SubscriptionSales(join(lab.source,'subscription-sales.sqlite'),lab.source,keys.billing,()=>now);opened.push(sales);sales.record(account,view);
    const results=new SqliteAccountAiResults(join(lab.source,'account-ai.sqlite'),lab.source,keys.result,ttl,()=>now);opened.push(results);
    expect(results.claim(account,job,'synthetic-key-session','answer_generation','answer_generation','c'.repeat(64))).toBe(true);
    results.retain(account,job,'answer_generation',{schema_version:'1.0',status:'ready',answer:privateAnswer});
    const reports=new SqliteAiReports(join(lab.source,'ai-reports.sqlite'),lab.source,keys.report,ttl,()=>now);opened.push(reports);
    reportId=reports.receive(account,{requestId:'airq_'+'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:privateReport}).receiptId;
    const legal=new SqliteStatutoryRetention(join(lab.source,'legal-records.sqlite'),lab.source,keys.legal,()=>now);opened.push(legal);
    legal.archive({id:legalId,accountId:account,category:'contract',occurredAtMs:now-1000,retentionStartAtMs:now,document:privateLegal});
  }finally{for(const store of opened.reverse())store.close();}
  expected=Object.fromEntries(stores.map(name=>[name,readEvidence(lab.source,name,keys[family[name]])])) as Record<StoreName,unknown>;
  lab.seal();
});

afterEach(()=>{
  for(const key of Object.values(keys))key.fill(0);
  if(!resolve(lab.root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');
  rmSync(lab.root,{recursive:true,force:true});
});

test('correct separated keys restore all seven nonempty encrypted record types through six actual read APIs',async()=>{
  const snapshot=await lab.snapshot(validateReadonly),trace:ReadTrace={constructed:[],read:[]};
  const restored=await lab.restore(snapshot,root=>{validateReadonly(root);validateActualReads(root,trace);});
  expect(restored).toMatchObject({status:'synthetic-verified',productionApproval:false});
  expect(trace.constructed).toEqual(stores);expect(trace.read).toEqual(stores);
  expect(new Set(Object.values(keys).map(key=>key.toString('hex'))).size).toBe(4);
  const manifest=readFileSync(join(snapshot.directory,'manifest.json'),'utf8');
  for(const key of Object.values(keys)){expect(manifest).not.toContain(key.toString('hex'));expect(manifest).not.toContain(key.toString('base64'));}
  for(const value of [account,purchaseToken,recoveryToken,subscriptionToken,privateAnswer,privateReport,privateLegal])expect(manifest).not.toContain(value);
  validateActualReads(lab.source);
});

test.each(stores)('%s wrong key fails isolated restore validation with nonempty ciphertext',async name=>{
  const snapshot=await lab.snapshot(validateReadonly),trace:ReadTrace={constructed:[],read:[]};
  // Use another legitimate key family to prove separation, including the common
  // billing key consumed by credit-packs, subscriptions and optional sales.
  const wrong=family[name]==='billing'?keys.result:keys.billing;
  const validate=jest.fn((root:string)=>{visitCipherRows(root,()=>{});readEvidence(root,name,wrong,trace);});
  await expect(lab.restore(snapshot,validate)).rejects.toThrow(wrongKeyError[name]);
  expect(validate).toHaveBeenCalledTimes(1);
  if(['credit-packs','subscriptions','account-ai'].includes(name)){
    expect(trace.constructed).toEqual([name]);expect(trace.read).toEqual([name]);
  }
  // Failed key validation did not rewrite the source, snapshot or correct key.
  await expect(lab.restore(snapshot,validateActualReads)).resolves.toHaveProperty('productionApproval',false);
});

test.each(cipherCases)('$label tampering fails normal snapshot validation and the actual restored read after a structural-only fault fixture',async test=>{
  const db=new Database(join(lab.source,test.store+'.sqlite'));
  try{
    const row=db.prepare('SELECT '+test.column+' AS encrypted FROM '+test.table).get() as {encrypted:Buffer};
    const damaged=Buffer.from(row.encrypted);damaged[damaged.length-1]^=1;
    expect(db.prepare('UPDATE '+test.table+' SET '+test.column+'=?').run(damaged).changes).toBe(1);
  }finally{db.close();}
  await expect(lab.snapshot(validateReadonly)).rejects.toThrow();
  // Deliberate negative fixture: capture an integrity-valid, already corrupt
  // source with ONLY structural checks. This is not the normal validated backup
  // path. Its matching manifest/hash cannot bypass restore's actual decrypt API.
  const snapshot=await lab.snapshot(root=>visitCipherRows(root,()=>{}));
  const trace:ReadTrace={constructed:[],read:[]};
  const validate=jest.fn((root:string)=>{readEvidence(root,test.store,keys[family[test.store]],trace);});
  await expect(lab.restore(snapshot,validate)).rejects.toThrow(ciphertextError[test.store]);
  expect(validate).toHaveBeenCalledTimes(1);
  expect(trace.constructed).toEqual([test.store]);expect(trace.read).toEqual([test.store]);
  // Each unrelated store remains readable after the isolated failure.
  for(const name of stores.filter(name=>name!==test.store))expect(readEvidence(lab.source,name,keys[family[name]])).toEqual(expected[name]);
});
