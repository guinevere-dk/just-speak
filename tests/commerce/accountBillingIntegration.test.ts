import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
import { mkdtempSync,rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes,randomUUID } from 'crypto';
import type { Server } from 'http';
import {request as httpRequest} from 'http';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256 } from '../../src/server/playIntegrity';
import { SqliteAccountStore } from '../../src/server/accounts/sqliteAccountStore';
import { AccountSessionService } from '../../src/server/accounts/accountSessionService';
import { SqliteSubscriptionStore } from '../../src/server/billing/subscriptionStore';
import { SqliteAllowanceLedger } from '../../src/server/billing/allowanceLedger';
import { createAccountBillingRoutes } from '../../src/server/billing/accountBillingRoutes';
import { listenLocalHttp } from '../helpers/localHttp';
import { policy as fixturePolicy,playResponse } from '../helpers/billingFixtures';
import type { IssuedServerAccountSession } from '../../src/server/accounts/contracts';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
const policy={...fixturePolicy,products:[{productId:'verory_monthly_33',basePlanId:'monthly-33'}]};
let participation:SqliteAccountServiceParticipation;let sales:SubscriptionSales;
let root:string,now:number,beta:BetaStore,accounts:SqliteAccountStore,subscriptions:SqliteSubscriptionStore,ledger:SqliteAllowanceLedger,service:AccountSessionService,server:Server,base:string;
let binding:string,providerState:string,order:string,publisher: {getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock};
let verify:jest.Mock,headers:Record<string,string>,issued:IssuedServerAccountSession;
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-account-commerce-'));now=Date.now();binding='';providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-1';
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,71));ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  sales=new SubscriptionSales(join(root,'subscription-sales.sqlite'),root,Buffer.alloc(32,71),()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  verify=jest.fn(async()=>({issuer:'https://securetoken.google.com/verory',subject:'fixture-user-a',provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000}));
  service=new AccountSessionService(accounts,{verify},h=>beta.accountInstallProof(h),()=>now);
  const install='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(install);
  const credential=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId:install,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  const request='areq_'+randomUUID(),revision=service.challenge('Bearer '+credential,request).revision;
  issued=await service.exchange('Bearer '+credential,request,'fixture-id-token',revision);binding=issued.principal.obfuscatedAccountId;
  participation.accept(issued.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
  headers={Authorization:'Bearer '+credential,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':'fixture-id-token','Content-Type':'application/json'};
  publisher={getSubscription:jest.fn(async()=>{
    const raw=playResponse(providerState);raw.lineItems[0].productId=policy.products[0].productId;raw.lineItems[0].offerDetails.basePlanId=policy.products[0].basePlanId;raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;
    raw.lineItems[0].expiryTime=new Date(now+86400000).toISOString();raw.lineItems[0].latestSuccessfulOrderId=order;return raw;
  }),acknowledgeSubscription:jest.fn(async()=>{})};
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;
  server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,accountParticipation:participation,
    accountBilling:createAccountBillingRoutes({sales,accounts:service,policy,publisher,subscriptions,allowances:ledger,participation,now:()=>now}),onLog:()=>{}});
  base=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));sales.close();participation.close();ledger.close();subscriptions.close();accounts.close();beta.close();rmSync(root,{recursive:true,force:true});});
const purchase=async()=>fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'fixture-purchase-token'})});
const allowance=async()=>fetch(base+'/api/v1/billing/allowance',{headers});

