import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger,CreditPurchaseOrigin} from '../../src/server/billing/creditPackLedger';
import {CreditPackService,CreditPackLifecycleProcessor} from '../../src/server/billing/creditPackService';
import {CREDIT_PACKS,CREDIT_PACK_TERMS,CREDIT_PACK_TERMS_VERSION} from '../../src/commerce/billing/creditPacks';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {purchaseReference} from '../../src/server/billing/playPublisher';
import {principal,binding} from '../helpers/billingFixtures';
import type {AccountRequestAuthority} from '../../src/server/accounts/accountSessionService';

let root:string,now:number,ledger:SqliteCreditPackLedger,opened:SqliteCreditPackLedger[],sequence:number;
const hash='a'.repeat(64),key=Buffer.alloc(32,87);
const p=(id='funding-account')=>{const value=principal(id);if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+3600000;return value;};
const open=(calendar=false)=>{const value=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now,undefined,false,calendar?{kind:'kst-calendar-v1',cutoverAtMs:nextKstMonthStart(now)}:undefined);opened.push(value);return value;};
const contract=(origin:CreditPurchaseOrigin)=>JSON.stringify({version:CREDIT_PACK_TERMS_VERSION,terms:CREDIT_PACK_TERMS,productId:CREDIT_PACKS[0].productId,credits:5,catalogPriceKrw:CREDIT_PACKS[0].priceKrw,orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(now).toISOString(),recordedAtMs:now,...(origin==='unknown'?{}:{purchaseOrigin:origin})});
const grant=(origin:CreditPurchaseOrigin,token='funding-'+origin,account='funding-account')=>{ledger.grant(p(account),token,CREDIT_PACKS[0].productId,contract(origin));return purchaseReference(token);};
const spend=(account='funding-account')=>{const i=++sequence,id='job-'+i;ledger.reserve(p(account),id,hash);ledger.complete(p(account),id,'res_'+i.toString(16).padStart(32,'0'),hash);};
const freeUsed=(account='funding-account')=>{for(let i=0;i<3;i++)spend(account);};
const raw=(test=false)=>({kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:binding,purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(now).toISOString(),...(test?{testPurchaseContext:{fopType:'TEST'}}:{}),productLineItem:[{productId:CREDIT_PACKS[0].productId,productOfferDetails:{purchaseOptionId:'buy',quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]});
const publisher=(test=false)=>({getProductPurchase:jest.fn(async()=>raw(test)),consumeProduct:jest.fn(async()=>{}),listVoidedPurchases:jest.fn(async()=>({voidedPurchases:[]}))});
const auth=()=>({principal:p(),assertCurrent:()=>{},revalidate:async()=>true,dispose:()=>{}}) as unknown as AccountRequestAuthority;
const receipts=()=>ledger.receipts(p()) as {purchaseRef:string;contract:string}[];
function sums(){const snapshot=ledger.fundingSnapshot();expect(snapshot.paidRealAvailable+snapshot.paidTestAvailable+snapshot.paidUnknownAvailable).toBe(snapshot.paidAvailable);expect(snapshot.paidRealReserved+snapshot.paidTestReserved+snapshot.paidUnknownReserved).toBe(snapshot.paidReserved);return snapshot;}
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'credit-funding-'));now=Date.UTC(2026,0,15);opened=[];sequence=0;ledger=open();ledger.enroll(p());});
afterEach(()=>{opened.reverse().forEach(value=>value.close());rmSync(root,{recursive:true,force:true});});

test.each([false,true])('verified Publisher origin survives reopen with calendar policy=%s and legacy replay remains byte-exact unknown',async calendar=>{
 if(calendar)ledger=open(true);
 const official=publisher(),service=new CreditPackService({ledger,publisher:official,salesEnabled:true,allowTestPurchases:true,now:()=>now});
 await service.verify(auth(),'verified-real');
 official.getProductPurchase.mockResolvedValue(raw(true));await service.verify(auth(),'verified-test');
 const legacy=contract('unknown');ledger.grant(p(),'legacy-purchase',CREDIT_PACKS[0].productId,legacy);
 official.getProductPurchase.mockResolvedValue(raw(false));await service.verify(auth(),'legacy-purchase');
 expect(receipts().find(r=>r.purchaseRef===purchaseReference('legacy-purchase'))!.contract).toBe(legacy);
 expect(sums()).toMatchObject({paidAvailable:15,paidReserved:0,paidRealAvailable:5,paidTestAvailable:5,paidUnknownAvailable:5});
 const before=ledger.liabilitySnapshot(),bytes=receipts();ledger=open(calendar);
 expect(ledger.liabilitySnapshot()).toEqual(before);expect(receipts()).toEqual(bytes);
 expect(sums()).toMatchObject({paidRealAvailable:5,paidTestAvailable:5,paidUnknownAvailable:5});
});

