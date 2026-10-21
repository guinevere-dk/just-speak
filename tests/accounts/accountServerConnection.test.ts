import {syntheticSubscriptionSale} from '../helpers/subscriptionLegalFixture';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {AccountExperience} from '../../src/accounts/accountExperience';
import {APPROVED_MONTHLY_SUBSCRIPTION} from '../../src/commerce/billing/approvedProduct';
import type {BillingStoreClient,SubscriptionOffer} from '../../src/commerce/billing/subscriptionClient';
import {randomBytes,randomUUID} from 'crypto';import {join} from 'path';import type {Server} from 'http';
import {request as httpRequest} from 'http';
import {readFileSync,existsSync} from 'fs';import {createHash} from 'crypto';
import {vaultFixture} from './fixture';import {VaultAccountController} from '../../src/accounts/vaultAccountController';
import type {AuthProvider,AuthenticatedAccount} from '../../src/accounts/authProvider';
import {AccountServerConnection} from '../../src/accounts/accountServerConnection';
import {accountGatewayHeaders,activateGatewaySession} from '../../src/accounts/gatewaySession';
import {ensureSpeakingAllowance} from '../../src/services/speakingAllowanceService';
import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createGatewayServer,mockBetaUpstream} from '../../src/server/gatewayServer';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {firebaseTokenVerifierFromEnv} from '../../src/server/accounts/firebaseTokenVerifier';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {createAccountGatewayComposition,CANDIDATE_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {createStagingFreeOnlyServer} from '../../src/server/accounts/freeOnlyStagingRuntime';
import {prepareAccountTestStoreDirectory} from '../../src/server/accounts/freeOnlyStagingRuntime';
import {createAccountCanaryComposition,canaryIdentityHash,canaryInstallHash} from '../../src/server/accounts/accountCanaryRuntime';
import type {FirebaseTokenVerifier} from '../../src/server/accounts/firebaseTokenVerifier';
import {listenLocalHttp} from '../helpers/localHttp';import {policy,playResponse} from '../helpers/billingFixtures';import {betaGenerationInput} from '../helpers/closedBeta';
const origin='https://account-staging.example.invalid';
const a:AuthenticatedAccount={issuer:'https://securetoken.google.com/verory',subject:'synthetic-A',email:null,emailVerified:true,providers:['google.com']};
const b:AuthenticatedAccount={...a,subject:'synthetic-B'};
let f:Awaited<ReturnType<typeof vaultFixture>>,now:number,controller:VaultAccountController,connection:AccountServerConnection|undefined;
let current:AuthenticatedAccount|null,next:AuthenticatedAccount,verifyEmail:boolean;
let beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService,participation:SqliteAccountServiceParticipation,ledger:SqliteAllowanceLedger;
let subscriptions:SqliteSubscriptionStore,results:SqliteAccountAiResults,server:Server|undefined,base:string,install:string;
let providerState:string,order:string,publisher:{getSubscription:jest.Mock;acknowledgeSubscription:jest.Mock},fetcher:jest.Mock,upstream:jest.Mock;
let bindings:Map<string,string>;
let stagingReady:boolean,approvedCatalog:boolean,experience:AccountExperience|undefined,verificationSdkCalls:number,verificationRetries:boolean;
let sdkVerifier:FirebaseTokenVerifier,canaryStores:{accounts:SqliteAccountStore;participation:SqliteAccountServiceParticipation;ledger:SqliteAllowanceLedger}|undefined;
// SHM read marks are transient locks, not durable database content.
const databaseHash=(path:string)=>createHash('sha256').update(Buffer.concat(['','-wal'].filter(s=>existsSync(path+s)).map(s=>readFileSync(path+s)))).digest('hex');
const stop=async()=>{if(server){server.closeAllConnections();await new Promise<void>(r=>server!.close(()=>r()));server=undefined;}};
const start=async(paid=false,ai=false,staging=false,canary=false,verification?:'bootstrap'|'billing-only'|'ai-approved',licensed=false)=>{
  const config=mockSafetyConfig(beta.path);config.requestsPerMinute=200;config.perTokenConcurrency=canary?2:8;config.globalConcurrency=canary?2:8;
  if(licensed){config.perTokenDailyAsr=3;config.perTokenDailyLlm=3;config.globalDailyAttempts=48;config.requestsPerMinute=12;config.perTokenConcurrency=1;config.globalConcurrency=3;}
  if(canary&&!canaryStores){const root=prepareAccountTestStoreDirectory(f.root,'verory-account-canary');canaryStores={accounts:new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now),participation:new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now),ledger:new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now)};}
  const parts=canary?createAccountCanaryComposition({store:canaryStores!.accounts,verifier:sdkVerifier,installProof:h=>beta.accountInstallProof(h),participation:canaryStores!.participation,allowances:canaryStores!.ledger,
    identities:[canaryIdentityHash({issuer:a.issuer,subject:a.subject})],installs:[canaryInstallHash(beta.accountInstallProof('Bearer '+install))],now:()=>now})
    :createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,
    ...(paid?{policy:approvedCatalog?{...policy,products:[{productId:APPROVED_MONTHLY_SUBSCRIPTION.productId,basePlanId:APPROVED_MONTHLY_SUBSCRIPTION.basePlanId}]}:policy,publisher,subscriptions}:{}),...(ai?{results}:{}),now:()=>now});
  server=verification?createAccountVerificationServer({phase:verification,admissionPolicy:licensed?'play-licensed':'allowlist',aiExecutionUntilMs:verification==='ai-approved'&&!licensed?now+1000:undefined,acknowledgementRetries:verificationRetries,store:beta,safety:config,playIntegrityVerifier:{decode:async()=>{throw Error('synthetic-unused-verdict');}},isReady:()=>stagingReady,onLog:()=>{},now:()=>now,
    authority:{accounts,verifier:{verify:async token=>{verificationSdkCalls++;return sdkVerifier.verify(token);}},participation,allowances:ledger,subscriptions,publisher:{...publisher,listVoidedPurchases:async()=>({voidedPurchases:[]})},identities:licensed?[]:[canaryIdentityHash(a)],installs:licensed?[]:[canaryInstallHash(beta.accountInstallProof('Bearer '+install))],notification:{subscription:'projects/verory/subscriptions/verory-play-rtdn-push',authenticate:{verify:async(header)=>{if(header!=='Bearer synthetic-oidc')throw Error('RTDN_AUTH_REQUIRED');}}}},
    ...(verification==='ai-approved'?{ai:{results,upstream:{upstreamMode:'mock' as const,mockUpstream:(...args:any[])=>upstream(...args)}}}:{})})
    :staging?createStagingFreeOnlyServer({store:beta,safety:config,accounts:service,participation,allowances:ledger,playIntegrityVerifier:{decode:async()=>{throw Error('synthetic-unused-verdict');}},now:()=>now,isReady:()=>stagingReady,onLog:()=>{}})
    :createGatewayServer({upstreamMode:'mock',store:beta,safety:config,...parts,onLog:()=>{},mockUpstream:(...args)=>upstream(...args)});base=await listenLocalHttp(server);
};
const connect=(requestTimeoutMs?:number,connectionOnly=false)=>{connection=new AccountServerConnection(controller.snapshot().session!,controller.snapshot().account!,{
  baseUrl:origin+'/',getInstallToken:async()=>install,getIdToken:()=>controller.getIdToken(true),newRequestId:()=> 'areq_'+randomUUID(),now:()=>now,fetch:fetcher,requestTimeoutMs,connectionOnly});return connection;};
