import {createHash} from 'crypto';

/** This plan and every adapter in this module are offline rehearsal capabilities.
 * No production executor, credential reader or HTTP route consumes them. */
export const PAID_DELETION_SCOPES = [
  'identity', 'sessions', 'consent', 'legacy-purchases', 'credit-packs',
  'subscriptions', 'ai-results', 'ai-reports', 'support', 'backup-restore',
] as const;
export type PaidDeletionBinding = {caseId:string;accountRef:string;identityRef:string};
export type PaidDeletionEvidence = PaidDeletionBinding & {
  scopes:readonly string[];
  identityConfirmed:boolean;
  finance:{unspentUses:number;refundDebt:number;pendingPurchases:number;pendingConsumption:number;unresolvedRefunds:number;evidenceRef:string};
  subscriptions:{historyReviewed:boolean;activeContracts:number;evidenceRef:string};
  ai:{dispatched:number;unsettled:number;review:number;evidenceRef:string};
  retention:{policyApproved:boolean;independent:boolean;encrypted:boolean;decryptionVerified:boolean;archiveGeneration:string;evidenceRef:string};
  provider:{state:'ready'|'pending'|'outage';evidenceRef:string};
  writers:{epoch:string;allWritersFenced:boolean;drained:boolean;activeWriters:number};
  backup:{generation:string;independentVerified:boolean;deletionWatermarkGeneration:string;evidenceRef:string};
  watermark:{generation:string;independent:boolean;available:boolean};
  resources:{retention:'synthetic-ready'|'owner-resource-required';watermark:'synthetic-ready'|'owner-resource-required'};
};
export type PaidDeletionApproval = PaidDeletionBinding & {
  approved:true;mode:'synthetic-only';evidenceDigest:string;expiresAtMs:number;
};
export type PaidDeletionDryRun = {
  eligible:boolean;productionExecution:false;evidenceDigest:string;
  status:'READY_SYNTHETIC_DRY_RUN'|'BLOCKED_PRECONDITIONS'|'BLOCKED_UNTIL_OWNER_RESOURCE';
  blockers:string[];
};
const ref = (v:unknown):v is string => typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const label = (v:unknown):v is string => typeof v==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
export const validDeletionBinding = (v:PaidDeletionBinding) =>
  !!v && label(v.caseId) && ref(v.accountRef) && ref(v.identityRef);
export const sameDeletionBinding = (a:PaidDeletionBinding,b:PaidDeletionBinding) =>
  a.caseId===b.caseId && a.accountRef===b.accountRef && a.identityRef===b.identityRef;
function canonical(value:unknown):string {
  if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}';
  throw Error('PAID_DELETION_EVIDENCE_INVALID');
}
export const paidDeletionEvidenceDigest = (evidence:PaidDeletionEvidence) =>
  createHash('sha256').update(canonical(evidence)).digest('hex');

/** Pure no-op: checks all prerequisites together, with no writes or provider calls.
 * Opaque refs must be derived in an approved protected adapter, never raw IDs. */
