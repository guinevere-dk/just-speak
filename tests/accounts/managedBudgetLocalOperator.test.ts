import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {AccountSessionService} from '../../src/server/accounts/accountSessionService';
import {AdminMonitor,adminIdentityHash} from '../../src/server/admin/adminMonitor';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {createManagedBudgetLocalOperator} from '../../src/server/accounts/managedBudgetLocalOperator';
import type {TrustedLocalBudgetMaintenance} from '../../src/server/accounts/accountVerificationRuntime';
import {openManagedBudgetRuntime,managedBaselinePrepareDigest} from '../../src/server/accounts/managedBudgetRuntime';
import type {ManagedBaselinePreparation,ManagedBaselinePrepareRequest} from '../../src/server/accounts/managedBudgetRuntime';
import {managedBaselineApprovalDigest} from '../../src/server/accounts/managedAiBudget';
import type {ManagedBaselineApproval} from '../../src/server/accounts/managedAiBudget';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';

const credentials={authorization:'Bearer synthetic-install',sessionToken:'synthetic-session-secret',firebaseToken:'synthetic-firebase-secret'};
const realClosers:Array<()=>void>=[];
afterEach(()=>{jest.useRealTimers();while(realClosers.length)realClosers.pop()!();});
function fixture(realBudget=false){
 let now=Date.UTC(2026,10,16,2),authAt=now,open=true,revoked=false,identitySubject='synthetic-owner',identityIssuer='https://securetoken.google.com/verory';
 const principal={account:{kind:'signed_in' as const,identity:{accountId:'acct_synthetic_owner',provider:'firebase' as const,issuer:identityIssuer,subject:identitySubject},session:{sessionId:'session_synthetic',accountId:'acct_synthetic_owner',expiresAtMs:now+3600000,revoked:false as const}},obfuscatedAccountId:'synthetic-obfuscated'};
 const owner=adminIdentityHash(principal)!,project='proj_synthetic_local';
 const proof={tokenId:'synthetic-install',sessionId:'synthetic-install-session',expiresAtMs:now+3600000};
 const store={authenticate:jest.fn((_p:unknown,token:string)=>{if(revoked||token!==credentials.sessionToken)throw Error('SYNTHETIC_SESSION_SECRET');return {principal};})};
 let verifying:undefined|(()=>Promise<void>);
 const verifier={verify:jest.fn(async(token:string)=>{if(verifying)await verifying();if(token!==credentials.firebaseToken)throw Error('SYNTHETIC_FIREBASE_SECRET');return {provider:'firebase' as const,issuer:identityIssuer,subject:identitySubject,expiresAtMs:now+3600000,authenticatedAtMs:authAt};})};
 const sessions=new AccountSessionService(store as any,verifier,header=>{if(header!==credentials.authorization)throw Error('SYNTHETIC_INSTALL_SECRET');return proof;},()=>now);
 const monitor=new AdminMonitor([owner],{} as any,new OpenAiCosts(null),()=>now,{} as any,owner);
 let binding={generation:'synthetic-generation',revision:1,projectId:project,ownerIdentitySha256:owner,utcMonth:'2026-11'};
 const prepares=jest.fn(async(request:ManagedBaselinePrepareRequest,actor:any)=>{actor.assertCurrent(managedBaselinePrepareDigest(request));return Object.freeze({version:1 as const,receiptId:'synthetic-preparation',projectId:project,ownerIdentitySha256:owner,generation:binding.generation,expectedRevision:binding.revision,utcMonth:binding.utcMonth,expectedMonthlyMicros:0,minimumMonthlyMicros:20000,providerObservationSha256:'a'.repeat(64),preparedAtMs:now,expiresAtMs:now+60000});});
 const reconciles=jest.fn(async(approval:ManagedBaselineApproval,actor:any,_receipt:ManagedBaselinePreparation)=>{actor.assertCurrent(managedBaselineApprovalDigest(approval));return {approvalSha256:managedBaselineApprovalDigest(approval),addedMicros:20000,monthlyBaselineMicros:20000,revision:2,state:'HOLD' as const};});
 let maintenance:TrustedLocalBudgetMaintenance={getBinding:()=>Object.freeze({...binding}),prepareProviderBaseline:prepares,reconcileProviderBaseline:reconciles};
 let managed:ReturnType<typeof openManagedBudgetRuntime>|undefined,reader=jest.fn(async()=>({status:'available' as const,currency:'usd' as const,periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,total:0.02,days:[{dateUtc:'2026-11-16',amount:0.02}]}));
 const network=jest.fn(async()=>{throw Error('SYNTHETIC_NETWORK_DENIED');});
 if(realBudget){
  // Fresh synthetic SQLite fixtures only; no existing DB, secrets, providers or
  // decoder process. Preserve the tiny fixtures rather than delete evidence.
  const root=mkdtempSync(join(tmpdir(),'managed-local-operator-'));
  const ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,37),()=>now);
  managed=openManagedBudgetRuntime({root,config:{policy:{totalMonthlyBudgetKrw:1000,freeMonthlyBudgetKrw:100,safetyBufferBps:2500,dailyLimitMicros:1000000,maxConcurrent:2},tariff:{validFromMs:now-1,validUntilMs:now+3600000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(root,'not-executed'),executableSha256:'a'.repeat(64)}},ledger,projectId:project,ownerIdentitySha256:owner,adminKey:'sk-admin-synthetic-only',inferenceKey:'sk-synthetic-inference-only',fetchImpl:network as any,gmailToken:async()=>{throw Error('SYNTHETIC_MAIL_DENIED');},infrastructure:{read:()=>({monthlyEstimateMicros:0,observedAtMs:now,expiresAtMs:now+3600000}),refresh:async()=>{}},providerCosts:reader,now:()=>now});
  const target=managed;
  maintenance={getBinding:()=>Object.freeze({...binding,generation:target.budget.generation,revision:target.budget.snapshot().policy.revision}),prepareProviderBaseline:target.prepareProviderBaseline,reconcileProviderBaseline:target.reconcileProviderBaseline};
  realClosers.push(()=>{target.close();ledger.close();});
 }
 const authenticate=jest.fn(sessions.authenticate.bind(sessions));
 const operator=createManagedBudgetLocalOperator({maintenance,authenticate,monitor,isOpen:()=>open,now:()=>now,timeoutMs:1000});
 realClosers.push(()=>operator.close());
 const request=():ManagedBaselinePrepareRequest=>{const b=maintenance.getBinding();return {version:1,requestId:'synthetic_prepare_0001',projectId:b.projectId,ownerIdentitySha256:b.ownerIdentitySha256,generation:b.generation,expectedRevision:b.revision,requestedAtMs:now,expiresAtMs:now+60000};};
 const prepare=()=>{const r=request();return operator.prepare(r,credentials,managedBaselinePrepareDigest(r));};
 const approval=(p:ManagedBaselinePreparation):ManagedBaselineApproval=>({version:1,changeId:'synthetic_approval_0001',generation:p.generation,expectedRevision:p.expectedRevision,projectId:p.projectId,ownerIdentitySha256:p.ownerIdentitySha256,utcMonth:p.utcMonth,expectedMonthlyMicros:p.expectedMonthlyMicros,minimumMonthlyMicros:p.minimumMonthlyMicros,providerObservationSha256:p.providerObservationSha256,approvedAtMs:now,expiresAtMs:p.expiresAtMs});
 return {operator,maintenance,managed,request,prepare,approval,authenticate,verifier,store,prepares,reconciles,reader,network,
  advance:(ms:number)=>{now+=ms;},authTime:(ms:number)=>{authAt=now+ms;},revoke:()=>{revoked=true;},wrongSubject:()=>{identitySubject='another-owner';},wrongIssuer:()=>{identityIssuer='https://not-trusted.invalid';},
  changeBinding:(value:Partial<typeof binding>)=>{binding={...binding,...value};},closeRuntime:()=>{open=false;operator.close();managed?.close();},blockVerify:(fn:()=>Promise<void>)=>{verifying=fn;},now:()=>now};
}