beforeEach(async()=>{
  f=await vaultFixture();verificationSdkCalls=0;verificationRetries=false;approvedCatalog=false;now=Date.now();current=null;next=a;verifyEmail=true;stagingReady=true;providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-1';bindings=new Map();
  const auth:AuthProvider={configured:async()=>true,current:async()=>current,signInGoogle:async()=>current=next,signInEmail:async()=>current=next,
    signUpEmail:async()=>current=next,signOut:async()=>{current=null;},reloadCurrent:async()=>current,sendEmailVerification:async()=>{},sendPasswordResetEmail:async()=>{},
    reauthenticateEmail:async()=>current=next,linkGoogle:async()=>current=next,getIdToken:async()=>current!.subject,onAuthChanged:()=>()=>{}};
  controller=new VaultAccountController(f.storage.registry,f.coordinator,auth);await controller.restore();await controller.signInGoogle();
  beta=new BetaStore(join(f.root,'gateway.sqlite'),()=>new Date(now));accounts=new SqliteAccountStore(join(f.root,'accounts.sqlite'),f.root,()=>now);
  participation=new SqliteAccountServiceParticipation(join(f.root,'account-service.sqlite'),f.root,()=>now);ledger=new SqliteAllowanceLedger(join(f.root,'allowances.sqlite'),f.root,()=>now);
  subscriptions=new SqliteSubscriptionStore(join(f.root,'subscriptions.sqlite'),f.root,Buffer.alloc(32,71));results=new SqliteAccountAiResults(join(f.root,'account-ai.sqlite'),f.root,Buffer.alloc(32,72),60000,()=>now);
  const verify=firebaseTokenVerifierFromEnv({VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',FIREBASE_PROJECT_ID:'verory'},()=>({
    getApps:()=>[],applicationDefault:()=>({synthetic:true}),initializeApp:(options,name)=>({options,name}),getAuth:()=>({verifyIdToken:async(subject,checkRevoked)=>{
      expect(checkRevoked).toBe(true);return {uid:subject,sub:subject,aud:'verory',iss:a.issuer,exp:Math.floor(now/1000)+3600,iat:Math.floor(now/1000)-1,
        auth_time:Math.floor(now/1000)-2,email_verified:verifyEmail,firebase:{sign_in_provider:'google.com'}};}})
  }),()=>now)!;
  sdkVerifier=verify;service=new AccountSessionService(accounts,verify,h=>beta.accountInstallProof(h),()=>now);
  const id='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(id);
  install=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:id,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  publisher={getSubscription:jest.fn(async()=>{const r=playResponse(providerState);r.externalAccountIdentifiers.obfuscatedExternalAccountId=bindings.get(a.subject);
    if(approvedCatalog){r.lineItems[0].productId=APPROVED_MONTHLY_SUBSCRIPTION.productId;r.lineItems[0].offerDetails.basePlanId=APPROVED_MONTHLY_SUBSCRIPTION.basePlanId;}
    r.lineItems[0].expiryTime=new Date(now+86400000).toISOString();r.lineItems[0].latestSuccessfulOrderId=order;return r;}),acknowledgeSubscription:jest.fn(async()=>{})};
  upstream=jest.fn(mockBetaUpstream);
  // HTTPS contract is retained by real clients. Only the synthetic transport
  // maps that exact approved test origin to loopback; no external requests.
  fetcher=jest.fn(async(url:string,opts:RequestInit)=>{expect(new URL(url).origin).toBe(origin);const response=await fetch(base+new URL(url).pathname,opts);
    if(url.endsWith('/account/session')&&response.ok){const value=await response.clone().json();bindings.set(value.principal.account.identity.subject,value.principal.obfuscatedAccountId);}return response;});await start();
});
afterEach(async()=>{experience?.dispose();experience=undefined;activateGatewaySession(null);connection?.dispose();connection=undefined;controller.dispose();await stop();canaryStores?.ledger.close();canaryStores?.participation.close();canaryStores?.accounts.close();canaryStores=undefined;results.close();subscriptions.close();ledger.close();participation.close();accounts.close();beta.close();f.close();});

test('connection-only canary shows verified free3 but rejects AI/upload before token lookup, disclosure or network',async()=>{
  await stop();await start(false,false,false,true);const before=await f.snapshot(),audio=f.hash();
  const vault=controller.snapshot().session!;activateGatewaySession(vault);
  const c=connect(undefined,true);await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3}});
  expect(accountGatewayHeaders(vault)).toBeUndefined();
  const token=jest.fn(async()=>install),disclosure=jest.fn(async()=>1),transport=new GatewayTransport({session:vault,gatewayBaseUrl:origin,getAccessToken:token,getAcknowledgedDisclosureVersion:disclosure});
  const count=fetcher.mock.calls.length;
  await expect(ensureSpeakingAllowance()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  await expect(transport.json('/api/v1/generate-answer',betaGenerationInput())).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  await expect(transport.upload('/api/v1/transcribe','file:///synthetic-not-opened.m4a',{},'audio/mp4')).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  expect(token).not.toHaveBeenCalled();expect(disclosure).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(count);expect(upstream).not.toHaveBeenCalled();
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audio);
});

