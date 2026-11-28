import {accountRecoveryInventory,assertAccountRecoveryInventory,AccountRecoveryFeatures} from '../../src/server/accounts/accountRecoveryInventory';
import {captureRecoveryGeneration,planCompatibleRecovery,recoveryManifestSha256,RecoveryGeneration,RecoveryGenerationPorts,RecoveryDryRunPorts,RecoveryScope,RecoveryEntry,RecoveryWatermarks,IndependentRecoveryHead,RecoveryWriterGate} from '../../src/server/accounts/recoveryGeneration';
const sha=(v:string)=>v.repeat(64),sourceSha='a'.repeat(40);
const features:AccountRecoveryFeatures={phase:'ai-approved',creditPacks:true,subscriptionSales:false,reports:true,operations:true,managedBudget:true};
const inventory=()=>accountRecoveryInventory(features,['subscription-sales','legal-records']);
let now:number,scopes:RecoveryScope[],entries:RecoveryEntry[],ports:RecoveryGenerationPorts,dry:RecoveryDryRunPorts,head:IndependentRecoveryHead|null,boundary:RecoveryWatermarks,events:string[];
beforeEach(()=>{
 now=1800000000000;events=[];head=null;boundary={purchase:sha('1'),refund:sha('2'),deletion:sha('3'),aiSpend:sha('4'),deletionHistory:'complete-from-origin'};
 scopes=inventory().map(e=>({scope:e.scope,file:e.file,schema:{applicationId:1,version:3,schemaSha256:sha('b')},keyGeneration:e.keyFamily===null?null:e.keyFamily+'-g1'}));
 entries=scopes.map(s=>({...s,bytes:4096,sha256:sha('c'),logicalSha256:sha('d')}));
 ports={acquireFence:async()=>({id:'synthetic-fence',assertDrained:async()=>{events.push('drain');},release:async()=>{events.push('release');}}),
  currentWatermarks:async()=>({...boundary}),inspect:async s=>entries.find(e=>e.scope===s.scope)!,backup:async(s)=>{events.push('copy:'+s.scope);return entries.find(e=>e.scope===s.scope)!;},
  validateKeysAndInvariants:async g=>{events.push(g===null?'source-validate':'copy-validate');},publishComplete:async()=>{events.push('publish-complete');}};
 dry={independentHead:async()=>head,inspectSnapshot:async e=>entries.find(x=>x.scope===e.scope)!,validateKeysAndInvariants:async()=>{},assertRuntimeFenced:async()=>{}};
});
async function capture(){return captureRecoveryGeneration({generation:'synthetic-generation',sourceSha,approvalId:'synthetic-approval',scopes,now:()=>now},ports);}
function attest(m:RecoveryGeneration){head={generation:m.generation,manifestSha256:recoveryManifestSha256(m),sourceSha,watermarks:{...boundary},keyGenerations:Object.fromEntries(m.entries.map(e=>[e.scope,e.keyGeneration])),verifiedAtMs:now,expiresAtMs:now+60000,objectVersion:'synthetic-version',receivedSha256:recoveryManifestSha256(m)};}
const request=(m:RecoveryGeneration)=>({manifest:m,approvedScopes:scopes,targetSourceSha:sourceSha,approvedTargetSourceSha:sourceSha,now:()=>now});