export function paidDeletionDryRun(binding:PaidDeletionBinding,evidence:PaidDeletionEvidence,
  approval:PaidDeletionApproval|undefined,now:number):PaidDeletionDryRun {
  const blockers:string[]=[];
  let digest='';
  try{digest=paidDeletionEvidenceDigest(evidence);}catch{blockers.push('EVIDENCE_INVALID');}
  const e=evidence;
  if(!Number.isSafeInteger(now)||now<0)blockers.push('CLOCK_INVALID');
  if(!validDeletionBinding(binding)||!e||!validDeletionBinding(e)||!sameDeletionBinding(binding,e))blockers.push('EXACT_CASE_IDENTITY_REQUIRED');
  if(!approval||approval.approved!==true||approval.mode!=='synthetic-only'||!validDeletionBinding(approval)||
    !sameDeletionBinding(binding,approval)||approval.evidenceDigest!==digest||!Number.isSafeInteger(approval.expiresAtMs)||
    approval.expiresAtMs<=now)blockers.push('EXACT_CASE_APPROVAL_REQUIRED');
  const scopes=Array.isArray(e?.scopes)?e.scopes:[];
  if(scopes.length!==PAID_DELETION_SCOPES.length||new Set(scopes).size!==scopes.length||
    PAID_DELETION_SCOPES.some(s=>!scopes.includes(s)))blockers.push('SCOPE_INCOMPLETE');
  if(e?.identityConfirmed!==true)blockers.push('IDENTITY_UNCONFIRMED');
  const zero=(n:unknown)=>Number.isSafeInteger(n)&&n===0;
  if(!e?.finance||![e.finance.unspentUses,e.finance.refundDebt,e.finance.pendingPurchases,
    e.finance.pendingConsumption,e.finance.unresolvedRefunds].every(zero)||!ref(e.finance.evidenceRef))blockers.push('FINANCIAL_REVIEW_REQUIRED');
  if(e?.subscriptions?.historyReviewed!==true||!zero(e?.subscriptions?.activeContracts)||
    !ref(e?.subscriptions?.evidenceRef))blockers.push('SUBSCRIPTION_REVIEW_REQUIRED');
  if(!e?.ai||![e.ai.dispatched,e.ai.unsettled,e.ai.review].every(zero)||!ref(e.ai.evidenceRef))blockers.push('AI_SETTLEMENT_REQUIRED');
  if(e?.retention?.policyApproved!==true||e?.retention?.independent!==true||e?.retention?.encrypted!==true||
    e?.retention?.decryptionVerified!==true||!label(e?.retention?.archiveGeneration)||!ref(e?.retention?.evidenceRef))blockers.push('RETENTION_REVIEW_REQUIRED');
  if(e?.provider?.state!=='ready'||!ref(e?.provider?.evidenceRef))blockers.push('PROVIDER_PENDING');
  if(e?.writers?.allWritersFenced!==true||e?.writers?.drained!==true||!zero(e?.writers?.activeWriters)||
    !label(e?.writers?.epoch))blockers.push('WRITER_FENCE_REQUIRED');
  if(e?.backup?.independentVerified!==true||!label(e?.backup?.generation)||!ref(e?.backup?.evidenceRef))blockers.push('INDEPENDENT_BACKUP_REQUIRED');
  if(e?.watermark?.independent!==true||e?.watermark?.available!==true||!label(e?.watermark?.generation)||
    e?.backup?.deletionWatermarkGeneration!==e?.watermark?.generation)blockers.push('CURRENT_WATERMARK_REQUIRED');
  const ownerBlocked=e?.resources?.retention!=='synthetic-ready'||e?.resources?.watermark!=='synthetic-ready';
  if(ownerBlocked)blockers.push('BLOCKED_UNTIL_OWNER_RESOURCE');
  return {eligible:blockers.length===0,productionExecution:false,evidenceDigest:digest,
    status:ownerBlocked?'BLOCKED_UNTIL_OWNER_RESOURCE':blockers.length?'BLOCKED_PRECONDITIONS':'READY_SYNTHETIC_DRY_RUN',blockers};
}

export type DeletionWriteKind = 'identity-exchange'|'purchase-grant'|'rtdn'|'ai-dispatch'|'ai-settlement';
export type DeletionWriteSubjects = {accountRef?:string;identityRef?:string;purchaseRef?:string};
export type DeletionBoundaryState = {independent:boolean;available:boolean;generation:string;blocked:boolean};
/** Production implementations must hold an authoritative fence across the entire
 * transaction (including commit) and all writers/processes. A check followed by
 * an unrelated write does not satisfy this port. Refuse on resource outage. */
export interface PaidDeletionWriteFence {
  withFence<T>(subjects:DeletionWriteSubjects,kind:DeletionWriteKind,
    operation:(state:DeletionBoundaryState)=>Promise<T>):Promise<T>;
}
export async function withPaidDeletionWritePermit<T>(kind:DeletionWriteKind,subjects:DeletionWriteSubjects,
  fence:PaidDeletionWriteFence,operation:()=>T|Promise<T>):Promise<T> {
  if(!['identity-exchange','purchase-grant','rtdn','ai-dispatch','ai-settlement'].includes(kind)||
    !subjects||Object.values(subjects).some(v=>!ref(v))||
    (kind==='identity-exchange'?!ref(subjects.identityRef):!ref(subjects.accountRef))||
    ((kind==='purchase-grant'||kind==='rtdn')&&!ref(subjects.purchaseRef)))throw Error('PAID_DELETION_SUBJECT_REQUIRED');
  return fence.withFence(subjects,kind,async state=>{
    if(!state||state.independent!==true||state.available!==true||!label(state.generation))throw Error('BLOCKED_UNTIL_OWNER_RESOURCE');
    if(state.blocked)throw Error('PAID_DELETION_WRITE_FENCED');
    return await operation();
  });
}
export function assertPaidDeletionRestoreGeneration(snapshotGeneration:string,current:DeletionBoundaryState):void {
  if(!current||current.independent!==true||current.available!==true||!label(current.generation))throw Error('BLOCKED_UNTIL_OWNER_RESOURCE');
  if(!label(snapshotGeneration)||snapshotGeneration!==current.generation)throw Error('PAID_DELETION_STALE_RESTORE');
}