test('v30 auto-owned local records stay intact; free-only server connects without Publisher, requires consent, and coalesces duplicate callbacks',async()=>{
  const before=await f.snapshot(),hash=f.hash(),c=connect();await Promise.all([c.connect(),c.connect()]);
  expect(c.snapshot().phase).toBe('consent');expect(c.snapshot().allowance).toBeNull();expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
  await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3}});
  expect(await c.client.request('/api/v1/billing/status')).toEqual({available:false,obfuscatedAccountId:null,products:[],subscriptions:[]});
  await expect(c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'})).rejects.toThrow('BILLING_UNAVAILABLE');
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);expect(publisher.getSubscription).not.toHaveBeenCalled();
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test('existing-server canary preserves operating install/account/allowance bytes and local records; only its isolated free grant survives relogin/restart',async()=>{
  await stop();await start(false,false,false,true);const installHash=databaseHash(beta.path),accountHash=databaseHash(accounts.path),ledgerHash=databaseHash(join(f.root,'allowances.sqlite')),before=await f.snapshot(),audio=f.hash();
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
  expect(accounts.installRevision(beta.accountInstallProof('Bearer '+install))).toBe(0);
  expect(databaseHash(beta.path)).toBe(installHash);expect(databaseHash(accounts.path)).toBe(accountHash);expect(databaseHash(join(f.root,'allowances.sqlite'))).toBe(ledgerHash);
  await stop();canaryStores!.ledger.close();const root=join(f.root,'verory-account-canary');canaryStores!.ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);await start(false,false,false,true);await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audio);expect(upstream).not.toHaveBeenCalled();expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('an approved installation cannot grant an unapproved SDK identity; old operating account sessions remain untouched',async()=>{
  await stop();await start(false,false,false,true);await controller.logout();next=b;await controller.signInGoogle();const c=connect();
  await expect(c.connect()).rejects.toThrow('ACCOUNT_AUTHORIZATION_INVALID');expect(c.snapshot().allowance).toBeNull();expect(accounts.installRevision(beta.accountInstallProof('Bearer '+install))).toBe(0);
  expect(publisher.getSubscription).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();
});
test('unapproved installs are rejected before canary rate/session admission; operating beta status remains accessible',async()=>{
  await stop();await start(false,false,false,true);const freshId='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(freshId),other=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:freshId,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  for(let i=0;i<13;i++){const r=await fetch(base+'/api/v1/account/challenge',{method:'POST',headers:{Authorization:'Bearer '+other,'Content-Type':'application/json'},body:JSON.stringify({request_id:'areq_'+randomUUID()})});expect(r.status).toBe(401);}
  const c=connect();await c.connect();expect(c.snapshot().phase).toBe('consent');expect((await fetch(base+'/api/v1/beta/status',{headers:{Authorization:'Bearer '+other}})).status).toBe(200);
});
test('canary admits at most one pending SDK exchange and releases its slot while ordinary status stays available',async()=>{
  await stop();const original=sdkVerifier;let entered!:()=>void,release!:()=>void;
  const pending=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
  sdkVerifier={verify:async token=>{entered();await gate;return original.verify(token);}};await start(false,false,false,true);
  const c=connect(),connecting=c.connect();await pending;
  try{
    const blocked=await fetch(base+'/api/v1/account/challenge',{method:'POST',headers:{Authorization:'Bearer '+install,'Content-Type':'application/json'},body:JSON.stringify({request_id:'areq_'+randomUUID()})});
    expect(blocked.status).toBe(429);expect((await blocked.json()).error_code).toBe('CONCURRENCY_LIMIT');
    expect((await fetch(base+'/api/v1/beta/status',{headers:{Authorization:'Bearer '+install}})).status).toBe(200);
  }finally{release();await connecting;}
  await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot().allowance?.remaining).toBe(3);expect(upstream).not.toHaveBeenCalled();
});
test('canary minute budget is capped at twelve without blocking ordinary installation status',async()=>{
  await stop();await start(false,false,false,true);
  // Authenticated-but-malformed requests still consume the small canary budget.
  for(let i=0;i<12;i++)expect((await fetch(base+'/api/v1/account/challenge',{method:'POST',headers:{Authorization:'Bearer '+install,'Content-Type':'application/json'},body:'{}'})).status).toBe(400);
  const blocked=await fetch(base+'/api/v1/account/challenge',{method:'POST',headers:{Authorization:'Bearer '+install,'Content-Type':'application/json'},body:'{}'});
  expect(blocked.status).toBe(429);expect((await blocked.json()).error_code).toBe('RATE_LIMITED');
  expect((await fetch(base+'/api/v1/beta/status',{headers:{Authorization:'Bearer '+install}})).status).toBe(200);expect(upstream).not.toHaveBeenCalled();
});
test('staging-only listener mounts verified consent/free allowance and rejects AI, collection, admin and RTDN paths',async()=>{
  await stop();await start(false,false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot().allowance?.remaining).toBe(3);
  expect((await fetch(base+'/readiness')).status).toBe(200);
  for(const path of ['/api/v1/generate-answer','/api/v1/transcribe','/api/v1/analyze-practice','/api/v1/quality/consent','/api/v1/beta/consent','/api/v1/billing/rtdn','/activate','/api/v1/account/service/status?x=1']){
    const response=await fetch(base+path,{method:'POST',headers:await c.client.gatewayHeaders()});expect(response.status).toBe(404);
  }
  expect((await fetch(base+'/api/v1/billing/allowance',{method:'POST'})).status).toBe(405);
  await expect(c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'})).rejects.toThrow('BILLING_UNAVAILABLE');
  await stop();ledger.close();participation.close();ledger=new SqliteAllowanceLedger(join(f.root,'allowances.sqlite'),f.root,()=>now);participation=new SqliteAccountServiceParticipation(join(f.root,'account-service.sqlite'),f.root,()=>now);
  await start(false,false,true);await c.retry();expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:3}});expect(upstream).not.toHaveBeenCalled();expect(publisher.getSubscription).not.toHaveBeenCalled();
});
test('staging readiness failure blocks account requests, clears client authority and recovers without an extra grant',async()=>{
  await stop();await start(false,false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});stagingReady=false;
  expect((await fetch(base+'/readiness')).status).toBe(503);expect((await fetch(base+'/health')).status).toBe(200);
  await expect(c.connect()).rejects.toThrow('BILLING_UNAVAILABLE');expect(c.snapshot().allowance).toBeNull();expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
  stagingReady=true;await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('staging rejects Expect-continue AI before a body can be uploaded',async()=>{
  await stop();await start(false,false,true);let continued=false;
  const status=await new Promise<number>((resolve,reject)=>{const req=httpRequest(base+'/api/v1/transcribe',{method:'POST',headers:{Expect:'100-continue','Content-Length':'100','Content-Type':'application/json'}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode!));});
    req.on('continue',()=>{continued=true;req.end('x'.repeat(100));});req.on('error',reject);req.flushHeaders();});
  expect(status).toBe(404);expect(continued).toBe(false);expect(upstream).not.toHaveBeenCalled();
});
test('new-answer mock dispatch debits once, survives reconnect and server store reopen, and later account cannot receive A allowance/data',async()=>{
  await stop();await start(false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const send=async()=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId:'synthetic-stable-answer'})});
  const first=await send();expect(first.status).toBe(200);const output=await first.json();expect((await c.client.allowance()).remaining).toBe(2);
  await c.retry();expect(await (await send()).json()).toEqual(output);expect(upstream).toHaveBeenCalledTimes(1);
  await stop();ledger.close();results.close();ledger=new SqliteAllowanceLedger(join(f.root,'allowances.sqlite'),f.root,()=>now);results=new SqliteAccountAiResults(join(f.root,'account-ai.sqlite'),f.root,Buffer.alloc(32,72),60000,()=>now);await start(false,true);
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(2);expect(await (await send()).json()).toEqual(output);expect(upstream).toHaveBeenCalledTimes(1);
  await controller.logout();expect(c.snapshot().phase).toBe('closed');next=b;await controller.signInGoogle();expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);
  const bc=connect();await bc.connect();expect(bc.snapshot().phase).toBe('consent');await bc.accept(bc.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(bc.snapshot().allowance?.remaining).toBe(3);
  await controller.logout();next=a;await controller.signInGoogle();const ac=connect();await ac.connect();expect(ac.snapshot().allowance?.remaining).toBe(2);
  expect((await controller.snapshot().session!.learning.getAnswerItems())[0].id).toBe('baseline');
});
test('verified Publisher restoration upgrades to total33 once, preserves spent free usage, and duplicate renewal never adds extra credits',async()=>{
  await stop();await start(true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const h=await c.client.gatewayHeaders(),authority=await service.authenticate(h.Authorization,h['X-Verory-Account-Session'],h['X-Verory-Firebase-Token']);
  try{ledger.reserve(authority.principal,'synthetic-free-spent','a'.repeat(64));ledger.complete(authority.principal,'synthetic-free-spent','res_'+'a'.repeat(32),'a'.repeat(64));}finally{authority.dispose();}
  await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'});await c.connect();expect(c.snapshot().allowance).toMatchObject({plan:'paid',total:33,remaining:32});
  await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'});await c.retry();expect(c.snapshot().allowance?.remaining).toBe(32);
  order='fixture-order-2';await c.connect();expect(c.snapshot().allowance?.remaining).toBe(33);await c.retry();expect(c.snapshot().allowance?.remaining).toBe(33);
});
test('server unverified email cannot receive service acceptance or free rights after a previously verified local login',async()=>{
  verifyEmail=false;const c=connect();await expect(c.connect()).rejects.toThrow('ACCOUNT_AUTHORIZATION_INVALID');expect(c.snapshot().phase).toBe('error');
  expect(c.snapshot().allowance).toBeNull();expect(publisher.getSubscription).not.toHaveBeenCalled();verifyEmail=true;await c.retry();expect(c.snapshot().phase).toBe('consent');
});
test('offline retry does not fabricate a balance, and an expired in-memory server session is safely re-exchanged without another grant',async()=>{
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});fetcher.mockRejectedValueOnce(Error('synthetic-offline'));
  await expect(c.connect()).rejects.toThrow('synthetic-offline');expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);now+=16*60000;expect(c.client.sessionKey()).toBeNull();await c.connect();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('a stalled service response body times out, clears authority, and cannot publish a late balance',async()=>{
  const c=connect(250);await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  let finish!:(value:string)=>void;const body=new Promise<string>(resolve=>{finish=resolve;});
  fetcher.mockResolvedValueOnce({ok:true,text:()=>body});
  await expect(c.connect()).rejects.toThrow('BILLING_UNAVAILABLE');expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});
  expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
  finish(JSON.stringify({version:1,accepted:true,acceptedAtMs:now,researchRequired:false}));await Promise.resolve();
  expect(c.snapshot().phase).toBe('error');await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('lost consent response recovers the committed acceptance once without replaying local ownership or doubling grants',async()=>{
  const c=connect();await c.connect();const owner=controller.snapshot().session!.snapshot.profileId,actual=fetcher.getMockImplementation()!;let lost=true;
  fetcher.mockImplementation(async(url:string,options:RequestInit)=>{const response=await actual(url,options);if(lost&&url.endsWith('/service/consent')){lost=false;throw Error('synthetic-lost-response');}return response;});
  await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:3,total:3}});
  expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/service/consent'))).toHaveLength(1);
  await c.retry();expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:3,total:3}});await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
  expect(controller.snapshot().session!.snapshot.profileId).toBe(owner);
});
test('candidate monthly free grant at the renewal boundary is a single new3 grant across token/session refreshes',async()=>{
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const h=await c.client.gatewayHeaders(),authority=await service.authenticate(h.Authorization,h['X-Verory-Account-Session'],h['X-Verory-Firebase-Token']);
  try{ledger.reserve(authority.principal,'synthetic-first-window','a'.repeat(64));ledger.complete(authority.principal,'synthetic-first-window','res_'+'b'.repeat(32),'b'.repeat(64));}finally{authority.dispose();}
  expect((await c.client.allowance()).remaining).toBe(2);now=c.snapshot().allowance!.renewsAtMs;
  // Synthetic Integrity proof renewal only; no real grant or device API call.
  const id='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(id);
  install=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:id,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await c.connect();expect(c.snapshot().allowance?.remaining).toBe(3);await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('missing Publisher after prior paid rights withholds them and cannot silently issue an extra free allowance',async()=>{
  await stop();await start(true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'});await c.connect();expect(c.snapshot().allowance?.plan).toBe('paid');
  await stop();await start(false);await expect(c.connect()).rejects.toThrow('BILLING_UNAVAILABLE');expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});
});
test('partial billing setup or missing candidate policy decision fails before any server mount',()=>{
  expect(()=>createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,policy})).toThrow('BILLING_CONFIGURATION_INVALID');
  expect(()=>createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:'unapproved' as any})).toThrow('ACCOUNT_POLICY_DECISION_REQUIRED');
});
test('account transports use the captured account server origin even when the global install gateway points elsewhere',async()=>{
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const transport=new GatewayTransport({session:controller.snapshot().session!,gatewayBaseUrl:'https://production.example.invalid'});
  expect(transport.url('/api/v1/generate-answer')).toBe(origin+'/api/v1/generate-answer');
});
test('composed candidate never activates or charges the generic practice-analysis workflow',async()=>{
  await stop();await start(false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const response=await fetch(base+'/api/v1/analyze-practice',{method:'POST',headers:{...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'practice_analysis'},body:'{}'});
  expect(response.status).toBe(503);expect(upstream).not.toHaveBeenCalled();expect((await c.client.allowance()).remaining).toBe(3);
});

test('isolated canary rejects forged paid callbacks and direct AI after relaunch without minting or consuming permission',async()=>{
  await stop();await start(false,false,false,true);const c=connect(undefined,true);
  await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  const h=await c.client.gatewayHeaders();
  expect(await c.client.request('/api/v1/billing/status')).toEqual({available:false,obfuscatedAccountId:null,products:[],subscriptions:[]});
  const rejected=await fetch(base+'/api/v1/billing/verify',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({purchaseToken:'fixture-token',state:'purchased',eligible:true,total:33,account:{kind:'signed_in'}})});
  expect(rejected.status).toBe(503);expect(await rejected.json()).toEqual({error_code:'BILLING_UNAVAILABLE'});
  expect((await fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...h,'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId:'forged-paid'})})).status).toBe(503);
  expect((await c.client.allowance()).remaining).toBe(3);
  await stop();const root=join(f.root,'verory-account-canary');
  canaryStores!.ledger.close();canaryStores!.participation.close();canaryStores!.accounts.close();
  canaryStores={accounts:new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now),participation:new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now),ledger:new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now)};
  await start(false,false,false,true);await c.retry();
  expect(c.snapshot().allowance).toMatchObject({plan:'free',total:3,remaining:3});
  expect(await c.client.request('/api/v1/billing/status')).toEqual({available:false,obfuscatedAccountId:null,products:[],subscriptions:[]});
  await expect(c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'})).rejects.toThrow('BILLING_UNAVAILABLE');
  expect((await c.client.allowance()).remaining).toBe(3);expect(upstream).not.toHaveBeenCalled();
  expect(publisher.getSubscription).not.toHaveBeenCalled();expect(publisher.acknowledgeSubscription).not.toHaveBeenCalled();
});


