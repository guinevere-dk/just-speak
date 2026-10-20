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
import {createAccountGatewayComposition,CANDIDATE_ACCOUNT_POLICY_ID} from '../../src/server/accounts/accountGatewayComposition';
import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {betaGenerationInput} from '../helpers/closedBeta';
import {listenLocalHttp} from '../helpers/localHttp';

// Explicit synthetic authentication/provider responses, real SQLite/session/HTTP
// logic. The suite's fetch boundary permits loopback only; no Firebase or Play calls.
let root:string,now:number,base:string,install:string;
let beta:BetaStore,accounts:SqliteAccountStore,service:AccountSessionService;
let ledger:SqliteAllowanceLedger,results:SqliteAccountAiResults,participation:SqliteAccountServiceParticipation;
let server:Server|undefined,issued:IssuedServerAccountSession,headers:Record<string,string>,upstream:jest.Mock;
const tokenA='synthetic-quota-account-A',tokenB='synthetic-quota-account-B';
function openStores(){
  beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now));
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,39),60000,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  service=new AccountSessionService(accounts,{verify:async token=>{
    if(token!==tokenA&&token!==tokenB)throw Error('synthetic identity rejected');
    return {issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000};
  }},header=>beta.accountInstallProof(header),()=>now);
}
function closeStores(){participation.close();results.close();ledger.close();accounts.close();beta.close();}
async function start(){
  const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=200;safety.perTokenConcurrency=3;safety.globalConcurrency=5;
  const accountParts=createAccountGatewayComposition({accounts:service,allowances:ledger,participation,results,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,now:()=>now});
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
  root=mkdtempSync(join(tmpdir(),'verory-quota-lifecycle-'));now=Date.UTC(2026,9,17,9);upstream=jest.fn(mockBetaUpstream);openStores();
  const installId='jmi_'+randomBytes(32).toString('base64url'),challenge=beta.createPlayChallenge(installId);
  install=beta.completePlayBootstrap({challengeId:challenge.challenge_id,installId,nonce:challenge.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;
  await login(tokenA,true);await start();
});
afterEach(async()=>{
  await stop();closeStores();
  const target=resolve(root),temporary=resolve(tmpdir());
  if(!target.startsWith(temporary+'\\')&&!target.startsWith(temporary+'/'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  if(!target.split(/[\\/]/).at(-1)?.startsWith('verory-quota-lifecycle-'))throw Error('UNEXPECTED_TEST_TEMP_PATH');
  rmSync(target,{recursive:true,force:true});
});

test('free3 exhaustion survives logout, reauthentication, repeated enrollment and reopening every server store',async()=>{
  expect(await balance()).toMatchObject({plan:'free',total:3,remaining:3});
  let retained:unknown;
  for(let i=0;i<3;i++){const response=await generate('synthetic-used-'+i);expect(response.status).toBe(200);if(i===0)retained=await response.json();}
  const originalAccount=issued.principal.account.identity.accountId,originalSession=issued.principal.account.session.sessionId;
  expect(await balance()).toMatchObject({plan:'free',total:3,remaining:0,exhausted:true});
  const oldHeaders={...headers};service.logout(headers.Authorization,issued.requestId);
  const revoked=await generate('synthetic-after-logout',oldHeaders);expect(revoked.status).toBe(403);expect(await revoked.json()).toMatchObject({error_code:'AUTH_REVOKED'});
  await login();
  expect(issued.principal.account.identity.accountId).toBe(originalAccount);
  expect(issued.principal.account.session.sessionId).not.toBe(originalSession);
  for(let i=0;i<3;i++)ledger.enroll(issued.principal);
  expect(await balance()).toMatchObject({remaining:0,exhausted:true});
  const denied=await generate('synthetic-fourth');expect(denied.status).toBe(429);
  expect(await denied.json()).toMatchObject({error_code:'ACCOUNT_ALLOWANCE_EXHAUSTED'});
  await stop();closeStores();openStores();await start();await login();
  expect(issued.principal.account.identity.accountId).toBe(originalAccount);
  expect(participation.status(issued.principal).accepted).toBe(true);
  expect(await balance()).toMatchObject({remaining:0,exhausted:true});
  expect((await generate('synthetic-after-restart')).status).toBe(429);
  // A paid-for result can still be recovered at zero without granting or charging.
  const replay=await generate('synthetic-used-0');expect(replay.status).toBe(200);expect(await replay.json()).toEqual(retained);
  expect(await balance()).toMatchObject({remaining:0,total:3});expect(upstream).toHaveBeenCalledTimes(3);
});

test('guest gets no account AI grant and switching to another verified identity cannot reset the exhausted original account',async()=>{
  for(let i=0;i<3;i++)expect((await generate('synthetic-account-A-'+i)).status).toBe(200);
  const originalAccount=issued.principal.account.identity.accountId;
  service.logout(headers.Authorization,issued.requestId);
  const guestHeaders={Authorization:headers.Authorization,'X-Verory-AI-Workflow':'answer_generation','Content-Type':'application/json'};
  const guest=await generate('synthetic-guest-attempt',guestHeaders);expect(guest.status).toBe(401);
  expect(await guest.json()).toMatchObject({error_code:'AUTH_REQUIRED'});
  const guestBalance=await fetch(base+'/api/v1/billing/allowance',{headers:guestHeaders});expect(guestBalance.status).not.toBe(200);
  expect(upstream).toHaveBeenCalledTimes(3);
  await login(tokenB,true);expect(issued.principal.account.identity.accountId).not.toBe(originalAccount);
  expect(await balance()).toMatchObject({plan:'free',remaining:3,total:3});
  expect((await generate('synthetic-account-B-first')).status).toBe(200);expect(await balance()).toMatchObject({remaining:2});
  service.logout(headers.Authorization,issued.requestId);await login(tokenA);
  expect(issued.principal.account.identity.accountId).toBe(originalAccount);
  expect(await balance()).toMatchObject({remaining:0,total:3});expect((await generate('synthetic-account-A-extra')).status).toBe(429);
  expect(upstream).toHaveBeenCalledTimes(4);
});

