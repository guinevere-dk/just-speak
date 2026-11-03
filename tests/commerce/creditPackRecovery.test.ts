import {mkdtempSync,rmSync,readFileSync,existsSync,chmodSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {createServer,Server} from 'http';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {CreditPackService,CreditPackLifecycleProcessor,CreditPackDependencies} from '../../src/server/billing/creditPackService';
import {createBillingNotificationHandler} from '../../src/server/billing/billingLifecycle';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal,binding,deferred} from '../helpers/billingFixtures';
import {listenLocalHttp} from '../helpers/localHttp';
import type {AccountRequestAuthority} from '../../src/server/accounts/accountSessionService';

const key=Buffer.alloc(32,73),token='synthetic-recovery-token',accountId='fixture-account',otherId='fixture-other';
const subscription='projects/verory/subscriptions/fixture-rtdn';
let root:string,now:number,ledger:SqliteCreditPackLedger,publisher:any,deps:CreditPackDependencies,worker:CreditPackLifecycleProcessor;
let opened:SqliteCreditPackLedger[],httpServer:Server|undefined;
const p=(id=accountId)=>{const value=principal(id);if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+3600000;return value;};
const response=(state='PURCHASED',consumed=false):any=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:binding,
  purchaseStateContext:{purchaseState:state},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic-recovery',purchaseCompletionTime:new Date(now).toISOString(),
  productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:consumed?'CONSUMPTION_STATE_CONSUMED':'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]});
const open=()=>{const value=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now);opened.push(value);return value;};
const reopen=()=>{ledger.close();opened=opened.filter(s=>s!==ledger);ledger=open();deps={...deps,ledger};worker=new CreditPackLifecycleProcessor(deps);};
const process=(value=token)=>worker.process({kind:'product',token:value});
const auth=()=>({principal:p(),assertCurrent:jest.fn(),revalidate:jest.fn(async()=>true),dispose:jest.fn()}) as unknown as AccountRequestAuthority;
const recovery=()=>ledger.recoveryDiagnostics().find(row=>row.purchaseRef===purchaseReference(token));
const spend=(i:number)=>{const job='recovery-job-'+i,hash='e'.repeat(64);ledger.reserve(p(),job,hash);ledger.complete(p(),job,'res_'+i.toString(16).padStart(32,'0'),hash);};
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'verory-recovery-'));now=Date.UTC(2026,9,30,0);opened=[];httpServer=undefined;ledger=open();ledger.enroll(p());ledger.enroll(p(otherId));
  publisher={getProductPurchase:jest.fn(async()=>response()),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};
  deps={ledger,publisher,salesEnabled:true,allowTestPurchases:false,now:()=>now,
    accountForBillingBinding:value=>value===binding?accountId:null,bindingForAccount:id=>id===accountId?binding:'different_account_binding'};
  worker=new CreditPackLifecycleProcessor(deps);
});
afterEach(async()=>{
  if(httpServer){httpServer.closeAllConnections();await new Promise<void>(resolve=>httpServer!.close(()=>resolve()));}
  opened.reverse().forEach(s=>s.close());rmSync(root,{recursive:true,force:true});
});

test('authenticated product RTDN grants once before consume, preserves contract, and rejects forged push',async()=>{
  const authenticate={verify:jest.fn(async(header:string|undefined)=>{if(header!=='Bearer synthetic-push')throw Error('RTDN_AUTH_REQUIRED');})};
  const handler=createBillingNotificationHandler({subscription,authenticate,processor:worker,now:()=>now});
  httpServer=createServer((req,res)=>void handler(req,res));const base=await listenLocalHttp(httpServer);
  const message={subscription,message:{messageId:'recovery-1',data:Buffer.from(JSON.stringify({version:'1.0',packageName:'com.justspeak.app',eventTimeMillis:String(now),oneTimeProductNotification:{version:'1.0',notificationType:1,purchaseToken:token}})).toString('base64')}};
  const send=(authorization:string)=>fetch(base,{method:'POST',headers:{authorization,'Content-Type':'application/json'},body:JSON.stringify(message)});
  expect((await send('Bearer forged')).status).toBe(401);expect(publisher.getProductPurchase).not.toHaveBeenCalled();expect(ledger.recoveryDiagnostics()).toEqual([]);
  publisher.getProductPurchase.mockRejectedValueOnce(Error('synthetic-outage'));expect((await send('Bearer synthetic-push')).status).toBe(503);expect(ledger.status(p()).purchasedRemaining).toBe(0);
  publisher.consumeProduct.mockImplementation(async()=>{expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.receipts(p())).toHaveLength(1);});
  expect((await send('Bearer synthetic-push')).status).toBe(204);expect((await send('Bearer synthetic-push')).status).toBe(204);
  expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.status(p(otherId)).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  const receipt=ledger.receipts(p())[0] as any;expect(JSON.parse(receipt.contract)).toMatchObject({productId:CREDIT_PACKS[0].productId,credits:5,orderId:'GPA.synthetic-recovery'});
  expect(recovery()?.state).toBe('purchased');
});