const approvedOffer:SubscriptionOffer={...APPROVED_MONTHLY_SUBSCRIPTION,offerToken:'synthetic-approved-offer',formattedPrice:'₩12,900'};

test('foreground reuses a recent read, retains balance during a delayed read and shares it with a feedback request',async()=>{
 await stop();await start(false,true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const count=fetcher.mock.calls.length;await e.resume();expect(fetcher).toHaveBeenCalledTimes(count);expect(store.querySubscriptions).not.toHaveBeenCalled();
 now+=61000;const original=fetcher.getMockImplementation()!;let release!:()=>void,entered!:()=>void;
 const started=new Promise<void>(r=>entered=r);let first=true;
 fetcher.mockImplementation(async(url,opts)=>{if(first&&url.endsWith('/service/status')){first=false;entered();await new Promise<void>(r=>release=r);}return original(url,opts);});
 const read=e.resume();await started;expect(e.snapshot()).toMatchObject({phase:'ready',busy:true,operation:'resume',aiReady:true,allowance:{remaining:3}});
 let finish!:()=>void;const action=jest.fn(async()=>{await new Promise<void>(r=>finish=r);return 'same-job';});
 const answer=e.runAnswer(false,action);await Promise.resolve();expect(action).not.toHaveBeenCalled();release();
 for(let i=0;i<100&&!finish;i++)await new Promise(r=>setTimeout(r,5));expect(action).toHaveBeenCalledTimes(1);
 const during=fetcher.mock.calls.length;await e.resume();expect(fetcher).toHaveBeenCalledTimes(during);expect(e.snapshot().operation).toBe('feedback');
 finish();await expect(answer).resolves.toBe('same-job');await read;expect(e.snapshot()).toMatchObject({phase:'ready',busy:false,allowance:{remaining:3}});expect(upstream).not.toHaveBeenCalled();
});

test('held feedback cannot overlap a foreground read and retries one durable result without another debit',async()=>{
 await stop();await start(false,true);const {experience:e}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const send=()=>sendExperienceAnswer(e,'resume-protected-job').then(async response=>{expect(response.status).toBe(200);return response.json();});
 const first=await e.runAnswer(false,send);expect(e.snapshot().allowance?.remaining).toBe(2);
 expect(await e.runAnswer(true,send)).toEqual(first);expect(e.snapshot().allowance?.remaining).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
});

test('failed foreground status clears AI authority and does not loop or dispatch feedback',async()=>{
 const {experience:e}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});now+=61000;
 fetcher.mockRejectedValueOnce(Error('SYNTHETIC_OFFLINE'));await expect(e.resume()).rejects.toThrow();expect(e.snapshot()).toMatchObject({phase:'error',aiReady:false,allowance:null});
 const count=fetcher.mock.calls.length;await e.resume();expect(fetcher).toHaveBeenCalledTimes(count);expect(upstream).not.toHaveBeenCalled();
});

test('feedback remains saved when its final balance read fails and errors never automatically replay the action',async()=>{
 const {experience:e}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const action=jest.fn(async()=>{fetcher.mockRejectedValueOnce(Error('SYNTHETIC_FINAL_READ_FAILED'));return {saved:'durable-result'};});
 await expect(e.runAnswer(false,action)).resolves.toEqual({saved:'durable-result'});expect(action).toHaveBeenCalledTimes(1);expect(e.snapshot()).toMatchObject({phase:'error',aiReady:false});
 const count=fetcher.mock.calls.length;await e.resume();expect(fetcher).toHaveBeenCalledTimes(count);expect(action).toHaveBeenCalledTimes(1);
});

