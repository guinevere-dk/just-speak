import Database from 'better-sqlite3';
import {copyFileSync,readFileSync,rmSync} from 'fs';
import {join,resolve,sep} from 'path';
import {tmpdir} from 'os';
import {SnapshotLab} from '../helpers/snapshotLab';
import {SnapshotMoney,validateSnapshotMoney,moneyRows,packOwner,packToken,debtOwner,debtToken,freeOwner,legacyOwners,legacyToken,legacyKey} from '../helpers/snapshotMoney';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {purchaseReference} from '../../src/server/billing/playPublisher';

let lab:SnapshotLab,source:SnapshotMoney,restored:SnapshotMoney[];
beforeEach(()=>{lab=new SnapshotLab();source=new SnapshotMoney(lab.source);restored=[];source.seed();lab.seal();});
afterEach(()=>{for(const stores of restored.reverse())stores.close();source.close();
  if(!resolve(lab.root).startsWith(resolve(tmpdir())+sep)||!/^verory-snapshot-lab-/.test(lab.root.split(sep).pop()!))throw Error('UNSAFE_CLEANUP');
  rmSync(lab.root,{recursive:true,force:true});
});
function read<T>(root:string,name:string,sql:string,...args:unknown[]){const db=new Database(join(root,name+'.sqlite'),{readonly:true,fileMustExist:true});try{return db.prepare(sql).all(...args) as T[];}finally{db.close();}}
function change(name:string,sql:string,...args:unknown[]){const db=new Database(join(lab.source,name+'.sqlite'));try{db.pragma('foreign_keys=ON');db.prepare(sql).run(...args);}finally{db.close();}}
const status=(s:SnapshotMoney,owner:string)=>s.credits.status(s.principal(owner));
async function roundTrip(){const snapshot=await lab.snapshot(validateSnapshotMoney),out=await lab.restore(snapshot,validateSnapshotMoney);expect(out.productionApproval).toBe(false);const stores=new SnapshotMoney(out.directory);restored.push(stores);return {snapshot,out,stores};}

test('5/15/30 paid usage, unused credits, untouched monthly free three, positive refund debt and retry inbox survive exact restoration',async()=>{
  const otherBefore=status(source,packOwner(15)),freeBefore=status(source,freeOwner);
  expect(status(source,debtOwner)).toMatchObject({freeRemaining:0,purchasedRemaining:3,refundDebt:0});
  source.refund();expect(status(source,debtOwner)).toMatchObject({freeRemaining:0,purchasedRemaining:0,refundDebt:2,available:0});
  const before=moneyRows(lab.source),diagnostics=source.credits.recoveryDiagnostics(),pending=source.credits.pendingConsumptions(),recoveries=source.credits.pendingRecoveries();
  const {snapshot,out,stores}=await roundTrip();expect(moneyRows(out.directory)).toEqual(before);
  for(const pack of CREDIT_PACKS){
    const owner=packOwner(pack.credits);
    expect(status(stores,owner)).toEqual(status(source,owner));
    expect(status(stores,owner)).toMatchObject({freeRemaining:0,purchasedRemaining:pack.credits-1,reserved:1,available:pack.credits-2});
    expect(read(out.directory,'credit-packs',"SELECT * FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='committed'",owner)).toHaveLength(1);
    expect(stores.results.recover(owner,'pack-use-3','answer_generation').output).toMatchObject({answer:'Synthetic snapshot answer.'});
    expect(stores.credits.receipts(stores.principal(owner))).toEqual(source.credits.receipts(source.principal(owner)));
    expect(stores.credits.isConsumed(purchaseReference(packToken(pack.credits)))).toBe(pack.credits!==30);
  }
  expect(status(stores,debtOwner)).toEqual(status(source,debtOwner));expect(stores.credits.purchaseBlocked(purchaseReference(debtToken))).toBe(true);
  expect(read(out.directory,'credit-packs','SELECT * FROM credit_revocations WHERE purchase_ref=?',purchaseReference(debtToken))).toHaveLength(1);
  expect(read(out.directory,'credit-packs',"SELECT * FROM credit_jobs WHERE account_id=? AND purchase_ref IS NOT NULL AND state='committed'",debtOwner)).toHaveLength(2);
  expect(stores.credits.recoveryDiagnostics()).toEqual(diagnostics);expect(stores.credits.pendingConsumptions()).toEqual(pending);expect(stores.credits.pendingRecoveries()).toEqual(recoveries);
  expect(diagnostics.map(row=>row.state).sort()).toEqual(['blocked','canceled','pending','retry','retry']);
  expect(diagnostics).toContainEqual({purchaseRef:purchaseReference(packToken(30)),state:'retry',reason:'CONSUMPTION_PENDING'});
  expect(pending.some(row=>row.purchaseRef===purchaseReference(packToken(30)))).toBe(true);
  expect(status(source,packOwner(15))).toEqual(otherBefore);expect(status(stores,packOwner(15))).toEqual(otherBefore);
  expect(status(stores,freeOwner)).toEqual(freeBefore);expect(freeBefore).toMatchObject({freeRemaining:3,purchasedRemaining:0,reserved:0,available:3,refundDebt:0});
  expect(readFileSync(join(snapshot.directory,'manifest.json'),'utf8')).not.toMatch(/synthetic-snapshot|synthetic-inbox|Synthetic snapshot answer/);
  // Restoring a refund must not enable replay of its original payment or receipt.
  expect(()=>stores.credits.grant(stores.principal(debtOwner),debtToken,CREDIT_PACKS[0].productId,'{}')).toThrow('PURCHASE_REVOKED');
  const receipt=stores.credits.jobInfo(stores.principal(debtOwner),'debt-use-4')!;
  stores.credits.complete(stores.principal(debtOwner),'debt-use-4',receipt.result_id!,receipt.result_sha256!);
  expect(status(stores,debtOwner).refundDebt).toBe(2);
});