test('PENDING is persisted without grant and completes after closed/reopened DB with no new client request',async()=>{
  publisher.getProductPurchase.mockResolvedValueOnce(response('PENDING'));await process();expect(recovery()?.state).toBe('pending');
  expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();reopen();
  await worker.retryAcknowledgements();expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(recovery()?.state).toBe('purchased');
});

test('publisher outage persists encrypted discovery and restart retries without duplicate credits',async()=>{
  publisher.getProductPurchase.mockRejectedValueOnce(Error('synthetic-offline'));await expect(process()).rejects.toThrow('RTDN_RETRY');
  expect(recovery()?.state).toBe('retry');expect(ledger.status(p()).purchasedRemaining).toBe(0);
  const bytes=Buffer.concat(['','-wal'].filter(s=>existsSync(join(root,'credit-packs.sqlite'+s))).map(s=>readFileSync(join(root,'credit-packs.sqlite'+s))));
  expect(bytes.includes(Buffer.from(token))).toBe(false);expect(JSON.stringify(ledger.recoveryDiagnostics())).not.toContain(token);
  reopen();await worker.retryAcknowledgements();await process();expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.receipts(p())).toHaveLength(1);
});

test('permanent Publisher outage stays visible across restarts without inventing a purchase or consuming',async()=>{
  publisher.getProductPurchase.mockRejectedValue(Error('synthetic-permanent-outage:'+token));
  for(let attempt=0;attempt<5;attempt++){
    await expect(process()).rejects.toThrow('RTDN_RETRY');
    reopen();await expect(worker.retryAcknowledgements()).rejects.toThrow('RTDN_RETRY');
  }
  expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(ledger.receipts(p())).toHaveLength(0);
  expect(ledger.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(token),state:'retry',reason:'RECOVERY_RETRY'}]);
  expect(publisher.consumeProduct).not.toHaveBeenCalled();
});

test('permanent consume outage preserves one grant and one receipt through duplicate RTDN, relogin and restart',async()=>{
  publisher.consumeProduct.mockRejectedValue(Error('synthetic-permanent-consume-outage'));
  for(let attempt=0;attempt<5;attempt++){
    await expect(process()).rejects.toThrow('RTDN_RETRY');reopen();
    const request=auth();request.principal.account.session.sessionId='relogin-session-'+attempt;
    expect(await new CreditPackService(deps).verify(request,token)).toMatchObject({consumptionPending:true});
  }
  expect(ledger.status(p())).toMatchObject({purchasedRemaining:5,refundDebt:0});
  expect(ledger.receipts(p())).toHaveLength(1);expect(ledger.pendingConsumptions()).toHaveLength(1);
  expect(recovery()).toMatchObject({state:'retry',reason:'RECOVERY_RETRY'});
});

