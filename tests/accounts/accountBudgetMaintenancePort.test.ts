import {mkdtempSync,readFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {EventEmitter} from 'events';
import {runInNewContext} from 'vm';
import ts from 'typescript';
import {timingSafeEqual} from 'crypto';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {openManagedBudgetRuntime,managedBaselinePrepareDigest,type ManagedBaselinePreparation,type ManagedBaselinePrepareRequest} from '../../src/server/accounts/managedBudgetRuntime';
import {managedBaselineApprovalDigest,type ManagedBaselineApproval,type ManagedBaselineActor} from '../../src/server/accounts/managedAiBudget';
import {createManagedBudgetLocalOperator} from '../../src/server/accounts/managedBudgetLocalOperator';
import {LocalMaintenanceQuiescence} from '../../src/server/accounts/maintenanceQuiescence';

// Execute the actual Account factory with an explicitly synthetic OS/credential/
// SDK boundary, but a real managed runtime + new SQLite fixtures. No production
// files, live providers, listening sockets, or existing file deletion are used.
const compiled=ts.transpileModule(readFileSync('src/server/accounts/accountVerificationRuntime.ts','utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const owner='f'.repeat(64),project='proj_synthetic_account_port';
function fixture(enabled=true){
 let now=Date.UTC(2026,10,16,1),sequence=0,managed:ReturnType<typeof openManagedBudgetRuntime>|undefined,serverInput:any;
 const root=mkdtempSync(join(tmpdir(),'account-budget-local-port-'));
 const ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now);
 const observation=()=>({status:'available' as const,currency:'usd' as const,periodStartMs:Date.UTC(2026,10,1),periodEndMs:now,syncedAtMs:now,total:0.02,days:[{dateUtc:new Date(now).toISOString().slice(0,10),amount:0.02}]});
 let read=async()=>observation();const reader=jest.fn(()=>read()),fetcher=jest.fn(async()=>{throw Error('SYNTHETIC_NETWORK_DENIED');});
 const config={policy:{freeMonthlyBudgetKrw:100,totalMonthlyBudgetKrw:1000,safetyBufferBps:2500,dailyLimitMicros:1000000,maxConcurrent:3},
  tariff:{validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},
  cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(root,'synthetic-not-executed'),executableSha256:'a'.repeat(64)}};
 const files:Record<string,Buffer>={
  '/synthetic/auth.json':Buffer.from(JSON.stringify({type:'service_account',project_id:'verory',client_email:'verory-auth-verifier@verory.iam.gserviceaccount.com',private_key:'SYNTHETIC BEGIN PRIVATE KEY'})),
  '/synthetic/publisher.json':Buffer.from(JSON.stringify({type:'service_account',project_id:'verory',client_email:'synthetic-publisher@verory.iam.gserviceaccount.com',private_key:'SYNTHETIC BEGIN PRIVATE KEY'})),
  '/synthetic/sub.hex':Buffer.from('01'.repeat(31)+'02'),'/synthetic/result.hex':Buffer.from('03'.repeat(31)+'04'),
 };
 const storeCloses=jest.fn(),deploymentClose=jest.fn(async()=>{}),deploymentOpen=jest.fn(async(_options:unknown)=>({close:deploymentClose}));
 class EmptyStore{close(){storeCloses();} ready(){return true;} loadCosts(){return null;} saveCosts(){} }
 const server=new EventEmitter();
 const dependencies:Record<string,unknown>={
  '../billing/subscriptionSales':{SubscriptionSales:EmptyStore},'../publicLiveBoundary':{assertPublicLiveBlocked:()=>{}},'../appUpdatePolicy':{appUpdatePolicy:()=>undefined},
  '../admin/adminMonitor':{operationsConfiguration:()=>({identities:[owner],ownerIdentitySha256:owner,costs:{projectId:project,key:'sk-admin-synthetic-only'}}),AdminMonitor:class{constructor(..._args:unknown[]){} isOwner(){return false;} }},
  '../admin/operationsStore':{OperationsStore:EmptyStore},'../admin/openAiCosts':{OpenAiCosts:class{read(){return reader();}}},
  './managedBudgetRuntime':{managedBudgetConfiguration:()=>enabled?config:null,gmailSendToken:()=>async()=>{throw Error('SYNTHETIC_MAIL_DENIED');},
   openManagedBudgetRuntime:(options:Parameters<typeof openManagedBudgetRuntime>[0])=>{managed=openManagedBudgetRuntime({...options,root,now:()=>now});return managed;}},
  '../admin/infrastructureMonitor':{createRenderInfrastructureMonitor:()=>({read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}})},
  './accountVerificationSecrets':{stageManagedVerificationSecrets:()=>{throw Error('UNEXPECTED_SECRET_STAGING');}},
  './accountRecoveryInventory':{accountRecoveryInventory:(value:unknown)=>value},
  './managedBudgetLocalOperator':{createManagedBudgetLocalOperator},
  './managedBudgetDeploymentControl':{openManagedBudgetDeploymentControl:deploymentOpen},
  './maintenanceQuiescence':{LocalMaintenanceQuiescence},
  fs:{existsSync:()=>false,lstatSync:(file:string)=>{if(!files[file])throw Error('UNEXPECTED_SYNTHETIC_FILE');return {isFile:()=>true,isSymbolicLink:()=>false,nlink:1,size:files[file].length,uid:1001,mode:0o600};},
   readFileSync:(file:string)=>{if(!files[file])throw Error('UNEXPECTED_SYNTHETIC_FILE');return Buffer.from(files[file]);}},
  path:{join},crypto:{timingSafeEqual},'google-auth-library':{GoogleAuth:class{getAccessToken(){throw Error('SYNTHETIC_GOOGLE_DENIED');}}},
  '../betaStore':{BetaStore:EmptyStore},'../playIntegrity':{playIntegrityVerifierFromEnv:()=>({})},'./firebaseTokenVerifier':{firebaseTokenVerifierFromEnv:()=>({})},
  './sqliteAccountStore':{SqliteAccountStore:EmptyStore},'./accountServiceParticipation':{SqliteAccountServiceParticipation:EmptyStore},
  '../billing/allowanceLedger':{SqliteAllowanceLedger:EmptyStore},'../billing/creditPackLedger':{SqliteCreditPackLedger:class{constructor(){return ledger;}}},
  '../billing/subscriptionStore':{SqliteSubscriptionStore:EmptyStore},'./accountDeletionRequests':{SqliteAccountDeletionRequests:EmptyStore},
  './accountAiResults':{SqliteAccountAiResults:EmptyStore},'../billing/playPublisher':{GooglePlayPublisher:EmptyStore},
  '../billing/billingLifecycle':{GooglePubSubPushAuthenticator:EmptyStore},'./aiReports':{SqliteAiReports:EmptyStore},
  './accountVerificationConfig':{readAccountVerificationConfig:()=>({phase:'ai-approved',reports:false,stagedSecrets:false,root,host:'127.0.0.1',port:0,safety:{storePath:join(root,'not-opened.sqlite')}})},
  './accountVerificationPreparation':{readAccountVerificationPreparation:()=>({
   config:{phase:'ai-approved',reports:false,stagedSecrets:false,root,host:'127.0.0.1',port:0,safety:{storePath:join(root,'not-opened.sqlite')}},
   operationsConfig:{identities:[owner],ownerIdentitySha256:owner,costs:{projectId:project,key:'sk-admin-synthetic-only'}},updatePolicy:undefined,managedConfig:enabled?config:null})},
  './accountVerificationServer':{createAccountVerificationServer:(input:any)=>{serverInput=input;input.captureLocalBudgetAuthenticator?.(async()=>{throw Error('SYNTHETIC_AUTH_NOT_REQUESTED');});return server;}},
  './freeOnlyStagingRuntime':{prepareAccountTestStoreDirectory:()=>{}},
 };
 const module={exports:{} as any};
 runInNewContext('(function(require,module,exports){'+compiled+'\n})',
  {Buffer,fetch:fetcher,console,process:{platform:'linux',getuid:()=>1001,umask:()=>0o077,env:{GOOGLE_APPLICATION_CREDENTIALS:'/synthetic/auth.json'}}})
  ((name:string)=>{if(!Object.hasOwn(dependencies,name))throw Error('UNEXPECTED_PUBLIC_IMPORT:'+name);return dependencies[name];},module,module.exports);
 const runtime=module.exports.openAccountVerificationRuntime({VERORY_BILLING_MODEL:'credit-packs',OPENAI_API_KEY:'sk-synthetic-inference',VERORY_BUDGET_GMAIL_OAUTH_JSON:'synthetic-only',
  VERORY_MANAGED_INFRASTRUCTURE_JSON:JSON.stringify({disks:[],postgresIds:[],serviceIds:[],tariff:{}}),RENDER_READONLY_API_TOKEN:'synthetic-only',
  GOOGLE_APPLICATION_CREDENTIALS:'/synthetic/auth.json',VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:'/synthetic/publisher.json',VERORY_PLAY_PUBLISHER_EMAIL:'synthetic-publisher@verory.iam.gserviceaccount.com',
  GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'synthetic-integrity@verory.iam.gserviceaccount.com'}),VERORY_RTDN_PUSH_EMAIL:'synthetic-rtdn@verory.iam.gserviceaccount.com',
  VERORY_SUBSCRIPTION_KEY_FILE:'/synthetic/sub.hex',VERORY_AI_RESULT_KEY_FILE:'/synthetic/result.hex'});
 const request=():ManagedBaselinePrepareRequest=>{const binding=runtime.budgetMaintenance.getBinding();return{version:1,requestId:'synthetic-prepare-'+ ++sequence,
  projectId:binding.projectId,ownerIdentitySha256:binding.ownerIdentitySha256,generation:binding.generation,expectedRevision:binding.revision,requestedAtMs:now,expiresAtMs:now+300000};};
 const actor=(digest:string):ManagedBaselineActor=>({identitySha256:owner,assertCurrent:actual=>{if(actual!==digest)throw Error('SYNTHETIC_NOT_APPROVED');}});
 const approval=(p:ManagedBaselinePreparation):ManagedBaselineApproval=>({version:1,changeId:'synthetic-commit-'+ ++sequence,projectId:p.projectId,ownerIdentitySha256:p.ownerIdentitySha256,
  generation:p.generation,expectedRevision:p.expectedRevision,utcMonth:p.utcMonth,expectedMonthlyMicros:p.expectedMonthlyMicros,minimumMonthlyMicros:p.minimumMonthlyMicros,
  providerObservationSha256:p.providerObservationSha256,approvedAtMs:now,expiresAtMs:p.expiresAtMs});
 const prepare=()=>{const r=request();return runtime.budgetMaintenance.prepareProviderBaseline(r,actor(managedBaselinePrepareDigest(r))) as Promise<ManagedBaselinePreparation>;};
 return {runtime,managed:()=>managed!,serverInput,reader,fetcher,observation,actor,request,approval,prepare,deploymentOpen,deploymentClose,storeCloses,advance:(ms:number)=>{now+=ms;},read:(fn:typeof read)=>{read=fn;},close:()=>runtime.close()};
}