test('refund-before credit DB mixed into refund-after generation fails closed and leaves the other owner unchanged',async()=>{
  const other=source.credits.deletionInventory(packOwner(15)),before=await lab.snapshot(validateSnapshotMoney);
  source.refund();await expect(lab.restore(before,validateSnapshotMoney)).rejects.toThrow('POST_SNAPSHOT_WRITES_REQUIRE_REVIEW');
  const after=await lab.snapshot(validateSnapshotMoney);copyFileSync(join(before.directory,'credit-packs.sqlite'),join(after.directory,'credit-packs.sqlite'));
  await expect(lab.restore(after,validateSnapshotMoney)).rejects.toThrow('MIXED_OR_CORRUPT_GENERATION');
  expect(source.credits.deletionInventory(packOwner(15))).toEqual(other);expect(status(source,debtOwner).refundDebt).toBe(2);
});

test('nonempty free/paid legacy periods, active/canceled/expired/revoked subscriptions and migrated receipts coexist after restore',async()=>{
  const before=moneyRows(lab.source),views=Object.fromEntries(legacyOwners.map(owner=>[owner,source.allowances.status(source.principal(owner))]));
  const {out,stores}=await roundTrip();expect(moneyRows(out.directory)).toEqual(before);
  for(const owner of legacyOwners){expect(stores.allowances.status(stores.principal(owner))).toEqual(views[owner]);expect(stores.allowances.deletionInventory(owner)).toEqual(source.allowances.deletionInventory(owner));}
  const states=read<{snapshot:string}>(out.directory,'subscriptions','SELECT snapshot FROM billing_subscriptions').map(row=>JSON.parse(row.snapshot).state).sort();
  expect(states).toEqual(['active','canceled','expired','expired','revoked']);
  for(const owner of legacyOwners.filter(owner=>owner!=='legacy-free')){
    expect(stores.subscriptions.tokensForAccount(owner)).toEqual([legacyToken(owner)]);
    expect(stores.allowances.hasDeliveredPurchase(owner,purchaseReference(legacyToken(owner)),legacyKey(owner))).toBe(true);
  }
  expect(stores.allowances.purchaseBlocked(purchaseReference(legacyToken('legacy-revoked')))).toBe(true);
  expect(read(out.directory,'allowances',"SELECT * FROM allowance_jobs WHERE state='committed'")).toHaveLength(6);
  const legacy=stores.allowances.jobForSettlement('legacy-migrated','legacy-paid-final')!,imported=stores.credits.jobForSettlement('legacy-migrated','legacy-paid-final')!;
  expect(imported).toMatchObject({period_id:legacy.period_id,result_id:legacy.result_id,result_sha256:legacy.result_sha256,purchase_ref:null,state:'committed'});
  expect(stores.credits.jobForSettlement('legacy-migrated','current-after-migration')).toHaveProperty('state','committed');
  expect(stores.results.deletionSettlements('legacy-migrated')).toEqual(source.results.deletionSettlements('legacy-migrated'));
  expect(stores.subscriptions.activePaidAccountCount(source.now,'fixture-subscription','fixture-monthly')).toBe(2);
});

