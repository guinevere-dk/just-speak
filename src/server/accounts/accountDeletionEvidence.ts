import {createHash} from 'crypto';
import type {BillingDeletionInventory} from '../billing/creditPackLedger';
import {SqliteStatutoryRetention,StatutoryRecord} from '../billing/statutoryRetention';
import {STATUTORY_RETENTION_VERSION,statutoryRetentionDeadline} from '../../config/statutoryRetention';

export const DELETION_EXTERNAL_SCOPES=['accounts-shared-install','legacy-gateway-exports','operations-logs','provider-records','backups-snapshots','writer-quiescence'] as const;
export type DeletionExternalScope=typeof DELETION_EXTERNAL_SCOPES[number];
export interface DeletionExternalProof {
 scope:DeletionExternalScope;disposition:'erased'|'not-present'|'retained-legally';artifactSha256:string;approvalSha256:string;checkedAtMs:number;
}
export const DELETION_RECORD_CATEGORIES=['contract','payment_supply','withdrawal','complaint'] as const;
export type DeletionRecordCategory=typeof DELETION_RECORD_CATEGORIES[number];
export type DeletionClosureProof={source:string;id:string;category:DeletionRecordCategory;policyApprovalSha256:string;closureEvidenceSha256:string}&(
 {disposition:'retain';occurredAtMs:number;retentionStartAtMs:number}|{disposition:'not-applicable'});
export interface DeletionExternalVerification {requestId:string;accountId:string;sourceDigest:string;externalProofs:DeletionExternalProof[];}
export interface DeletionOperatorEvidence extends DeletionExternalVerification {
 operatorApprovalSha256:string;legalApprovalSha256:string;pendingObligations:0;closures:DeletionClosureProof[];
}
type InventoryReceipt={scope:BillingDeletionInventory['scope'];digest:string;rowCount:number;scopes:BillingDeletionInventory['scopes'];transactionCount:number;transactionsSha256:string};
export interface DeletionEvidenceManifest {
 version:1;requestId:string;accountId:string;sourceDigest:string;inventory:InventoryReceipt[];
 coverage:{source:string;sourceId:string;category:DeletionRecordCategory;disposition:'retain'|'not-applicable'}[];
 retained:{id:string;sha256:string;source:string;sourceId:string;category:DeletionRecordCategory}[];evidenceSha256:string;manifestSha256:string;
}
/** An explicitly provisioned operator adapter must resolve the underlying artifacts
 * and approvals. Hash-shaped values alone are not legal approval or evidence that
 * an external deletion ran. No production adapter or HTTP ingestion is installed. */