test('age correction is account-authenticated, explicit, stale-protected and never resets service consent or free credits',async()=>{
 const before=participation.status(issued.principal);await allowance();ledger.reserve(issued.principal,'age-test-answer','c'.repeat(64));ledger.complete(issued.principal,'age-test-answer','res_'+'d'.repeat(32),'c'.repeat(64));
 const update=(body:any,custom=headers)=>fetch(base+'/api/v1/account/service/age',{method:'POST',headers:custom,body:JSON.stringify(body)});
 const body={terms_version:ACCOUNT_SERVICE_VERSION,expected_recorded_at_ms:before.ageDeclaration!.recordedAtMs,confirmed:true,age_declaration:{band:'16_18',guardianPermission:true}};
 for(const invalid of [{...body,confirmed:false},{...body,age_declaration:{band:'under16',guardianPermission:true}},{...body,age_declaration:{band:'16_18',guardianPermission:false}},{...body,account_id:'other-account'}])expect((await update(invalid)).status).toBe(400);
 const unauth={...headers};delete unauth['X-Verory-Firebase-Token'];expect((await update(body,unauth)).status).toBe(401);
 now+=1000;const changed=await update(body);expect(changed.status).toBe(200);const result=await changed.json();expect(result).toMatchObject({accepted:true,acceptedAtMs:before.acceptedAtMs,ageDeclaration:{band:'16_18',guardianPermission:true,assurance:'self_declared'}});
 expect(await (await update(body)).json()).toEqual(result);expect(await (await allowance()).json()).toMatchObject({remaining:2,total:3});
 expect((await update({...body,age_declaration:{band:'19_plus',guardianPermission:false}})).status).toBe(400);
 now+=1000;expect((await update({...body,expected_recorded_at_ms:result.ageDeclaration.recordedAtMs,age_declaration:{band:'19_plus',guardianPermission:false}})).status).toBe(200);
 expect(await (await allowance()).json()).toMatchObject({remaining:2,total:3});expect(publisher.getSubscription).not.toHaveBeenCalled();
});