test('recent display status skips duplicate preflight reads but revoked server consent still blocks the actual dispatch',async()=>{
 await stop();await start(false,true);const {experience:e}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const count=fetcher.mock.calls.length;await e.runAnswer(false,async()=>{expect(fetcher).toHaveBeenCalledTimes(count);return 'local-action-fixture';});
 // Remove only this synthetic fixture's service receipt; cached client UI
 // cannot authorize a provider call after the authoritative server changes.
 const headers=await e.connection.client.gatewayHeaders(),issued=await service.authenticate(headers.Authorization,headers['X-Verory-Account-Session'],headers['X-Verory-Firebase-Token']);
 participation.deleteAccount(issued.principal.account.identity.accountId);
 await expect(e.runAnswer(false,async()=>{const response=await sendExperienceAnswer(e,'revoked-recent-cache');if(!response.ok)throw Error('SERVER_REJECTED');return response.json();})).rejects.toThrow('SERVER_REJECTED');
 expect(upstream).not.toHaveBeenCalled();expect(e.snapshot().aiReady).toBe(false);
});
function experienceFixture(canary=false,saleReady=true,deferBillingUntilRequested=false){
  let listener=()=>{};
  const store:BillingStoreClient={getSubscriptionOffers:jest.fn(async()=>[{...approvedOffer}]),querySubscriptions:jest.fn(async()=>[]),
    purchaseSubscription:jest.fn(async()=>[{purchaseToken:'fixture-approved-token',productIds:[approvedOffer.productId],state:'purchased' as const}]),
    cancelPendingPurchase:jest.fn(),subscribe:jest.fn(fn=>{listener=fn;return {remove:jest.fn()};})};
  const createStore=jest.fn(()=>store);
  experience=new AccountExperience(controller.snapshot().session!,controller.snapshot().account!,()=>controller.getIdToken(true),{
    endpoint:{baseUrl:origin+'/',getInstallToken:async()=>install,newRequestId:()=> 'areq_'+randomUUID(),now:()=>now,fetch:fetcher,...(canary?{mode:'connection-canary' as const}:{})},
    aiEnabled:true,billingEnabled:true,deferBillingUntilRequested,...(saleReady?{saleReadiness:syntheticSubscriptionSale}:{}),createStore});
  return {experience,store,createStore,event:()=>listener()};
}
async function sendExperienceAnswer(value:AccountExperience,submissionId:string){
  return fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...await value.connection.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId})});
}

test('shared profile/speaking controller is inert until an explicit action; exhausted allowance still resolves the same retained receipt without an extra debit',async()=>{
  await stop();await start(false,true);const before=await f.snapshot(),hash=f.hash(),{experience:e,createStore}=experienceFixture();
  expect(fetcher).not.toHaveBeenCalled();expect(createStore).not.toHaveBeenCalled();expect(e.snapshot()).toMatchObject({phase:'idle',allowance:null,aiReady:false});
  const first=e.connect();expect(e.connect()).toBe(first);await first;expect(e.snapshot().phase).toBe('consent');expect(createStore).not.toHaveBeenCalled();
  await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(e.snapshot()).toMatchObject({phase:'ready',aiReady:true,allowance:{remaining:3,total:3}});
  let retained:any;
  for(let i=0;i<3;i++){await e.beforeAnswer();const response=await sendExperienceAnswer(e,'shared-answer-'+i);expect(response.status).toBe(200);if(i===0)retained=await response.json();}
  await e.refresh();expect(e.snapshot().allowance).toMatchObject({remaining:0,total:3});await expect(e.beforeAnswer()).rejects.toMatchObject({code:'ACCOUNT_ALLOWANCE_EXHAUSTED'});expect(e.snapshot()).toMatchObject({phase:'ready',aiReady:true,error:false,allowance:{remaining:0,total:3}});
  await e.beforeAnswer(true);expect(await (await sendExperienceAnswer(e,'shared-answer-0')).json()).toEqual(retained);expect(upstream).toHaveBeenCalledTimes(3);
  const extra=await sendExperienceAnswer(e,'new-job-at-zero');expect(extra.status).not.toBe(200);expect(upstream).toHaveBeenCalledTimes(3);
  await e.refresh();expect(e.snapshot().allowance?.remaining).toBe(0);expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});

test('approved monthly-33 checkout and restore update the same account cards/AI balance, preserving already spent free usage and renewal idempotency',async()=>{
  approvedCatalog=true;await stop();await start(true,true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  await e.beforeAnswer();expect((await sendExperienceAnswer(e,'spent-before-paid')).status).toBe(200);
  const offer=e.snapshot().billing!.offers[0];const review=e.reviewPurchase(offer);const checkout=e.purchase(offer,review);expect(e.purchase(offer,review)).toBe(checkout);expect(e.snapshot()).toMatchObject({busy:true,operation:'purchase',billingReady:false});await checkout;expect(e.snapshot()).toMatchObject({busy:false,operation:null});
  expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);expect(store.purchaseSubscription).toHaveBeenCalledWith(offer.productId,'monthly-33',offer.offerToken,bindings.get(a.subject),{priceAmountMicros:'12900000000',currencyCode:'KRW',billingPeriod:'P1M'});
  expect(e.snapshot().allowance).toMatchObject({plan:'paid',remaining:32,total:33});
  const restoration=e.restore();expect(e.snapshot()).toMatchObject({busy:true,operation:'restore'});await restoration;expect(e.snapshot().operation).toBeNull();await e.restore();expect(e.snapshot().allowance?.remaining).toBe(32);
  order='fixture-approved-renewal-2';await e.refresh();expect(e.snapshot().allowance?.remaining).toBe(33);await e.refresh();expect(e.snapshot().allowance?.remaining).toBe(33);
  providerState='SUBSCRIPTION_STATE_CANCELED';await e.refresh();expect(e.snapshot().allowance?.plan).toBe('paid');
  providerState='SUBSCRIPTION_STATE_ON_HOLD';await expect(e.beforeAnswer()).rejects.toThrow();expect(e.snapshot().aiReady).toBe(false);expect(e.snapshot().allowance).toBeNull();
});

test('changed or unapproved offer cannot launch checkout, and a device purchased callback alone never grants paid33',async()=>{
  approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  await expect(e.purchase({...approvedOffer,basePlanId:'monthly'})).rejects.toThrow('BILLING_UNAVAILABLE');expect(store.purchaseSubscription).not.toHaveBeenCalled();
  await e.connect();(store.getSubscriptionOffers as jest.Mock).mockResolvedValue([{...approvedOffer,priceAmountMicros:'13000000000'}]);
  await expect(e.purchase(approvedOffer,e.reviewPurchase(approvedOffer))).rejects.toThrow('OFFER_UNAVAILABLE');expect(store.purchaseSubscription).not.toHaveBeenCalled();
  (store.getSubscriptionOffers as jest.Mock).mockResolvedValue([{...approvedOffer}]);await e.connect();publisher.getSubscription.mockRejectedValueOnce(Error('synthetic-publisher-unavailable'));
  await expect(e.purchase(approvedOffer,e.reviewPurchase(approvedOffer))).rejects.toThrow();expect(e.snapshot()).toMatchObject({phase:'error',allowance:null,billing:null,aiReady:false});
  await e.connect();expect(e.snapshot().allowance).toMatchObject({plan:'free',total:3,remaining:3});
});

test('pending Play purchase remains free3; explicit restore only grants paid33 after fresh Publisher confirmation',async()=>{
  approvedCatalog=true;await stop();await start(true);providerState='SUBSCRIPTION_STATE_PENDING';const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  await e.purchase(approvedOffer,e.reviewPurchase(approvedOffer));expect(e.snapshot().allowance).toMatchObject({plan:'free',total:3,remaining:3});expect(e.snapshot().billing?.pending).toBe(true);
  providerState='SUBSCRIPTION_STATE_ACTIVE';(store.querySubscriptions as jest.Mock).mockResolvedValue([{purchaseToken:'fixture-approved-token',productIds:[approvedOffer.productId],state:'purchased'}]);
  await e.restore();expect(e.snapshot().allowance).toMatchObject({plan:'paid',total:33,remaining:33});await e.restore();expect(e.snapshot().allowance?.remaining).toBe(33);
});

