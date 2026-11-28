import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {mkdtempSync,readFileSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {SqliteStatutoryRetention} from '../../src/server/billing/statutoryRetention';
import type {BillingDeletionInventory} from '../../src/server/billing/creditPackLedger';
import {AccountDeletionEvidence,DELETION_EXTERNAL_SCOPES,DELETION_RECORD_CATEGORIES,DeletionClosureProof,DeletionOperatorEvidence,deletionSourceDigest} from '../../src/server/accounts/accountDeletionEvidence';

const owner='va_11111111-1111-1111-1111-111111111111',other='va_22222222-2222-2222-2222-222222222222',requestId='adr_11111111-1111-1111-1111-111111111111';
const sha=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
let root:string,now:number,retention:SqliteStatutoryRetention,evidenceStore:AccountDeletionEvidence;
const file=()=>join(root,'legal-records.sqlite');
const purchaseRef='play_'+'a'.repeat(64),sourceId=sha(['credit_purchases',purchaseRef]);
function inventory(paid=true):BillingDeletionInventory{
 const scopes=['credit_accounts','credit_purchases','credit_jobs','credit_recoveries','credit_revocations','credit_recoveries_unattributed'].map(scope=>({scope,count:scope==='credit_purchases'&&paid?1:0,digest:sha([scope,paid])}));
 const document={purchaseRef,productId:'verory_ai_5',credits:5,purchasedAtMs:now-10000,consumed:true,revoked:false,committedUses:5,contractSha256:'b'.repeat(64),
  termsVersion:1,termsSha256:'c'.repeat(64),catalogPriceKrw:1000,orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(now-10000).toISOString(),recordedAtMs:now-10000};
 return {scope:'credit-packs',digest:sha(scopes),rowCount:paid?1:0,scopes,blockers:[],transactions:paid?[{source:'credit_purchases',id:sourceId,purchaseRef,document:JSON.stringify(document)}]:[]};
}
function evidence(inventories:BillingDeletionInventory[]):DeletionOperatorEvidence{
 return {requestId,accountId:owner,sourceDigest:deletionSourceDigest(inventories),operatorApprovalSha256:'d'.repeat(64),legalApprovalSha256:'e'.repeat(64),pendingObligations:0,
  externalProofs:DELETION_EXTERNAL_SCOPES.map(scope=>({scope,disposition:'not-present',artifactSha256:sha(scope),approvalSha256:'f'.repeat(64),checkedAtMs:now})),
  closures:inventories.flatMap(i=>i.transactions.flatMap(t=>DELETION_RECORD_CATEGORIES.map((category):DeletionClosureProof=>({source:t.source,id:t.id,category,policyApprovalSha256:'1'.repeat(64),closureEvidenceSha256:'2'.repeat(64),
   ...(category==='withdrawal'||category==='complaint'?{disposition:'not-applicable' as const}:{disposition:'retain' as const,occurredAtMs:now-10000,retentionStartAtMs:now-1000})}))))};
}
const count=()=>{const db=new Database(file(),{readonly:true});try{return (db.prepare('SELECT COUNT(*) n FROM statutory_records').get() as {n:number}).n;}finally{db.close();}};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-deletion-evidence-'));now=Date.parse('2026-10-30T01:00:00Z');retention=new SqliteStatutoryRetention(file(),root,Buffer.alloc(32,73),()=>now);evidenceStore=new AccountDeletionEvidence(retention,()=>now);});
afterEach(()=>{retention.close();if(!resolve(root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});

test('paid evidence archives only typed minimum, independently dated categories, and serializable scope/count/hash receipts',()=>{
 const inventories=[inventory()],approved=evidence(inventories);
 const payment=approved.closures.find(c=>c.category==='payment_supply')!;if(payment.disposition==='retain')payment.retentionStartAtMs=now-500;
 const manifest=evidenceStore.prepare(requestId,owner,inventories,approved);
 expect(manifest.coverage).toHaveLength(4);expect(manifest.retained).toHaveLength(2);expect(count()).toBe(2);
 expect(manifest.inventory[0]).toMatchObject({scope:'credit-packs',digest:inventories[0].digest,transactionCount:1,rowCount:1});
 expect(()=>evidenceStore.verifyArchived(owner,JSON.parse(JSON.stringify(manifest)))).not.toThrow();
 expect(()=>evidenceStore.verifyApproval(requestId,owner,manifest,approved)).not.toThrow();
 const restored=manifest.retained.map(r=>retention.readForAccount(owner,r.id)!);
 expect(restored.find(r=>r.category==='payment_supply')?.retentionStartAtMs).toBe(now-500);
 expect(JSON.parse(restored[0].document)).toMatchObject({transaction:{contractSha256:'b'.repeat(64),termsVersion:1,termsSha256:'c'.repeat(64)}});
 expect(JSON.stringify(manifest)).not.toMatch(/GPA\.|productId|purchaseCompletionTime|contractSha256|purchaseToken|Firebase/);
 for(const suffix of ['','-wal']){let bytes:Buffer;try{bytes=readFileSync(file()+suffix);}catch{continue;}expect(bytes.includes(Buffer.from(owner))).toBe(false);expect(bytes.includes(Buffer.from('GPA.1234-5678-9012-34567'))).toBe(false);}
 expect(evidenceStore.prepare(requestId,owner,inventories,approved)).toEqual(manifest);
 retention.close();retention=new SqliteStatutoryRetention(file(),root,Buffer.alloc(32,73),()=>now);evidenceStore=new AccountDeletionEvidence(retention,()=>now);
 expect(()=>evidenceStore.verifyArchived(owner,manifest)).not.toThrow();
});

test('free-only manifest is still bound to request and owner and requires all external scopes',()=>{
 const inventories=[inventory(false)],approved=evidence(inventories),manifest=evidenceStore.prepare(requestId,owner,inventories,approved);
 expect(manifest.retained).toEqual([]);expect(count()).toBe(0);
 expect(()=>evidenceStore.verifyArchived(other,manifest)).toThrow('ACCOUNT_DELETION_MANIFEST_INVALID');
 expect(()=>evidenceStore.verifyApproval('adr_22222222-2222-2222-2222-222222222222',owner,manifest,approved)).toThrow('ACCOUNT_DELETION_MANIFEST_INVALID');
 approved.externalProofs.pop();expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow('ACCOUNT_DELETION_EXTERNAL_EVIDENCE_REQUIRED');
});

test.each(['real','test'] as const)('optional verified %s purchase origin remains typed and bound through archival readback',purchaseOrigin=>{
 const old=inventory(),current=inventory();
 current.transactions[0].document=JSON.stringify({...JSON.parse(current.transactions[0].document),purchaseOrigin});
 expect(deletionSourceDigest([current])).not.toBe(deletionSourceDigest([old]));
 const manifest=evidenceStore.prepare(requestId,owner,[current],evidence([current]));
 expect(()=>evidenceStore.verifyArchived(owner,manifest)).not.toThrow();
 expect(JSON.parse(retention.readForAccount(owner,manifest.retained[0].id)!.document).transaction.purchaseOrigin).toBe(purchaseOrigin);
});

test.each(['unknown','REAL',null,1])('an unverified purchase-origin value %s cannot cross the deletion archive boundary',purchaseOrigin=>{
 const value=inventory();value.transactions[0].document=JSON.stringify({...JSON.parse(value.transactions[0].document),purchaseOrigin});
 expect(()=>evidenceStore.prepare(requestId,owner,[value],evidence([value]))).toThrow('ACCOUNT_DELETION_TRANSACTION_INVALID');expect(count()).toBe(0);
});

test('optional v3 free windows are bound into the archive without weakening v2 or required scopes',()=>{
 const v2=inventory(false),v3=inventory(false);
 v3.scopes.push({scope:'credit_free_windows',count:2,digest:sha(['old-bridge','calendar'])});v3.rowCount+=2;v3.digest=sha(v3.scopes);
 expect(deletionSourceDigest([v2])).not.toBe(deletionSourceDigest([v3]));
 const manifest=evidenceStore.prepare(requestId,owner,[v3],evidence([v3]));
 expect(manifest.inventory[0].scopes).toEqual(v3.scopes);
 expect(()=>evidenceStore.verifyArchived(owner,manifest)).not.toThrow();
 const changed=JSON.parse(JSON.stringify(manifest));changed.inventory[0].scopes.at(-1).count++;
 expect(()=>evidenceStore.verifyArchived(owner,changed)).toThrow('ACCOUNT_DELETION_MANIFEST_INVALID');
 for(const scopes of [v3.scopes.slice(1),[...v3.scopes,v3.scopes.at(-1)!],[...v3.scopes,{scope:'unexpected',count:0,digest:sha([])}]]){
  expect(()=>deletionSourceDigest([{...v3,scopes,digest:sha(scopes)}])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 }
});

test.each(['missing','duplicate','extra','changed-id','missing-category'])('closure coverage is exact before any archive write: %s',kind=>{
 const inventories=[inventory()],approved=evidence(inventories);
 if(kind==='missing')approved.closures=[];
 if(kind==='duplicate')approved.closures.push({...approved.closures[0]});
 if(kind==='extra')approved.closures.push({...approved.closures[0],id:'3'.repeat(64)});
 if(kind==='changed-id')approved.closures[0].id='4'.repeat(64);
 if(kind==='missing-category')approved.closures.pop();
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow('ACCOUNT_DELETION_CLOSURE_COVERAGE_REQUIRED');expect(count()).toBe(0);
});

test.each(['unknown','duplicate','stale','future','no-hash','pending','wrong-owner','wrong-source'])('operator/external proofs fail closed: %s',kind=>{
 const inventories=[inventory()],approved=evidence(inventories);
 if(kind==='unknown')approved.externalProofs[0].scope='unknown' as any;
 if(kind==='duplicate')approved.externalProofs[0]={...approved.externalProofs[1]};
 if(kind==='stale')approved.externalProofs[0].checkedAtMs=now-86400001;
 if(kind==='future')approved.externalProofs[0].checkedAtMs=now+1;
 if(kind==='no-hash')approved.externalProofs[0].artifactSha256='true';
 if(kind==='pending')approved.pendingObligations=1 as any;
 if(kind==='wrong-owner')approved.accountId=other;
 if(kind==='wrong-source')approved.sourceDigest='5'.repeat(64);
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow();expect(count()).toBe(0);
});

test('retention dates are explicit; purchase time cannot replace completion or extend an expired reviewed start',()=>{
 const inventories=[inventory()];
 const transaction=inventories[0].transactions[0];transaction.document=JSON.stringify({...JSON.parse(transaction.document),purchaseCompletionTime:'2010-01-01T00:00:00.000Z'});
 const approved=evidence(inventories);
 const c=approved.closures[0];if(c.disposition!=='retain')throw Error('BAD_FIXTURE');
 c.occurredAtMs=Date.parse('2010-01-01T00:00:00Z');c.retentionStartAtMs=now-1000;
 const manifest=evidenceStore.prepare(requestId,owner,inventories,approved);
 expect(retention.readForAccount(owner,manifest.retained[0].id)?.occurredAtMs).toBe(c.occurredAtMs);
 const expired=evidence(inventories);const old=expired.closures[0];if(old.disposition!=='retain')throw Error('BAD_FIXTURE');old.occurredAtMs=old.retentionStartAtMs=c.occurredAtMs;
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,expired)).toThrow('ACCOUNT_DELETION_RETENTION_EXPIRED');
 const missing=evidence(inventories);delete (missing.closures[0] as any).retentionStartAtMs;
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,missing)).toThrow('ACCOUNT_DELETION_EVIDENCE_INVALID');
});

