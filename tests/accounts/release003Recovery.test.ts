import {SqliteAccountAiBudget} from '../../src/server/accounts/accountAiBudget';
import {syntheticBudgetConfig} from '../helpers/aiBudgetFixtures';
import {createHash} from 'crypto';
import {readFileSync,writeFileSync,readdirSync,renameSync,mkdirSync,copyFileSync} from 'fs';
import {join} from 'path';
import {Recovery003Fixture} from '../helpers/release003RecoveryFixture';
import {captureRecoveryGeneration,planCompatibleRecovery,RecoveryGeneration,RecoveryWriterGate} from '../../src/server/accounts/recoveryGeneration';
let f:Recovery003Fixture;
beforeEach(()=>{f=new Recovery003Fixture();});afterEach(()=>f.dispose());
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function input(m:RecoveryGeneration){return {manifest:m,approvedScopes:f.scopes,targetSourceSha:'a'.repeat(40),approvedTargetSourceSha:'a'.repeat(40),now:()=>f.now};}
test('SQLite backup API generation preserves refund debt, receipts, legacy ledgers; independent persisted head permits only hold planning',async()=>{
 const before=f.money.credits.status(f.money.principal('snapshot-refund-debt'));expect(before.refundDebt).toBeGreaterThan(0);
 const m=await f.capture();f.attest(m);const head=f.readHead();expect(head.generation).toBe(m.generation);
 const a=await planCompatibleRecovery(input(m),f.dry(m));expect(a).toMatchObject({status:'COMPATIBLE_HOLD',productionApproval:false,restoreExecuted:false,scopeCount:5});
 expect(f.money.credits.status(f.money.principal('snapshot-refund-debt'))).toEqual(before);
 expect(JSON.stringify(m)).not.toMatch(/encrypted_token|synthetic-snapshot-pack|snapshot-refund-debt|account_id|payload/);
});
test('lost source can be checked only using separately persisted authenticated current head and actual key challenges',async()=>{
 const m=await f.capture();f.attest(m);f.closeSource();renameSync(f.source,join(f.root,'unavailable-source'));
 await expect(planCompatibleRecovery(input(m),f.dry(m))).resolves.toMatchObject({productionApproval:false});
 await expect(planCompatibleRecovery(input(m),{...f.dry(m),independentHead:async()=>null})).rejects.toThrow('BLOCKED_UNTIL_OWNER_RESOURCE');
});
test('partial backup never publishes manifest or a restore plan',async()=>{
 f.faultAt=1;await expect(f.capture()).rejects.toThrow('FIXTURE_CAPTURE_INTERRUPTED');expect(readdirSync(join(f.output,'synthetic-g1'))).not.toContain('manifest.json');
});
test('fence must drain all local writers and cannot automatically reopen',async()=>{
 const gate=new RecoveryWriterGate(),done=gate.enter();gate.hold();expect(()=>gate.enter()).toThrow('RECOVERY_HOLD');expect(()=>gate.assertLocallyDrained()).toThrow('RECOVERY_NOT_DRAINED');done();done();gate.assertLocallyDrained();expect(gate.status()).toEqual({held:true,active:0,externalDrainVerified:false});
 const complete=f.gate.enter();await expect(f.capture()).rejects.toThrow('RECOVERY_NOT_DRAINED');complete();
});
test.each(['purchase','refund','deletion'] as const)('new external %s watermark rejects old snapshot, including after receipt TTL',async field=>{
 const m=await f.capture();f.attest(m,{watermarks:{...m.watermarks,[field]:'f'.repeat(64)}});await expect(planCompatibleRecovery(input(m),f.dry(m))).rejects.toThrow('RECOVERY_STALE_WATERMARK');
});
test.each(['key','expired','future','version','digest'] as const)('rejects independent %s mismatch',async mode=>{
 const m=await f.capture();f.attest(m,mode==='key'?{keyGenerations:{...Object.fromEntries(m.entries.map(e=>[e.scope,e.keyGeneration])),'credit-packs':'fake-billing-g2'}}:mode==='expired'?{expiresAtMs:f.now}:mode==='future'?{verifiedAtMs:f.now+1}:mode==='version'?{generation:'other-generation'}:{receivedSha256:'f'.repeat(64)});
 await expect(planCompatibleRecovery(input(m),f.dry(m))).rejects.toThrow(/RECOVERY_/);
});
test('wrong fake encryption key is rejected despite valid labels and file hashes',async()=>{const m=await f.capture();f.attest(m);f.badKeys=true;await expect(planCompatibleRecovery(input(m),f.dry(m))).rejects.toThrow('FIXTURE_KEY_CHALLENGE_FAILED');});
test('corruption, omitted scope, downgraded schema and unapproved target all fail closed',async()=>{
 const m=await f.capture();f.attest(m);
 await expect(planCompatibleRecovery({...input(m),approvedScopes:f.scopes.slice(1)},f.dry(m))).rejects.toThrow('RECOVERY_INCOMPLETE_SET');
 const old=clone(f.scopes);old.find(s=>s.scope==='credit-packs')!.schema.version=1;
 await expect(planCompatibleRecovery({...input(m),approvedScopes:old},f.dry(m))).rejects.toThrow('RECOVERY_SCHEMA_OR_KEY_MISMATCH');
 await expect(planCompatibleRecovery({...input(m),targetSourceSha:'6065f6f70f7ed2fc2fa522e65d90dfdcb5315044'},f.dry(m))).rejects.toThrow('RECOVERY_TARGET_NOT_APPROVED');
 const file=join(f.output,m.generation,'credit-packs.sqlite');writeFileSync(file,Buffer.concat([readFileSync(file),Buffer.alloc(512)]));
 await expect(planCompatibleRecovery(input(m),f.dry(m))).rejects.toThrow('RECOVERY_CORRUPT_SNAPSHOT');
});
test('attestation tampering and head changing during verification cannot authorize restore',async()=>{
 const m=await f.capture();f.attest(m);let reads=0;const ports=f.dry(m);
 await expect(planCompatibleRecovery(input(m),{...ports,independentHead:async()=>{const h=await ports.independentHead();if(++reads===2)h!.objectVersion='new-version';return h;}})).rejects.toThrow('RECOVERY_ATTESTATION_CHANGED');
 const p=join(f.independent,'head.json');const body=JSON.parse(readFileSync(p,'utf8'));body.body=body.body.replace('synthetic-g1','synthetic-g2');writeFileSync(p,JSON.stringify(body));await expect(planCompatibleRecovery(input(m),ports)).rejects.toThrow('FIXTURE_ATTESTATION_TAMPERED');
});
test('refund boundary changing within capture prevents complete publication',async()=>{
 const publish=f.ports.publishComplete;let published=false;f.ports.publishComplete=async m=>{published=true;return publish(m);};const backup=f.ports.backup;
 f.ports.backup=async(s,g)=>{const e=await backup(s,g);f.boundary.refund='e'.repeat(64);return e;};
 await expect(f.capture()).rejects.toThrow('RECOVERY_BOUNDARY_CHANGED');expect(published).toBe(false);
});
test('fresh inventory must include newly enabled scope and exact source approval',async()=>{
 const m=await f.capture();f.attest(m);const extra={...f.scopes[0],scope:'operations',file:'operations.sqlite'};
 await expect(planCompatibleRecovery({...input(m),approvedScopes:[...f.scopes,extra]},f.dry(m))).rejects.toThrow('RECOVERY_INCOMPLETE_SET');
});

