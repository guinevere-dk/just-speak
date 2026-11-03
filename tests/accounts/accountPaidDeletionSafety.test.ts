import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {mkdtempSync,mkdirSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {PAID_DELETION_SCOPES,paidDeletionDryRun,paidDeletionEvidenceDigest,withPaidDeletionWritePermit,
  assertPaidDeletionRestoreGeneration,type PaidDeletionBinding,type PaidDeletionEvidence,type PaidDeletionApproval,
  type PaidDeletionWriteFence,type DeletionBoundaryState} from '../../src/server/accounts/accountPaidDeletionSafety';
import {PAID_DELETION_PHASES,PaidAccountDeletionRehearsal,SqlitePaidDeletionRehearsalJournal,
  type PaidDeletionPhase,type PaidDeletionStep,type SyntheticPaidDeletionPorts} from '../../src/server/accounts/accountPaidDeletionJournal';

const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const binding:PaidDeletionBinding={caseId:'SYNTHETIC_CASE_003',accountRef:hash('synthetic-account'),identityRef:hash('synthetic-identity')};
const purchaseRef=hash('synthetic-purchase');
let now:number,root:string,journal:SqlitePaidDeletionRehearsalJournal,external:Database.Database;
let evidence:PaidDeletionEvidence,approval:PaidDeletionApproval,ports:SyntheticPaidDeletionPorts;
let failure:PaidDeletionPhase|undefined,crashAfterEffect:PaidDeletionPhase|undefined;
let calls:{phase:PaidDeletionPhase;key:string}[],available:boolean,writerStopped:boolean,providerExists:boolean,localExists:boolean;
const currentGeneration=()=>external.prepare("SELECT generation FROM boundary").get() as {generation:string};
const effect=(phase:PaidDeletionPhase)=>external.prepare('SELECT receipt FROM effects WHERE phase=?').get(phase) as {receipt:string}|undefined;
const openJournal=()=>new SqlitePaidDeletionRehearsalJournal(join(root,'journal','paid-deletion-rehearsal.sqlite'),join(root,'journal'),'synthetic-only',()=>now);
const approve=()=>{approval={...binding,approved:true,mode:'synthetic-only',evidenceDigest:paidDeletionEvidenceDigest(evidence),expiresAtMs:now+3600000};};
const worker=()=>new PaidAccountDeletionRehearsal(journal,ports,()=>now);
function boundary():DeletionBoundaryState{return {independent:true,available,generation:currentGeneration().generation,blocked:false};}
const writeFence:PaidDeletionWriteFence={async withFence(subjects,_kind,operation){
  const blocked=Object.values(subjects).some(ref=>!!external.prepare('SELECT 1 FROM tombstones WHERE ref=?').get(ref));
  // One synchronous synthetic resource. No claim of distributed writer drain.
  return await operation({...boundary(),blocked});
}};
beforeEach(()=>{
  now=1800000000000;root=mkdtempSync(join(tmpdir(),'release003-deletion-'));mkdirSync(join(root,'journal'));mkdirSync(join(root,'owner-resource'));
  journal=openJournal();external=new Database(join(root,'owner-resource','synthetic-watermark.sqlite'));
  external.exec("CREATE TABLE effects (key TEXT PRIMARY KEY,phase TEXT UNIQUE,receipt TEXT);CREATE TABLE tombstones (ref TEXT PRIMARY KEY);CREATE TABLE boundary(generation TEXT);INSERT INTO boundary VALUES('wm_before')");
  evidence={...binding,scopes:[...PAID_DELETION_SCOPES],identityConfirmed:true,
    finance:{unspentUses:0,refundDebt:0,pendingPurchases:0,pendingConsumption:0,unresolvedRefunds:0,evidenceRef:hash('finance')},
    subscriptions:{historyReviewed:true,activeContracts:0,evidenceRef:hash('subscription')},
    ai:{dispatched:0,unsettled:0,review:0,evidenceRef:hash('ai')},
    retention:{policyApproved:true,independent:true,encrypted:true,decryptionVerified:true,archiveGeneration:'synthetic_retention_1',evidenceRef:hash('retention')},
    provider:{state:'ready',evidenceRef:hash('provider')},
    writers:{epoch:'synthetic_epoch_1',allWritersFenced:true,drained:true,activeWriters:0},
    backup:{generation:'synthetic_backup_1',independentVerified:true,deletionWatermarkGeneration:'wm_before',evidenceRef:hash('backup')},
    watermark:{generation:'wm_before',independent:true,available:true},
    resources:{retention:'synthetic-ready',watermark:'synthetic-ready'}};
  approve();calls=[];failure=undefined;crashAfterEffect=undefined;available=true;writerStopped=true;providerExists=true;localExists=true;
  ports={mode:'synthetic-only',async readEvidence(){return structuredClone(evidence);},
    async assertBoundary(_phase,step){
      if(!available)throw Error('SYNTHETIC_RESOURCE_OUTAGE');
      if(!writerStopped||step.writerEpoch!==evidence.writers.epoch||step.evidenceDigest!==paidDeletionEvidenceDigest(evidence))throw Error('SYNTHETIC_BOUNDARY_CHANGED');
      const dry=paidDeletionDryRun(binding,evidence,approval,now);if(!dry.eligible)throw Error('SYNTHETIC_PRECONDITIONS_CHANGED');
      const watermark=effect('watermark');
      if(currentGeneration().generation!==(watermark?'wm_after':'wm_before'))throw Error('SYNTHETIC_WATERMARK_REWIND');
      for(const [phase,receipt] of Object.entries(step.receipts)){
        if(effect(phase as PaidDeletionPhase)?.receipt!==receipt)throw Error('SYNTHETIC_RECEIPT_MISSING');
      }
      if(step.receipts.provider&&providerExists)throw Error('SYNTHETIC_PROVIDER_REAPPEARED');
      if(step.receipts['local-erasure']&&localExists)throw Error('SYNTHETIC_DATA_REAPPEARED');
      if(step.receipts.watermark&&[binding.accountRef,binding.identityRef,purchaseRef].some(ref=>!external.prepare('SELECT 1 FROM tombstones WHERE ref=?').get(ref)))throw Error('SYNTHETIC_TOMBSTONE_MISSING');
    },
    async apply(phase,step){
      calls.push({phase,key:step.idempotencyKey});
      if(failure===phase)throw Error('SYNTHETIC_PROVIDER_PRIVATE_ERROR');
      const prior=external.prepare('SELECT receipt FROM effects WHERE key=?').get(step.idempotencyKey) as {receipt:string}|undefined;
      if(prior)return {receiptRef:prior.receipt};
      if(phase==='provider')providerExists=false;
      if(phase==='local-erasure')localExists=false;
      if(phase==='verify'&&(providerExists||localExists||!effect('retention')||!effect('watermark')))throw Error('SYNTHETIC_VERIFY_FAILED');
      const receiptRef=hash(step.idempotencyKey);
      external.transaction(()=>{
        if(phase==='account-fence')for(const ref of [binding.accountRef,binding.identityRef,purchaseRef])external.prepare('INSERT OR IGNORE INTO tombstones VALUES(?)').run(ref);
        if(phase==='watermark')external.prepare("UPDATE boundary SET generation='wm_after'").run();
        external.prepare('INSERT INTO effects VALUES(?,?,?)').run(step.idempotencyKey,phase,receiptRef);
      }).immediate();
      if(crashAfterEffect===phase){crashAfterEffect=undefined;throw Error('SYNTHETIC_PROCESS_CRASH');}
      return {receiptRef};
    },
  };
});
afterEach(()=>{
  journal.close();external.close();
  const absolute=resolve(root);
  if(!absolute.startsWith(resolve(tmpdir())+sep)||!absolute.includes('release003-deletion-'))throw Error('SYNTHETIC_CLEANUP_PATH_INVALID');
  rmSync(absolute,{recursive:true,force:true});
});

test('dry-run validates the full exact-case bundle with zero journal/provider writes',()=>{
  const result=paidDeletionDryRun(binding,evidence,approval,now);
  expect(result).toMatchObject({eligible:true,status:'READY_SYNTHETIC_DRY_RUN',productionExecution:false});
  expect(journal.status(binding.caseId)).toBeNull();expect(calls).toEqual([]);
  expect(external.prepare('SELECT * FROM effects').all()).toEqual([]);
});

const missingCases:[string,(e:PaidDeletionEvidence)=>void,string][]=[
  ['unspent use',e=>e.finance.unspentUses=1,'FINANCIAL_REVIEW_REQUIRED'],
  ['refund debt',e=>e.finance.refundDebt=1,'FINANCIAL_REVIEW_REQUIRED'],
  ['pending purchase',e=>e.finance.pendingPurchases=1,'FINANCIAL_REVIEW_REQUIRED'],
  ['pending consumption',e=>e.finance.pendingConsumption=1,'FINANCIAL_REVIEW_REQUIRED'],
  ['pending refund',e=>e.finance.unresolvedRefunds=1,'FINANCIAL_REVIEW_REQUIRED'],
  ['invalid finance count',e=>e.finance.unspentUses=NaN,'FINANCIAL_REVIEW_REQUIRED'],
  ['historical subscription',e=>e.subscriptions.historyReviewed=false,'SUBSCRIPTION_REVIEW_REQUIRED'],
  ['active subscription',e=>e.subscriptions.activeContracts=1,'SUBSCRIPTION_REVIEW_REQUIRED'],
  ['dispatched AI',e=>e.ai.dispatched=1,'AI_SETTLEMENT_REQUIRED'],
  ['unsettled AI',e=>e.ai.unsettled=1,'AI_SETTLEMENT_REQUIRED'],
  ['AI review',e=>e.ai.review=1,'AI_SETTLEMENT_REQUIRED'],
  ['legal approval',e=>e.retention.policyApproved=false,'RETENTION_REVIEW_REQUIRED'],
  ['independent archive',e=>e.retention.independent=false,'RETENTION_REVIEW_REQUIRED'],
  ['archive decryption',e=>e.retention.decryptionVerified=false,'RETENTION_REVIEW_REQUIRED'],
  ['provider scope',e=>e.provider.state='pending','PROVIDER_PENDING'],
  ['provider outage',e=>e.provider.state='outage','PROVIDER_PENDING'],
  ['writer fence',e=>e.writers.allWritersFenced=false,'WRITER_FENCE_REQUIRED'],
  ['inflight writer',e=>e.writers.activeWriters=1,'WRITER_FENCE_REQUIRED'],
  ['writer drain',e=>e.writers.drained=false,'WRITER_FENCE_REQUIRED'],
  ['independent backup',e=>e.backup.independentVerified=false,'INDEPENDENT_BACKUP_REQUIRED'],
  ['stale watermark',e=>e.backup.deletionWatermarkGeneration='old','CURRENT_WATERMARK_REQUIRED'],
  ['watermark outage',e=>e.watermark.available=false,'CURRENT_WATERMARK_REQUIRED'],
  ['incomplete scope',e=>e.scopes=['identity'],'SCOPE_INCOMPLETE'],
  ['subject not confirmed',e=>e.identityConfirmed=false,'IDENTITY_UNCONFIRMED'],
];
test.each(missingCases)('%s blocks the whole case without effects',async(_name,mutate,reason)=>{
  mutate(evidence);
  try{approve();}catch{/* Non-finite evidence is deliberately malformed. */}
  const result=paidDeletionDryRun(binding,evidence,approval,now);
  expect(result.eligible).toBe(false);expect(result.blockers).toContain(reason);
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_PREREQUISITES_BLOCKED');
  expect(journal.status(binding.caseId)).toBeNull();expect(calls).toEqual([]);
});
test.each(['retention','watermark'] as const)('missing owner %s resource stays blocked independently of synthetic proof',async kind=>{
  evidence.resources[kind]='owner-resource-required';approve();
  expect(paidDeletionDryRun(binding,evidence,approval,now).status).toBe('BLOCKED_UNTIL_OWNER_RESOURCE');
  await expect(worker().run(binding,approval)).rejects.toThrow('BLOCKED_UNTIL_OWNER_RESOURCE');expect(calls).toEqual([]);
});
test.each(['caseId','accountRef','identityRef'] as const)('approval requires exact %s and cannot authorize another identity',async key=>{
  (approval as any)[key]=key==='caseId'?'SYNTHETIC_OTHER_CASE':hash('other');
  expect(paidDeletionDryRun(binding,evidence,approval,now).blockers).toContain('EXACT_CASE_APPROVAL_REQUIRED');
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_PREREQUISITES_BLOCKED');expect(calls).toEqual([]);
});
test('expiry, unknown scope, changed evidence, negative clock and all missing prerequisites fail closed',()=>{
  approval.expiresAtMs=now;
  expect(paidDeletionDryRun(binding,evidence,approval,now).eligible).toBe(false);
  approve();evidence.scopes=[...PAID_DELETION_SCOPES,'unapproved-extra'];
  expect(paidDeletionDryRun(binding,evidence,approval,now).blockers).toEqual(expect.arrayContaining(['EXACT_CASE_APPROVAL_REQUIRED','SCOPE_INCOMPLETE']));
  expect(paidDeletionDryRun(binding,evidence,approval,-1).blockers).toContain('CLOCK_INVALID');
  const missing=paidDeletionDryRun(binding,{} as PaidDeletionEvidence,undefined,now);
  expect(missing.blockers.length).toBeGreaterThan(10);expect(missing.status).toBe('BLOCKED_UNTIL_OWNER_RESOURCE');
});
test.each(PAID_DELETION_PHASES)('%s failure persists its intent and resumes after reopening without repeating confirmed stages',async phase=>{
  failure=phase;await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  const index=PAID_DELETION_PHASES.indexOf(phase);
  expect(journal.status(binding.caseId)).toMatchObject({confirmed:index,pending:phase,locallyConfirmed:false});
  journal.close();journal=openJournal();failure=undefined;
  await expect(worker().run(binding,approval)).resolves.toEqual({syntheticComplete:true,productionExecution:false});
  expect(external.prepare('SELECT * FROM effects').all()).toHaveLength(PAID_DELETION_PHASES.length);
  for(const earlier of PAID_DELETION_PHASES.slice(0,index))expect(calls.filter(c=>c.phase===earlier)).toHaveLength(1);
});
test('provider success followed by process loss retries the same idempotency key after restart',async()=>{
  crashAfterEffect='provider';await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(providerExists).toBe(false);expect(journal.status(binding.caseId)?.pending).toBe('provider');
  const first=calls.find(c=>c.phase==='provider')!.key;journal.close();journal=openJournal();
  await worker().run(binding,approval);
  expect(calls.filter(c=>c.phase==='provider').map(c=>c.key)).toEqual([first,first]);
  expect(external.prepare("SELECT * FROM effects WHERE phase='provider'").all()).toHaveLength(1);
});
test('completed replay never applies effects again and a new case cannot alias the identity',async()=>{
  await worker().run(binding,approval);const count=calls.length;
  journal.close();journal=openJournal();await worker().run(binding,approval);expect(calls).toHaveLength(count);
  const other={...binding,caseId:'SYNTHETIC_OTHER_CASE'};evidence={...evidence,...other};
  const otherApproval={...approval,...other,evidenceDigest:paidDeletionEvidenceDigest(evidence)};
  await expect(worker().run(other,otherApproval)).rejects.toThrow('PAID_DELETION_CASE_REPLAY_MISMATCH');
});
test('approval for changed evidence cannot rewrite an already journaled case',async()=>{
  failure='provider';await expect(worker().run(binding,approval)).rejects.toThrow();
  evidence.backup.generation='new_generation';approve();failure=undefined;
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_CASE_REPLAY_MISMATCH');
});
test('active lease rejects a second worker and a stale lease cannot confirm an effect',()=>{
  const first=journal.claim(binding,approval.evidenceDigest);if(first.complete)throw Error();
  expect(()=>journal.claim(binding,approval.evidenceDigest)).toThrow('PAID_DELETION_CASE_BUSY');
  now+=60001;const second=journal.claim(binding,approval.evidenceDigest);if(second.complete)throw Error();
  expect(second.attempt).toBeGreaterThan(first.attempt);
  expect(()=>journal.prepare(binding.caseId,first.lease,'account-fence')).toThrow('PAID_DELETION_LEASE_CHANGED');
  journal.release(binding.caseId,first.lease);
  expect(()=>journal.assertLease(binding.caseId,second.lease)).not.toThrow();
});
test('writer restart or changed financial evidence after an effect prevents confirmation and erasure',async()=>{
  const apply=ports.apply;ports.apply=async(phase,step)=>{const result=await apply(phase,step);if(phase==='provider')writerStopped=false;return result;};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(journal.status(binding.caseId)).toMatchObject({pending:'provider',locallyConfirmed:false});expect(localExists).toBe(true);
  writerStopped=true;evidence.finance.pendingPurchases=1;
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_PREREQUISITES_BLOCKED');expect(localExists).toBe(true);
});
test.each(['provider','local','watermark'] as const)('%s reappearance or rewind cannot publish a successful completed replay',async scope=>{
  await worker().run(binding,approval);
  if(scope==='provider')providerExists=true;if(scope==='local')localExists=true;
  if(scope==='watermark')external.prepare("UPDATE boundary SET generation='wm_before'").run();
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
});
test('provider outage keeps a durable fence that blocks grant, RTDN, AI and identity reappearance',async()=>{
  failure='provider';await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  const forbidden=jest.fn();
  for(const kind of ['purchase-grant','rtdn','ai-dispatch','ai-settlement','identity-exchange'] as const){
    await expect(withPaidDeletionWritePermit(kind,{accountRef:binding.accountRef,identityRef:binding.identityRef,purchaseRef},writeFence,forbidden)).rejects.toThrow('PAID_DELETION_WRITE_FENCED');
  }
  // A token tombstone also survives a different/new account ID.
  await expect(withPaidDeletionWritePermit('rtdn',{accountRef:hash('new-account'),purchaseRef},writeFence,forbidden)).rejects.toThrow('PAID_DELETION_WRITE_FENCED');
  expect(forbidden).not.toHaveBeenCalled();
  external.close();external=new Database(join(root,'owner-resource','synthetic-watermark.sqlite'));
  await expect(withPaidDeletionWritePermit('ai-dispatch',{accountRef:binding.accountRef},writeFence,forbidden)).rejects.toThrow('PAID_DELETION_WRITE_FENCED');
});
test('unrelated identity may write and the asynchronous fence spans the operation',async()=>{
  let held=false,releaseOperation!:()=>void;
  const fence:PaidDeletionWriteFence={async withFence(_subjects,_kind,operation){held=true;try{return await operation(boundary());}finally{held=false;}}};
  const pending=withPaidDeletionWritePermit('ai-dispatch',{accountRef:hash('other-account')},fence,async()=>{
    expect(held).toBe(true);await new Promise<void>(resolve=>releaseOperation=resolve);expect(held).toBe(true);return 7;
  });
  expect(held).toBe(true);releaseOperation();expect(await pending).toBe(7);expect(held).toBe(false);
});
test('missing authoritative watermark or incomplete token subjects never execute a write',async()=>{
  const mutate=jest.fn();available=false;
  await expect(withPaidDeletionWritePermit('ai-dispatch',{accountRef:binding.accountRef},writeFence,mutate)).rejects.toThrow('BLOCKED_UNTIL_OWNER_RESOURCE');
  await expect(withPaidDeletionWritePermit('rtdn',{accountRef:binding.accountRef},writeFence,mutate)).rejects.toThrow('PAID_DELETION_SUBJECT_REQUIRED');
  expect(mutate).not.toHaveBeenCalled();
});
test('independent current watermark rejects old restore after receipt/journal restart and on outage',async()=>{
  const generation=currentGeneration().generation;await worker().run(binding,approval);
  journal.close();journal=openJournal();
  expect(()=>assertPaidDeletionRestoreGeneration(generation,boundary())).toThrow('PAID_DELETION_STALE_RESTORE');
  expect(()=>assertPaidDeletionRestoreGeneration('wm_after',boundary())).not.toThrow();
  available=false;expect(()=>assertPaidDeletionRestoreGeneration('wm_after',boundary())).toThrow('BLOCKED_UNTIL_OWNER_RESOURCE');
});
test('production-mode injection is rejected without touching any effect',()=>{
  expect(()=>new PaidAccountDeletionRehearsal(journal,{...ports,mode:'production' as any})).toThrow('PAID_DELETION_PRODUCTION_DISABLED');
  expect(()=>new SqlitePaidDeletionRehearsalJournal(join(root,'journal','paid-deletion-rehearsal.sqlite'),join(root,'journal'),'production' as any)).toThrow('PAID_DELETION_PRODUCTION_DISABLED');
  expect(calls).toEqual([]);
});



test('approval expires during provider await: no local erasure or completion is allowed',async()=>{
  approval.expiresAtMs=now+1000;
  const apply=ports.apply;
  ports.apply=async(phase,step)=>{const result=await apply(phase,step);if(phase==='provider')now+=1000;return result;};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(localExists).toBe(true);
  expect(journal.status(binding.caseId)).toMatchObject({confirmed:3,pending:'provider',locallyConfirmed:false});
  expect(calls.some(c=>c.phase==='local-erasure')).toBe(false);
});
test('approval expiry during boundary read is rechecked before the next effect',async()=>{
  approval.expiresAtMs=now+1000;
  const check=ports.assertBoundary;
  ports.assertBoundary=async(phase,step)=>{await check(phase,step);if(phase==='retention'&&!step.receipts.retention)now+=1000;};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(calls.some(c=>c.phase==='retention')).toBe(false);expect(providerExists).toBe(true);
});
test('completed journal is historical local confirmation; final boundary/expiry must still pass',async()=>{
  await worker().run(binding,approval);
  expect(journal.status(binding.caseId)).toMatchObject({locallyConfirmed:true});
  expect(journal.status(binding.caseId)).not.toHaveProperty('syntheticComplete');
  approval.expiresAtMs=now+1000;
  const check=ports.assertBoundary;
  ports.assertBoundary=async(phase,step)=>{await check(phase,step);if(phase==='complete')now+=1000;};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
});
test('external resource outage and missing receipts after a partial run cannot advance erasure',async()=>{
  failure='provider';await expect(worker().run(binding,approval)).rejects.toThrow();
  failure=undefined;available=false;
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(localExists).toBe(true);
  available=true;external.prepare("DELETE FROM effects WHERE phase='retention'").run();
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(localExists).toBe(true);
});
test('expired worker lease cannot confirm provider success or continue local erasure',async()=>{
  const apply=ports.apply;
  ports.apply=async(phase,step)=>{const result=await apply(phase,step);if(phase==='provider')now+=60001;return result;};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_STAGE_PENDING');
  expect(journal.status(binding.caseId)).toMatchObject({confirmed:3,pending:'provider',locallyConfirmed:false});
  expect(localExists).toBe(true);
  ports.apply=apply;await expect(worker().run(binding,approval)).resolves.toMatchObject({syntheticComplete:true});
});


test('initial provider evidence errors expose only a bounded pending code and create no journal',async()=>{
  ports.readEvidence=async()=>{throw Error('SYNTHETIC_PRIVATE_PROVIDER_DETAIL');};
  await expect(worker().run(binding,approval)).rejects.toThrow('PAID_DELETION_PREREQUISITES_PENDING');
  expect(journal.status(binding.caseId)).toBeNull();expect(calls).toEqual([]);
});