export interface AccountDeletionExternalCapability {
 preflight(input:{requestId:string;accountId:string;sourceDigest:string}):DeletionOperatorEvidence|Promise<DeletionOperatorEvidence>;
 verify(input:{requestId:string;accountId:string;sourceDigest:string;manifest:DeletionEvidenceManifest}):DeletionExternalVerification|Promise<DeletionExternalVerification>;
}
const fail=(code='ACCOUNT_DELETION_EVIDENCE_INVALID'):never=>{throw Error(code);};
const hash=(value:unknown):string=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const keys=(value:unknown,required:string[],optional:string[]=[]):boolean=>isObject(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>required.includes(k)||optional.includes(k));
const isHash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const integer=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):isObject(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const canonicalHash=(value:unknown)=>hash(canonical(value));
const ledgerScopes:Record<BillingDeletionInventory['scope'],readonly string[]>={
 'credit-packs':['credit_accounts','credit_purchases','credit_jobs','credit_recoveries','credit_revocations','credit_recoveries_unattributed'],
 allowances:['allowance_accounts','allowance_periods','allowance_paid_periods','allowance_jobs','allowance_revocations'],subscriptions:['billing_accounts','billing_subscriptions'],
};
function validLedgerScopes(scope:BillingDeletionInventory['scope'],scopes:BillingDeletionInventory['scopes'],digest:string){
 const extra=scope==='credit-packs'&&scopes.some(s=>isObject(s)&&s.scope==='credit_free_windows');
 const expected=extra?[...ledgerScopes[scope],'credit_free_windows']:ledgerScopes[scope];
 return scopes.length===expected.length&&scopes.every(s=>keys(s,['scope','count','digest'])&&expected.includes(s.scope)&&integer(s.count)&&isHash(s.digest))
  &&new Set(scopes.map(s=>s.scope)).size===expected.length&&hash(scopes)===digest;
}
const sourceScope:Record<string,BillingDeletionInventory['scope']>={credit_purchases:'credit-packs',allowance_periods:'allowances',billing_subscriptions:'subscriptions'};
const transactionKey=(value:{source:string;id:string})=>value.source+':'+value.id;
const sortByKey=<T extends {source:string;id:string}>(values:T[])=>[...values].sort((a,b)=>transactionKey(a).localeCompare(transactionKey(b)));
const closureKey=(value:{source:string;id:string;category:string})=>transactionKey(value)+':'+value.category;
const sortedClosures=(values:DeletionClosureProof[])=>[...values].sort((a,b)=>closureKey(a).localeCompare(closureKey(b)));
const recordId=(requestId:string,accountId:string,source:string,id:string,category:string)=>hash(['account-deletion-evidence-v1',requestId,accountId,source,id,category]);
function binding(requestId:string,accountId:string,sourceDigest:string){
 if(typeof requestId!=='string'||!/^adr_[a-f0-9-]{36}$/.test(requestId)||typeof accountId!=='string'||!/^va_[a-f0-9-]{36}$/.test(accountId)||!isHash(sourceDigest))fail();
}
function inventoryReceipt(value:BillingDeletionInventory):InventoryReceipt {
 if(!keys(value,['scope','digest','rowCount','scopes','blockers','transactions'])||!Object.hasOwn(ledgerScopes,value.scope)||!isHash(value.digest)||!integer(value.rowCount)
  ||!Array.isArray(value.scopes)||!Array.isArray(value.blockers)||!Array.isArray(value.transactions))fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 if(!validLedgerScopes(value.scope,value.scopes,value.digest))fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 if(value.blockers.length)fail('ACCOUNT_DELETION_UNRESOLVED_BILLING');
 for(const t of value.transactions){
  if(!keys(t,['source','id','purchaseRef','document'])||sourceScope[t.source]!==value.scope||!isHash(t.id)||typeof t.purchaseRef!=='string'||!/^play_[a-f0-9]{64}$/.test(t.purchaseRef)||typeof t.document!=='string')fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 }
 if(new Set(value.transactions.map(transactionKey)).size!==value.transactions.length)fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 const transactionScope=value.scope==='credit-packs'?'credit_purchases':value.scope==='subscriptions'?'billing_subscriptions':'allowance_paid_periods';
 const transactionCount=value.scopes.find(s=>s.scope===transactionScope)?.count;
 if(value.transactions.length!==transactionCount)fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 return {scope:value.scope,digest:value.digest,rowCount:value.rowCount,scopes:value.scopes.map(s=>({...s})),transactionCount:value.transactions.length,transactionsSha256:canonicalHash(sortByKey(value.transactions))};
}
function receipts(inventories:BillingDeletionInventory[]){
 if(!Array.isArray(inventories)||!inventories.length||new Set(inventories.map(i=>i.scope)).size!==inventories.length)fail('ACCOUNT_DELETION_INVENTORY_INVALID');
 return inventories.map(inventoryReceipt).sort((a,b)=>a.scope.localeCompare(b.scope));
}
export function deletionSourceDigest(inventories:BillingDeletionInventory[]){return canonicalHash(receipts(inventories));}

/** Only this fixed transaction projection crosses into the retention store.
 * Full contracts, arbitrary strings, token/identity/session fields and AI payloads
 * are never accepted, even if supplied by a purported operator adapter. */
function minimalTransaction(t:BillingDeletionInventory['transactions'][number]):Record<string,unknown>{
 let value:unknown;try{value=JSON.parse(t.document);}catch{fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
 const fields:Record<string,string[]>={
  credit_purchases:['purchaseRef','productId','credits','purchasedAtMs','consumed','revoked','committedUses','contractSha256','termsVersion','termsSha256','catalogPriceKrw','orderId','purchaseCompletionTime','recordedAtMs'],
  allowance_periods:['purchaseRef','periodId','total','available','startsAtMs','expiresAtMs','verifiedAtMs','revoked','committedUses'],
  billing_subscriptions:['purchaseRef','productId','basePlanId','state','expiresAtMs','verifiedAtMs','acknowledgementPending'],
 };
 if(!keys(value,fields[t.source]??[],t.source==='billing_subscriptions'?['allowancePeriodKey']:t.source==='credit_purchases'?['purchaseOrigin']:[])||!isObject(value)||value.purchaseRef!==t.purchaseRef)fail('ACCOUNT_DELETION_TRANSACTION_INVALID');
 const textFields=['productId','basePlanId','periodId','allowancePeriodKey'];
 for(const [field,v] of Object.entries(value as Record<string,unknown>)){
  if(field==='purchaseRef')continue;
  if(['contractSha256','termsSha256'].includes(field)){if(!isHash(v))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(field==='orderId'){if(typeof v!=='string'||!/^GPA\.\d{4}-\d{4}-\d{4}-\d{5}(?:\.\.\d+)?$/.test(v))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(field==='purchaseCompletionTime'){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(v)||!integer(Date.parse(v)))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(field==='purchaseOrigin'){if(v!=='real'&&v!=='test')fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(textFields.includes(field)){if(typeof v!=='string'||!/^[A-Za-z0-9_.:-]{1,180}$/.test(v))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(['consumed','revoked','acknowledgementPending'].includes(field)){if(typeof v!=='boolean')fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(field==='state'){if(!['expired','revoked'].includes(String(v)))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');}
  else if(!(field==='verifiedAtMs'&&v===null)&&!integer(v))fail('ACCOUNT_DELETION_TRANSACTION_INVALID');
 }
 const projected=value as Record<string,unknown>;
 const expectedId=hash(t.source==='allowance_periods'?[t.source,t.purchaseRef,projected.periodId]:[t.source,t.purchaseRef]);
 if(t.id!==expectedId)fail('ACCOUNT_DELETION_TRANSACTION_INVALID');
 return canonical(value) as Record<string,unknown>;
}

export class AccountDeletionEvidence {
 constructor(private readonly retention:SqliteStatutoryRetention,private readonly now:()=>number=Date.now){}
 private time(){const n=this.now();if(!integer(n))fail();return n;}
 verifyExternal(requestId:string,accountId:string,sourceDigest:string,evidence:DeletionExternalVerification):void{
  binding(requestId,accountId,sourceDigest);const now=this.time();
  if(!isObject(evidence)||evidence.requestId!==requestId||evidence.accountId!==accountId||evidence.sourceDigest!==sourceDigest||!Array.isArray(evidence.externalProofs)
   ||evidence.externalProofs.length!==DELETION_EXTERNAL_SCOPES.length)fail('ACCOUNT_DELETION_EXTERNAL_EVIDENCE_REQUIRED');
  const seen=new Set<string>();
  for(const p of evidence.externalProofs){
   if(!keys(p,['scope','disposition','artifactSha256','approvalSha256','checkedAtMs'])||!DELETION_EXTERNAL_SCOPES.includes(p.scope)||seen.has(p.scope)
    ||!['erased','not-present','retained-legally'].includes(p.disposition)||!isHash(p.artifactSha256)||!isHash(p.approvalSha256)||!integer(p.checkedAtMs)||p.checkedAtMs>now||now-p.checkedAtMs>86400000)fail('ACCOUNT_DELETION_EXTERNAL_EVIDENCE_REQUIRED');
   seen.add(p.scope);
  }
 }
 private approved(requestId:string,accountId:string,sourceDigest:string,evidence:DeletionOperatorEvidence){
  this.verifyExternal(requestId,accountId,sourceDigest,evidence);
  if(!keys(evidence,['requestId','accountId','sourceDigest','externalProofs','operatorApprovalSha256','legalApprovalSha256','pendingObligations','closures'])
   ||!isHash(evidence.operatorApprovalSha256)||!isHash(evidence.legalApprovalSha256)||evidence.pendingObligations!==0||!Array.isArray(evidence.closures))fail();
  const now=this.time();
  for(const c of evidence.closures){
   const dateFields=c?.disposition==='retain'?['occurredAtMs','retentionStartAtMs']:[];
   if(!keys(c,['source','id','category','disposition','policyApprovalSha256','closureEvidenceSha256',...dateFields])||!Object.hasOwn(sourceScope,c.source)||!isHash(c.id)
    ||!DELETION_RECORD_CATEGORIES.includes(c.category)||!['retain','not-applicable'].includes(c.disposition)
    ||!isHash(c.policyApprovalSha256)||!isHash(c.closureEvidenceSha256))fail();
   // Expired evidence needs a separately reviewed disposal path; importing it may
   // not reset its clock or silently substitute today's date.
   if(c.disposition==='retain'){
    if(!integer(c.occurredAtMs)||!integer(c.retentionStartAtMs)||c.occurredAtMs>c.retentionStartAtMs||c.retentionStartAtMs>now)fail();
    if(statutoryRetentionDeadline(c.category,c.retentionStartAtMs)<=now)fail('ACCOUNT_DELETION_RETENTION_EXPIRED');
   }
  }
  if(new Set(evidence.closures.map(closureKey)).size!==evidence.closures.length)fail('ACCOUNT_DELETION_CLOSURE_COVERAGE_REQUIRED');
  const {externalProofs:_,closures,...pinned}=evidence;
  return canonicalHash({...pinned,closures:sortedClosures(closures)});
 }
 prepare(requestId:string,accountId:string,inventories:BillingDeletionInventory[],evidence:DeletionOperatorEvidence):DeletionEvidenceManifest{
  const inventory=receipts(inventories),sourceDigest=canonicalHash(inventory),evidenceSha256=this.approved(requestId,accountId,sourceDigest,evidence);
  const transactions=sortByKey(inventories.flatMap(i=>i.transactions)),closures=sortedClosures(evidence.closures);
  if(transactions.length*DELETION_RECORD_CATEGORIES.length!==closures.length||transactions.some(t=>DELETION_RECORD_CATEGORIES.some(category=>!closures.some(c=>transactionKey(c)===transactionKey(t)&&c.category===category))))fail('ACCOUNT_DELETION_CLOSURE_COVERAGE_REQUIRED');
  // Validate the entire plan before writing the first record. A failed readback
  // may leave an idempotent archive, but can never release a deletion manifest.
  const minimal=new Map(transactions.map(t=>[transactionKey(t),minimalTransaction(t)]));
  for(const c of closures){
   const source=minimal.get(transactionKey(c))!;
   // The verified purchase/period event is a lower bound, never a substitute
   // for an explicitly reviewed closure. Local grant/verification timestamps
   // can be later imports and must not reset a legal retention clock.
   const occurred=c.source==='credit_purchases'?Date.parse(String(source.purchaseCompletionTime)):c.source==='allowance_periods'?Number(source.startsAtMs):0;
   if(c.disposition==='retain'&&c.occurredAtMs<occurred)fail('ACCOUNT_DELETION_CLOSURE_PRECEDES_SOURCE');
  }
  const plans=closures.flatMap(c=>c.disposition==='retain'?[{closure:c,record:{id:recordId(requestId,accountId,c.source,c.id,c.category),accountId,category:c.category,
   occurredAtMs:c.occurredAtMs,retentionStartAtMs:c.retentionStartAtMs,
   document:JSON.stringify(canonical({version:1,policyVersion:STATUTORY_RETENTION_VERSION,source:c.source,sourceId:c.id,transaction:minimal.get(transactionKey(c)),closure:c}))} satisfies StatutoryRecord}]:[]);
  const retained=plans.map(({record,closure})=>{this.retention.archive(record);const restored=this.retention.readForAccount(accountId,record.id);
   if(!restored||canonicalHash(restored)!==canonicalHash(record))fail('ACCOUNT_DELETION_ARCHIVE_UNVERIFIED');
   return {id:record.id,sha256:canonicalHash(record),source:closure.source,sourceId:closure.id,category:closure.category};
  });
  const coverage=closures.map(c=>({source:c.source,sourceId:c.id,category:c.category,disposition:c.disposition}));
  const payload={version:1 as const,requestId,accountId,sourceDigest,inventory,coverage,retained,evidenceSha256};
  return {...payload,manifestSha256:canonicalHash(payload)};
 }
 private manifest(accountId:string,manifest:DeletionEvidenceManifest){
  if(!keys(manifest,['version','requestId','accountId','sourceDigest','inventory','coverage','retained','evidenceSha256','manifestSha256'])||manifest.version!==1||manifest.accountId!==accountId
   ||!isHash(manifest.evidenceSha256)||!isHash(manifest.manifestSha256)||!Array.isArray(manifest.inventory)||!manifest.inventory.length||!Array.isArray(manifest.coverage)||!Array.isArray(manifest.retained))fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  binding(manifest.requestId,accountId,manifest.sourceDigest);
  const {manifestSha256,...payload}=manifest;if(canonicalHash(payload)!==manifestSha256||canonicalHash(manifest.inventory)!==manifest.sourceDigest)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  if(new Set(manifest.inventory.map(i=>i.scope)).size!==manifest.inventory.length)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  for(const i of manifest.inventory){
   if(!keys(i,['scope','digest','rowCount','scopes','transactionCount','transactionsSha256'])||!Object.hasOwn(ledgerScopes,i.scope)||!isHash(i.digest)||!integer(i.rowCount)||!integer(i.transactionCount)||!isHash(i.transactionsSha256)||!Array.isArray(i.scopes)
    ||!validLedgerScopes(i.scope,i.scopes,i.digest))fail('ACCOUNT_DELETION_MANIFEST_INVALID');
   const transactionScope=i.scope==='credit-packs'?'credit_purchases':i.scope==='subscriptions'?'billing_subscriptions':'allowance_paid_periods';
   if(i.transactionCount!==i.scopes.find(s=>s.scope===transactionScope)?.count)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  }
  const coverageKey=(c:{source:string;sourceId:string;category:string})=>c.source+':'+c.sourceId+':'+c.category;
  if(manifest.coverage.length!==manifest.inventory.reduce((n,i)=>n+i.transactionCount,0)*DELETION_RECORD_CATEGORIES.length||new Set(manifest.coverage.map(coverageKey)).size!==manifest.coverage.length)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  for(const c of manifest.coverage){if(!keys(c,['source','sourceId','category','disposition'])||!Object.hasOwn(sourceScope,c.source)||!isHash(c.sourceId)||!DELETION_RECORD_CATEGORIES.includes(c.category)||!['retain','not-applicable'].includes(c.disposition)
   ||DELETION_RECORD_CATEGORIES.some(category=>!manifest.coverage.some(v=>v.source===c.source&&v.sourceId===c.sourceId&&v.category===category)))fail('ACCOUNT_DELETION_MANIFEST_INVALID');}
  if(manifest.retained.length!==manifest.coverage.filter(c=>c.disposition==='retain').length||new Set(manifest.retained.map(r=>r.id)).size!==manifest.retained.length)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  for(const r of manifest.retained){if(!keys(r,['id','sha256','source','sourceId','category'])||!Object.hasOwn(sourceScope,r.source)||!isHash(r.id)||!isHash(r.sha256)||!isHash(r.sourceId)||!DELETION_RECORD_CATEGORIES.includes(r.category)
   ||r.id!==recordId(manifest.requestId,accountId,r.source,r.sourceId,r.category)||!manifest.coverage.some(c=>coverageKey(c)===coverageKey(r)&&c.disposition==='retain'))fail('ACCOUNT_DELETION_MANIFEST_INVALID');}
 }
 verifyArchived(accountId:string,manifest:DeletionEvidenceManifest):void{
  this.manifest(accountId,manifest);
  for(const r of manifest.retained){const record=this.retention.readForAccount(accountId,r.id);if(!record||canonicalHash(record)!==r.sha256)fail('ACCOUNT_DELETION_ARCHIVE_UNVERIFIED');}
 }
 verifyApproval(requestId:string,accountId:string,manifest:DeletionEvidenceManifest,evidence:DeletionOperatorEvidence):void{
  this.manifest(accountId,manifest);if(requestId!==manifest.requestId)fail('ACCOUNT_DELETION_MANIFEST_INVALID');
  const digest=this.approved(requestId,accountId,manifest.sourceDigest,evidence);
  if(digest!==manifest.evidenceSha256||evidence.closures.length!==manifest.coverage.length||evidence.closures.some(c=>!manifest.coverage.some(r=>r.source===c.source&&r.sourceId===c.id&&r.category===c.category&&r.disposition===c.disposition)))fail('ACCOUNT_DELETION_APPROVAL_CHANGED');
 }
}