test.each(['subscriptions','allowances'])('%s alone rolled back before a verified subscription extension is not a valid restored generation',async name=>{
  const before=await lab.snapshot(validateSnapshotMoney);
  source.now+=1000;source.subscription('legacy-active','canceled',Date.UTC(2026,11,1,12));
  const after=await lab.snapshot(validateSnapshotMoney);
  copyFileSync(join(before.directory,name+'.sqlite'),join(after.directory,name+'.sqlite'));
  await expect(lab.restore(after,validateSnapshotMoney)).rejects.toThrow('MIXED_OR_CORRUPT_GENERATION');
  expect(source.allowances.status(source.principal('legacy-active'))).toMatchObject({total:33,remaining:32,renewsAtMs:Date.UTC(2026,11,1,12)});
});

test.each([
  ['cross-owner subscription',()=>change('subscriptions','UPDATE billing_subscriptions SET account_id=? WHERE purchase_ref=?','legacy-active',purchaseReference(legacyToken('legacy-expired'))),'LEGACY_SUBSCRIPTION_OWNER_CONFLICT'],
  ['wrong snapshot purchase reference',()=>change('subscriptions',"UPDATE billing_subscriptions SET snapshot=json_set(snapshot,'$.purchaseRef',?) WHERE account_id=?",purchaseReference(legacyToken('legacy-expired')),'legacy-active'),'LEGACY_SUBSCRIPTION_SNAPSHOT_CONFLICT'],
  ['stale paid renewal key',()=>change('subscriptions',"UPDATE billing_subscriptions SET snapshot=json_set(snapshot,'$.allowancePeriodKey',?) WHERE account_id=?",'f'.repeat(64),'legacy-active'),'LEGACY_STALE_PERIOD'],
  ['stale paid verification',()=>change('allowances','UPDATE allowance_periods SET verified_at=verified_at-1 WHERE account_id=? AND plan=?','legacy-active','paid'),'LEGACY_PERIOD_SNAPSHOT_CONFLICT'],
  ['conflicting paid expiry',()=>change('allowances','UPDATE allowance_periods SET expires_at=expires_at+1 WHERE account_id=? AND plan=?','legacy-active','paid'),'LEGACY_PERIOD_SNAPSHOT_CONFLICT'],
  ['conflicting paid balance',()=>change('allowances','UPDATE allowance_periods SET available=available+1 WHERE account_id=? AND plan=?','legacy-active','paid'),'LEGACY_BALANCE_CONFLICT'],
  ['lost refund tombstone',()=>change('allowances','DELETE FROM allowance_revocations WHERE purchase_ref=?',purchaseReference(legacyToken('legacy-revoked'))),'LEGACY_REVOCATION_MISSING'],
  ['legacy receipt mismatch',()=>change('allowances','UPDATE allowance_jobs SET result_sha256=? WHERE account_id=?','e'.repeat(64),'legacy-expired'),'MONEY_JOB_RECEIPT_CONFLICT'],
  ['cross-owner AI receipt',()=>change('account-ai','UPDATE ai_settlements SET account_id=? WHERE account_id=?','legacy-free','legacy-expired'),'MONEY_JOB_RECEIPT_CONFLICT'],
  ['conflicting migrated job',()=>change('credit-packs','UPDATE credit_jobs SET fingerprint=? WHERE account_id=? AND job_id=?','e'.repeat(64),'legacy-migrated','legacy-paid-final'),'LEGACY_IMPORTED_JOB_CONFLICT'],
  ['paid job uses another owner purchase',()=>change('credit-packs',"UPDATE credit_jobs SET purchase_ref=?,period_id=? WHERE account_id=? AND job_id='pack-use-3'",purchaseReference(packToken(30)),'pack:'+purchaseReference(packToken(30)),packOwner(5)),'CREDIT_PURCHASE_OWNER_CONFLICT'],
] as [string,()=>void,string][])('%s is rejected even before a same-generation snapshot can be labeled complete',async(_name,inject,error)=>{
  inject();await expect(lab.snapshot(validateSnapshotMoney)).rejects.toThrow(error);
});