test('new AI budget scope backup retains reservations and daily ceiling on a separate candidate reopen copy',async()=>{
 const m=await f.capture();f.attest(m);expect(m.entries.find(e=>e.scope==='ai-budget')).toMatchObject({keyGeneration:null,schema:{version:1}});
 const snapshot=join(f.output,m.generation),hashes=()=>m.entries.map(e=>createHash('sha256').update(readFileSync(join(snapshot,e.file))).digest('hex'));
 const before=hashes();await planCompatibleRecovery(input(m),f.dry(m));expect(hashes()).toEqual(before);
 const copy=join(f.root,'budget-reopen');mkdirSync(copy,{mode:0o700});copyFileSync(join(snapshot,'ai-budget.sqlite'),join(copy,'ai-budget.sqlite'));
 const budget=new SqliteAccountAiBudget(join(copy,'ai-budget.sqlite'),copy,syntheticBudgetConfig(f.now),()=>f.now);
 try{const envelope={model:'gpt-5.6-terra',inputBytes:100,maxOutputTokens:1200};
  expect(budget.reserve('synthetic-budget-owner','budget-one','answer_generation','a'.repeat(64),envelope)).toBe(false);
  expect(()=>budget.reserve('synthetic-budget-owner','budget-three','answer_generation','a'.repeat(64),envelope)).toThrow('AI_BUDGET_DAILY_EXCEEDED');
 }finally{budget.close();}
 expect(hashes()).toEqual(before);
});
test('capture snapshots approved primitive inputs and strips unrelated adapter metadata',async()=>{
 const request={generation:'synthetic-g1',sourceSha:'99264144dc11151c1d41b6f6f5123fc3cea3e2a6',approvalId:'synthetic-owner-approval',scopes:f.scopes,now:()=>f.now};
 const acquire=f.ports.acquireFence,backup=f.ports.backup;
 const m=await captureRecoveryGeneration(request,{...f.ports,acquireFence:async scopes=>{request.generation='changed-generation';request.sourceSha='f'.repeat(40);request.approvalId='changed-approval';return acquire(scopes);},backup:async(s,g)=>({...await backup(s,g),privateRaw:'synthetic-should-not-retain'})});
 expect(m).toMatchObject({generation:'synthetic-g1',sourceSha:'99264144dc11151c1d41b6f6f5123fc3cea3e2a6',approvalId:'synthetic-owner-approval'});
 expect(JSON.stringify(m)).not.toContain('synthetic-should-not-retain');expect(JSON.stringify(m)).not.toContain('privateRaw');
});
test('mutable shared independent head cannot evade the final attestation recheck',async()=>{
 const m=await f.capture();f.attest(m);const shared=f.readHead(),ports=f.dry(m);
 await expect(planCompatibleRecovery(input(m),{...ports,independentHead:async()=>shared,validateKeysAndInvariants:async manifest=>{await ports.validateKeysAndInvariants(manifest);shared.objectVersion='changed-head-version';}})).rejects.toThrow('RECOVERY_ATTESTATION_CHANGED');
});
test('dry-run snapshots caller manifest and approved target before asynchronous validation',async()=>{
 const m=clone(await f.capture());f.attest(m);const request=input(m),original=request.targetSourceSha,ports=f.dry(m);let inspected=false;
 const result=await planCompatibleRecovery(request,{...ports,inspectSnapshot:async e=>{if(!inspected){inspected=true;request.targetSourceSha='f'.repeat(40);m.entries[0].sha256='e'.repeat(64);}return ports.inspectSnapshot(e);}});
 expect(result.targetSourceSha).toBe(original);expect(result.productionApproval).toBe(false);expect(result.restoreExecuted).toBe(false);
});
test('shared inspect result mutation cannot rewrite the before-image during capture',async()=>{
 let shared:any;const inspect=f.ports.inspect,backup=f.ports.backup;
 await expect(captureRecoveryGeneration({generation:'synthetic-g1',sourceSha:'99264144dc11151c1d41b6f6f5123fc3cea3e2a6',approvalId:'synthetic-owner-approval',scopes:f.scopes,now:()=>f.now},{...f.ports,
  inspect:async s=>{const e=await inspect(s);if(s.scope==='account-ai')shared=e;return e;},
  backup:async(s,g)=>{const e=await backup(s,g);if(s.scope==='account-ai'){shared.logicalSha256='f'.repeat(64);return {...e,logicalSha256:shared.logicalSha256};}return e;},
 })).rejects.toThrow('RECOVERY_LOGICAL_MISMATCH');
});
test('runtime fence loss or expiry after slow verification cannot produce a compatible plan',async()=>{
 const m=await f.capture();f.attest(m);const ports=f.dry(m);let fences=0;
 await expect(planCompatibleRecovery(input(m),{...ports,assertRuntimeFenced:async()=>{if(++fences===2)throw Error('SYNTHETIC_FENCE_LOST');}})).rejects.toThrow('SYNTHETIC_FENCE_LOST');
 await expect(planCompatibleRecovery(input(m),{...ports,validateKeysAndInvariants:async manifest=>{await ports.validateKeysAndInvariants(manifest);f.now+=60000;}})).rejects.toThrow('RECOVERY_ATTESTATION_EXPIRED');
});
test('unbounded or malformed approval, inventory, manifest and independent head fail before snapshot I/O',async()=>{
 const request={generation:'synthetic-g1',sourceSha:'99264144dc11151c1d41b6f6f5123fc3cea3e2a6',approvalId:'synthetic-owner-approval',scopes:f.scopes,now:()=>f.now};
 const acquire=jest.fn(f.ports.acquireFence);
 for(const scopes of [[],Array(33).fill(f.scopes[0]),[f.scopes[0],f.scopes[0]],[{...f.scopes[0],scope:'../outside'}]])await expect(captureRecoveryGeneration({...request,scopes},{...f.ports,acquireFence:acquire})).rejects.toThrow(/RECOVERY_/);
 await expect(captureRecoveryGeneration({...request,sourceSha:{toString:()=>request.sourceSha} as any},{...f.ports,acquireFence:acquire})).rejects.toThrow('RECOVERY_APPROVAL_INVALID');expect(acquire).not.toHaveBeenCalled();
 const m=await f.capture();f.attest(m);const ports=f.dry(m),inspect=jest.fn(ports.inspectSnapshot);
 for(const bytes of [511,Infinity,Number.MAX_SAFE_INTEGER+1]){const bad=clone(m);bad.entries[0].bytes=bytes;await expect(planCompatibleRecovery(input(bad),{...ports,inspectSnapshot:inspect})).rejects.toThrow('RECOVERY_ENTRY_INVALID');}
 const h=f.readHead();h.keyGenerations=Object.fromEntries(Array.from({length:33},(_,i)=>['scope-'+i,null]));
 await expect(planCompatibleRecovery(input(m),{...ports,independentHead:async()=>h,inspectSnapshot:inspect})).rejects.toThrow('RECOVERY_ATTESTATION_INVALID');expect(inspect).not.toHaveBeenCalled();
});
