import {randomUUID} from 'crypto';
import {vaultFixture,accountA} from './fixture';
import {AccountCommerceClient} from '../../src/accounts/accountCommerceClient';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
import {adminMonitorV2Fixture,adminAutomationBudgetFixture} from '../helpers/adminBudget';
let f:Awaited<ReturnType<typeof vaultFixture>>,vault:VaultSession,client:AccountCommerceClient,fetcher:jest.Mock,newRequestId:jest.Mock;
beforeEach(async()=>{
 f=await vaultFixture();const g=await f.storage.registry.guest();vault=await f.coordinator.login(accountA,{kind:'separate',expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:await f.storage.registry.guestRecordCount()});
 const principal={account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'fixture-account'},session:{accountId:'fixture-account',sessionId:'fixture-session',expiresAtMs:Date.now()+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)};
 fetcher=jest.fn(async(url:string,opts:RequestInit)=>{const body=opts.body?JSON.parse(opts.body as string):null;return new Response(JSON.stringify(url.endsWith('/challenge')?{requestId:body.request_id,revision:0,installSessionId:'install_fixture'}:url.endsWith('/session')?{requestId:body.request_id,sessionToken:'vas_'+'b'.repeat(43),principal}:{admin:true}));});
 // Android AppBuildInfo.accountRequestId is a Promise-based native method.
 newRequestId=jest.fn(async()=>'areq_'+randomUUID());
 client=new AccountCommerceClient(vault,{...accountA,email:null},{baseUrl:'https://synthetic.invalid',getInstallToken:async()=>'jmb_'+'a'.repeat(43),getIdToken:async()=>'synthetic-id-token',newRequestId,fetch:fetcher});await client.connect();
});
afterEach(()=>{client.dispose();f.close();});

test.each(['policy','control','trial'] as const)('Android asynchronous request ID is awaited before a single %s command',async kind=>{
 let resolveId!:(id:string)=>void;newRequestId.mockImplementationOnce(()=>new Promise<string>(resolve=>{resolveId=resolve;}));
 fetcher.mockImplementation(async()=>new Response(JSON.stringify(adminAutomationBudgetFixture())));
 const before=fetcher.mock.calls.length;
 const pending=kind==='policy'?client.operationsUpdatePolicy({expectedRevision:3,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,totalMonthlyBudgetKrw:400000}):kind==='control'?client.operationsControl({expectedRevision:3,action:'resume'}):client.operationsTrial({expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15});
 for(let i=0;i<10;i++)await Promise.resolve();
 expect(resolveId).toBeDefined();expect(fetcher).toHaveBeenCalledTimes(before);
 const id='areq_'+randomUUID();resolveId(id);await pending;
 expect(fetcher).toHaveBeenCalledTimes(before+1);
 expect(JSON.parse(fetcher.mock.calls.at(-1)![1].body).changeId).toBe(id);
});

test('a delayed native ID cannot dispatch after logout',async()=>{
 let resolveId!:(id:string)=>void;newRequestId.mockImplementationOnce(()=>new Promise<string>(resolve=>{resolveId=resolve;}));
 const before=fetcher.mock.calls.length,pending=client.operationsControl({expectedRevision:3,action:'resume'}),rejected=expect(pending).rejects.toThrow('VAULT_SESSION_STALE');
 for(let i=0;i<10;i++)await Promise.resolve();
 expect(resolveId).toBeDefined();vault.invalidate();resolveId('areq_'+randomUUID());await rejected;
 // Invalidating an authenticated vault may send the existing logout cleanup.
 // It must never dispatch the delayed administrator command.
 expect(fetcher.mock.calls.slice(before).map(([url])=>url)).toEqual(['https://synthetic.invalid/api/v1/account/logout']);
});

test('native ID rejection or invalid value sends no command and is not retried',async()=>{
 const before=fetcher.mock.calls.length;
 newRequestId.mockRejectedValueOnce(Error('synthetic-native-id-failure'));
 await expect(client.operationsControl({expectedRevision:3,action:'resume'})).rejects.toThrow('synthetic-native-id-failure');
 newRequestId.mockResolvedValueOnce('invalid');
 await expect(client.operationsControl({expectedRevision:3,action:'resume'})).rejects.toThrow('OPERATIONS_REQUEST_INVALID');
 expect(fetcher).toHaveBeenCalledTimes(before);
});

test('synchronous request ID remains supported and caller mutation cannot alter a waiting command',async()=>{
 fetcher.mockImplementation(async()=>new Response(JSON.stringify(adminAutomationBudgetFixture())));
 newRequestId.mockImplementationOnce(()=>'areq_'+randomUUID());
 await client.operationsControl({expectedRevision:3,action:'stop'});
 let resolveId!:(id:string)=>void;newRequestId.mockImplementationOnce(()=>new Promise<string>(resolve=>{resolveId=resolve;}));
 const change={expectedRevision:3,action:'resume' as 'resume'|'stop'},pending=client.operationsControl(change);
 for(let i=0;i<10;i++)await Promise.resolve();change.action='stop';change.expectedRevision=100;resolveId('areq_'+randomUUID());await pending;
 expect(JSON.parse(fetcher.mock.calls.at(-1)![1].body)).toMatchObject({expectedRevision:3,action:'resume'});
});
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
