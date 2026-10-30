import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {CreditPackLifecycleProcessor} from '../../src/server/billing/creditPackService';
import {CREDIT_PACKS,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION} from '../../src/commerce/billing/creditPacks';
import type {SubscriptionView} from '../../src/commerce/billing/contracts';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal,binding} from '../helpers/billingFixtures';

let root:string,now:number,opened:{close():void}[];
const account='fixture-account',token='synthetic-delete-purchase-token',ref=purchaseReference(token),hash='a'.repeat(64),key=Buffer.alloc(32,54);
const p=(id=account)=>{const value=principal(id);if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+3600000;return value;};
const credits=()=>{const store=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now);opened.push(store);return store;};
const allowances=()=>{const store=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);opened.push(store);return store;};
const subscriptions=()=>{const store=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,key,()=>now);opened.push(store);return store;};
const result=(i:number)=>'res_'+i.toString(16).padStart(32,'0');
function spend(store:SqliteCreditPackLedger,n=8){for(let i=1;i<=n;i++){store.reserve(p(),'job-'+i,hash);store.complete(p(),'job-'+i,result(i),hash);}}
const contract=()=>JSON.stringify({version:CREDIT_PACK_TERMS_VERSION,terms:CREDIT_PACK_TERMS,productId:CREDIT_PACKS[0].productId,credits:5,catalogPriceKrw:2900,orderId:'GPA.0000-0000-0000-00000',purchaseCompletionTime:new Date(now).toISOString(),recordedAtMs:now});
function paid(store:SqliteCreditPackLedger){store.enroll(p());store.grant(p(),token,CREDIT_PACKS[0].productId,contract());store.consumed(ref);}
const terminal=(overrides:Partial<SubscriptionView>={}):SubscriptionView=>({purchaseRef:ref,productId:'fixture-subscription',basePlanId:'fixture-monthly',state:'expired',expiresAtMs:now-1,verifiedAtMs:now,eligible:false,acknowledgementPending:false,...overrides});
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-erasure-'));now=Date.UTC(2026,9,30,0);opened=[];});
afterEach(()=>{opened.reverse().forEach(s=>s.close());rmSync(root,{recursive:true,force:true});});