test.each(CREDIT_PACKS)('approved $productId preserves its exact credit count and catalog price',async pack=>{
  const raw=response();raw.productLineItem[0].productId=pack.productId;publisher.getProductPurchase.mockResolvedValue(raw);
  await process();await process();expect(ledger.status(p()).purchasedRemaining).toBe(pack.credits);
  expect(ledger.receipts(p())).toHaveLength(1);
  expect(JSON.parse((ledger.receipts(p())[0] as any).contract)).toMatchObject({productId:pack.productId,credits:pack.credits,catalogPriceKrw:pack.priceKrw});
  expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test.each(['unknown','disabled','forged','missing-resolver','reverse-mismatch','unenrolled'])('%s ownership fails closed and remains trackable',async mode=>{
  if(mode==='unknown'||mode==='disabled')deps.accountForBillingBinding=()=>null;
  if(mode==='forged'){const raw=response();raw.obfuscatedExternalAccountId='forged_binding_0123456789';publisher.getProductPurchase.mockResolvedValue(raw);}
  if(mode==='missing-resolver'){deps.accountForBillingBinding=undefined;deps.bindingForAccount=undefined;}
  if(mode==='reverse-mismatch')deps.bindingForAccount=()=> 'different_account_binding';
  if(mode==='unenrolled'){deps.accountForBillingBinding=()=> 'not-enrolled';deps.bindingForAccount=()=>binding;}
  worker=new CreditPackLifecycleProcessor(deps);await expect(process()).rejects.toThrow('RTDN_RETRY');
  expect(recovery()?.state).toBe('blocked');expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(ledger.status(p(otherId)).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
});

test.each(['product','quantity','offer','rental','preorder','option','test','kind','state','ack','consumption','completion'])('invalid Publisher %s is never granted or consumed',async field=>{
  const raw=response(),details=raw.productLineItem[0].productOfferDetails;
  if(field==='product')raw.productLineItem[0].productId='unapproved';if(field==='quantity')details.quantity=2;if(field==='offer')details.offerId='discount';
  if(field==='rental')details.rentOfferDetails={};if(field==='preorder')details.preorderOfferDetails={};if(field==='option')details.purchaseOptionId='rent';
  if(field==='test')raw.testPurchaseContext={fopType:'TEST'};if(field==='kind')raw.kind='wrong';if(field==='state')raw.purchaseStateContext.purchaseState='UNKNOWN';
  if(field==='ack')raw.acknowledgementState='UNKNOWN';if(field==='consumption')details.consumptionState='UNKNOWN';if(field==='completion')raw.purchaseCompletionTime='invalid';
  publisher.getProductPurchase.mockResolvedValue(raw);await expect(process()).rejects.toThrow('RTDN_RETRY');
  expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();expect(recovery()).toBeDefined();
});

test('consumed purchase without an existing grant is held for review rather than reconstructed',async()=>{
  publisher.getProductPurchase.mockResolvedValue(response('PURCHASED',true));await expect(process()).rejects.toThrow('RTDN_RETRY');
  expect(recovery()?.state).toBe('blocked');expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
});

test('consume failure retains one durable grant and is not acknowledged as successful RTDN',async()=>{
  publisher.consumeProduct.mockRejectedValueOnce(Error('synthetic-consume-offline'));await expect(process()).rejects.toThrow('RTDN_RETRY');
  expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.pendingConsumptions()).toHaveLength(1);
  reopen();await worker.retryAcknowledgements();expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.pendingConsumptions()).toHaveLength(0);
});

test('consume succeeds but local confirmation crashes: restart reconciles Google consumed without consuming twice',async()=>{
  publisher.consumeProduct.mockImplementation(async()=>{publisher.getProductPurchase.mockResolvedValue(response('PURCHASED',true));throw Error('synthetic-crash-after-google-consume');});
  await expect(process()).rejects.toThrow('RTDN_RETRY');expect(ledger.pendingConsumptions()).toHaveLength(1);reopen();
  await worker.retryAcknowledgements();expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.pendingConsumptions()).toHaveLength(0);
});

test('local consumed write fails after successful Google response; restart confirms without a second consume',async()=>{
  publisher.consumeProduct.mockImplementation(async()=>{publisher.getProductPurchase.mockResolvedValue(response('PURCHASED',true));});
  const localWrite=jest.spyOn(ledger,'consumed').mockImplementationOnce(()=>{throw Error('synthetic-local-confirmation-crash');});
  await expect(process()).rejects.toThrow('RTDN_RETRY');localWrite.mockRestore();expect(ledger.pendingConsumptions()).toHaveLength(1);
  reopen();await worker.retryAcknowledgements();expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);expect(ledger.pendingConsumptions()).toHaveLength(0);expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(recovery()?.state).toBe('purchased');
});

test('concurrent RTDN and authenticated verify across SQLite connections grant exactly once',async()=>{
  const second=open(),wait=deferred<unknown>();publisher.getProductPurchase.mockImplementation(()=>wait.promise);
  const client=new CreditPackService({...deps,ledger:second});const rtdn=process(),verify=client.verify(auth(),token);wait.resolve(response());
  await Promise.all([rtdn,verify]);expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.receipts(p())).toHaveLength(1);
});

