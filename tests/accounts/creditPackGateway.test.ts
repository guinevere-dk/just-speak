import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve} from 'path';
import {randomBytes,randomUUID} from 'crypto';
import type {Server} from 'http';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import type {IssuedServerAccountSession} from '../../src/server/accounts/contracts';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {createAccountGatewayComposition,CREDIT_PACK_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';

// Explicit synthetic authentication/provider responses, real SQLite/session/HTTP
// logic. The suite's fetch boundary permits loopback only; no Firebase or Play calls.
let credits:SqliteCreditPackLedger;let publisher:any;
let root:string,now:number,base:string,install:string;
let beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService;
let ledger:SqliteAllowanceLedger,results:SqliteAccountAiResults,participation:SqliteAccountServiceParticipation;
let server:Server|undefined,issued:IssuedServerAccountSession,headers:Record<string,string>,upstream:jest.Mock;
const tokenA='synthetic-quota-account-A',tokenB='synthetic-quota-account-B';
function openStores(){
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,89),()=>now,ledger);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,39),60000,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  service=new AccountSessionService(accounts,{verify:async token=>{
    if(token!==tokenA&&token!==tokenB)throw Error('synthetic identity rejected');
    return {issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000};
  }},header=>beta.accountInstallProof(header),()=>now);
}
function closeStores(){credits.close();participation.close();results.close();ledger.close();accounts.close();beta.close();}
async function start(){
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=3;safety.globalConcurrency=5;
  const accountParts=createAccountGatewayComposition({accounts:service,allowances:ledger,participation,results,candidatePolicyId:CREDIT_PACK_ACCOUNT_POLICY_ID,creditPacks:{ledger:credits,publisher,salesEnabled:true,allowTestPurchases:true,now:()=>now},now:()=>now});
  server=createGatewayServer({upstreamMode:'mock',store:beta,safety,...accountParts,onLog:()=>{},mockUpstream:(...args)=>upstream(...args)});
  base=await listenLocalHttp(server);
}
async function stop(){if(server){const active=server;server=undefined;active.closeAllConnections();await new Promise<void>(done=>active.close(()=>done()));}}
async function login(token=tokenA,accept=false){
  const requestId='areq_'+randomUUID(),authorization='Bearer '+install;
  const revision=service.challenge(authorization,requestId).revision;
  issued=await service.exchange(authorization,requestId,token,revision);
  headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':token,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
  if(accept)participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
}
async function balance(){
  const response=await fetch(base+'/api/v1/billing/allowance',{headers});
  expect(response.status).toBe(200);return response.json();
}
function generate(job:string,requestHeaders=headers){
  return fetch(base+'/api/v1/generate-answer',{method:'POST',headers:requestHeaders,body:JSON.stringify({...betaGenerationInput(),submissionId:job})});
}
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-credit-gateway-'));now=Date.UTC(2026,9,17,9);upstream=jest.fn(mockBetaUpstream);openStores();
  const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
  install=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await login(tokenA,true);publisher={getProductPurchase:jest.fn(async()=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:issued.principal.obfuscatedAccountId,purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.synthetic',purchaseCompletionTime:new Date(now).toISOString(),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]})),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};await start();
});
afterEach(async()=>{
  await stop();closeStores();
  const target=resolve(root),temporary=resolve(tmpdir());
  if(!target.startsWith(temporary+'\\')&&!target.startsWith(temporary+'/'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  if(!target.split(/[\\/]/).at(-1)?.startsWith('verory-credit-gateway-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  rmSync(target,{recursive:true,force:true});
});

const purchase=()=>fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-paid-credit-token'})});
test('authenticated HTTP catalog, repeated purchase verification, successful generation, refund and retained feedback share one durable ledger',async()=>{
  expect(await balance()).toMatchObject({model:'credit-packs',freeRemaining:3,purchasedRemaining:0});
  const catalog=await fetch(base+'/api/v1/billing/status',{headers});expect(catalog.status).toBe(200);expect(await catalog.json()).toMatchObject({model:'credit-packs',products:CREDIT_PACKS.map(p=>({productId:p.productId}))});
  expect((await purchase()).status).toBe(200);expect((await purchase()).status).toBe(200);expect(publisher.consumeProduct).toHaveBeenCalledTimes(1);
  expect(await balance()).toMatchObject({remaining:8,freeRemaining:3,purchasedRemaining:5});
  let retained:unknown;for(let i=0;i<4;i++){const result=await generate('credit-success-'+i);expect(result.status).toBe(200);if(i===3)retained=await result.json();}
  expect(await balance()).toMatchObject({remaining:4,freeRemaining:0,purchasedRemaining:4,reserved:0});
  const calls=upstream.mock.calls.length;expect((await generate('credit-success-3')).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(calls);
  credits.revokePurchase(purchaseReference('synthetic-paid-credit-token'));expect(await balance()).toMatchObject({remaining:0,refundDebt:1});
  const replay=await generate('credit-success-3');expect(replay.status).toBe(200);expect(await replay.json()).toEqual(retained);expect(upstream).toHaveBeenCalledTimes(calls);
  expect((await generate('credit-new-exhausted')).status).toBe(429);
});
test('invalid AI output releases the hold; uncertain timeout stays pending without a final debit',async()=>{
  upstream.mockRejectedValueOnce(new GatewayError('INVALID_UPSTREAM_OUTPUT'));expect((await generate('credit-invalid')).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,available:3,reserved:0});
  upstream.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));expect((await generate('credit-timeout')).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,available:2,reserved:1});
});
test('reopen and relogin use server balances when consumed inventory is empty; another account never receives those credits',async()=>{
  expect((await purchase()).status).toBe(200);expect((await generate('credit-before-restart')).status).toBe(200);
  await stop();closeStores();openStores();await start();await login();expect(await balance()).toMatchObject({remaining:7,freeRemaining:2,purchasedRemaining:5});
  service.logout(headers.Authorization,issued.requestId);await login(tokenB,true);expect(await balance()).toMatchObject({remaining:3,purchasedRemaining:0});
  expect((await purchase()).status).not.toBe(200);expect(await balance()).toMatchObject({remaining:3,purchasedRemaining:0});
});
test('client-forged quantities and unauthenticated callbacks cannot mint credits; teen free access remains',async()=>{
  const forged=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'synthetic-token',credits:999})});expect(forged.status).not.toBe(200);expect(publisher.getProductPurchase).not.toHaveBeenCalled();
  const guest=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers:{Authorization:headers.Authorization,'Content-Type':'application/json'},body:JSON.stringify({purchaseToken:'synthetic-token'})});expect(guest.status).toBe(401);expect(publisher.getProductPurchase).not.toHaveBeenCalled();
  const prior=participation.status(issued.principal).ageDeclaration!;participation.updateAge(issued.principal,ACCOUNT_SERVICE_VERSION,prior.recordedAtMs,true,{band:'16_18',guardianPermission:true});
  expect((await purchase()).status).not.toBe(200);expect((await generate('teen-free-coaching')).status).toBe(200);expect(await balance()).toMatchObject({freeRemaining:2,purchasedRemaining:0});
});