test('closed pack inventory omits secrets, erases only owner rows, and durably denies token replay',()=>{
  const s=credits();paid(s);spend(s);s.discoverPurchase(token);s.recordRecovery(ref,'purchased','PURCHASED');
  s.enroll(p('another-account'));s.grant(p('another-account'),'other-token',CREDIT_PACKS[0].productId,'{}');
  const historic=purchaseReference('historic-revoked');s.revokePurchase(historic);
  const before=s.deletionInventory(account),other=s.deletionInventory('another-account');
  expect(before.blockers).toEqual([]);expect(before.rowCount).toBe(11);
  expect(before.scopes.find(x=>x.scope==='credit_purchases')?.count).toBe(1);
  expect(before.transactions).toHaveLength(1);
  expect(JSON.stringify(before)).not.toMatch(/synthetic-delete-purchase-token|fixture-account|fixture-subject|synthetic-sensitive-contract|res_0|job-1/);
  s.eraseRetainedAccount(account,before.digest);expect(s.deletionInventory(account).rowCount).toBe(0);
  expect(s.purchaseBlocked(ref)).toBe(true);expect(s.purchaseBlocked(historic)).toBe(true);expect(s.pendingRecoveries()).toEqual([]);
  s.discoverPurchase(token);s.recordRecovery(ref,'purchased','PURCHASED');expect(s.recoveryDiagnostics()).toEqual([]);
  expect(s.deletionInventory('another-account')).toEqual(other);
  expect(()=>s.eraseRetainedAccount(account,before.digest)).not.toThrow();
  const next=credits();next.enroll(p('recreated-account'));
  expect(()=>next.grant(p('recreated-account'),token,CREDIT_PACKS[0].productId,'{}')).toThrow('PURCHASE_REVOKED');
});
test('a second SQLite writer changing exact source content defeats the archived snapshot guard',()=>{
  const s=credits();paid(s);spend(s);const before=s.deletionInventory(account);credits().invalidateAccount(account);
  expect(()=>s.eraseRetainedAccount(account,before.digest)).toThrow('ACCOUNT_DELETION_SOURCE_CHANGED');
  expect(s.hasPaidRecords(account)).toBe(true);expect(s.purchaseBlocked(ref)).toBe(false);
});
test('late authenticated product RTDN after deletion neither contacts Play nor restores encrypted discovery or credit',async()=>{
  const s=credits();paid(s);spend(s);s.enroll(p('another-account'));const unrelated=s.deletionInventory('another-account');
  s.eraseRetainedAccount(account,s.deletionInventory(account).digest);
  const publisher={getProductPurchase:jest.fn(async()=>{throw Error('unexpected Publisher call');}),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))};
  const processor=new CreditPackLifecycleProcessor({ledger:s,publisher,salesEnabled:true,allowTestPurchases:false,now:()=>now,
    accountForBillingBinding:()=>account,bindingForAccount:()=>binding});
  await processor.process({kind:'product',token});await processor.process({kind:'product',token});
  expect(publisher.getProductPurchase).not.toHaveBeenCalled();expect(publisher.consumeProduct).not.toHaveBeenCalled();expect(publisher.listVoidedPurchases).not.toHaveBeenCalled();
  expect(s.recoveryDiagnostics()).toEqual([]);expect(s.hasPurchase(ref)).toBe(false);expect(s.purchaseBlocked(ref)).toBe(true);
  expect(s.deletionInventory(account).rowCount).toBe(0);expect(s.deletionInventory('another-account')).toEqual(unrelated);
});
test.each(['{}','not JSON',JSON.stringify({subject:'synthetic-sensitive-contract'})])('unrecognized contract %s cannot be replaced by an invented archive receipt',raw=>{
  const s=credits();s.enroll(p());s.grant(p(),token,CREDIT_PACKS[0].productId,raw);s.consumed(ref);spend(s);
  const inventory=s.deletionInventory(account);expect(inventory.blockers).toContain('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');expect(inventory.transactions).toEqual([]);
  expect(JSON.stringify(inventory)).not.toContain('synthetic-sensitive-contract');expect(()=>s.eraseRetainedAccount(account,inventory.digest)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');
});
test.each(['unused','reserved','unconsumed','recovery','refund-debt'] as const)('%s prevents erasure with a fresh digest',kind=>{
  const s=credits();paid(s);
  if(kind==='unused')spend(s,3);
  else if(kind==='reserved'){spend(s,7);s.reserve(p(),'pending',hash);}
  else {spend(s);if(kind==='unconsumed'){const db=new Database(join(root,'credit-packs.sqlite'));db.prepare('UPDATE credit_purchases SET consumed=0 WHERE purchase_ref=?').run(ref);db.close();}
    if(kind==='recovery'){s.discoverPurchase(token);s.recordRecovery(ref,'pending','PENDING');}
    if(kind==='refund-debt')s.revokePurchase(ref);}
  const inventory=s.deletionInventory(account);expect(inventory.blockers.length).toBeGreaterThan(0);
  expect(()=>s.eraseRetainedAccount(account,inventory.digest)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');expect(s.hasPaidRecords(account)).toBe(true);
});
test.each(['pending','canceled'] as const)('an unattributed %s inbox entry cannot be silently discarded or treated as unrelated',state=>{
  const s=credits();paid(s);spend(s);const otherToken='unknown-owner-purchase';s.discoverPurchase(otherToken);s.recordRecovery(purchaseReference(otherToken),state,'UNRESOLVED');
  const inventory=s.deletionInventory(account);expect(inventory.blockers).toContain('CREDIT_RECOVERY_OWNER_UNRESOLVED');
  expect(inventory.scopes.find(x=>x.scope==='credit_recoveries_unattributed')?.count).toBe(1);
  expect(()=>s.eraseRetainedAccount(account,inventory.digest)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');expect(s.recoveryDiagnostics()).toHaveLength(1);
});
test('tombstone and all source erasures roll back together on an injected local DB failure',()=>{
  const s=credits();paid(s);spend(s);s.discoverPurchase(token);s.recordRecovery(ref,'purchased','PURCHASED');const before=s.deletionInventory(account);
  const db=new Database(join(root,'credit-packs.sqlite'));db.exec("CREATE TRIGGER synthetic_erase_failure BEFORE DELETE ON credit_purchases BEGIN SELECT RAISE(ABORT,'synthetic interrupted erasure'); END");
  try{expect(()=>s.eraseRetainedAccount(account,before.digest)).toThrow('synthetic interrupted erasure');expect(s.deletionInventory(account)).toEqual(before);expect(s.purchaseBlocked(ref)).toBe(false);}
  finally{db.exec('DROP TRIGGER synthetic_erase_failure');db.close();}
  s.eraseRetainedAccount(account,before.digest);expect(s.deletionInventory(account).rowCount).toBe(0);
});

test('expired legacy period erasure preserves wildcard and old revocations, prevents later regrant, and keeps other accounts',()=>{
  const s=allowances();s.enroll(p());s.enroll(p('another-account'));
  s.reconcilePaid(p(),terminal({state:'active',eligible:true,expiresAtMs:now+10}),'renewal-1');
  expect(s.deletionInventory(account).blockers).toContain('ALLOWANCE_PAID_PERIOD_UNRESOLVED');
  const historic=purchaseReference('historic-subscription');s.revokePurchase(historic);
  now+=11;const before=s.deletionInventory(account),other=s.deletionInventory('another-account');expect(before.blockers).toEqual([]);
  expect(before.scopes.find(x=>x.scope==='allowance_paid_periods')?.count).toBe(before.transactions.length);
  s.eraseRetainedAccount(account,before.digest);expect(s.deletionInventory(account).rowCount).toBe(0);
  expect(s.purchaseBlocked(ref,'paid:next')).toBe(true);expect(s.purchaseBlocked(historic)).toBe(true);expect(s.deletionInventory('another-account')).toEqual(other);
  s.eraseRetainedAccount(account,before.digest);s.enroll(p());expect(()=>s.reconcilePaid(p(),terminal({state:'active',eligible:true,expiresAtMs:now+100}),'renewal-2')).toThrow('PURCHASE_REVOKED');
});
test('expired legacy reserved work stays blocked and a later settlement invalidates the old inventory',()=>{
  const s=allowances();s.enroll(p());s.reconcilePaid(p(),terminal({state:'active',eligible:true,expiresAtMs:now+10}),'renewal-1');s.reserve(p(),'pending',hash);now+=11;
  const before=s.deletionInventory(account);expect(before.blockers).toContain('ALLOWANCE_JOBS_PENDING');expect(()=>s.eraseRetainedAccount(account,before.digest)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');
  s.settleJob(account,'pending','release');expect(()=>s.eraseRetainedAccount(account,before.digest)).toThrow('ACCOUNT_DELETION_SOURCE_CHANGED');
  s.eraseRetainedAccount(account,s.deletionInventory(account).digest);expect(s.deletionInventory(account).rowCount).toBe(0);
});

test('terminal subscription erasure removes encrypted tokens and leaves only anonymous replay-denial refs across reopen',()=>{
  const s=subscriptions();s.registerAccount(account);s.registerAccount('another-account');const ticket=s.begin(account,token);s.publish(ticket,token,binding,terminal());
  const otherTicket=s.begin('another-account','other-sub-token');s.publish(otherTicket,'other-sub-token',binding,terminal({purchaseRef:purchaseReference('other-sub-token')}));
  const before=s.deletionInventory(account),other=s.deletionInventory('another-account');expect(before.blockers).toEqual([]);expect(JSON.stringify(before)).not.toContain(token);
  s.eraseRetainedAccount(account,before.digest);expect(s.tokensForAccount(account)).toEqual([]);expect(s.deletionInventory(account).rowCount).toBe(0);
  expect(s.deletionInventory('another-account')).toEqual(other);expect(s.publish(ticket,token,binding,terminal())).toBe(false);s.eraseRetainedAccount(account,before.digest);
  const next=subscriptions();next.registerAccount('recreated-account');expect(()=>next.begin('recreated-account',token)).toThrow('PURCHASE_REVOKED');
  const db=new Database(join(root,'subscriptions.sqlite'));expect(db.prepare('SELECT * FROM billing_revocations').all()).toEqual([{purchase_ref:ref}]);db.close();
});
test.each(['unbound','active','pending','ack','unverified','future-expiry'] as const)('subscription %s remains unresolved',kind=>{
  const s=subscriptions();s.registerAccount(account);const ticket=s.begin(account,token);
  if(kind!=='unbound')s.publish(ticket,token,binding,terminal(kind==='active'?{state:'active'}:kind==='pending'?{state:'pending'}:kind==='ack'?{acknowledgementPending:true}:kind==='future-expiry'?{expiresAtMs:now+1}:{}));
  if(kind==='unverified')s.invalidateAccount(account);
  const before=s.deletionInventory(account);expect(before.blockers.length).toBeGreaterThan(0);expect(()=>s.eraseRetainedAccount(account,before.digest)).toThrow('ACCOUNT_DELETION_UNRESOLVED_BILLING');expect(s.hasAccountRecords(account)).toBe(true);
});
test('strict subscription v1 migration adds only replay-denial storage and preserves existing encrypted history',()=>{
  const s=subscriptions();s.registerAccount(account);const ticket=s.begin(account,token);s.publish(ticket,token,binding,terminal());s.close();opened=[];
  const db=new Database(join(root,'subscriptions.sqlite'));const before=db.prepare('SELECT * FROM billing_subscriptions').all();db.exec('DROP TABLE billing_revocations');db.pragma('user_version=1');db.close();
  const migrated=subscriptions();expect(migrated.tokensForAccount(account)).toEqual([token]);expect(migrated.deletionInventory(account).blockers).toEqual([]);
  const check=new Database(join(root,'subscriptions.sqlite'));expect(check.pragma('user_version',{simple:true})).toBe(2);expect(check.prepare('SELECT * FROM billing_subscriptions').all()).toEqual(before);check.close();
});
