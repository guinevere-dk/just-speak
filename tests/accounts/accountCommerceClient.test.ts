import { randomUUID } from 'crypto';
import { vaultFixture,accountA } from './fixture';
import { AccountCommerceClient } from '../../src/accounts/accountCommerceClient';
import type { VaultSession } from '../../src/accounts/localVaultCoordinator';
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
afterEach(()=>{client.dispose();f.close();});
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