test('deployment socket receives the same maintenance writer and close retains stores until its tracked work settles',async()=>{
 const f=fixture();try{
  const ownerOperator=f.runtime.budgetOperator;
  expect(Object.getOwnPropertyDescriptor(f.runtime,'openBudgetDeploymentControl')).toMatchObject({enumerable:false,writable:false,configurable:false});
  await f.runtime.openBudgetDeploymentControl({directory:'/synthetic/not-opened',identity:{},readActualIdentity:()=>({})});
  const options=f.deploymentOpen.mock.calls[0][0] as any;
  expect(options.maintenance).toBe(f.runtime.budgetMaintenance);expect(f.runtime.budgetOperator).toBe(ownerOperator);
  expect(options.quiescence.snapshot()).toMatchObject({coverage:'UNKNOWN',boundSurfaces:['managed-budget-sync']});
  const lease=options.quiescence.enter('managed-budget-sync');f.close();
  expect(f.deploymentClose).toHaveBeenCalledTimes(1);expect(options.isOpen()).toBe(false);expect(f.storeCloses).not.toHaveBeenCalled();
  lease.finish();expect(f.storeCloses).toHaveBeenCalled();
  await expect(f.runtime.openBudgetDeploymentControl({})).rejects.toThrow('BUDGET_DEPLOYMENT_UNAVAILABLE');
 }finally{f.close();}
});