test('account invalidation cancels native work and late restore cannot publish old allowance or touch the new account records',async()=>{
  approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  let finish!:(p:any[])=>void;(store.querySubscriptions as jest.Mock).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const restoring=e.restore();const outcome=restoring.catch(()=>{});for(let i=0;i<50&&!finish;i++)await new Promise(r=>setImmediate(r));expect(finish).toBeDefined();
  await controller.logout();expect(e.snapshot()).toMatchObject({phase:'closed',allowance:null,billing:null,aiReady:false});next=b;await controller.signInGoogle();
  finish([{purchaseToken:'fixture-approved-token',productIds:[approvedOffer.productId],state:'purchased'}]);await outcome;
  expect(store.cancelPendingPurchase).toHaveBeenCalled();expect(e.snapshot().phase).toBe('closed');expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);expect(publisher.getSubscription).not.toHaveBeenCalled();
});

test('canary ignores injected AI/billing enable requests and blocks upload preparation before token lookup or native billing creation',async()=>{
  await stop();await start(false,false,false,true);const {experience:e,createStore}=experienceFixture(true);
  await expect(e.beforeAnswer()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(fetcher).not.toHaveBeenCalled();expect(createStore).not.toHaveBeenCalled();
  await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(e.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3},aiReady:false,billingReady:false,connectionOnly:true});
  const count=fetcher.mock.calls.length;await expect(e.restore()).rejects.toThrow('BILLING_UNAVAILABLE');await expect(e.purchase(approvedOffer)).rejects.toThrow('BILLING_UNAVAILABLE');
  expect(createStore).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(count);expect(accountGatewayHeaders(e.vault)).toBeUndefined();expect(upstream).not.toHaveBeenCalled();
});


test('native canary build also overrides an incorrectly injected full endpoint before disclosure, credentials, AI or checkout',async()=>{
 const native=require('react-native').NativeModules,previous=native.AppBuildInfo;
 native.AppBuildInfo={isDebugBuild:false,internalPlayAccountCanaryEnabled:true};
 try{
  const {experience:e,createStore}=experienceFixture(false);
  await expect(e.beforeAnswer()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(fetcher).not.toHaveBeenCalled();
  await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
  expect(e.snapshot()).toMatchObject({connectionOnly:true,aiReady:false,billingReady:false,allowance:{total:3,remaining:3}});
  expect(createStore).not.toHaveBeenCalled();expect(accountGatewayHeaders(e.vault)).toBeUndefined();
 }finally{native.AppBuildInfo=previous;}
});


test('separate bootstrap listener exposes no account, billing, RTDN, AI or collection paths and rejects upload before continue',async()=>{
 await stop();await start(false,false,false,false,'bootstrap');const verifiedBefore=verificationSdkCalls;const before=await f.snapshot(),audio=f.hash();
 expect((await fetch(base+'/readiness')).status).toBe(200);
 for(const path of ['/api/v1/account/service/status','/api/v1/billing/status','/api/v1/billing/rtdn','/api/v1/generate-answer','/api/v1/quality/status','/activate'])expect((await fetch(base+path)).status).toBe(404);
 let continued=false;const status=await new Promise<number>((resolve,reject)=>{const req=httpRequest(base+'/api/v1/transcribe',{method:'POST',headers:{Expect:'100-continue','Content-Length':'100'}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode!));});req.on('continue',()=>{continued=true;req.end('x'.repeat(100));});req.on('error',reject);req.flushHeaders();});
 expect(status).toBe(404);expect(continued).toBe(false);expect(verificationSdkCalls).toBe(verifiedBefore);expect(publisher.getSubscription).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audio);
});

test('billing verification entry wires approved monthly33 and authenticated RTDN without opening AI or granting duplicate allowance',async()=>{
 approvedCatalog=true;await stop();await start(true,false,false,false,'billing-only');const c=connect(undefined,true);await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot().allowance?.total).toBe(3);
 await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-verification-token'});await c.connect();expect(c.snapshot().allowance).toMatchObject({plan:'paid',total:33,remaining:33});
 const body={subscription:'projects/verory/subscriptions/verory-play-rtdn-push',message:{messageId:'synthetic-rtdn-1',data:Buffer.from(JSON.stringify({version:'1.0',packageName:'com.justspeak.app',eventTimeMillis:String(now),subscriptionNotification:{version:'1.0',notificationType:2,purchaseToken:'fixture-verification-token'}})).toString('base64')}};
 const send=(auth:string)=>fetch(base+'/api/v1/billing/rtdn',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const calls=publisher.getSubscription.mock.calls.length;expect((await send('Bearer wrong-oidc')).status).toBe(401);expect(publisher.getSubscription).toHaveBeenCalledTimes(calls);
 expect((await send('Bearer synthetic-oidc')).status).toBe(204);expect((await c.client.allowance()).remaining).toBe(33);
 expect((await fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify(betaGenerationInput())})).status).toBe(404);expect(upstream).not.toHaveBeenCalled();
});

test('explicit AI verification entry still requires the allowlisted SDK/install and account workflow; stable receipt debits once',async()=>{
 approvedCatalog=true;await stop();await start(true,true,false,false,'ai-approved');const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const h=await c.client.gatewayHeaders();const send=()=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...h,'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId:'verification-stable'})});
 expect((await send()).status).toBe(200);expect((await send()).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect((await c.client.allowance()).remaining).toBe(2);
 expect((await fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{Authorization:h.Authorization,'Content-Type':'application/json'},body:'{}'})).status).toBe(403);
 expect((await fetch(base+'/api/v1/analyze-practice',{method:'POST',headers:{...h,'X-Verory-AI-Workflow':'practice_analysis'},body:'{}'})).status).toBe(404);
 await controller.logout();next=b;await controller.signInGoogle();const denied=connect();await expect(denied.connect()).rejects.toThrow();expect(denied.snapshot().allowance).toBeNull();expect(upstream).toHaveBeenCalledTimes(1);
});

