import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {createManagedBudgetDeploymentController,decodeBudgetDeploymentFrame,openManagedBudgetDeploymentControl,prepareBudgetDeploymentLaunch} from '../../src/server/accounts/managedBudgetDeploymentControl';
import type {BudgetDeploymentIdentity,BudgetDeploymentRequest} from '../../src/server/accounts/managedBudgetDeploymentControl';
import {LocalMaintenanceQuiescence} from '../../src/server/accounts/maintenanceQuiescence';
import type {TrustedLocalBudgetBinding,TrustedLocalBudgetMaintenance} from '../../src/server/accounts/accountVerificationRuntime';
import {managedBaselinePrepareDigest,openManagedBudgetRuntime} from '../../src/server/accounts/managedBudgetRuntime';
import {managedBaselineApprovalDigest} from '../../src/server/accounts/managedAiBudget';
import type {ManagedBaselinePreparation,ManagedBaselinePrepareRequest} from '../../src/server/accounts/managedBudgetRuntime';
import type {ManagedBaselineApproval,ManagedBaselineActor} from '../../src/server/accounts/managedAiBudget';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';

const identity:BudgetDeploymentIdentity={serviceId:'srv_synthetic',instanceId:'instance_synthetic',sourceSha:'a'.repeat(40),artifactSha256:'b'.repeat(64),bootId:'boot_synthetic'};
const closers:Array<()=>void>=[];
afterEach(()=>{jest.useRealTimers();while(closers.length)closers.pop()!();});
function fixture(real=false){
 let now=Date.UTC(2026,10,17,1),open=true,boundaryOkay=true,actual={...identity};
 let binding:TrustedLocalBudgetBinding={generation:'generation_synthetic',revision:1,projectId:'proj_synthetic_deployment',ownerIdentitySha256:'c'.repeat(64),utcMonth:'2026-11'};
 const tracker=new LocalMaintenanceQuiescence();tracker.bindWriterSurfaces({},['managed-budget-sync']);
 const prepare=jest.fn(async(r:ManagedBaselinePrepareRequest,a:ManagedBaselineActor):Promise<ManagedBaselinePreparation>=>{
  a.assertCurrent(managedBaselinePrepareDigest(r));return Object.freeze({version:1,receiptId:'receipt_synthetic',projectId:r.projectId,ownerIdentitySha256:r.ownerIdentitySha256,
   generation:r.generation,expectedRevision:r.expectedRevision,utcMonth:binding.utcMonth,expectedMonthlyMicros:0,minimumMonthlyMicros:20000,
   providerObservationSha256:'d'.repeat(64),preparedAtMs:now,expiresAtMs:r.expiresAtMs});});
 const reconcile=jest.fn(async(a:ManagedBaselineApproval,actor:ManagedBaselineActor,_p:ManagedBaselinePreparation)=>{
  actor.assertCurrent(managedBaselineApprovalDigest(a));binding={...binding,revision:binding.revision+1};return {state:'HOLD' as const,revision:binding.revision,
   addedMicros:a.minimumMonthlyMicros-a.expectedMonthlyMicros,monthlyBaselineMicros:a.minimumMonthlyMicros,approvalSha256:managedBaselineApprovalDigest(a)};});
 let target:TrustedLocalBudgetMaintenance={getBinding:()=>Object.freeze({...binding}),prepareProviderBaseline:prepare,reconcileProviderBaseline:reconcile};
 const reader=jest.fn(async()=>({status:'available' as const,currency:'usd' as const,total:0.02,periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,days:[{dateUtc:'2026-11-17',amount:0.02}]}));
 const network=jest.fn(async()=>{throw Error('PRIVATE_NETWORK_ERROR_MUST_NOT_ESCAPE');});
 let managed:ReturnType<typeof openManagedBudgetRuntime>|undefined;
 if(real){
  const root=mkdtempSync(join(tmpdir(),'budget-deployment-synthetic-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,63),()=>now);
  managed=openManagedBudgetRuntime({root,config:{policy:{totalMonthlyBudgetKrw:1000,freeMonthlyBudgetKrw:100,safetyBufferBps:2500,dailyLimitMicros:1000000,maxConcurrent:2},
   tariff:{validFromMs:now-1,validUntilMs:now+3600000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
   cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(root,'never-executed'),executableSha256:'e'.repeat(64)}},
   ledger,projectId:binding.projectId,ownerIdentitySha256:binding.ownerIdentitySha256,adminKey:'sk-admin-synthetic-only',inferenceKey:'sk-synthetic-only',fetchImpl:network as any,
   infrastructure:{read:()=>({monthlyEstimateMicros:0,observedAtMs:now,expiresAtMs:now+3600000}),refresh:async()=>{}},gmailToken:async()=>{throw Error('NO_MAIL');},providerCosts:reader,now:()=>now});
  const m=managed;target={getBinding:()=>Object.freeze({...binding,generation:m.budget.generation,revision:m.budget.snapshot().policy.revision}),
   prepareProviderBaseline:m.prepareProviderBaseline,reconcileProviderBaseline:m.reconcileProviderBaseline};
  closers.push(()=>{m.close();ledger.close();});
 }
 const controller=createManagedBudgetDeploymentController({identity,maintenance:target,quiescence:tracker,isOpen:()=>open,readActualIdentity:()=>actual,now:()=>now,timeoutMs:100,
  assertBoundary:()=>{if(!boundaryOkay)throw Error('PRIVATE_BOUNDARY_ERROR');}});
 closers.push(()=>{controller.close();tracker.close();});
 const status=():BudgetDeploymentRequest=>({version:1,command:'status',identity});
 const preparation=():BudgetDeploymentRequest=>({version:1,command:'prepare',identity,sequence:controller.snapshot().nextSequence,binding:target.getBinding(),requestedAtMs:now,expiresAtMs:now+60000});
 const confirmation=(result:any):BudgetDeploymentRequest=>({version:1,command:'reconcile',identity,sequence:controller.snapshot().nextSequence,binding:target.getBinding(),preparationId:result.preparation.receiptId,approval:result.approval,confirmedSha256:result.approvalSha256});
 return {controller,tracker,target,prepare,reconcile,reader,network,managed,status,preparation,confirmation,now:()=>now,advance:(ms:number)=>{now+=ms;},
  changeBinding:(changes:Partial<TrustedLocalBudgetBinding>)=>{binding={...binding,...changes};},changeIdentity:(changes:Partial<BudgetDeploymentIdentity>)=>{actual={...actual,...changes};},
  invalidateBoundary:()=>{boundaryOkay=false;},closeRuntime:()=>{open=false;}};
}
test('status, prepare and explicit exact-digest reconciliation use one writer and keep deployment role distinct',async()=>{
 const f=fixture();expect(await f.controller.dispatch(f.status())).toMatchObject({ok:true,authority:'SAME_OS_UID_DEPLOYMENT_ADMIN',firebaseOwnerAuthenticated:false,nextSequence:1});
 const p=await f.controller.dispatch(f.preparation());expect(p).toMatchObject({ok:true,addedMicros:20000});expect(f.reconcile).not.toHaveBeenCalled();
 const request=f.confirmation(p),result=await f.controller.dispatch(request);expect(result).toMatchObject({ok:true,receipt:{state:'HOLD',addedMicros:20000}});
 expect(f.prepare).toHaveBeenCalledTimes(1);expect(f.reconcile).toHaveBeenCalledTimes(1);
 expect(await f.controller.dispatch(request)).toMatchObject({ok:false,code:'REPLAY_OR_BINDING'});
 expect(await f.controller.dispatch(f.status())).toMatchObject({ok:true,lastReceipt:{state:'HOLD',addedMicros:20000},prepared:false});
});
test.each(['resume','stop','policy','trial','activate','drain','grant'])('%s is not a deployment command',async command=>{
 const f=fixture();expect(await f.controller.dispatch({...f.status(),command})).toMatchObject({ok:false,code:'INVALID_REQUEST'});expect(f.prepare).not.toHaveBeenCalled();expect(f.reconcile).not.toHaveBeenCalled();
});
test.each(['sourceSha','artifactSha256','bootId','serviceId','instanceId'] as const)('wrong request %s rejects before provider work',async field=>{
 const f=fixture(),request=f.preparation();expect(await f.controller.dispatch({...request,identity:{...identity,[field]:'forged'}})).toMatchObject({ok:false});expect(f.prepare).not.toHaveBeenCalled();
});
test.each(['generation','revision','projectId','ownerIdentitySha256','utcMonth'] as const)('stale %s cannot reach prepare',async field=>{
 const f=fixture(),request=f.preparation();f.changeBinding({[field]:field==='revision'?2:field==='ownerIdentitySha256'?'f'.repeat(64):field==='utcMonth'?'2026-12':'changed'});
 expect(await f.controller.dispatch(request)).toMatchObject({ok:false});expect(f.prepare).not.toHaveBeenCalled();
});
test.each(['digest','amount','receipt','extra','expired'])('forged %s confirmation cannot write',async kind=>{
 const f=fixture(),p=await f.controller.dispatch(f.preparation()),request:any=structuredClone(f.confirmation(p));
 if(kind==='digest')request.confirmedSha256='f'.repeat(64);if(kind==='amount'){request.approval.minimumMonthlyMicros++;request.confirmedSha256=managedBaselineApprovalDigest(request.approval);}
 if(kind==='receipt')request.preparationId='another';if(kind==='extra')request.actor={identitySha256:'forged'};if(kind==='expired')f.advance(60000);
 expect(await f.controller.dispatch(request)).toMatchObject({ok:false});expect(f.reconcile).not.toHaveBeenCalled();
});
test('boundary or actual identity change during prepare invalidates its publication and pending receipt',async()=>{
 for(const change of ['boundary','identity']){const f=fixture(),original=f.prepare.getMockImplementation()!;
  f.prepare.mockImplementationOnce(async(r,a)=>{const result=await original(r,a);if(change==='boundary')f.invalidateBoundary();else f.changeIdentity({bootId:'other_boot'});return result;});
  const result=await f.controller.dispatch(f.preparation());expect(result).toMatchObject({ok:false,prepared:false});expect(JSON.stringify(result)).not.toContain('PRIVATE_');}
});
test('timeout retains the real lane/tracker and rejects late actor writes',async()=>{
 jest.useFakeTimers();const f=fixture(),p=await f.controller.dispatch(f.preparation());let release!:()=>void;let writes=0;
 f.reconcile.mockImplementationOnce(async(a,actor)=>{await new Promise<void>(r=>release=r);actor.assertCurrent(managedBaselineApprovalDigest(a));writes++;throw Error('UNREACHABLE');});
 const pending=f.controller.dispatch(f.confirmation(p));await jest.advanceTimersByTimeAsync(100);
 expect(await pending).toMatchObject({ok:false,code:'TIMEOUT_OUTCOME_UNCONFIRMED',busy:true});expect(f.tracker.snapshot().inFlight).toBeGreaterThan(0);
 expect(await f.controller.dispatch(f.status())).toMatchObject({ok:false,code:'BUSY'});release();await jest.advanceTimersByTimeAsync(0);
 expect(writes).toBe(0);expect(f.tracker.snapshot().inFlight).toBe(0);expect(f.controller.snapshot().busy).toBe(false);
});
test('close while prepare is awaiting prevents a late publication',async()=>{
 const f=fixture(),original=f.prepare.getMockImplementation()!;let release!:()=>void;
 f.prepare.mockImplementationOnce(async(r,a)=>{await new Promise<void>(res=>release=res);return original(r,a);});
 const p=f.controller.dispatch(f.preparation());await new Promise(resolve=>setImmediate(resolve));f.controller.close();expect(await p).toMatchObject({ok:false,closed:true});
 release();await new Promise(resolve=>setImmediate(resolve));expect(f.controller.snapshot().prepared).toBe(false);expect(f.tracker.snapshot().inFlight).toBe(0);
});
test('concurrent mutation and replay do not invalidate the accepted prepare',async()=>{
 const f=fixture(),original=f.prepare.getMockImplementation()!;let release!:()=>void;
 f.prepare.mockImplementationOnce(async(r,a)=>{await new Promise<void>(res=>release=res);return original(r,a);});
 const request=f.preparation(),first=f.controller.dispatch(request);await new Promise(resolve=>setImmediate(resolve));
 expect(await f.controller.dispatch(f.preparation())).toMatchObject({ok:false,code:'BUSY'});release();expect(await first).toMatchObject({ok:true});
 expect(await f.controller.dispatch(request)).toMatchObject({ok:false,code:'REPLAY_OR_BINDING'});expect(f.prepare).toHaveBeenCalledTimes(1);
});
test('real synthetic SQLite baseline adds costs once, preserves HOLD, and makes no cap/mail/AI call',async()=>{
 const f=fixture(true),before=f.managed!.budget.snapshot(),p=await f.controller.dispatch(f.preparation());expect(p).toMatchObject({ok:true,addedMicros:20000});
 const r=await f.controller.dispatch(f.confirmation(p));expect(r).toMatchObject({ok:true,receipt:{state:'HOLD',addedMicros:20000}});
 const after=f.managed!.budget.snapshot();expect(after.control.state).toBe('held');expect(after.costs.estimatedMicros).toBe(20000);expect(after.usage).toEqual(before.usage);
 expect(f.reader).toHaveBeenCalledTimes(1);expect(f.network).not.toHaveBeenCalled();
});
test('real delayed Costs result cannot publish after timeout',async()=>{
 jest.useFakeTimers();const f=fixture(true),observation=await f.reader();let release!:(v:typeof observation)=>void;
 f.reader.mockImplementationOnce(()=>new Promise(r=>release=r));const request=f.controller.dispatch(f.preparation());await jest.advanceTimersByTimeAsync(100);
 expect(await request).toMatchObject({ok:false,code:'TIMEOUT_OUTCOME_UNCONFIRMED'});release(observation);await jest.advanceTimersByTimeAsync(0);
 expect(f.managed!.budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.controller.snapshot().prepared).toBe(false);expect(f.network).not.toHaveBeenCalled();
});
test.each(['{"version":1,"version":1}\n','{}\n{}\n','{}',' '.repeat(8193),'\ufffd\n'])('noncanonical or oversized frame is rejected (%#)',text=>{
 expect(()=>decodeBudgetDeploymentFrame(Buffer.from(text))).toThrow('FRAME_INVALID');
});
test('feature off is inert and Linux socket boundary is never claimed on Windows',async()=>{
 expect(prepareBudgetDeploymentLaunch({})).toBeUndefined();expect(prepareBudgetDeploymentLaunch({VERORY_BUDGET_DEPLOYMENT_CONTROL_ENABLED:'0'})).toBeUndefined();
 if(process.platform!=='linux'){const f=fixture();await expect(openManagedBudgetDeploymentControl({directory:join(tmpdir(),'does-not-exist'),identity,maintenance:f.target,readActualIdentity:()=>identity,isOpen:()=>true,quiescence:f.tracker})).rejects.toThrow('LINUX_REQUIRED');}
});