test('same existing session verifier authenticates and revalidates the owner before preparing; no actor input',async()=>{
 const f=fixture(),p=await f.prepare();expect(p.minimumMonthlyMicros).toBe(20000);expect(f.authenticate).toHaveBeenCalledTimes(1);expect(f.verifier.verify).toHaveBeenCalledTimes(2);expect(f.prepares).toHaveBeenCalledTimes(1);
 const a=f.approval(p);await expect(f.operator.reconcile(a,p,credentials,managedBaselineApprovalDigest(a))).resolves.toMatchObject({state:'HOLD'});
 expect(f.authenticate).toHaveBeenCalledTimes(2);expect(f.verifier.verify).toHaveBeenCalledTimes(4);expect(f.network).not.toHaveBeenCalled();
});
test.each(['install','session','firebase','subject','issuer','old','future','revoked'])('%s auth failure never reaches the budget or leaks credential errors',async kind=>{
 const f=fixture(),c={...credentials};if(kind==='install')c.authorization='Bearer wrong';if(kind==='session')c.sessionToken='wrong';if(kind==='firebase')c.firebaseToken='wrong';if(kind==='subject')f.wrongSubject();if(kind==='issuer')f.wrongIssuer();if(kind==='old')f.authTime(-300001);if(kind==='future')f.authTime(1);if(kind==='revoked')f.revoke();
 const r=f.request();await expect(f.operator.prepare(r,c,managedBaselinePrepareDigest(r))).rejects.toThrow(/^MANAGED_LOCAL_OPERATOR_/);expect(f.prepares).not.toHaveBeenCalled();
 try{await f.operator.prepare(r,c,managedBaselinePrepareDigest(r));}catch(e){expect(String(e)).not.toMatch(/SYNTHETIC_|synthetic-|sk-|proj_/);}
});
test('incorrect consent digest and extra credential fields reject before authentication',async()=>{
 const f=fixture(),r=f.request();await expect(f.operator.prepare(r,credentials,'f'.repeat(64))).rejects.toThrow('INVALID_REQUEST');
 await expect(f.operator.prepare(r,{...credentials,actor:'forged'} as any,managedBaselinePrepareDigest(r))).rejects.toThrow('INVALID_REQUEST');expect(f.authenticate).not.toHaveBeenCalled();
});
test.each(['generation','projectId','ownerIdentitySha256'])('changed %s binding during authentication cannot reach maintenance',async field=>{
 const f=fixture(),r=f.request();f.verifier.verify.mockImplementationOnce(async()=>{f.changeBinding({[field]:'changed'});return {provider:'firebase',issuer:'https://securetoken.google.com/verory',subject:'synthetic-owner',expiresAtMs:f.now()+3600000,authenticatedAtMs:f.now()};});
 await expect(f.operator.prepare(r,credentials,managedBaselinePrepareDigest(r))).rejects.toThrow('AUTH_REQUIRED');expect(f.prepares).not.toHaveBeenCalled();
});
test('owner revocation after revalidation and before the delegated write fails its synchronous fence',async()=>{
 const f=fixture();f.prepares.mockImplementationOnce(async(r,actor)=>{f.revoke();actor.assertCurrent(managedBaselinePrepareDigest(r));throw Error('MUST_NOT_WRITE');});
 await expect(f.prepare()).rejects.toThrow('MANAGED_LOCAL_OPERATOR_REJECTED');
});
test('timeout keeps mutation lane busy until late authentication settles and disposes without maintenance',async()=>{
 jest.useFakeTimers();const f=fixture();let release!:()=>void;f.blockVerify(()=>new Promise<void>(r=>release=r));const pending=f.prepare();const rejection=expect(pending).rejects.toThrow('TIMEOUT');await jest.advanceTimersByTimeAsync(1000);await rejection;
 await expect(f.prepare()).rejects.toThrow('BUSY');release();await jest.advanceTimersByTimeAsync(0);expect(f.prepares).not.toHaveBeenCalled();
 f.blockVerify(async()=>{});await expect(f.prepare()).resolves.toMatchObject({version:1});
});
test('close or abort during delayed authentication prevents a late operation',async()=>{
 const f=fixture();let release!:()=>void;f.blockVerify(()=>new Promise<void>(r=>release=r));const r=f.request(),abort=new AbortController(),pending=f.operator.prepare(r,credentials,managedBaselinePrepareDigest(r),abort.signal);const rejection=expect(pending).rejects.toThrow('CANCELLED');abort.abort();await rejection;release();await new Promise(resolve=>setImmediate(resolve));expect(f.prepares).not.toHaveBeenCalled();
 f.operator.close();expect(()=>f.operator.getBinding()).toThrow('UNAVAILABLE');await expect(f.prepare()).rejects.toThrow('UNAVAILABLE');
});
test('actual managed writer reconciles one immutable observation once and preserves HOLD and entitlement state',async()=>{
 const f=fixture(true),p=await f.prepare(),a=f.approval(p),digest=managedBaselineApprovalDigest(a);
 const first=await f.operator.reconcile(a,p,credentials,digest),second=await f.operator.reconcile(a,p,credentials,digest);
 expect(first).toEqual(second);expect(first.addedMicros).toBe(20000);expect(f.reader).toHaveBeenCalledTimes(1);expect(f.managed!.budget.snapshot().control.state).toBe('held');expect(f.managed!.budget.snapshot().costs.estimatedMicros).toBe(20000);expect(f.network).not.toHaveBeenCalled();
});
test('actual preparation cannot publish after local timeout while Costs is pending',async()=>{
 jest.useFakeTimers();const f=fixture(true),observation=await f.reader();let release!:(v:typeof observation)=>void;f.reader.mockImplementationOnce(()=>new Promise(r=>release=r));const pending=f.prepare(),rejection=expect(pending).rejects.toThrow('TIMEOUT');await jest.advanceTimersByTimeAsync(0);await jest.advanceTimersByTimeAsync(1000);await rejection;
 await expect(f.prepare()).rejects.toThrow('BUSY');release(observation);await jest.advanceTimersByTimeAsync(0);expect(f.managed!.budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.managed!.budget.snapshot().control.state).toBe('held');expect(f.network).not.toHaveBeenCalled();
});