test('a purported closure cannot predate the verified source purchase event',()=>{
 const inventories=[inventory()],approved=evidence(inventories),c=approved.closures[0];if(c.disposition!=='retain')throw Error('BAD_FIXTURE');c.occurredAtMs=now-10001;
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow('ACCOUNT_DELETION_CLOSURE_PRECEDES_SOURCE');expect(count()).toBe(0);
});

test.each(['purchaseToken','email','firebaseUid','session','aiOutput','document'])('arbitrary private transaction fields cannot be imported: %s',field=>{
 const inventories=[inventory()],transaction=inventories[0].transactions[0];transaction.document=JSON.stringify({...JSON.parse(transaction.document),[field]:'SYNTHETIC_PRIVATE_DATA'});
 const approved=evidence(inventories);expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow('ACCOUNT_DELETION_TRANSACTION_INVALID');expect(count()).toBe(0);
});

test('source inventory cannot omit scopes, duplicate ledgers, spoof digest, or suppress pending blockers',()=>{
 const original=inventory(),approved=evidence([original]);
 const unknown={...original,scope:'unknown' as any};expect(()=>deletionSourceDigest([unknown])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 expect(()=>deletionSourceDigest([original,original])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 expect(()=>deletionSourceDigest([{...original,scopes:original.scopes.slice(1)}])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 expect(()=>deletionSourceDigest([{...original,digest:'0'.repeat(64)}])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 expect(()=>deletionSourceDigest([{...original,transactions:[]}])).toThrow('ACCOUNT_DELETION_INVENTORY_INVALID');
 expect(()=>evidenceStore.prepare(requestId,owner,[{...original,blockers:['CREDIT_CONSUMPTION_PENDING']}],approved)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');
 expect(count()).toBe(0);
});

test('archive readback missing or changed cannot return a deletion manifest',()=>{
 const inventories=[inventory()],approved=evidence(inventories),spy=jest.spyOn(retention,'readForAccount').mockReturnValue(null);
 expect(()=>evidenceStore.prepare(requestId,owner,inventories,approved)).toThrow('ACCOUNT_DELETION_ARCHIVE_UNVERIFIED');spy.mockRestore();
 const manifest=evidenceStore.prepare(requestId,owner,inventories,approved),db=new Database(file());db.prepare('DELETE FROM statutory_records WHERE record_id=?').run(manifest.retained[0].id);db.close();
 expect(()=>evidenceStore.verifyArchived(owner,manifest)).toThrow('ACCOUNT_DELETION_ARCHIVE_UNVERIFIED');
});

test('wrong encryption key, ciphertext tampering and modified manifest all fail verification',()=>{
 const inventories=[inventory()],manifest=evidenceStore.prepare(requestId,owner,inventories,evidence(inventories));
 expect(()=>evidenceStore.verifyArchived(owner,{...manifest,retained:[]})).toThrow('ACCOUNT_DELETION_MANIFEST_INVALID');
 const db=new Database(file());db.prepare('UPDATE statutory_records SET payload=zeroblob(length(payload)) WHERE record_id=?').run(manifest.retained[0].id);db.close();
 expect(()=>evidenceStore.verifyArchived(owner,manifest)).toThrow('RETENTION_EVIDENCE_UNAVAILABLE');
 retention.close();expect(()=>new SqliteStatutoryRetention(file(),root,Buffer.alloc(32,74),()=>now)).toThrow('RETENTION_KEY_MISMATCH');
});

test('retry refreshes external evidence but cannot silently replace pinned legal approval or closure',()=>{
 const inventories=[inventory()],approved=evidence(inventories),manifest=evidenceStore.prepare(requestId,owner,inventories,approved);
 now+=1000;const fresh={...approved,externalProofs:approved.externalProofs.map(p=>({...p,checkedAtMs:now,artifactSha256:'9'.repeat(64)}))};
 expect(()=>evidenceStore.verifyApproval(requestId,owner,manifest,fresh)).not.toThrow();
 expect(()=>evidenceStore.verifyApproval(requestId,owner,manifest,{...fresh,legalApprovalSha256:'8'.repeat(64)})).toThrow('ACCOUNT_DELETION_APPROVAL_CHANGED');
 const changed=JSON.parse(JSON.stringify(fresh)) as DeletionOperatorEvidence;changed.closures[0].closureEvidenceSha256='7'.repeat(64);
 expect(()=>evidenceStore.verifyApproval(requestId,owner,manifest,changed)).toThrow('ACCOUNT_DELETION_APPROVAL_CHANGED');
});
