import {randomUUID} from 'crypto';
import {mkdtempSync,rmSync} from 'fs';
import type {Server} from 'http';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import type {ServerAccountPrincipal} from '../../src/server/accounts/contracts';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {GooglePubSubPushAuthenticator} from '../../src/server/billing/billingLifecycle';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {listenLocalHttp} from '../helpers/localHttp';

const subscription='projects/verory/subscriptions/synthetic-credit-rtdn';
const audience='https://synthetic.invalid/api/v1/billing/rtdn',email='synthetic-push@verory.iam.gserviceaccount.com';
const token='synthetic-server-credit-purchase';
let root:string,now:number,base:string,server:Server|undefined;
let beta:BetaStore,accounts:SqliteAccountStore,participation:SqliteAccountServiceParticipation;
let allowances:SqliteAllowanceLedger,credits:SqliteCreditPackLedger,subscriptions:SqliteSubscriptionStore;
let owner:ServerAccountPrincipal,other:ServerAccountPrincipal;
let publisher:{getProductPurchase:jest.Mock;consumeProduct:jest.Mock;getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock;listVoidedPurchases:jest.Mock};
let verifyIdToken:jest.Mock;

function open(){
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,81),()=>now,allowances);
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,82));
}
function close(){credits.close();subscriptions.close();allowances.close();participation.close();accounts.close();beta.close();}
function issue(subject:string){
  const suffix=randomUUID(),proof={tokenId:'install-'+suffix,sessionId:'session-'+suffix,expiresAtMs:now+3600000};
  const ticket=accounts.beginExchange(proof,'areq_'+randomUUID(),0);
  const p=accounts.finishExchange(ticket,{issuer:'https://securetoken.google.com/verory',subject,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now},now+60000).principal;
  credits.enroll(p);return p;
}
function response(){return {kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:owner.obfuscatedAccountId,
  purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic-server',purchaseCompletionTime:new Date(now).toISOString(),
  productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]};}
async function start(retries=false){
  const authenticate=new GooglePubSubPushAuthenticator(audience,email,{verifyIdToken} as any,()=>now);
  server=createAccountVerificationServer({phase:'billing-only',store:beta,safety:mockSafetyConfig(beta.path),now:()=>now,isReady:()=>true,
    acknowledgementRetries:retries,onLog:()=>{},playIntegrityVerifier:{decode:async()=>{throw Error('UNUSED_SYNTHETIC_INTEGRITY');}},
    authority:{accounts,participation,allowances,subscriptions,publisher,identities:['a'.repeat(64)],installs:['b'.repeat(64)],
      verifier:{verify:async()=>{throw Error('NO_APP_SESSION_NEEDED');}},notification:{subscription,authenticate},
      creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now}}});
  base=await listenLocalHttp(server);
}
async function stop(){if(server){const active=server;server=undefined;active.closeAllConnections();await new Promise<void>(done=>active.close(()=>done()));}}
const envelope=()=>({subscription,message:{messageId:'synthetic-repeated-message',data:Buffer.from(JSON.stringify({version:'1.0',packageName:'com.justspeak.app',eventTimeMillis:String(now),oneTimeProductNotification:{version:'1.0',notificationType:1,purchaseToken:token}})).toString('base64')}});
const send=(authorization='Bearer synthetic-oidc',body=envelope())=>fetch(base+'/api/v1/billing/rtdn',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body)});
async function settledRecovery(){
  const deadline=Date.now()+3000;
  while(Date.now()<deadline){if(credits.recoveryDiagnostics().some(r=>r.purchaseRef===purchaseReference(token)&&r.state==='purchased'))return;await new Promise(done=>setTimeout(done,10));}
  throw Error('SYNTHETIC_STARTUP_RECOVERY_TIMEOUT');
}
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'just-speak-credit-server-'));now=Date.UTC(2026,9,30);open();owner=issue('synthetic-owner');other=issue('synthetic-other');
  publisher={getProductPurchase:jest.fn(async()=>response()),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]})),
    getSubscription:jest.fn(async()=>{throw Error('SUBSCRIPTIONS_UNUSED');}),acknowledgeSubscription:jest.fn(async()=>{})};
  verifyIdToken=jest.fn(async({idToken,audience:requested}:{idToken:string;audience:string})=>{
    if(idToken!=='synthetic-oidc'||requested!==audience)throw Error('SYNTHETIC_BAD_SIGNATURE');
    return {getPayload:()=>({aud:audience,email,email_verified:true,iss:'https://accounts.google.com',exp:Math.floor(now/1000)+3600})};
  });
});
afterEach(async()=>{
  await stop();close();
  if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-credit-server-'))throw Error('UNSAFE_TEST_CLEANUP');
  rmSync(root,{recursive:true,force:true});
});

test('real verification HTTP route authenticates OIDC and validates subscription before discovery or Publisher access',async()=>{
  await start();expect((await send('Bearer forged-token')).status).toBe(401);
  expect((await send('Bearer synthetic-oidc',{...envelope(),subscription:'projects/attacker/subscriptions/wrong'})).status).toBe(400);
  expect(publisher.getProductPurchase).not.toHaveBeenCalled();expect(publisher.consumeProduct).not.toHaveBeenCalled();
  expect(credits.recoveryDiagnostics()).toEqual([]);expect(credits.status(owner).purchasedRemaining).toBe(0);expect(credits.status(other).purchasedRemaining).toBe(0);
});

test('real server resolves its stored binding and commits a new purchase once across repeated RTDN without app verification',async()=>{
  await start();expect((await send()).status).toBe(204);expect((await send()).status).toBe(204);
  expect(credits.status(owner).purchasedRemaining).toBe(5);expect(credits.status(other).purchasedRemaining).toBe(0);
  expect(credits.receipts(owner)).toHaveLength(1);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(publisher.consumeProduct).toHaveBeenCalledWith(CREDIT_PACKS[0].productId,token);
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(token),state:'purchased',reason:'PURCHASE_DELIVERED'}]);
});

test('Publisher outage returns HTTP 503 with durable discovery, then RTDN redelivery grants exactly once',async()=>{
  publisher.getProductPurchase.mockRejectedValueOnce(Error('SYNTHETIC_PUBLISHER_OFFLINE'));await start();
  expect((await send()).status).toBe(503);expect(credits.status(owner).purchasedRemaining).toBe(0);expect(publisher.consumeProduct).not.toHaveBeenCalled();
  expect(credits.recoveryDiagnostics()).toEqual([{purchaseRef:purchaseReference(token),state:'retry',reason:'RECOVERY_RETRY'}]);
  expect((await send()).status).toBe(204);expect((await send()).status).toBe(204);
  expect(credits.status(owner).purchasedRemaining).toBe(5);expect(credits.receipts(owner)).toHaveLength(1);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
});

test('server listening worker recovers an ungranted discovery after all SQLite stores reopen without app or RTDN redelivery',async()=>{
  publisher.getProductPurchase.mockRejectedValueOnce(Error('SYNTHETIC_PUBLISHER_OFFLINE'));await start();expect((await send()).status).toBe(503);
  await stop();close();open();publisher.getProductPurchase.mockClear();
  await start(true);await settledRecovery();
  expect(publisher.getProductPurchase).toHaveBeenCalledTimes(1);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(credits.status(owner).purchasedRemaining).toBe(5);expect(credits.status(other).purchasedRemaining).toBe(0);expect(credits.receipts(owner)).toHaveLength(1);
  await stop();close();open();await start(true);
  expect(credits.status(owner).purchasedRemaining).toBe(5);expect(credits.receipts(owner)).toHaveLength(1);
});