test('verification readiness failure blocks account/RTDN before provider work and never falls back to old beta routes',async()=>{
 approvedCatalog=true;await stop();await start(true,false,false,false,'billing-only');stagingReady=false;const verifiedBefore=verificationSdkCalls;
 expect((await fetch(base+'/health')).status).toBe(200);expect((await fetch(base+'/readiness')).status).toBe(503);expect((await fetch(base+'/api/v1/billing/status')).status).toBe(503);
 expect((await fetch(base+'/api/v1/billing/rtdn',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status).toBe(503);
 expect((await fetch(base+'/api/v1/beta/status')).status).toBe(404);expect(verificationSdkCalls).toBe(verifiedBefore);expect(publisher.getSubscription).not.toHaveBeenCalled();
});


test('verification listener restarts a failed delivered-purchase ACK without app activity or another grant',async()=>{
 approvedCatalog=true;await stop();await start(true,false,false,false,'billing-only');const c=connect(undefined,true);await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 publisher.acknowledgeSubscription.mockRejectedValueOnce(Error('synthetic-ack-failure'));
 expect(await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-listener-retry'})).toMatchObject({acknowledgementPending:true});
 expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(1);expect(subscriptions.pendingAcknowledgements(now)).toHaveLength(1);
 await stop();verificationRetries=true;await start(true,false,false,false,'billing-only');
 for(let i=0;i<100&&subscriptions.pendingAcknowledgements(now).length;i++)await new Promise(r=>setImmediate(r));
 expect(publisher.acknowledgeSubscription).toHaveBeenCalledTimes(2);expect(subscriptions.pendingAcknowledgements(now)).toEqual([]);
 await c.connect();expect(c.snapshot().allowance).toMatchObject({plan:'paid',total:33,remaining:33});
});

test('guardian-permitted teen can use free AI without a 19-year blanket ban, but cannot launch a new checkout',async()=>{
 approvedCatalog=true;await stop();await start(true,true);const before=await f.snapshot(),hash=f.hash(),{experience:e,store}=experienceFixture();
 await e.connect();await e.accept(e.snapshot().service!.version,{band:'16_18',guardianPermission:true});expect(e.snapshot()).toMatchObject({phase:'ready',aiReady:true,allowance:{total:3,remaining:3},service:{ageDeclaration:{band:'16_18',assurance:'self_declared'}}});
 await e.beforeAnswer();expect((await sendExperienceAnswer(e,'teen-free-answer')).status).toBe(200);await e.refresh();expect(e.snapshot().allowance?.remaining).toBe(2);
 await expect(e.purchase(e.snapshot().billing!.offers[0])).rejects.toThrow('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');expect(store.purchaseSubscription).not.toHaveBeenCalled();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});

test('explicit age correction uses the authenticated endpoint, preserves allowance, and keeps teen checkout blocked',async()=>{
 approvedCatalog=true;await stop();await start(true,true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'16_18',guardianPermission:true});const acceptedAt=e.snapshot().service!.acceptedAtMs;
 now+=1000;await e.updateAge({band:'19_plus',guardianPermission:false});expect(e.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3},service:{acceptedAtMs:acceptedAt,ageDeclaration:{band:'19_plus',assurance:'self_declared'}}});
 now+=1000;await e.updateAge({band:'16_18',guardianPermission:true});expect(e.snapshot().allowance).toMatchObject({total:3,remaining:3});await expect(e.purchase(approvedOffer)).rejects.toThrow('GUARDIAN_PURCHASE_APPROVAL_REQUIRED');expect(store.purchaseSubscription).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();
});


test('checkout requires current terms review; forged, closed or refreshed review never launches billing',async()=>{
 approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 await expect(e.purchase(approvedOffer)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');expect(store.purchaseSubscription).not.toHaveBeenCalled();expect(e.snapshot()).toMatchObject({phase:'ready',error:false});
 await e.connect();await expect(e.purchase(approvedOffer,{kind:'subscription_purchase_review'})).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
 await e.connect();const closed=e.reviewPurchase(approvedOffer);e.cancelPurchaseReview();await expect(e.purchase(approvedOffer,closed)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
 await e.connect();const refreshed=e.reviewPurchase(approvedOffer);await e.refresh();await expect(e.purchase(approvedOffer,refreshed)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
 expect(store.purchaseSubscription).not.toHaveBeenCalled();
});
test('a terms review is one-use and fences changed displayed price and offer; existing restore remains available without seller readiness',async()=>{
 approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const reviewed=e.reviewPurchase(approvedOffer);await expect(e.purchase({...approvedOffer,formattedPrice:'CHANGED DISPLAY'},reviewed)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');expect(store.purchaseSubscription).not.toHaveBeenCalled();
 await e.connect();const one=e.reviewPurchase(approvedOffer);await e.purchase(approvedOffer,one);expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
 await expect(e.purchase(approvedOffer,one)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
});
test('missing seller/contract/retention readiness blocks only new sale, preserves free AI and existing purchase restore',async()=>{
 approvedCatalog=true;await stop();await start(true,true);const {experience:e,store}=experienceFixture(false,false);await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 expect(e.snapshot()).toMatchObject({purchaseReady:false,billingReady:true,aiReady:true,allowance:{total:3}});
 expect(()=>e.reviewPurchase(approvedOffer)).toThrow('SUBSCRIPTION_SALE_NOT_READY');await expect(e.purchase(approvedOffer)).rejects.toThrow('SUBSCRIPTION_SALE_NOT_READY');expect(store.purchaseSubscription).not.toHaveBeenCalled();expect(e.snapshot()).toMatchObject({phase:'ready',aiReady:true,error:false,allowance:{plan:'free',remaining:3}});
 await e.connect();(store.querySubscriptions as jest.Mock).mockResolvedValue([{purchaseToken:'fixture-approved-token',productIds:[approvedOffer.productId],state:'purchased'}]);await e.restore();expect(e.snapshot().allowance).toMatchObject({plan:'paid',total:33});
});

test('consent recovery rejects a different age receipt and never loads allowance or retries consent',async()=>{
 const c=connect();await c.connect();const actual=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{
  const response=await actual(url,options);
  if(url.endsWith('/service/consent'))throw Error('synthetic-lost-response');
  if(url.endsWith('/service/status')){const value=await response.json();value.ageDeclaration={...value.ageDeclaration,band:'16_18',guardianPermission:true};return new Response(JSON.stringify(value),{status:200});}
  return response;
 });
 await expect(c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false})).rejects.toThrow('synthetic-lost-response');
 expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
 expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/service/consent'))).toHaveLength(1);
 expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/billing/allowance'))).toHaveLength(0);
});
test('a failed first allowance read after accepted consent recovers once without a second grant or local changes',async()=>{
 const c=connect();await c.connect();const before=await f.snapshot(),audio=f.hash(),actual=fetcher.getMockImplementation()!;let lost=true;
 fetcher.mockImplementation(async(url:string,options:RequestInit)=>{const response=await actual(url,options);if(lost&&url.endsWith('/billing/allowance')){lost=false;throw Error('synthetic-read-failed');}return response;});
 await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3}});
 expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/service/consent'))).toHaveLength(1);
 expect(fetcher.mock.calls.filter(([url])=>url.endsWith('/billing/allowance'))).toHaveLength(2);
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audio);expect(upstream).not.toHaveBeenCalled();
});

test('explicit connect after a rejected cached session exchanges once and retains consent and allowance',async()=>{
 const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const original=fetcher.getMockImplementation()!;let rejectOld=true;
 fetcher.mockImplementation(async(url:string,opts:RequestInit)=>{
   if(url.endsWith('/account/service/status')&&rejectOld)return new Response('{}',{status:401});
   return original(url,opts);
 });
 const exchanges=()=>fetcher.mock.calls.filter(([url])=>url.endsWith('/account/session')).length;
 const before=exchanges(),data=await f.snapshot(),audio=f.hash();
 await expect(c.connect()).rejects.toThrow('BILLING_UNAVAILABLE');
 expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});
 expect(exchanges()).toBe(before);rejectOld=false;
 const first=c.connect(),second=c.connect();await Promise.all([first,second]);
 expect(exchanges()).toBe(before+1);expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:3,total:3}});
 expect(await f.snapshot()).toBe(data);expect(f.hash()).toBe(audio);expect(upstream).not.toHaveBeenCalled();
});

test('verification exposes authenticated receipt recovery without a second call; expired execution window keeps account/report service alive',async()=>{
 approvedCatalog=true;await stop();await start(true,true,false,false,'ai-approved');const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const h={...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'};
 const send=()=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:h,body:JSON.stringify({...betaGenerationInput(),submissionId:'window-one'})});
 expect((await send()).status).toBe(200);const recovery=()=>fetch(base+'/api/v1/account/ai-result',{method:'POST',headers:h,body:JSON.stringify({job_id:'window-one',operation:'answer_generation'})});
 const saved=await recovery();expect(saved.status).toBe(200);expect(await saved.json()).toMatchObject({state:'ready'});expect(upstream).toHaveBeenCalledTimes(1);expect((await c.client.allowance()).remaining).toBe(2);
 now+=1001;expect((await send()).status).toBe(403);expect((await fetch(base+'/health')).status).toBe(200);expect((await fetch(base+'/readiness')).status).toBe(200);expect((await recovery()).status).toBe(200);expect((await c.client.allowance()).remaining).toBe(2);expect(upstream).toHaveBeenCalledTimes(1);
});

