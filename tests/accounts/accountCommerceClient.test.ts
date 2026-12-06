import { randomUUID } from 'crypto';
import { vaultFixture,accountA } from './fixture';
import { AccountCommerceClient } from '../../src/accounts/accountCommerceClient';
import type { VaultSession } from '../../src/accounts/localVaultCoordinator';
import {activateGatewaySession,assertGatewayAccountConfigured,bindAccountGateway} from '../../src/accounts/gatewaySession';
import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {getSpeakingAllowance,ensureSpeakingAllowance} from '../../src/services/speakingAllowanceService';
let f:Awaited<ReturnType<typeof vaultFixture>>,vault:VaultSession,client:AccountCommerceClient,fetcher:jest.Mock;
const principal={account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'fixture-account'},session:{accountId:'fixture-account',sessionId:'fixture-session',expiresAtMs:Date.now()+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)};
beforeEach(async()=>{
  f=await vaultFixture();const g=await f.storage.registry.guest();vault=await f.coordinator.login(accountA,{kind:'separate',expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:await f.storage.registry.guestRecordCount()});
  fetcher=jest.fn(async(url:string,options:RequestInit)=>{
    const body=options.body?JSON.parse(options.body as string):null;
    const response=url.endsWith('/challenge')?{requestId:body.request_id,revision:0,installSessionId:'install_fixture'}:
      url.endsWith('/session')?{requestId:body.request_id,sessionToken:'vas_'+'b'.repeat(43),principal}:
      url.endsWith('/allowance')?{plan:'free',total:3,remaining:2,renewsAtMs:Date.now()+86400000,exhausted:false}:{available:false,products:[],subscriptions:[],obfuscatedAccountId:null};
    return new Response(JSON.stringify(response),{status:200});
  });
  client=new AccountCommerceClient(vault,{...accountA,email:null},{baseUrl:'https://fixture.invalid',getInstallToken:async()=>'jmb_'+'a'.repeat(43),getIdToken:async()=>'fixture-id-token',newRequestId:()=>Promise.resolve('areq_'+randomUUID()),fetch:fetcher});
});
afterEach(()=>{activateGatewaySession(null);client.dispose();f.close();});
test('verified account exchange attaches captured account AND install credentials; response only describes allowance',async()=>{
  await client.connect();expect(client.sessionKey()).toBe('fixture-session');expect(await client.allowance()).toMatchObject({remaining:2,total:3});
  const options=fetcher.mock.calls.at(-1)![1];expect(options.headers).toMatchObject({Authorization:'Bearer jmb_'+'a'.repeat(43),'X-Verory-Account-Session':'vas_'+'b'.repeat(43),'X-Verory-Firebase-Token':'fixture-id-token'});expect(options.redirect).toBe('error');
});
test('logout during delayed billing request aborts and suppresses the old account response',async()=>{
  await client.connect();let resolve!:(response:Response)=>void,signal!:AbortSignal;
  fetcher.mockImplementationOnce(async(_url:string,options:RequestInit)=>{signal=options.signal!;return new Promise<Response>(r=>resolve=r);});
  const work=client.request('/api/v1/billing/status');const denied=expect(work).rejects.toThrow('VAULT_SESSION_STALE');
  await new Promise(r=>setTimeout(r,0));vault.invalidate();expect(signal.aborted).toBe(true);resolve(new Response('{}'));await denied;expect(client.sessionKey()).toBeNull();
});
test('malformed unlimited/negative/expired response cannot become UI allowance',async()=>{
  await client.connect();for(const raw of [{plan:'paid',total:999999,remaining:999999,renewsAtMs:Date.now()+100000,exhausted:false},
    {plan:'free',total:3,remaining:-1,renewsAtMs:Date.now()+100000,exhausted:false},{plan:'free',total:3,remaining:1,renewsAtMs:0,exhausted:false}]){
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(raw)));await expect(client.allowance()).rejects.toThrow('BILLING_UNAVAILABLE');
  }
});
test('verified exchange binds the captured account transport; logout removes its authority',async()=>{
  expect(()=>assertGatewayAccountConfigured(vault)).toThrow('ACCOUNT_GATEWAY_NOT_CONFIGURED');
  expect(()=>bindAccountGateway(vault,client)).toThrow('ACCOUNT_GATEWAY_NOT_CONFIGURED');
  await client.connect();const unbind=bindAccountGateway(vault,client);activateGatewaySession(vault);
  const transport=new GatewayTransport({session:vault,gatewayBaseUrl:'https://fixture.invalid'});
  expect(await transport.headers()).toMatchObject({'X-Verory-Account-Session':'vas_'+'b'.repeat(43),'X-Verory-Firebase-Token':'fixture-id-token'});
  vault.invalidate();await expect(transport.headers()).rejects.toThrow('VAULT_SESSION_STALE');unbind();
});
test('account rejection does not revoke installation access, and account data cannot enter beta research routes',async()=>{
  await client.connect();const unbind=bindAccountGateway(vault,client);activateGatewaySession(vault);const mark=jest.fn();
  const transport=new GatewayTransport({session:vault,gatewayBaseUrl:'https://fixture.invalid',onAccessRejected:mark});
  await expect(transport.decode(401,JSON.stringify({error_code:'AUTH_REVOKED'}))).rejects.toMatchObject({code:'AUTH_REVOKED'});expect(mark).not.toHaveBeenCalled();
  const before=fetcher.mock.calls.length;await expect(transport.json('/api/v1/quality/case',{synthetic:'fixture'})).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  expect(fetcher).toHaveBeenCalledTimes(before);unbind();
});
test('speaking uses the bound account allowance, reports exhaustion, and never calls installation beta consent',async()=>{
  await client.connect();const unbind=bindAccountGateway(vault,client);activateGatewaySession(vault);
  expect(await getSpeakingAllowance()).toMatchObject({remaining:2,account:{plan:'free',total:3}});
  await ensureSpeakingAllowance();
  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({plan:'paid',total:33,remaining:0,renewsAtMs:Date.now()+86400000,exhausted:true})));
  await expect(ensureSpeakingAllowance()).rejects.toMatchObject({code:'ACCOUNT_ALLOWANCE_EXHAUSTED'});
  expect(fetcher.mock.calls.map(call=>call[0]).some(url=>url.includes('/beta/'))).toBe(false);unbind();
  await expect(getSpeakingAllowance()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
});
test('a delayed balance from the previous account epoch cannot update the speaking screen',async()=>{
  await client.connect();const unbind=bindAccountGateway(vault,client);activateGatewaySession(vault);
  let resolve!:(response:Response)=>void;
  fetcher.mockImplementationOnce(()=>new Promise<Response>(r=>resolve=r));
  const pending=getSpeakingAllowance(),denied=expect(pending).rejects.toThrow('VAULT_SESSION_STALE');
  await new Promise(r=>setTimeout(r,0));activateGatewaySession(null);
  resolve(new Response(JSON.stringify({plan:'free',total:3,remaining:2,renewsAtMs:Date.now()+86400000,exhausted:false})));await denied;unbind();
});
test('credit-packs allowance accepts bridge cutover freeRemaining up to 6 and still rejects 7+',async()=>{
  await client.connect();
  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({
    model:'credit-packs',plan:'free',total:6,remaining:5,freeRemaining:5,purchasedRemaining:0,
    reserved:1,available:4,refundDebt:0,exhausted:false,renewsAtMs:Date.now()+86400000,
  })));
  await expect(client.allowance()).resolves.toMatchObject({model:'credit-packs',freeRemaining:5,total:6,remaining:5,available:4});

  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({
    model:'credit-packs',plan:'paid',total:11,remaining:11,freeRemaining:6,purchasedRemaining:5,
    reserved:0,available:11,refundDebt:0,exhausted:false,renewsAtMs:Date.now()+86400000,
  })));
  await expect(client.allowance()).resolves.toMatchObject({model:'credit-packs',plan:'paid',freeRemaining:6,purchasedRemaining:5,total:11,remaining:11,available:11});

  fetcher.mockResolvedValueOnce(new Response(JSON.stringify({
    model:'credit-packs',plan:'free',total:7,remaining:7,freeRemaining:7,purchasedRemaining:0,
    reserved:0,available:7,refundDebt:0,exhausted:false,renewsAtMs:Date.now()+86400000,
  })));
  await expect(client.allowance()).rejects.toThrow('BILLING_UNAVAILABLE');
});
