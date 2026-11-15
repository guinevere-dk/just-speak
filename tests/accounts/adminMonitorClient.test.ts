import {randomUUID} from 'crypto';
import {vaultFixture,accountA} from './fixture';
import {AccountCommerceClient} from '../../src/accounts/accountCommerceClient';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
import {adminMonitorV2Fixture,adminAutomationBudgetFixture} from '../helpers/adminBudget';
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
test('v2 carries only aggregate disk observations and rejects a false normal alert',async()=>{
 const status=adminMonitorV2Fixture();Object.assign(status.budget.infrastructure,{diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent',mountPath:'synthetic-private-path'});
 fetcher.mockResolvedValueOnce(new Response(JSON.stringify(status)));const view=await client.operationsStatusV2();
 expect(view.budget.infrastructure).toMatchObject({diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent'});expect(JSON.stringify(view)).not.toContain('synthetic-private-path');
 status.budget.infrastructure.diskAlert='none';fetcher.mockResolvedValueOnce(new Response(JSON.stringify(status)));await expect(client.operationsStatusV2()).rejects.toThrow('OPERATIONS_RESPONSE_INVALID');
});
test('v2 is explicitly requested and policy updates use PATCH with a unique change id and no automatic replay',async()=>{
 fetcher.mockResolvedValue(new Response(JSON.stringify(adminMonitorV2Fixture())));
 expect((await client.operationsStatusV2()).version).toBe(2);expect(fetcher.mock.calls.at(-1)![0]).toContain('/operations/status?version=2');
 fetcher.mockResolvedValueOnce(new Response(JSON.stringify(adminMonitorV2Fixture())));
 await client.operationsUpdatePolicy({expectedRevision:3,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,totalMonthlyBudgetKrw:400000});
 const [url,opts]=fetcher.mock.calls.at(-1)!;expect(url).toContain('/operations/budget-policy');expect(opts.method).toBe('PATCH');expect(JSON.parse(opts.body)).toEqual({expectedRevision:3,changeId:expect.stringMatching(/^areq_/),freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,totalMonthlyBudgetKrw:400000});
 fetcher.mockResolvedValueOnce(new Response(JSON.stringify({error_code:'OPERATIONS_REAUTH_REQUIRED'}),{status:403}));const before=fetcher.mock.calls.length;
 await expect(client.operationsControl({expectedRevision:3,action:'stop'})).rejects.toMatchObject({code:'OPERATIONS_REAUTH_REQUIRED'});expect(fetcher).toHaveBeenCalledTimes(before+1);
});

test('trial commands carry bounded settings without an account selector and use new idempotency ids',async()=>{
 fetcher.mockImplementation(async()=>new Response(JSON.stringify(adminAutomationBudgetFixture())));
 await client.operationsTrial({expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15});
 const [url,start]=fetcher.mock.calls.at(-1)!;
 expect(url).toBe('https://synthetic.invalid/api/v1/account/operations/budget-trial');expect(start.method).toBe('POST');
 const first=JSON.parse(start.body);expect(first).toEqual({expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15,changeId:expect.stringMatching(/^areq_/)});
 await client.operationsTrial({expectedRevision:4,action:'stop'});const stop=JSON.parse(fetcher.mock.calls.at(-1)![1].body);
 expect(stop).toEqual({expectedRevision:4,action:'stop',changeId:expect.stringMatching(/^areq_/)});expect(stop.changeId).not.toBe(first.changeId);
});

test.each([
 {expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15,accountId:'another-account'},
 {expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:61},
 {expectedRevision:3,action:'start',budgetKrw:0,durationMinutes:15},
 {expectedRevision:3,action:'stop',budgetKrw:1600},
])('invalid trial payload fails locally before authentication or network (%j)',async(change)=>{
 const before=fetcher.mock.calls.length;
 await expect(client.operationsTrial(change as any)).rejects.toThrow('OPERATIONS_REQUEST_INVALID');expect(fetcher).toHaveBeenCalledTimes(before);
});

test('trial write preserves no-replay and session invalidation boundaries',async()=>{
 fetcher.mockResolvedValueOnce(new Response(JSON.stringify({error_code:'OPERATIONS_CONFLICT'}),{status:409}));const before=fetcher.mock.calls.length;
 await expect(client.operationsTrial({expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15})).rejects.toMatchObject({code:'OPERATIONS_CONFLICT'});
 expect(fetcher).toHaveBeenCalledTimes(before+1);
 let finish!:(v:Response)=>void;fetcher.mockImplementationOnce(()=>new Promise(r=>finish=r));
 const pending=client.operationsTrial({expectedRevision:3,action:'stop'}),rejected=expect(pending).rejects.toThrow('VAULT_SESSION_STALE');
 while(!finish)await Promise.resolve();vault.invalidate();finish(new Response(JSON.stringify(adminAutomationBudgetFixture())));await rejected;
});