const anotherLicensedInstall=()=>{const id='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(id);return beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:id,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:51}).credential;};
test('closed beta admits another licensed device; same-account reinstall and relogin retain consumed monthly free allowance beyond seven days',async()=>{
 approvedCatalog=true;await stop();await start(true,true,false,false,'ai-approved',true);const original=await f.snapshot(),audio=f.hash();install=anotherLicensedInstall();const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(c.snapshot().allowance).toMatchObject({total:3,remaining:3});
 const headers=await c.client.gatewayHeaders(),send=()=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId:'closed-beta-stable'})});
 expect((await send()).status).toBe(200);expect((await send()).status).toBe(200);expect(upstream).toHaveBeenCalledTimes(1);expect((await c.client.allowance()).remaining).toBe(2);
 c.dispose();await controller.logout();await controller.signInGoogle();now+=8*86400000;install=anotherLicensedInstall();await stop();await start(true,true,false,false,'ai-approved',true);const reopened=connect();await reopened.connect();expect(reopened.snapshot().allowance).toMatchObject({total:3,remaining:2});expect(upstream).toHaveBeenCalledTimes(1);expect(await f.snapshot()).toBe(original);expect(f.hash()).toBe(audio);
});
test('closed beta admits separate verified accounts without sharing allowance; invalid install or revoked/unverified Firebase never dispatches',async()=>{
 approvedCatalog=true;await stop();await start(true,true,false,false,'ai-approved',true);const first=connect();await first.connect();await first.accept(first.snapshot().service!.version,{band:'19_plus',guardianPermission:false});first.dispose();await controller.logout();next=b;await controller.signInGoogle();now+=60001;install=anotherLicensedInstall();const second=connect();await second.connect();await second.accept(second.snapshot().service!.version,{band:'19_plus',guardianPermission:false});expect(second.snapshot().allowance).toMatchObject({total:3,remaining:3});expect(upstream).not.toHaveBeenCalled();
 const sdkBefore=verificationSdkCalls;install='invalid-install';const denied=connect();await expect(denied.connect()).rejects.toThrow();expect(verificationSdkCalls).toBe(sdkBefore);install=anotherLicensedInstall();verifyEmail=false;await expect(connect().connect()).rejects.toThrow();expect(upstream).not.toHaveBeenCalled();
});
test('closed beta rejects unauthenticated AI POST before SDK, publisher, upstream or allowance mutation',async()=>{
 approvedCatalog=true;await stop();await start(true,true,false,false,'ai-approved',true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});const before=await c.client.allowance(),sdkBefore=verificationSdkCalls;
 for(const path of ['/api/v1/transcribe','/api/v1/generate-answer','/api/v1/account/ai-result'])expect((await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status).toBe(403);
 expect(verificationSdkCalls).toBe(sdkBefore);expect(upstream).not.toHaveBeenCalled();expect(publisher.getSubscription).not.toHaveBeenCalled();expect(await c.client.allowance()).toEqual(before);
});


test('startup reads fresh consent and allowance without receipts, billing status, native catalog or checkout',async()=>{
 approvedCatalog=true;await stop();await start(true,true);
 const c=connect();await c.connect();await c.accept(c.snapshot().service!.version,{band:'19_plus',guardianPermission:false});c.dispose();
 const {experience:e,store,createStore}=experienceFixture(false,true,true);fetcher.mockClear();await e.connect();
 expect(e.snapshot()).toMatchObject({phase:'ready',busy:false,aiReady:true,billing:null,billingReady:false,allowance:{total:3,remaining:3}});
 const paths=fetcher.mock.calls.map(([url])=>new URL(url).pathname);
 expect(paths).toEqual(['/api/v1/account/challenge','/api/v1/account/session','/api/v1/account/service/status','/api/v1/billing/allowance']);
 expect(createStore).not.toHaveBeenCalled();expect(store.getSubscriptionOffers).not.toHaveBeenCalled();expect(upstream).not.toHaveBeenCalled();
 let finish!:(offers:any[])=>void;(store.getSubscriptionOffers as jest.Mock).mockImplementation(()=>new Promise(r=>finish=r));
 const loading=e.loadBilling();expect(e.loadBilling()).toBe(loading);
 for(let i=0;i<50&&!finish;i++)await new Promise(r=>setImmediate(r));expect(finish).toBeDefined();
 expect(e.snapshot()).toMatchObject({phase:'ready',operation:'billing',allowance:{remaining:3}});
 finish([{...approvedOffer}]);await loading;
 expect(e.snapshot()).toMatchObject({phase:'ready',busy:false,billingReady:true});expect(store.getSubscriptionOffers).toHaveBeenCalledTimes(1);
 expect(store.querySubscriptions).not.toHaveBeenCalled();expect(store.purchaseSubscription).not.toHaveBeenCalled();
});

test('deferred catalog failure preserves verified allowance and never grants or dispatches feedback',async()=>{
 approvedCatalog=true;await stop();await start(true,true);const {experience:e,store}=experienceFixture(false,true,true);
 await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 expect(store.getSubscriptionOffers).not.toHaveBeenCalled();
 (store.getSubscriptionOffers as jest.Mock).mockRejectedValue(Error('synthetic-store-offline'));await e.loadBilling();
 expect(e.snapshot()).toMatchObject({phase:'ready',busy:false,error:false,billingError:true,billingReady:false,aiReady:true,allowance:{remaining:3}});
 expect(upstream).not.toHaveBeenCalled();expect(store.purchaseSubscription).not.toHaveBeenCalled();
});

test('account switch fences a late on-demand catalog response',async()=>{
 approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture(false,true,true);
 await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 let finish!:(offers:any[])=>void;(store.getSubscriptionOffers as jest.Mock).mockImplementation(()=>new Promise(r=>finish=r));
 const loading=e.loadBilling().catch(()=>{});for(let i=0;i<50&&!finish;i++)await new Promise(r=>setImmediate(r));expect(finish).toBeDefined();
 await controller.logout();next=b;await controller.signInGoogle();finish([{...approvedOffer}]);await loading;
 expect(e.snapshot()).toMatchObject({phase:'closed',allowance:null,billing:null,purchaseReady:false});expect(store.purchaseSubscription).not.toHaveBeenCalled();
});

test('checkout claims the selected terms before synchronous busy subscribers retire the UI review',async()=>{
 approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const review=e.reviewPurchase(approvedOffer);
 // A busy render clears the card selection before the deferred purchase action runs.
 const retireSelection=jest.fn(()=>{if(e.snapshot().busy&&e.snapshot().operation==='purchase')e.cancelPurchaseReview();});
 const off=e.subscribe(retireSelection);
 try{
  const checkout=e.purchase(approvedOffer,review);
  expect(retireSelection).toHaveBeenCalled();expect(store.purchaseSubscription).not.toHaveBeenCalled();
  expect(e.purchase(approvedOffer,review)).toBe(checkout);
  await checkout;expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
  await expect(e.purchase(approvedOffer,review)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
  expect(store.purchaseSubscription).toHaveBeenCalledTimes(1);
 }finally{off();}
});
test('a claimed checkout still rejects a session change before the deferred action',async()=>{
 approvedCatalog=true;await stop();await start(true);const {experience:e,store}=experienceFixture();await e.connect();await e.accept(e.snapshot().service!.version,{band:'19_plus',guardianPermission:false});
 const review=e.reviewPurchase(approvedOffer),originalSession=e.connection.client.sessionKey();
 const session=jest.spyOn(e.connection.client,'sessionKey');
 const off=e.subscribe(()=>{if(e.snapshot().busy&&e.snapshot().operation==='purchase')session.mockReturnValue(originalSession+'-retired');});
 try{
  await expect(e.purchase(approvedOffer,review)).rejects.toThrow('PURCHASE_TERMS_REQUIRED');
  expect(store.purchaseSubscription).not.toHaveBeenCalled();
 }finally{off();session.mockRestore();}
});