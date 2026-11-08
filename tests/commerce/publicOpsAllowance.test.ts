import {mkdtempSync} from 'fs';import {tmpdir} from 'os';import {join} from 'path';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {principal} from '../helpers/billingFixtures';
import type {SubscriptionView} from '../../src/commerce/billing/contracts';
let now:number,root:string,ledger:SqliteAllowanceLedger;
const p=(id='fixture-account')=>{const a=principal(id);if(a.account.kind==='signed_in')a.account.session.expiresAtMs=now+3600000;return a;};
const hash='a'.repeat(64),receipt=(n:number)=>'res_'+n.toString(16).padStart(32,'0');
const paid=(state:SubscriptionView['state']='active'):SubscriptionView=>({purchaseRef:'play_'+'b'.repeat(64),productId:'fixture-subscription',basePlanId:'fixture-monthly',state,expiresAtMs:now+86400000,verifiedAtMs:now,eligible:['active','canceled','grace'].includes(state),acknowledgementPending:false});
const spend=(n:number)=>{ledger.reserve(p(),'j'+n,hash);ledger.complete(p(),'j'+n,receipt(n),hash);};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'public-ops-07-allowance-'));now=Date.UTC(2026,0,31,12);ledger=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);ledger.enroll(p());});
afterEach(()=>ledger.close());
test('free monthly anniversary handles Jan31/Feb28 and grants once, not at local calendar month start',()=>{
 spend(1);spend(2);spend(3);now=Date.UTC(2026,1,1);expect(ledger.status(p()).remaining).toBe(0);now=Date.UTC(2026,1,28,12);expect(ledger.status(p()).remaining).toBe(3);ledger.enroll(p());expect(ledger.status(p()).remaining).toBe(3);
});
test('paid grants total33 including spent free and duplicate renewal does not refill',()=>{
 spend(1);spend(2);ledger.reconcilePaid(p(),paid(),'renewal-1');expect(ledger.status(p())).toMatchObject({total:33,remaining:31});spend(3);ledger.reconcilePaid(p(),paid(),'renewal-1');expect(ledger.status(p()).remaining).toBe(30);
});
test.each(['expired','revoked','hold','paused','unknown'] as const)('server %s cannot authorize paid dispatch or refill free immediately',state=>{
 ledger.reconcilePaid(p(),paid(),'renewal');ledger.reconcilePaid(p(),paid(state),'renewal');expect(()=>ledger.reserve(p(),'blocked',hash)).toThrow('ALLOWANCE_REVERIFY_REQUIRED');
});
test('refund invalidates pending completion and cannot recreate paid credits by replay',()=>{
 const s=paid();ledger.reconcilePaid(p(),s,'renewal');ledger.reserve(p(),'pending',hash);ledger.revokePurchase(s.purchaseRef);expect(()=>ledger.complete(p(),'pending',receipt(1),hash)).toThrow();expect(()=>ledger.reconcilePaid(p(),s,'renewal')).toThrow();
});
test('parallel connections and duplicate completion debit only once',()=>{
 spend(1);spend(2);const other=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
 try{ledger.reserve(p(),'last',hash);expect(()=>other.reserve(p(),'different',hash)).toThrow('ALLOWANCE_EXHAUSTED');other.complete(p(),'last',receipt(3),hash);ledger.complete(p(),'last',receipt(3),hash);expect(ledger.status(p()).remaining).toBe(0);}finally{other.close();}
});
test('P0 evidence: new verified account ID gets fresh free3; ledger alone is not person-level rejoin protection',()=>{
 spend(1);spend(2);spend(3);const rejoined=p('fixture-new-account');ledger.enroll(rejoined);expect(ledger.status(rejoined).remaining).toBe(3);expect(ledger.status(p()).remaining).toBe(0);
});