test('complete current inventory names all 13 stores, including managed budget and retained optional sales/legal records',()=>{
 const i=inventory();expect(i).toHaveLength(13);expect(i.find(e=>e.scope==='subscription-sales')).toMatchObject({role:'retained',keyFamily:'billing'});
 expect(i.find(e=>e.scope==='managed-ai-budget')).toMatchObject({role:'active',keyFamily:null});
 expect(assertAccountRecoveryInventory(i,[...i.map(e=>e.file),'managed-ai-budget.sqlite-wal'])).toEqual({scopeCount:13,productionApproval:false});
});
test('bootstrap and billing inventory derive from actual feature flags, never assume optional storage absence',()=>{
 const boot=accountRecoveryInventory({phase:'bootstrap',creditPacks:false,subscriptionSales:false,reports:false,operations:false,managedBudget:false});expect(boot.map(e=>e.scope)).toEqual(['gateway']);
 const i=accountRecoveryInventory({...features,phase:'billing-only',managedBudget:false,reports:false,creditPacks:false,subscriptionSales:true});
 expect(i.map(e=>e.scope)).not.toContain('account-ai');expect(i.map(e=>e.scope)).toContain('subscription-sales');
 expect(()=>assertAccountRecoveryInventory(boot,['gateway.sqlite','subscription-sales.sqlite'])).toThrow('ACCOUNT_RECOVERY_UNDECLARED_STORE');
});
test.each(['managed-ai-budget','operations','subscription-sales','legal-records'])('missing %s is never substituted with an empty file',scope=>{
 const i=inventory();expect(()=>assertAccountRecoveryInventory(i,i.filter(e=>e.scope!==scope).map(e=>e.file))).toThrow('ACCOUNT_RECOVERY_MISSING_STORE');
});
test('unknown, duplicate, path-shaped and invalid feature metadata are rejected',()=>{
 const i=inventory();for(const extra of ['../accounts.sqlite','outside.sqlite','accounts.sqlite-wal-extra'])expect(()=>assertAccountRecoveryInventory(i,[...i.map(e=>e.file),extra])).toThrow();
 expect(()=>assertAccountRecoveryInventory(i,[...i.map(e=>e.file),i[0].file])).toThrow();
 expect(()=>accountRecoveryInventory({...features,operations:false})).toThrow();
 expect(()=>accountRecoveryInventory(features,['operations'])).toThrow();
 expect(()=>accountRecoveryInventory(features,['legal-records','legal-records'])).toThrow();
});
test('generation completion is last after full-set validation and compatible planning never executes restore or GO',async()=>{
 const m=await capture();expect(events.slice(-3)).toEqual(['drain','publish-complete','release']);expect(events.filter(e=>e.startsWith('copy:'))).toHaveLength(13);
 attest(m);await expect(planCompatibleRecovery(request(m),dry)).resolves.toMatchObject({status:'COMPATIBLE_HOLD',productionApproval:false,restoreExecuted:false,scopeCount:13});
});
test('existing gateway version zero is accepted only with its exact application ID and approved schema digest',async()=>{
 const gateway=scopes.find(s=>s.scope==='gateway')!;gateway.schema={...gateway.schema,applicationId:1246577223,version:0};
 entries=entries.map(e=>e.scope==='gateway'?{...e,schema:{...gateway.schema}}:e);
 const m=await capture();attest(m);await expect(planCompatibleRecovery(request(m),dry)).resolves.toHaveProperty('status','COMPATIBLE_HOLD');
 scopes.find(s=>s.scope==='accounts')!.schema={applicationId:1,version:0,schemaSha256:sha('b')};await expect(capture()).rejects.toThrow('RECOVERY_SCHEMA_INVALID');
});
test('interruption never publishes a complete generation and releases only its held lease',async()=>{
 ports.backup=async()=>{throw Error('SYNTHETIC_INTERRUPTION');};await expect(capture()).rejects.toThrow('SYNTHETIC_INTERRUPTION');expect(events).not.toContain('publish-complete');expect(events.at(-1)).toBe('release');
});
test('local drain is sticky and explicitly cannot attest all external writers',()=>{
 const g=new RecoveryWriterGate(),done=g.enter();g.hold();expect(()=>g.assertLocallyDrained()).toThrow();expect(()=>g.enter()).toThrow();done();done();g.assertLocallyDrained();expect(g.status()).toEqual({held:true,active:0,externalDrainVerified:false});
});
test('source unavailable is never waived: current independent head remains mandatory',async()=>{
 const m=await capture();await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('BLOCKED_UNTIL_OWNER_RESOURCE');
});
test.each(['purchase','refund','deletion','aiSpend'] as const)('later %s watermark rejects stale generation independent of deletion receipt TTL',async k=>{
 const m=await capture();attest(m);head!.watermarks[k]=sha('f');await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('RECOVERY_STALE_WATERMARK');
});
test('unknown deletion history from migrated databases cannot be promoted using a plausible hash',async()=>{
 boundary.deletionHistory='legacy-unknown' as any;await expect(capture()).rejects.toThrow('RECOVERY_DELETION_HISTORY_UNPROVEN');expect(events).not.toContain('publish-complete');
});
test('current complete history does not make a legacy-unknown snapshot trustworthy',async()=>{
 const m=await capture();attest(m);const bad={...m,watermarks:{...m.watermarks,deletionHistory:'legacy-unknown' as any}};await expect(planCompatibleRecovery(request(bad),dry)).rejects.toThrow('RECOVERY_DELETION_HISTORY_UNPROVEN');
});
test.each(['key','expired','future','generation','hash'] as const)('independent %s mismatch blocks',async mode=>{
 const m=await capture();attest(m);
 if(mode==='key')head!.keyGenerations['credit-packs']='billing-g2';if(mode==='expired')head!.expiresAtMs=now;if(mode==='future')head!.verifiedAtMs=now+1;if(mode==='generation')head!.generation='old-generation';if(mode==='hash')head!.receivedSha256=sha('f');
 await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow(/RECOVERY_/);
});
test.each(['schema','missing','corrupt','mixed'] as const)('%s store evidence cannot yield a compatible plan',async mode=>{
 const m=await capture();attest(m);const req=request(m);
 if(mode==='schema')req.approvedScopes=scopes.map((s,i)=>i? s:{...s,schema:{...s.schema,version:1}});
 if(mode==='missing')req.approvedScopes=scopes.slice(1);
 if(mode==='corrupt')dry.inspectSnapshot=async e=>({...e,sha256:sha('e')});
 if(mode==='mixed')dry.inspectSnapshot=async e=>({...e,logicalSha256:sha('f')});
 await expect(planCompatibleRecovery(req,dry)).rejects.toThrow(/RECOVERY_/);
});
test('key challenges must succeed despite valid labels, and final head mutation is rejected',async()=>{
 const m=await capture();attest(m);dry.validateKeysAndInvariants=async()=>{throw Error('SYNTHETIC_KEY_FAILURE');};await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('SYNTHETIC_KEY_FAILURE');
 dry.validateKeysAndInvariants=async()=>{head!.objectVersion='changed-version';};await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('RECOVERY_ATTESTATION_CHANGED');
});
test('capture rejects a refund boundary changed during backup before complete publication',async()=>{
 const initial=ports.backup;ports.backup=async(s,g)=>{const e=await initial(s,g);boundary.refund=sha('f');return e;};await expect(capture()).rejects.toThrow('RECOVERY_BOUNDARY_CHANGED');expect(events).not.toContain('publish-complete');
});
test('independent head expiry after validation blocks final planning',async()=>{
 const m=await capture();attest(m);dry.validateKeysAndInvariants=async()=>{now+=60000;};await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('RECOVERY_ATTESTATION_EXPIRED');
});
test('runtime fence loss after validation blocks final planning',async()=>{
 const m=await capture();attest(m);let checks=0;
 dry.assertRuntimeFenced=async()=>{if(++checks===2)throw Error('SYNTHETIC_FENCE_LOST');};
 await expect(planCompatibleRecovery(request(m),dry)).rejects.toThrow('SYNTHETIC_FENCE_LOST');expect(checks).toBe(2);
});