test('disallowed test purchase has no grant and authenticated lifecycle recovery retains the test origin',async()=>{
 const official=publisher(true),deps={ledger,publisher:official,salesEnabled:true,allowTestPurchases:false,now:()=>now};
 await expect(new CreditPackService(deps).verify(auth(),'test-denied')).rejects.toThrow('TEST_PURCHASE_NOT_ALLOWED');
 expect(sums().paidAvailable).toBe(0);
 const worker=new CreditPackLifecycleProcessor({...deps,allowTestPurchases:true,accountForBillingBinding:value=>value===binding?'funding-account':null,bindingForAccount:account=>account==='funding-account'?binding:null});
 await worker.process({kind:'product',token:'test-lifecycle'});
 expect(sums()).toMatchObject({paidRealAvailable:0,paidTestAvailable:5,paidUnknownAvailable:0});
 expect(JSON.parse(receipts()[0].contract).purchaseOrigin).toBe('test');
});

test('funding holds bind to each exact purchase origin and trusted account filtering exports only aggregates',()=>{
 for(const origin of ['real','test','unknown'] as const){const account='account-'+origin;ledger.enroll(p(account));freeUsed(account);grant(origin,'token-'+origin,account);ledger.reserve(p(account),'hold',hash);
  expect(ledger.reservationForCost(account,'hold')).toEqual({pool:'paid',reserved:true,origin});
 }
 expect(sums()).toMatchObject({paidAvailable:12,paidReserved:3,paidRealAvailable:4,paidRealReserved:1,paidTestAvailable:4,paidTestReserved:1,paidUnknownAvailable:4,paidUnknownReserved:1});
 expect(ledger.fundingSnapshot(new Set(['account-real']))).toMatchObject({accounts:1,paidAvailable:4,paidReserved:1,paidRealAvailable:4,paidRealReserved:1,paidTestAvailable:0,paidUnknownAvailable:0});
 expect(ledger.fundingSnapshot(a=>a==='account-test')).toMatchObject({accounts:1,paidTestAvailable:4,paidTestReserved:1,paidRealAvailable:0});
 expect(JSON.stringify(sums())).not.toMatch(/account-real|token-real|GPA\.|purchaseOrigin|encrypted/);
 ledger.releaseUndispatched('account-test','hold');expect(ledger.reservationForCost('account-test','hold')).toEqual({pool:'paid',reserved:false,origin:'test'});
 expect(sums()).toMatchObject({paidAvailable:13,paidReserved:2,paidTestAvailable:5,paidTestReserved:0});
});

test.each(['real','test','unknown'] as const)('refund of %s releases its hold, retains debt and does not let new test purchases restore real funding',origin=>{
 freeUsed();const ref=grant(origin);spend();spend();ledger.reserve(p(),'refund-hold',hash);
 ledger.revokePurchase(ref);
 expect(ledger.reservationForCost('funding-account','refund-hold')).toEqual({pool:'paid',reserved:false,origin});
 expect(sums()).toMatchObject({paidAvailable:0,paidReserved:0,refundDebt:2});
 grant('real','replacement-real');expect(sums()).toMatchObject({paidAvailable:3,paidRealAvailable:3,refundDebt:0});
 grant('test','replacement-test');expect(sums()).toMatchObject({paidAvailable:8,paidRealAvailable:3,paidTestAvailable:5});
 grant('unknown','replacement-unknown');expect(sums()).toMatchObject({paidAvailable:13,paidRealAvailable:3,paidTestAvailable:5,paidUnknownAvailable:5});
});

test.each(['origin-only','bad-origin','extra-field','wrong-product'] as const)('unrecognized contract %s cannot label legacy money real',kind=>{
 const c:any=JSON.parse(contract('real'));
 const value=kind==='origin-only'?{purchaseOrigin:'real'}:kind==='bad-origin'?{...c,purchaseOrigin:'REAL'}:kind==='extra-field'?{...c,clientVerified:true}:{...c,productId:'other'};
 ledger.grant(p(),'unrecognized-origin',CREDIT_PACKS[0].productId,JSON.stringify(value));
 expect(sums()).toMatchObject({paidAvailable:5,paidRealAvailable:0,paidUnknownAvailable:5});
 expect(ledger.deletionInventory('funding-account').blockers).toContain('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');
});

test('archival validation accepts only the exact old/new contract shapes and preserves each original contract hash',()=>{
 const before=contract('unknown');grant('unknown','archive-old');grant('real','archive-real');grant('test','archive-test');
 for(const token of ['archive-old','archive-real','archive-test'])ledger.consumed(purchaseReference(token));
 const inventory=ledger.deletionInventory('funding-account');expect(inventory.blockers).not.toContain('CREDIT_CONTRACT_EVIDENCE_INCOMPLETE');
 expect(inventory.transactions).toHaveLength(3);
 const docs=inventory.transactions.map(t=>JSON.parse(t.document));
 expect(docs.find(d=>d.purchaseRef===purchaseReference('archive-old'))).not.toHaveProperty('purchaseOrigin');
 expect(docs.find(d=>d.purchaseRef===purchaseReference('archive-real')).purchaseOrigin).toBe('real');
 expect(docs.find(d=>d.purchaseRef===purchaseReference('archive-test')).purchaseOrigin).toBe('test');
 expect(receipts().find(r=>r.purchaseRef===purchaseReference('archive-old'))!.contract).toBe(before);
 const db=new Database(join(root,'credit-packs.sqlite'),{readonly:true});try{expect(db.pragma('user_version',{simple:true})).toBe(2);}finally{db.close();}
});
