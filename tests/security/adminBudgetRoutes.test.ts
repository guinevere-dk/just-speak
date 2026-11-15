import {createServer,Server} from 'http';
import {createAccountRouteHandler} from '../../src/server/accounts/accountRoutes';
import {AdminMonitor,AdminBudgetCommandError,adminIdentityHash,operationsConfiguration} from '../../src/server/admin/adminMonitor';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {ADMIN_MONITOR_STATUS,ADMIN_MONITOR_STATUS_V2,ADMIN_BUDGET_POLICY,ADMIN_AI_CONTROL,ADMIN_BUDGET_TRIAL,captureAdminMonitorV2,captureAdminBudgetChange} from '../../src/config/adminMonitor';
import {adminBudgetFixture,adminMonitorV2Fixture} from '../helpers/adminBudget';
import {listenLocalHttp} from '../helpers/localHttp';
let server:Server,base:string,authority:any,controller:any,monitor:AdminMonitor;
const headers={Authorization:'Bearer synthetic-install','X-Verory-Account-Session':'synthetic-session','X-Verory-Firebase-Token':'synthetic-firebase','Content-Type':'application/json'};
beforeEach(async()=>{
 authority={principal:{account:{identity:{provider:'firebase',issuer:'https://securetoken.google.com/verory',subject:'owner-fixture',accountId:'acct_synthetic_owner'}}},authenticatedAtMs:Date.now(),assertCurrent:jest.fn(),revalidate:jest.fn(async()=>true),dispose:jest.fn()};
 controller={snapshot:jest.fn(async()=>adminBudgetFixture()),updatePolicy:jest.fn(async(_c,a)=>{a.assertCurrent();return adminBudgetFixture();}),control:jest.fn(async(_c,a)=>{a.assertCurrent();return adminBudgetFixture();})};
 controller.trial=jest.fn(async(_c,a)=>{a.assertCurrent();return adminBudgetFixture();});
 const hash=adminIdentityHash(authority.principal)!;
 monitor=new AdminMonitor([hash],{read:()=>({collectionStartedAtMs:Date.now()-1000,operationsUpdatedAtMs:null,operationsDegraded:false,days:[]})} as any,new OpenAiCosts(null),Date.now,controller,hash);
 const handler=createAccountRouteHandler({authenticate:jest.fn(async()=>authority)} as any,undefined,undefined,undefined,monitor);
 server=createServer((req,res)=>void handler(req,res));base=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));});
const request=(path:string,method:string,body:unknown)=>fetch(base+path,{method,headers,body:JSON.stringify(body)});
test('v1 stays v1; owner explicitly requests sanitized v2 and no email grants authority',async()=>{
 expect((await (await fetch(base+ADMIN_MONITOR_STATUS,{headers})).json()).version).toBe(1);
 const response=await fetch(base+ADMIN_MONITOR_STATUS_V2,{headers}),body=await response.json();expect(response.status).toBe(200);expect(body.version).toBe(2);expect(body.budget.policy.freeMonthlyBudgetKrw).toBe(200000);expect(response.headers.get('cache-control')).toBe('no-store');
 authority.principal.account.identity.subject='different';authority.principal.account.identity.email='support.dksoft@gmail.com';
 expect((await fetch(base+ADMIN_MONITOR_STATUS_V2,{headers})).status).toBe(403);expect(controller.snapshot).toHaveBeenCalledTimes(1);
});
test('mutations need recent server-verified authentication and exact payload, never body auth claims',async()=>{
 const change={expectedRevision:3,changeId:'synthetic-change-00001',action:'stop'};
 authority.authenticatedAtMs=Date.now()-300001;expect((await request(ADMIN_AI_CONTROL,'POST',change)).status).toBe(403);expect(controller.control).not.toHaveBeenCalled();
 authority.authenticatedAtMs=Date.now();expect((await request(ADMIN_AI_CONTROL,'POST',{...change,authenticatedAtMs:Date.now()})).status).toBe(400);expect(controller.control).not.toHaveBeenCalled();
 const response=await request(ADMIN_AI_CONTROL,'POST',change);expect(response.status).toBe(200);expect(controller.control).toHaveBeenCalledTimes(1);expect(controller.control.mock.calls[0][0]).toEqual(change);expect(controller.control.mock.calls[0][1].identitySha256).toBe(adminIdentityHash(authority.principal));expect(authority.revalidate).toHaveBeenCalledTimes(2);
});
test('revocation before mutation blocks publication; conflict is safe and preserves revision semantics',async()=>{
 const change={expectedRevision:3,changeId:'synthetic-change-00002',freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:400000,safetyBufferBps:2500};
 authority.revalidate.mockResolvedValue(false);expect((await request(ADMIN_BUDGET_POLICY,'PATCH',change)).status).toBe(401);expect(controller.updatePolicy).not.toHaveBeenCalled();
 authority.revalidate.mockResolvedValue(true);controller.updatePolicy.mockRejectedValue(new AdminBudgetCommandError('OPERATIONS_CONFLICT'));
 const response=await request(ADMIN_BUDGET_POLICY,'PATCH',change);expect(response.status).toBe(409);expect(await response.json()).toEqual({error_code:'OPERATIONS_CONFLICT'});
});