test('same Account-owned writer exposes only a frozen non-public local prepare/commit capability',async()=>{
 const f=fixture();try{
  const port=f.runtime.budgetMaintenance,before=f.managed().controller.snapshot();
  expect(Object.isFrozen(port)).toBe(true);expect(Object.keys(port).sort()).toEqual(['getBinding','prepareProviderBaseline','reconcileProviderBaseline']);
  expect(Object.getOwnPropertyDescriptor(f.runtime,'budgetMaintenance')).toMatchObject({enumerable:false,writable:false,configurable:false});
  expect(Object.getOwnPropertyDescriptor(f.runtime,'budgetOperator')).toMatchObject({enumerable:false,writable:false,configurable:false});
  expect(Object.isFrozen(f.runtime.budgetOperator)).toBe(true);expect({...f.runtime}).not.toHaveProperty('budgetOperator');
  expect(JSON.stringify(f.runtime)).not.toContain('budgetOperator');expect(f.runtime.budgetOperator.getBinding()).toEqual(port.getBinding());
  expect(Object.keys(f.runtime).sort()).toEqual(['close','host','phase','port','recoveryInventory','server']);
  expect({...f.runtime}).not.toHaveProperty('budgetMaintenance');expect(JSON.stringify(f.runtime)).not.toContain('budgetMaintenance');
  expect(JSON.stringify(f.runtime)).not.toContain(project);expect(JSON.stringify(f.runtime)).not.toContain(owner);
  expect(f.serverInput).not.toHaveProperty('budgetMaintenance');expect(f.serverInput.authority).not.toHaveProperty('budgetMaintenance');
  expect(f.serverInput.serviceCost.authority).toBe(f.managed().budget);
  const p=await f.prepare(),a=f.approval(p),auth=f.actor(managedBaselineApprovalDigest(a));
  const receipt=await port.reconcileProviderBaseline(a,auth,p);expect(receipt).toMatchObject({addedMicros:20000,state:'HOLD'});
  expect(await port.reconcileProviderBaseline(a,auth,p)).toEqual(receipt);expect(f.reader).toHaveBeenCalledTimes(1);
  const after=f.managed().controller.snapshot();expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  expect(after.control.state).toBe('held');expect(after.costs.estimatedMicros).toBe(20000);expect(after.usage).toEqual(before.usage);expect(f.fetcher).not.toHaveBeenCalled();
  expect(JSON.stringify(after)).not.toContain(project);expect(JSON.stringify(after)).not.toContain(owner);expect(JSON.stringify(after)).not.toContain(p.generation);
 }finally{f.close();}
});

