import {createHash} from 'crypto';

const digest = (value:unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha = (value:unknown):value is string => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const id = (value:unknown):value is string => typeof value==='string' && /^[a-z][a-z0-9_-]{0,63}$/.test(value);
const safeTime = (value:number) => Number.isSafeInteger(value) && value > 0;
export type RecoverySchema = {applicationId:number;version:number;schemaSha256:string};
export type RecoveryScope = {scope:string;file:string;schema:RecoverySchema;keyGeneration:string|null};
export type RecoveryEntry = RecoveryScope & {bytes:number;sha256:string;logicalSha256:string};
export type RecoveryWatermarks = {purchase:string;refund:string;deletion:string;aiSpend:string;deletionHistory:'complete-from-origin'};
export type RecoveryGeneration = {
  format:1;generation:string;sourceSha:string;approvalId:string;fenceId:string;
  capturedAtMs:number;watermarks:RecoveryWatermarks;entries:RecoveryEntry[];complete:true;
};
export type IndependentRecoveryHead = {
  generation:string;manifestSha256:string;sourceSha:string;watermarks:RecoveryWatermarks;
  keyGenerations:Record<string,string|null>;verifiedAtMs:number;expiresAtMs:number;
  objectVersion:string;receivedSha256:string;
};
export interface RecoveryFenceLease { id:string;assertDrained():Promise<void>;release():Promise<void>; }
/** Explicit trusted operator ports. No runtime implementation, SDK, environment,
 * credential lookup or production paths. A process-local mutex cannot implement
 * assertDrained for all HTTP, RTDN, timers and external provider work. */
export interface RecoveryGenerationPorts {
  acquireFence(scopes:readonly string[]):Promise<RecoveryFenceLease>;
  currentWatermarks():Promise<RecoveryWatermarks>;
  inspect(scope:RecoveryScope):Promise<RecoveryEntry>;
  backup(scope:RecoveryScope,generation:string):Promise<RecoveryEntry>;
  validateKeysAndInvariants(generation:string|null):Promise<void>;
  publishComplete(manifest:RecoveryGeneration):Promise<void>;
}
function fail(code:string):never { throw Error(code); }
function checkSchema(s:RecoverySchema) {
  if(!s || !Number.isSafeInteger(s.applicationId)||s.applicationId<=0||s.applicationId>2147483647||!Number.isSafeInteger(s.version)||s.version<0||s.version>1000||!sha(s.schemaSha256)) fail('RECOVERY_SCHEMA_INVALID');
}
function checkScope(s:RecoveryScope) {
  if(!s || !id(s.scope)||s.file!==s.scope+'.sqlite'||(s.keyGeneration!==null&&!id(s.keyGeneration)))fail('RECOVERY_SCOPE_INVALID');
  checkSchema(s.schema);
  // The existing BetaStore identifies its schema by application ID + exact SQL
  // and deliberately leaves user_version at zero. Never infer empty/new state.
  if(s.schema.version===0&&(s.scope!=='gateway'||s.schema.applicationId!==1246577223))fail('RECOVERY_SCHEMA_INVALID');
}
function checkEntry(e:RecoveryEntry) {
  checkScope(e);
  if(!Number.isSafeInteger(e.bytes)||e.bytes<512||!sha(e.sha256)||!sha(e.logicalSha256))fail('RECOVERY_ENTRY_INVALID');
}
function checkScopes(scopes:readonly RecoveryScope[]) {
  if(!Array.isArray(scopes)||scopes.length<1||scopes.length>32)fail('RECOVERY_INVENTORY_INVALID');
  const names=new Set<string>();for(const s of scopes){checkScope(s);if(names.has(s.scope))fail('RECOVERY_DUPLICATE_SCOPE');names.add(s.scope);}
}
function checkWatermarks(w:RecoveryWatermarks) {
  if(!w || !sha(w.purchase)||!sha(w.refund)||!sha(w.deletion)||!sha(w.aiSpend)||Object.keys(w).sort().join(',')!=='aiSpend,deletion,deletionHistory,purchase,refund')fail('RECOVERY_WATERMARK_INVALID');
  if(w.deletionHistory!=='complete-from-origin')fail('RECOVERY_DELETION_HISTORY_UNPROVEN');
}
function shape(e:RecoveryScope) { return {scope:e.scope,file:e.file,schema:{applicationId:e.schema.applicationId,version:e.schema.version,schemaSha256:e.schema.schemaSha256},keyGeneration:e.keyGeneration}; }
function same(a:unknown,b:unknown,code:string) {if(JSON.stringify(a)!==JSON.stringify(b))fail(code);}
function compareShape(e:RecoveryEntry,s:RecoveryScope) {checkEntry(e);same(shape(e),shape(s),'RECOVERY_SCHEMA_OR_KEY_MISMATCH');}
function compareLogical(a:RecoveryEntry,b:RecoveryEntry) {compareShape(a,b);if(a.logicalSha256!==b.logicalSha256)fail('RECOVERY_LOGICAL_MISMATCH');}
export function recoveryManifestSha256(m:RecoveryGeneration) {return digest(m);}
// Normalize only bounded allowlisted fields before asynchronous work. Trusted
// ports must authenticate real operator approval and immutable object versions;
// freezing caller objects is not a replacement for a distributed/runtime fence.
function copyScope(s:RecoveryScope):RecoveryScope {checkScope(s);const v=shape(s);Object.freeze(v.schema);return Object.freeze(v);}
function copyEntry(e:RecoveryEntry):RecoveryEntry {checkEntry(e);const v={...copyScope(e),bytes:e.bytes,sha256:e.sha256,logicalSha256:e.logicalSha256};return Object.freeze(v);}
function copyWatermarks(w:RecoveryWatermarks):RecoveryWatermarks {checkWatermarks(w);return Object.freeze({purchase:w.purchase,refund:w.refund,deletion:w.deletion,aiSpend:w.aiSpend,deletionHistory:w.deletionHistory});}
function copyManifest(m:RecoveryGeneration):RecoveryGeneration {
  if(!m||m.format!==1||m.complete!==true||!id(m.generation)||!id(m.approvalId)||!id(m.fenceId)||typeof m.sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(m.sourceSha)||!safeTime(m.capturedAtMs))fail('RECOVERY_MANIFEST_INVALID');
  if(!Array.isArray(m.entries)||m.entries.length<1||m.entries.length>32)fail('RECOVERY_INCOMPLETE_SET');
  const entries=m.entries.map(copyEntry);Object.freeze(entries);
  return Object.freeze({format:1,generation:m.generation,sourceSha:m.sourceSha,approvalId:m.approvalId,fenceId:m.fenceId,capturedAtMs:m.capturedAtMs,watermarks:copyWatermarks(m.watermarks),entries,complete:true});
}
function copyHead(h:IndependentRecoveryHead):IndependentRecoveryHead {
  if(!h||!id(h.generation)||!id(h.objectVersion)||!sha(h.manifestSha256)||!sha(h.receivedSha256)||typeof h.sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(h.sourceSha)||!safeTime(h.verifiedAtMs)||!safeTime(h.expiresAtMs)||
    !h.keyGenerations||typeof h.keyGenerations!=='object'||Array.isArray(h.keyGenerations))fail('RECOVERY_ATTESTATION_INVALID');
  const keys=Object.entries(h.keyGenerations);if(keys.length<1||keys.length>32||keys.some(([key,value])=>!id(key)||(value!==null&&!id(value))))fail('RECOVERY_ATTESTATION_INVALID');
  return Object.freeze({generation:h.generation,manifestSha256:h.manifestSha256,sourceSha:h.sourceSha,watermarks:copyWatermarks(h.watermarks),keyGenerations:Object.freeze(Object.fromEntries(keys.sort())),verifiedAtMs:h.verifiedAtMs,expiresAtMs:h.expiresAtMs,objectVersion:h.objectVersion,receivedSha256:h.receivedSha256});
}

/** Captures a new generation through caller-supplied adapters. Publication is the
 * final step; an interrupted backup remains incomplete and is never cleaned up.
 * Whole-set atomicity requires the separately supplied, currently unavailable
 * production fence. No capture or restore is wired into the running service. */
export async function captureRecoveryGeneration(input:{generation:string;sourceSha:string;approvalId:string;scopes:readonly RecoveryScope[];now:()=>number},ports:RecoveryGenerationPorts):Promise<RecoveryGeneration> {
  checkScopes(input.scopes);
  if(!id(input.generation)||!id(input.approvalId)||typeof input.sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(input.sourceSha))fail('RECOVERY_APPROVAL_INVALID');
  const {generation,sourceSha,approvalId,now}=input;
  if(typeof now!=='function')fail('RECOVERY_CLOCK_INVALID');
  const scopes=input.scopes.map(copyScope);
  scopes.sort((a,b)=>a.scope.localeCompare(b.scope));
  const lease=await ports.acquireFence(scopes.map(s=>s.scope));
  try {
    const fenceId=lease.id;if(!id(fenceId))fail('RECOVERY_FENCE_INVALID');
    await lease.assertDrained();const start=now();if(!safeTime(start))fail('RECOVERY_CLOCK_INVALID');
    const boundary=copyWatermarks(await ports.currentWatermarks());
    await ports.validateKeysAndInvariants(null);
    const before:RecoveryEntry[]=[];
    for(const s of scopes){await lease.assertDrained();const e=copyEntry(await ports.inspect(s));compareShape(e,s);before.push(e);}
    const entries:RecoveryEntry[]=[];
    for(const [i,s] of scopes.entries()) {
      await lease.assertDrained();const e=copyEntry(await ports.backup(s,generation));compareLogical(e,before[i]);entries.push(e);
    }
    await ports.validateKeysAndInvariants(generation);
    for(const [i,s] of scopes.entries()){const e=copyEntry(await ports.inspect(s));compareLogical(e,before[i]);}
    same(copyWatermarks(await ports.currentWatermarks()),boundary,'RECOVERY_BOUNDARY_CHANGED');
    await lease.assertDrained();const capturedAtMs=now();
    if(!safeTime(capturedAtMs)||capturedAtMs<start||capturedAtMs-start>300000)fail('RECOVERY_CAPTURE_WINDOW_INVALID');
    const manifest=copyManifest({format:1,generation,sourceSha,approvalId,fenceId,capturedAtMs,watermarks:boundary,entries,complete:true});
    await ports.publishComplete(manifest);
    return manifest;
  } finally {await lease.release();}
}

export interface RecoveryDryRunPorts {
  independentHead():Promise<IndependentRecoveryHead|null>;
  inspectSnapshot(entry:RecoveryEntry):Promise<RecoveryEntry>;
  validateKeysAndInvariants(manifest:RecoveryGeneration):Promise<void>;
  assertRuntimeFenced():Promise<void>;
}
/** Read-only restore planning; it never opens/writes a live DB, copies files,
 * enables providers, accepts a downgrade or issues a production GO. The current
 * external head is mandatory even when the source disk has been lost. */
export async function planCompatibleRecovery(input:{manifest:RecoveryGeneration;approvedScopes:readonly RecoveryScope[];targetSourceSha:string;approvedTargetSourceSha:string;now:()=>number},ports:RecoveryDryRunPorts) {
  checkScopes(input.approvedScopes);const m=copyManifest(input.manifest);
  const {targetSourceSha,approvedTargetSourceSha,now:clock}=input;
  if(typeof clock!=='function')fail('RECOVERY_CLOCK_INVALID');
  if(typeof targetSourceSha!=='string'||!/^[a-f0-9]{40}$/.test(targetSourceSha)||targetSourceSha!==approvedTargetSourceSha)fail('RECOVERY_TARGET_NOT_APPROVED');
  checkWatermarks(m.watermarks);
  if(!Array.isArray(m.entries)||m.entries.length!==input.approvedScopes.length)fail('RECOVERY_INCOMPLETE_SET');
  const expected=input.approvedScopes.map(copyScope).sort((a,b)=>a.scope.localeCompare(b.scope));
  for(const [i,e] of m.entries.entries())compareShape(e,expected[i]);
  await ports.assertRuntimeFenced();
  const now=clock();if(!safeTime(now)||now<m.capturedAtMs)fail('RECOVERY_CLOCK_INVALID');
  const fetchedHead=await ports.independentHead();
  if(!fetchedHead)fail('BLOCKED_UNTIL_OWNER_RESOURCE');
  const head=copyHead(fetchedHead);
  const manifestSha256=recoveryManifestSha256(m);
  if(!id(head.objectVersion)||!safeTime(head.verifiedAtMs)||!safeTime(head.expiresAtMs)||head.verifiedAtMs>now||head.verifiedAtMs<m.capturedAtMs||head.expiresAtMs<=now||head.expiresAtMs-head.verifiedAtMs>300000)fail('RECOVERY_ATTESTATION_INVALID');
  if(head.manifestSha256!==manifestSha256||head.receivedSha256!==manifestSha256||head.generation!==m.generation||head.sourceSha!==m.sourceSha)fail('RECOVERY_STALE_GENERATION');
  same(head.watermarks,m.watermarks,'RECOVERY_STALE_WATERMARK');
  same(Object.entries(head.keyGenerations).sort(),m.entries.map(e=>[e.scope,e.keyGeneration]).sort(),'RECOVERY_KEY_GENERATION_MISMATCH');
  for(const e of m.entries) {const actual=copyEntry(await ports.inspectSnapshot(e));compareLogical(actual,e);if(actual.bytes!==e.bytes||actual.sha256!==e.sha256)fail('RECOVERY_CORRUPT_SNAPSHOT');}
  await ports.validateKeysAndInvariants(m);
  await ports.assertRuntimeFenced();
  // Re-read the independently maintained head after potentially expensive checks.
  const latestHead=await ports.independentHead();
  if(!latestHead)fail('BLOCKED_UNTIL_OWNER_RESOURCE');
  same(copyHead(latestHead),head,'RECOVERY_ATTESTATION_CHANGED');
  const end=clock();if(!safeTime(end)||end<now||end>=head.expiresAtMs)fail('RECOVERY_ATTESTATION_EXPIRED');
  return {status:'COMPATIBLE_HOLD' as const,productionApproval:false as const,restoreExecuted:false as const,manifestSha256,targetSourceSha,scopeCount:m.entries.length};
}

/** Process-local hook for integrations to use at *every* writer entry. It only
 * proves local drain. A separate all-process/provider fence must be asserted.
 * HOLD is sticky until a separately reviewed restart; release never reopens it. */
export class RecoveryWriterGate {
  private held=false;private active=0;
  enter() {if(this.held)fail('RECOVERY_HOLD');this.active++;let closed=false;return ()=>{if(!closed){closed=true;this.active--;}};}
  hold() {this.held=true;}
  assertLocallyDrained() {if(!this.held||this.active!==0)fail('RECOVERY_NOT_DRAINED');}
  status() {return {held:this.held,active:this.active,externalDrainVerified:false as const};}
}
