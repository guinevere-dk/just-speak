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
let stagingReady:boolean;
let sdkVerifier:FirebaseTokenVerifier,canaryStores:{accounts:SqliteAccountStore;participation:SqliteAccountServiceParticipation;ledger:SqliteAllowanceLedger}|undefined;
// SHM read marks are transient locks, not durable database content.
const databaseHash=(path:string)=>createHash('sha256').update(Buffer.concat(['','-wal'].filter(s=>existsSync(path+s)).map(s=>readFileSync(path+s)))).digest('hex');
const stop=async()=>{if(server){server.closeAllConnections();await new Promise<void>(r=>server!.close(()=>r()));server=undefined;}};
const start=async(paid=false,ai=false,staging=false,canary=false)=>{
  const config=mockSafetyConfig(beta.path);config.requestsPerMinute=200;config.perTokenConcurrency=canary?2:8;config.globalConcurrency=canary?2:8;
  if(canary&&!canaryStores){const root=prepareAccountTestStoreDirectory(f.root,'verory-account-canary');canaryStores={accounts:new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now),participation:new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now),ledger:new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now)};}
  const parts=canary?createAccountCanaryComposition({store:canaryStores!.accounts,verifier:sdkVerifier,installProof:h=>beta.accountInstallProof(h),participation:canaryStores!.participation,allowances:canaryStores!.ledger,
    identities:[canaryIdentityHash({issuer:a.issuer,subject:a.subject})],installs:[canaryInstallHash(beta.accountInstallProof('Bearer '+install))],now:()=>now})
    :createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,
    ...(paid?{policy,publisher,subscriptions}:{}),...(ai?{results}:{}),now:()=>now});
  server=staging?createStagingFreeOnlyServer({store:beta,safety:config,accounts:service,participation,allowances:ledger,playIntegrityVerifier:{decode:async()=>{throw Error('synthetic-unused-verdict');}},now:()=>now,isReady:()=>stagingReady,onLog:()=>{}})
    :createGatewayServer({upstreamMode:'mock',store:beta,safety:config,...parts,onLog:()=>{},mockUpstream:(...args)=>upstream(...args)});base=await listenLocalHttp(server);
};
const connect=(requestTimeoutMs?:number,connectionOnly=false)=>{connection=new AccountServerConnection(controller.snapshot().session!,controller.snapshot().account!,{
  baseUrl:origin+'/',getInstallToken:async()=>install,getIdToken:()=>controller.getIdToken(true),newRequestId:()=> 'areq_'+randomUUID(),now:()=>now,fetch:fetcher,requestTimeoutMs,connectionOnly});return connection;};
beforeEach(async()=>{
  f=await vaultFixture();now=Date.now();current=null;next=a;verifyEmail=true;stagingReady=true;providerState='SUBSCRIPTION_STATE_ACTIVE';order='fixture-order-1';bindings=new Map();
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
    r.lineItems[0].expiryTime=new Date(now+86400000).toISOString();r.lineItems[0].latestSuccessfulOrderId=order;return r;}),acknowledgeSubscription:jest.fn(async()=>{})};
  upstream=jest.fn(mockBetaUpstream);
  // HTTPS contract is retained by real clients. Only the synthetic transport
  // maps that exact approved test origin to loopback; no external requests.
  fetcher=jest.fn(async(url:string,opts:RequestInit)=>{expect(new URL(url).origin).toBe(origin);const response=await fetch(base+new URL(url).pathname,opts);
    if(url.endsWith('/account/session')&&response.ok){const value=await response.clone().json();bindings.set(value.principal.account.identity.subject,value.principal.obfuscatedAccountId);}return response;});await start();
});
afterEach(async()=>{activateGatewaySession(null);connection?.dispose();connection=undefined;controller.dispose();await stop();canaryStores?.ledger.close();canaryStores?.participation.close();canaryStores?.accounts.close();canaryStores=undefined;results.close();subscriptions.close();ledger.close();participation.close();accounts.close();beta.close();f.close();});