test('trial account identity is derived from the authenticated server principal, not a request claim',async()=>{
 const change={expectedRevision:3,changeId:'synthetic-trial-start-01',action:'start',budgetKrw:100,durationMinutes:5};
 for(const claims of [{accountId:'another-account'},{email:'support.dksoft@gmail.com'},{identitySha256:'a'.repeat(64)}])
  expect((await request(ADMIN_BUDGET_TRIAL,'POST',{...change,...claims})).status).toBe(400);
 expect(controller.trial).not.toHaveBeenCalled();
 const response=await request(ADMIN_BUDGET_TRIAL,'POST',change);expect(response.status).toBe(200);
 expect(controller.trial.mock.calls[0][0]).toEqual(change);
 expect(controller.trial.mock.calls[0][1]).toMatchObject({accountId:'acct_synthetic_owner',identitySha256:adminIdentityHash(authority.principal)});
});

test('trial mutation rejects stale authorization, non-owner, wrong method and missing account identity',async()=>{
 const change={expectedRevision:3,changeId:'synthetic-trial-stop-01',action:'stop'};
 authority.authenticatedAtMs=Date.now()-300001;expect((await request(ADMIN_BUDGET_TRIAL,'POST',change)).status).toBe(403);
 authority.authenticatedAtMs=Date.now();authority.principal.account.identity.subject='another-user';expect((await request(ADMIN_BUDGET_TRIAL,'POST',change)).status).toBe(403);
 authority.principal.account.identity.subject='owner-fixture';expect((await request(ADMIN_BUDGET_TRIAL,'PATCH',change)).status).toBe(400);
 delete authority.principal.account.identity.accountId;expect((await request(ADMIN_BUDGET_TRIAL,'POST',change)).status).toBe(503);expect(controller.trial).not.toHaveBeenCalled();
});
test('single-owner mode rejects extra administrator identities; legacy configuration remains valid',()=>{
 const hash=adminIdentityHash(authority.principal)!,env={VERORY_OPERATIONS_ENABLED:'1',VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON:JSON.stringify([hash]),VERORY_OPERATIONS_OWNER_IDENTITY_SHA256:hash};
 expect(operationsConfiguration(env)?.ownerIdentitySha256).toBe(hash);
 expect(()=>operationsConfiguration({...env,VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON:JSON.stringify([hash,'a'.repeat(64)])})).toThrow();
 expect(operationsConfiguration({VERORY_OPERATIONS_ENABLED:'1',VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON:JSON.stringify([hash,'a'.repeat(64)])})?.identities).toHaveLength(2);
});
test('DTO strips unknown fields and rejects negative, stale-fresh and malformed control data',()=>{
 const sample=adminMonitorV2Fixture(),raw={...sample,secret:'private',budget:{...sample.budget,secret:'private',policy:{...sample.budget.policy,ownerUid:'private'}}};
 expect(JSON.stringify(captureAdminMonitorV2(raw))).not.toContain('private');
 expect(()=>captureAdminMonitorV2({...sample,budget:{...sample.budget,costs:{...sample.budget.costs,reservedMicros:-1}}})).toThrow();
 expect(()=>captureAdminMonitorV2({...sample,budget:{...sample.budget,infrastructure:{...sample.budget.infrastructure,expiresAtMs:sample.generatedAtMs}}})).toThrow();
 expect(()=>captureAdminBudgetChange({expectedRevision:3,changeId:'synthetic-change-00001',action:'ignore'},'control')).toThrow();
});

test('optional observed provider state and test projection are sanitized without asserting applied status',()=>{
 const sample=adminMonitorV2Fixture();
 expect(captureAdminMonitorV2(sample).budget.provider).toBeUndefined();
 expect(captureAdminMonitorV2(sample).budget.costs.testPurchaseProjectedMicros).toBeUndefined();
 const provider={observedAtMs:sample.generatedAtMs,thresholdMicros:20000000,enforcement:'inactive' as const};
 const parsed=captureAdminMonitorV2({...sample,budget:{...sample.budget,provider:{...provider,token:'synthetic-secret'},costs:{...sample.budget.costs,testPurchaseProjectedMicros:500000,owner:'synthetic-secret'}}}).budget;
 expect(parsed.provider).toEqual(provider);expect(parsed.costs.testPurchaseProjectedMicros).toBe(500000);
 expect(parsed.limits.projectStatus).toBe('unavailable');expect(parsed.limits.appliedProjectLimitMicros).toBeNull();
 expect(JSON.stringify(parsed)).not.toContain('synthetic-secret');
 for(const invalid of [{...provider,observedAtMs:sample.generatedAtMs+1},{...provider,thresholdMicros:-1},{...provider,enforcement:'synthetic-secret'},{...provider,observedAtMs:null},{...provider,thresholdMicros:null}]){
  expect(()=>captureAdminMonitorV2({...sample,budget:{...sample.budget,provider:invalid}})).toThrow();
 }
 for(const value of [-1,Number.MAX_SAFE_INTEGER+1,'synthetic-secret',undefined])expect(()=>captureAdminMonitorV2({...sample,budget:{...sample.budget,costs:{...sample.budget.costs,testPurchaseProjectedMicros:value}}})).toThrow();
});