test('disabled managed configuration retains the old public shape and no callable maintenance capability',()=>{
 const f=fixture(false);try{expect(f.runtime.budgetMaintenance).toBeUndefined();expect(f.runtime.budgetOperator).toBeUndefined();expect(f.managed()).toBeUndefined();
  expect(f.serverInput.serviceCost).toBeUndefined();expect({...f.runtime}).not.toHaveProperty('budgetMaintenance');expect(f.reader).not.toHaveBeenCalled();expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('getBinding reads the same writer and UTC clock into an immutable local snapshot, never a new authority',async()=>{
 const f=fixture();try{const binding=f.runtime.budgetMaintenance.getBinding();
  expect(binding).toEqual({generation:f.managed().budget.generation,revision:f.managed().budget.snapshot().policy.revision,projectId:project,ownerIdentitySha256:owner,utcMonth:'2026-11'});
  expect(Object.isFrozen(binding)).toBe(true);expect(()=>{binding.generation='forged';}).toThrow();
  expect(f.reader).not.toHaveBeenCalled();expect(f.fetcher).not.toHaveBeenCalled();
  const p=await f.prepare(),a=f.approval(p);await f.runtime.budgetMaintenance.reconcileProviderBaseline(a,f.actor(managedBaselineApprovalDigest(a)),p);
  expect(f.runtime.budgetMaintenance.getBinding().revision).toBe(binding.revision+1);expect(binding.revision).toBe(p.expectedRevision);
  f.advance(16*86400000);expect(f.runtime.budgetMaintenance.getBinding().utcMonth).toBe('2026-12');expect(binding.utcMonth).toBe('2026-11');
 }finally{f.close();}
});

test.each(['json-only','wrong-owner','wrong-digest','async-approval'] as const)('%s does not become operator authority through the Account port',async kind=>{
 const f=fixture();try{const r=f.request();let actor=f.actor(managedBaselinePrepareDigest(r));
  if(kind==='json-only')actor=JSON.parse(JSON.stringify(actor));if(kind==='wrong-owner')actor.identitySha256='e'.repeat(64);
  if(kind==='wrong-digest')actor=f.actor('a'.repeat(64));if(kind==='async-approval')actor.assertCurrent=async()=>{};
  await expect(f.runtime.budgetMaintenance.prepareProviderBaseline(r,actor)).rejects.toThrow();
  expect(f.reader).not.toHaveBeenCalled();expect(f.managed().budget.snapshot().costs.estimatedMicros).toBe(0);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test.each(['project','generation','revision','expiry'] as const)('the Account port preserves the prepare %s binding',async kind=>{
 const f=fixture();try{const r=f.request();if(kind==='project')r.projectId='proj_other';if(kind==='generation')r.generation='wrong-generation';
  if(kind==='revision')r.expectedRevision++;if(kind==='expiry')f.advance(300000);
  await expect(f.runtime.budgetMaintenance.prepareProviderBaseline(r,f.actor(managedBaselinePrepareDigest(r)))).rejects.toThrow();
  expect(f.reader).not.toHaveBeenCalled();expect(f.managed().budget.snapshot().costs.estimatedMicros).toBe(0);
 }finally{f.close();}
});

test.each(['other-instance','project','generation','revision','expiry'] as const)('the Account port preserves the commit %s binding',async kind=>{
 const f=fixture(),other=kind==='other-instance'?fixture():undefined;
 try{const p=await f.prepare(),a=f.approval(p);if(kind==='project')a.projectId='proj_other';if(kind==='generation')a.generation='wrong-generation';
  if(kind==='revision')a.expectedRevision++;if(kind==='expiry')f.advance(300000);
  await expect((other??f).runtime.budgetMaintenance.reconcileProviderBaseline(a,f.actor(managedBaselineApprovalDigest(a)),p)).rejects.toThrow();
  expect(f.managed().budget.snapshot().costs.estimatedMicros).toBe(0);if(other)expect(other.managed().budget.snapshot().costs.estimatedMicros).toBe(0);
  expect(f.reader).toHaveBeenCalledTimes(1);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();other?.close();}
});

test('Account close rejects retained prepare and commit methods before touching the closed writer',async()=>{
 const f=fixture();try{const port=f.runtime.budgetMaintenance,p=await f.prepare(),a=f.approval(p),r=f.request();
  const prepare=jest.spyOn(f.managed(),'prepareProviderBaseline'),commit=jest.spyOn(f.managed(),'reconcileProviderBaseline');f.close();
  expect(()=>port.getBinding()).toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');
  await expect(port.prepareProviderBaseline(r,f.actor(managedBaselinePrepareDigest(r)))).rejects.toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');
  await expect(port.reconcileProviderBaseline(a,f.actor(managedBaselineApprovalDigest(a)),p)).rejects.toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');
  expect(prepare).not.toHaveBeenCalled();expect(commit).not.toHaveBeenCalled();expect(f.reader).toHaveBeenCalledTimes(1);
 }finally{f.close();}
});

test('Account close during a Costs read cannot publish a receipt or reach a later monetary write',async()=>{
 const f=fixture();let finish!:(value:ReturnType<typeof f.observation>)=>void;
 f.read(()=>new Promise(resolve=>{finish=resolve;}));
 try{const r=f.request(),commit=jest.spyOn(f.managed().budget,'reconcileProviderBaseline');
  const pending=f.runtime.budgetMaintenance.prepareProviderBaseline(r,f.actor(managedBaselinePrepareDigest(r)));
  f.close();finish(f.observation());await expect(pending).rejects.toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');
  expect(commit).not.toHaveBeenCalled();expect(f.reader).toHaveBeenCalledTimes(1);expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});

test('a pending async approval cannot gain authority when it settles after Account close',async()=>{
 const f=fixture();let finish!:()=>void;const approvalWait=new Promise<void>(resolve=>{finish=resolve;});
 try{const r=f.request(),write=jest.spyOn(f.managed().budget,'reconcileProviderBaseline');
  const result=f.runtime.budgetMaintenance.prepareProviderBaseline(r,{identitySha256:owner,assertCurrent:()=>approvalWait});
  const rejected=expect(result).rejects.toThrow('MANAGED_BASELINE_OPERATOR_REQUIRED');f.close();finish();await rejected;
  await Promise.resolve();expect(f.reader).not.toHaveBeenCalled();expect(write).not.toHaveBeenCalled();expect(f.fetcher).not.toHaveBeenCalled();
 }finally{f.close();}
});
