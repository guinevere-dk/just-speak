import { mkdtempSync,rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes,randomUUID } from 'crypto';
import type { Server } from 'http';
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
import { policy,playResponse } from '../helpers/billingFixtures';
import type { IssuedServerAccountSession } from '../../src/server/accounts/contracts';
let root:string,now:number,beta:BetaStore,accounts:SqliteAccountStore,subscriptions:SqliteSubscriptionStore,ledger:SqliteAllowanceLedger,service:AccountSessionService,server:Server,base:string;
let binding:string,providerState:string,order:string,publisher: {getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock};
let verify:jest.Mock,headers:Record<string,string>,issued:IssuedServerAccountSession;
beforeEach(async()=>{
  root=mkdtempSync(join(tmpdir(),'verory-account-commerce-'));now=Date.now();binding='';providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-1';
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,Buffer.alloc(32,71));ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  verify=jest.fn(async()=>({issuer:'https://securetoken.google.com/verory',subject:'fixture-user-a',provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000}));
  service=new AccountSessionService(accounts,{verify},h=>beta.accountInstallProof(h),()=>now);
  const install='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(install);
  const credential=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId:install,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  const request='areq_'+randomUUID(),revision=service.challenge('Bearer '+credential,request).revision;
  issued=await service.exchange('Bearer '+credential,request,'fixture-id-token',revision);binding=issued.principal.obfuscatedAccountId;
  headers={Authorization:'Bearer '+credential,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':'fixture-id-token','Content-Type':'application/json'};
  publisher={getSubscription:jest.fn(async()=>{
    const raw=playResponse(providerState);raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;
    raw.lineItems[0].expiryTime=new Date(now+86400000).toISOString();raw.lineItems[0].latestSuccessfulOrderId=order;return raw;
  }),acknowledgeSubscription:jest.fn(async()=>{})};
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;
  server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,
    accountBilling:createAccountBillingRoutes({accounts:service,policy,publisher,subscriptions,allowances:ledger,now:()=>now}),onLog:()=>{}});
  base=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));ledger.close();subscriptions.close();accounts.close();beta.close();rmSync(root,{recursive:true,force:true});});
const purchase=async()=>fetch(base+'/api/v1/billing/verify',{method:'POST',headers,body:JSON.stringify({purchaseToken:'fixture-purchase-token'})});
const allowance=async()=>fetch(base+'/api/v1/billing/allowance',{headers});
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
  expect((await allowance()).status).toBe(503);
  verify.mockImplementation(async()=>({issuer:'https://securetoken.google.com/verory',subject:'fixture-user-b',provider:'firebase' as const,expiresAtMs:now+3600000,authenticatedAtMs:now-1000}));
  const req='areq_'+randomUUID(),revision=service.challenge(headers.Authorization,req).revision;
  const b=await service.exchange(headers.Authorization,req,'fixture-b-token',revision);headers['X-Verory-Account-Session']=b.sessionToken;
  expect((await purchase()).status).toBe(409);expect(await (await allowance()).json()).toMatchObject({plan:'free',remaining:3});
});
test('missing successful renewal evidence fails closed before acknowledgment; unsupported linked replacement is rejected',async()=>{
  publisher.getSubscription.mockImplementation(async()=>{const raw=playResponse();raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;raw.lineItems[0].expiryTime=new Date(now+86400000).toISOString();return raw;});
  expect((await purchase()).status).toBe(503);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
  publisher.getSubscription.mockImplementation(async()=>{const raw=playResponse();raw.externalAccountIdentifiers.obfuscatedExternalAccountId=binding;raw.linkedPurchaseToken='fixture-old-token';return raw;});
  expect((await purchase()).status).toBe(409);expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});