test('old purchase owner cannot be moved to another valid account by a later response',async()=>{
  await process();deps.accountForBillingBinding=()=>otherId;deps.bindingForAccount=()=>binding;worker=new CreditPackLifecycleProcessor(deps);
  await expect(process()).rejects.toThrow('RTDN_RETRY');expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.status(p(otherId)).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test('authenticated client duplicate cannot change the product of an existing token',async()=>{
  ledger.grant(p(),token,CREDIT_PACKS[0].productId,'{}');const raw=response();raw.productLineItem[0].productId=CREDIT_PACKS[1].productId;
  publisher.getProductPurchase.mockResolvedValue(raw);await expect(new CreditPackService(deps).verify(auth(),token)).rejects.toThrow('PURCHASE_PRODUCT_MISMATCH');
  expect(ledger.status(p()).purchasedRemaining).toBe(5);expect(ledger.receipts(p())).toHaveLength(1);expect(publisher.consumeProduct).not.toHaveBeenCalled();
});

test('first 100 unresolved legacy consumptions cannot starve the 101st recoverable purchase',async()=>{
  const tokens=Array.from({length:101},(_,i)=>'synthetic-legacy-recovery-'+i);
  for(const value of tokens){ledger.grant(p(),value,CREDIT_PACKS[0].productId,'{}');now++;}
  publisher.getProductPurchase.mockImplementation(async(value:string)=>{const raw=response();if(value!==tokens[100])raw.obfuscatedExternalAccountId='missing_binding_0123456789';return raw;});
  await expect(worker.retryAcknowledgements()).rejects.toThrow('RTDN_RETRY');expect(publisher.consumeProduct).not.toHaveBeenCalled();
  await expect(worker.retryAcknowledgements()).rejects.toThrow('RTDN_RETRY');expect(publisher.consumeProduct).toHaveBeenCalledWith(CREDIT_PACKS[0].productId,tokens[100]);
  expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);expect(ledger.recoveryDiagnostics()).toHaveLength(101);expect(ledger.status(p()).purchasedRemaining).toBe(505);
});

test('periodic voided sweep updates already-delivered recovery diagnostics to canceled',async()=>{
  await process();expect(recovery()?.state).toBe('purchased');
  publisher.listVoidedPurchases.mockResolvedValue({voidedPurchases:[{purchaseToken:token,orderId:'GPA.synthetic-recovery',voidedTimeMillis:String(now)}]});
  await worker.retryAcknowledgements();expect(recovery()?.state).toBe('canceled');expect(ledger.status(p()).purchasedRemaining).toBe(0);
});

test('CANCELLED after spending retains used receipt/debt; old PURCHASED RTDN cannot revive it',async()=>{
  await process();for(let i=1;i<=4;i++)spend(i);publisher.getProductPurchase.mockResolvedValueOnce(response('CANCELLED'));await process();
  expect(ledger.status(p())).toMatchObject({purchasedRemaining:0,refundDebt:1});expect(ledger.jobInfo(p(),'recovery-job-4')?.state).toBe('committed');
  reopen();await process();expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(ledger.status(p(otherId)).purchasedRemaining).toBe(0);expect(recovery()?.state).toBe('canceled');expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test('voided tombstone before discovery fences a late PURCHASED notification across restart',async()=>{
  publisher.listVoidedPurchases.mockResolvedValue({voidedPurchases:[{purchaseToken:token,orderId:'GPA.synthetic-recovery',voidedTimeMillis:String(now)}]});
  await worker.process({kind:'voided',token,orderId:'GPA.synthetic-recovery',productType:2});reopen();await process();
  expect(ledger.purchaseBlocked(purchaseReference(token))).toBe(true);expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
  expect(publisher.getProductPurchase).not.toHaveBeenCalled();expect(ledger.recoveryDiagnostics()).toEqual([]);
});

test('refund racing a delayed purchased response wins without grant or consume',async()=>{
  const wait=deferred<unknown>();publisher.getProductPurchase.mockReturnValueOnce(wait.promise);const work=process();
  ledger.revokePurchase(purchaseReference(token));wait.resolve(response());await work;
  expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
});

test('aborted processing stores discovery but cannot grant a late Publisher response',async()=>{
  const abort=new AbortController();publisher.getProductPurchase.mockImplementationOnce(async()=>{abort.abort();return response();});
  await expect(worker.process({kind:'product',token},abort.signal)).rejects.toThrow('RTDN_RETRY');expect(ledger.status(p()).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
  reopen();await worker.retryAcknowledgements();expect(ledger.status(p()).purchasedRemaining).toBe(5);
});

// Exact pre-TASK-001 schema, rather than deriving a v1 fixture from the new schema.
const V1_SCHEMA=[
  `CREATE TABLE credit_accounts(account_id TEXT PRIMARY KEY NOT NULL,enrolled_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE credit_purchases(purchase_ref TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),product_id TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits IN(5,15,30)),created_at INTEGER NOT NULL,encrypted_token BLOB NOT NULL,consumed INTEGER NOT NULL CHECK(consumed IN(0,1)),contract TEXT NOT NULL)`,
  `CREATE TABLE credit_revocations(purchase_ref TEXT PRIMARY KEY NOT NULL,revoked_at INTEGER NOT NULL)`,
  `CREATE TABLE credit_jobs(account_id TEXT NOT NULL REFERENCES credit_accounts(account_id),job_id TEXT NOT NULL,period_id TEXT NOT NULL,purchase_ref TEXT REFERENCES credit_purchases(purchase_ref),fingerprint TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('reserved','committed','released')),result_id TEXT UNIQUE,result_sha256 TEXT,PRIMARY KEY(account_id,job_id),CHECK((state='committed' AND result_id IS NOT NULL AND result_sha256 IS NOT NULL) OR (state!='committed' AND result_id IS NULL AND result_sha256 IS NULL)))`,
];
test('real v1 database migrates without rewriting existing receipts, usage or refund tombstones',()=>{
  const migrationRoot=mkdtempSync(join(tmpdir(),'verory-recovery-v1-')),path=join(migrationRoot,'credit-packs.sqlite');let migrated:SqliteCreditPackLedger|undefined;
  try{
    const db=new Database(path);V1_SCHEMA.forEach(sql=>db.exec(sql));db.pragma('application_id=1447252043');db.pragma('user_version=1');
    db.prepare('INSERT INTO credit_accounts VALUES(?,?,0)').run(accountId,now);
    const ref=purchaseReference('synthetic-v1-consumed');db.prepare('INSERT INTO credit_purchases VALUES(?,?,?,?,?,?,?,?)').run(ref,accountId,CREDIT_PACKS[0].productId,5,now,Buffer.from('old-consumed-placeholder'),1,'{"historic":true}');
    db.prepare('INSERT INTO credit_revocations VALUES(?,?)').run(ref,now);db.prepare("INSERT INTO credit_jobs VALUES(?,?,?,?,?,0,'committed',?,?)").run(accountId,'old-job','pack:'+ref,ref,'e'.repeat(64),'res_'+'1'.repeat(32),'e'.repeat(64));db.close();chmodSync(path,0o600);
    migrated=new SqliteCreditPackLedger(path,migrationRoot,key,()=>now);expect(migrated.recoveryDiagnostics()).toEqual([]);
    expect(migrated.status(p())).toMatchObject({purchasedRemaining:0,refundDebt:1});expect(migrated.purchaseBlocked(ref)).toBe(true);expect((migrated.receipts(p())[0] as any).contract).toBe('{"historic":true}');expect(migrated.jobInfo(p(),'old-job')?.state).toBe('committed');
    migrated.close();migrated=undefined;
    // A v2-compatible candidate reopens with the same debt and receipt. The old
    // exact-v1 loader rejects v2, so rolling back means a compatible binary,
    // never dropping the recovery table or restoring a stale pre-grant snapshot.
    migrated=new SqliteCreditPackLedger(path,migrationRoot,key,()=>now);
    expect(migrated.status(p())).toMatchObject({purchasedRemaining:0,refundDebt:1});
    migrated.close();migrated=undefined;const checked=new Database(path);expect(checked.pragma('user_version',{simple:true})).toBe(2);
    expect(checked.prepare("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all()).toHaveLength(V1_SCHEMA.length+1);
    checked.close();
  }finally{migrated?.close();rmSync(migrationRoot,{recursive:true,force:true});}
});