test('connection-only canary shows verified free3 but rejects AI/upload before token lookup, disclosure or network',async()=>{
  await stop();await start(false,false,false,true);const before=await f.snapshot(),audio=f.hash();
  const vault=controller.snapshot().session!;activateGatewaySession(vault);
  const c=connect(undefined,true);await c.connect();await c.accept(c.snapshot().service!.version);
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
  await c.accept(c.snapshot().service!.version);expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{total:3,remaining:3}});
  expect(await c.client.request('/api/v1/billing/status')).toEqual({available:false,obfuscatedAccountId:null,products:[],subscriptions:[]});
  await expect(c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'})).rejects.toThrow('BILLING_UNAVAILABLE');
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);expect(publisher.getSubscription).not.toHaveBeenCalled();
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test('existing-server canary preserves operating install/account/allowance bytes and local records; only its isolated free grant survives relogin/restart',async()=>{
  await stop();await start(false,false,false,true);const installHash=databaseHash(beta.path),accountHash=databaseHash(accounts.path),ledgerHash=databaseHash(join(f.root,'allowances.sqlite')),before=await f.snapshot(),audio=f.hash();
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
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
  await c.accept(c.snapshot().service!.version);expect(c.snapshot().allowance?.remaining).toBe(3);expect(upstream).not.toHaveBeenCalled();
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
  await stop();await start(false,false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);expect(c.snapshot().allowance?.remaining).toBe(3);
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
  await stop();await start(false,false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);stagingReady=false;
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
  await stop();await start(false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
  const send=async()=>fetch(base+'/api/v1/generate-answer',{method:'POST',headers:{...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'answer_generation'},body:JSON.stringify({...betaGenerationInput(),submissionId:'synthetic-stable-answer'})});
  const first=await send();expect(first.status).toBe(200);const output=await first.json();expect((await c.client.allowance()).remaining).toBe(2);
  await c.retry();expect(await (await send()).json()).toEqual(output);expect(upstream).toHaveBeenCalledTimes(1);
  await stop();ledger.close();results.close();ledger=new SqliteAllowanceLedger(join(f.root,'allowances.sqlite'),f.root,()=>now);results=new SqliteAccountAiResults(join(f.root,'account-ai.sqlite'),f.root,Buffer.alloc(32,72),60000,()=>now);await start(false,true);
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(2);expect(await (await send()).json()).toEqual(output);expect(upstream).toHaveBeenCalledTimes(1);
  await controller.logout();expect(c.snapshot().phase).toBe('closed');next=b;await controller.signInGoogle();expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);
  const bc=connect();await bc.connect();expect(bc.snapshot().phase).toBe('consent');await bc.accept(bc.snapshot().service!.version);expect(bc.snapshot().allowance?.remaining).toBe(3);
  await controller.logout();next=a;await controller.signInGoogle();const ac=connect();await ac.connect();expect(ac.snapshot().allowance?.remaining).toBe(2);
  expect((await controller.snapshot().session!.learning.getAnswerItems())[0].id).toBe('baseline');
});
test('verified Publisher restoration upgrades to total33 once, preserves spent free usage, and duplicate renewal never adds extra credits',async()=>{
  await stop();await start(true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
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
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);fetcher.mockRejectedValueOnce(Error('synthetic-offline'));
  await expect(c.connect()).rejects.toThrow('synthetic-offline');expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});expect(accountGatewayHeaders(controller.snapshot().session!)).toBeUndefined();
  await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);now+=16*60000;expect(c.client.sessionKey()).toBeNull();await c.connect();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('a stalled service response body times out, clears authority, and cannot publish a late balance',async()=>{
  const c=connect(250);await c.connect();await c.accept(c.snapshot().service!.version);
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
  await expect(c.accept(c.snapshot().service!.version)).rejects.toThrow('synthetic-lost-response');expect(c.snapshot().phase).toBe('error');
  await c.retry();expect(c.snapshot()).toMatchObject({phase:'ready',allowance:{remaining:3,total:3}});await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
  expect(controller.snapshot().session!.snapshot.profileId).toBe(owner);
});
test('candidate monthly free grant at the renewal boundary is a single new3 grant across token/session refreshes',async()=>{
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
  const h=await c.client.gatewayHeaders(),authority=await service.authenticate(h.Authorization,h['X-Verory-Account-Session'],h['X-Verory-Firebase-Token']);
  try{ledger.reserve(authority.principal,'synthetic-first-window','a'.repeat(64));ledger.complete(authority.principal,'synthetic-first-window','res_'+'b'.repeat(32),'b'.repeat(64));}finally{authority.dispose();}
  expect((await c.client.allowance()).remaining).toBe(2);now=c.snapshot().allowance!.renewsAtMs;
  // Synthetic Integrity proof renewal only; no real grant or device API call.
  const id='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(id);
  install=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId:id,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await c.connect();expect(c.snapshot().allowance?.remaining).toBe(3);await c.retry();expect(c.snapshot().allowance?.remaining).toBe(3);
});
test('missing Publisher after prior paid rights withholds them and cannot silently issue an extra free allowance',async()=>{
  await stop();await start(true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
  await c.client.request('/api/v1/billing/verify',{purchaseToken:'fixture-token'});await c.connect();expect(c.snapshot().allowance?.plan).toBe('paid');
  await stop();await start(false);await expect(c.connect()).rejects.toThrow('BILLING_UNAVAILABLE');expect(c.snapshot()).toMatchObject({phase:'error',allowance:null});
});
test('partial billing setup or missing candidate policy decision fails before any server mount',()=>{
  expect(()=>createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,policy})).toThrow('BILLING_CONFIGURATION_INVALID');
  expect(()=>createAccountGatewayComposition({accounts:service,participation,allowances:ledger,candidatePolicyId:'unapproved' as any})).toThrow('ACCOUNT_POLICY_DECISION_REQUIRED');
});
test('account transports use the captured account server origin even when the global install gateway points elsewhere',async()=>{
  const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
  const transport=new GatewayTransport({session:controller.snapshot().session!,gatewayBaseUrl:'https://production.example.invalid'});
  expect(transport.url('/api/v1/generate-answer')).toBe(origin+'/api/v1/generate-answer');
});
test('composed candidate never activates or charges the generic practice-analysis workflow',async()=>{
  await stop();await start(false,true);const c=connect();await c.connect();await c.accept(c.snapshot().service!.version);
  const response=await fetch(base+'/api/v1/analyze-practice',{method:'POST',headers:{...await c.client.gatewayHeaders(),'Content-Type':'application/json','X-Verory-AI-Workflow':'practice_analysis'},body:'{}'});
  expect(response.status).toBe(503);expect(upstream).not.toHaveBeenCalled();expect((await c.client.allowance()).remaining).toBe(3);
});

test('isolated canary rejects forged paid callbacks and direct AI after relaunch without minting or consuming permission',async()=>{
  await stop();await start(false,false,false,true);const c=connect(undefined,true);
  await c.connect();await c.accept(c.snapshot().service!.version);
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