test('new non-beta account requires explicit service acceptance before any free grant; research remains optional and acceptance is idempotent',async()=>{
  verify.mockImplementation(async()=>({issuer:'https://securetoken.google.com/verory',subject:'fixture-new-non-beta',provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000}));
  const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;issued=await service.exchange(headers.Authorization,req,'fixture-new-token',revision);headers['X-Verory-Account-Session']=issued.sessionToken;
  const installId=beta.accountInstallProof(headers.Authorization).tokenId,betaBefore=beta.participation.status(installId);expect(()=>beta.quality.status(installId)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
  const status=await fetch(base+'/api/v1/account/service/status',{headers});expect(status.status).toBe(200);expect(await status.json()).toEqual({version:ACCOUNT_SERVICE_VERSION,accepted:false,acceptedAtMs:null,researchRequired:false,ageDeclaration:null});
  expect((await allowance()).status).toBe(403);expect(()=>ledger.status(issued.principal)).toThrow('ACCOUNT_REQUIRED');expect(publisher.getSubscription).not.toHaveBeenCalled();
  const consent=(body:unknown)=>fetch(base+'/api/v1/account/service/consent',{method:'POST',headers,body:JSON.stringify(body)});
  for(const body of [{terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,age_declaration:{band:'under16',guardianPermission:true}},{terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,age_declaration:{band:'16_18',guardianPermission:false}},{terms_version:ACCOUNT_SERVICE_VERSION,accepted:false},{terms_version:999,accepted:true},{terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,text_allowed:true}])expect((await consent(body)).status).toBe(400);
  const accepted=await consent({terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,age_declaration:{band:'19_plus',guardianPermission:false}});expect(accepted.status).toBe(200);const view=await accepted.json();
  now+=1000;expect(await (await consent({terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,age_declaration:{band:'19_plus',guardianPermission:false}})).json()).toEqual(view);
  expect(await (await allowance()).json()).toMatchObject({plan:'free',remaining:3,total:3});expect(await (await allowance()).json()).toMatchObject({remaining:3});
  ledger.reserve(issued.principal,'new-account-answer','a'.repeat(64));ledger.complete(issued.principal,'new-account-answer','res_'+'a'.repeat(32),'a'.repeat(64));
  expect(await (await allowance()).json()).toMatchObject({remaining:2});expect(beta.participation.status(installId)).toEqual(betaBefore);expect(()=>beta.quality.status(installId)).toThrow(expect.objectContaining({code:'BETA_CONSENT_REQUIRED'}));
});
test('unverified identity cannot seed service participation or free/paid rights after prior verified access',async()=>{
  verify.mockRejectedValue(new GatewayError('AUTH_EMAIL_UNVERIFIED'));
  expect((await fetch(base+'/api/v1/account/service/status',{headers})).status).toBe(403);expect((await allowance()).status).toBe(403);expect((await purchase()).status).toBe(403);
  expect(publisher.getSubscription).not.toHaveBeenCalled();expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();expect(()=>ledger.status(issued.principal)).toThrow('ACCOUNT_REQUIRED');
});
test('service acceptance bounds the body and handles explicit HTTP 100-continue without waiting forever',async()=>{
  const oversized=await fetch(base+'/api/v1/account/service/consent',{method:'POST',headers,body:JSON.stringify({accepted:true,terms_version:1,extra:'x'.repeat(1024)})});expect(oversized.status).toBe(413);
  const body=JSON.stringify({terms_version:ACCOUNT_SERVICE_VERSION,accepted:true,age_declaration:{band:'19_plus',guardianPermission:false}});
  const result=await new Promise<{status:number;body:string}>((resolve,reject)=>{
    const request=httpRequest(base+'/api/v1/account/service/consent',{method:'POST',headers:{...headers,Expect:'100-continue','Content-Length':Buffer.byteLength(body)}},response=>{
      let text='';response.setEncoding('utf8');response.on('data',chunk=>{text+=chunk;});response.on('end',()=>resolve({status:response.statusCode!,body:text}));response.on('error',reject);
    });
    request.once('continue',()=>request.end(body));request.once('error',reject);request.setTimeout(3000,()=>request.destroy(Error('fixture-continue-timeout')));request.flushHeaders();
  });
  expect(result.status).toBe(200);expect(JSON.parse(result.body)).toMatchObject({accepted:true,researchRequired:false});expect(()=>ledger.status(issued.principal)).toThrow('ACCOUNT_REQUIRED');
});
test('actual gateway/account/session/Play verifier/SQLite projection flow upgrades 3 to total 33 and repeated restore grants once',async()=>{
  expect(await (await allowance()).json()).toMatchObject({plan:'free',total:3,remaining:3});
  const p=issued.principal;ledger.reserve(p,'free-answer','a'.repeat(64));ledger.complete(p,'free-answer','res_'+'a'.repeat(32),'a'.repeat(64));
  expect((await purchase()).status).toBe(200);expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);
  expect(await (await allowance()).json()).toMatchObject({plan:'paid',total:33,remaining:32});
  expect(await (await allowance()).json()).toMatchObject({remaining:32});
  ledger.reserve(p,'paid-answer','b'.repeat(64));ledger.complete(p,'paid-answer','res_'+'b'.repeat(32),'b'.repeat(64));
  order='fixture-order-2';now+=1000;expect(await (await allowance()).json()).toMatchObject({remaining:33});
});
test('PENDING no paid grant/ack; hold and provider failure withhold prior paid permission',async()=>{
  providerState='SUBSCRIPTION_STATE_PENDING';expect((await purchase()).status).toBe(200);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
  expect(await (await allowance()).json()).toMatchObject({plan:'free',remaining:3});
  providerState='SUBSCRIPTION_STATE_ACTIVE';expect((await purchase()).status).toBe(200);
  publisher.getSubscription.mockRejectedValueOnce(Error('fixture-offline'));expect((await allowance()).status).toBe(503);
  expect(()=>ledger.reserve(issued.principal,'offline','a'.repeat(64))).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
  providerState='SUBSCRIPTION_STATE_ON_HOLD';expect((await allowance()).status).toBe(503);
});
test('install proof and account identity remain mandatory; logout fences retained authority and another account cannot restore this purchase',async()=>{
  expect((await fetch(base+'/api/v1/billing/status')).status).toBe(401);expect(publisher.getSubscription).not.toHaveBeenCalled();
  const manual=beta.create('fixture-manual');expect((await fetch(base+'/api/v1/billing/status',{headers:{...headers,Authorization:'Bearer '+manual.token}})).status).toBe(403);
  expect((await purchase()).status).toBe(200);const authority=await service.authenticate(headers.Authorization,issued.sessionToken,'fixture-id-token');
  service.logout(headers.Authorization,issued.requestId);expect(()=>authority.assertCurrent()).toThrow();authority.dispose();
  expect((await allowance()).status).toBe(403);
  verify.mockImplementation(async()=>({issuer:'https://securetoken.google.com/verory',subject:'fixture-user-b',provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000}));
  const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;
  const b=await service.exchange(headers.Authorization,req,'fixture-b-token',revision);headers['X-Verory-Account-Session']=b.sessionToken;
  participation.accept(b.principal,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
  expect((await purchase()).status).toBe(409);expect(await (await allowance()).json()).toMatchObject({plan:'free',remaining:3});
});
test('missing successful renewal evidence fails closed before acknowledgment; unsupported linked replacement is rejected',async()=>{
  publisher.getSubscription.mockImplementation(async()=>{const raw=playResponse();raw.lineItems[0].productId=policy.products[0].productId;raw.lineItems[0].offerDetails.basePlanId=policy.products[0].basePlanId;raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;raw.lineItems[0].expiryTime=new Date(now+86400000).toISOString();return raw;});
  expect((await purchase()).status).toBe(503);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
  publisher.getSubscription.mockImplementation(async()=>{const raw=playResponse();raw.lineItems[0].productId=policy.products[0].productId;raw.lineItems[0].offerDetails.basePlanId=policy.products[0].basePlanId;raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;raw.linkedPurchaseToken='fixture-old-token';return raw;});
  expect((await purchase()).status).toBe(409);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});

test('receipt journal commits before paid grant and ack; failed storage cannot report a successful purchase',async()=>{
 const journal=jest.spyOn(sales,'record').mockImplementationOnce(()=>{throw Error('SYNTHETIC_STORAGE_FAILURE');});
 expect((await purchase()).status).toBe(503);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
 expect(ledger.status(issued.principal)).toMatchObject({plan:'free',remaining:3});
 journal.mockRestore();expect((await purchase()).status).toBe(200);expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);
 const read=()=>fetch(base+'/api/v1/billing/receipts',{headers});
 const first=await read();expect(first.status).toBe(200);expect(first.headers.get('cache-control')).toBe('no-store');
 const receipt=await first.json();expect(receipt.receipts).toHaveLength(1);expect(receipt.receipts[0].document).toContain('12,900원');
 expect(JSON.stringify(receipt)).not.toMatch(/fixture-purchase-token|fixture-user-a|obfuscatedAccountId/);
 const stripped={...headers};delete stripped['X-Verory-Firebase-Token'];expect((await fetch(base+'/api/v1/billing/receipts',{headers:stripped})).status).toBe(401);
 const readAgain=await read();expect(await readAgain.json()).toEqual(receipt);
});


test('a short test subscription expiring inside the free window keeps account status readable without a new free grant',async()=>{
 const expires=now+1000;
 publisher.getSubscription.mockImplementation(async()=>{const raw=playResponse(providerState);raw.lineItems[0].productId=policy.products[0].productId;raw.lineItems[0].offerDetails.basePlanId=policy.products[0].basePlanId;raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;raw.lineItems[0].expiryTime=new Date(expires).toISOString();raw.lineItems[0].latestSuccessfulOrderId=order;return raw;});
 expect((await purchase()).status).toBe(200);expect(await (await allowance()).json()).toMatchObject({plan:'paid',remaining:33});
 now=expires;providerState='SUBSCRIPTION_STATE_EXPIRED';verify.mockClear();
 const response=await allowance();expect(response.status).toBe(200);
 expect(await response.json()).toMatchObject({plan:'free',total:3,remaining:0,exhausted:true});
 expect(verify.mock.calls.length).toBeLessThanOrEqual(4);
 expect(await (await allowance()).json()).toMatchObject({remaining:0,exhausted:true});
 expect(()=>ledger.reserve(issued.principal,'expired-must-not-dispatch','e'.repeat(64))).toThrow('ALLOWANCE_EXHAUSTED');
});
