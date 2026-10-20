import {randomUUID} from 'crypto';
import {vaultFixture,accountA} from './fixture';
import {AccountCommerceClient} from '../../src/accounts/accountCommerceClient';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
let f:Awaited<ReturnType<typeof vaultFixture>>,vault:VaultSession,client:AccountCommerceClient,fetcher:jest.Mock;
beforeEach(async()=>{
 f=await vaultFixture();const g=await f.storage.registry.guest();vault=await f.coordinator.login(accountA,{kind:'separate',expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:await f.storage.registry.guestRecordCount()});
 const principal={account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'fixture-account'},session:{accountId:'fixture-account',sessionId:'fixture-session',expiresAtMs:Date.now()+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)};
 fetcher=jest.fn(async(url:string,opts:RequestInit)=>{const body=opts.body?JSON.parse(opts.body as string):null;return new Response(JSON.stringify(url.endsWith('/challenge')?{requestId:body.request_id,revision:0,installSessionId:'install_fixture'}:url.endsWith('/session')?{requestId:body.request_id,sessionToken:'vas_'+'b'.repeat(43),principal}:{admin:true}));});
 client=new AccountCommerceClient(vault,{...accountA,email:null},{baseUrl:'https://synthetic.invalid',getInstallToken:async()=>'jmb_'+'a'.repeat(43),getIdToken:async()=>'synthetic-id-token',newRequestId:()=>'areq_'+randomUUID(),fetch:fetcher});await client.connect();
});
afterEach(()=>{client.dispose();f.close();});
test('capability read carries both account and install credentials and only a literal server boolean is accepted',async()=>{
 expect(await client.operationsAccess()).toBe(true);const [url,opts]=fetcher.mock.calls.at(-1)!;expect(url).toBe('https://synthetic.invalid/api/v1/account/operations/access');expect(opts).toMatchObject({method:'GET',redirect:'error',headers:{Authorization:'Bearer jmb_'+'a'.repeat(43),'X-Verory-Account-Session':'vas_'+'b'.repeat(43),'X-Verory-Firebase-Token':'synthetic-id-token'}});
 fetcher.mockResolvedValueOnce(new Response('{"admin":"true"}'));await expect(client.operationsAccess()).rejects.toThrow('OPERATIONS_RESPONSE_INVALID');
});
test('delayed financial response is rejected after vault logout and raw financial payload is never retained',async()=>{
 let finish!:(v:Response)=>void;fetcher.mockImplementationOnce(()=>new Promise(r=>finish=r));const pending=client.operationsStatus(),denied=expect(pending).rejects.toThrow('VAULT_SESSION_STALE');while(!finish)await Promise.resolve();vault.invalidate();finish(new Response('{"costs":{"total":999}}'));await denied;expect(client.sessionKey()).toBeNull();
});
test('malformed or foreign provider-shaped response never masquerades as a valid operations view',async()=>{
 fetcher.mockResolvedValueOnce(new Response('{"amount":{"currency":"usd","value":1234}}'));await expect(client.operationsStatus()).rejects.toThrow('OPERATIONS_RESPONSE_INVALID');
});
