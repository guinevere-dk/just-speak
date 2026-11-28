import {mkdtempSync,readFileSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {randomBytes} from 'crypto';
import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
import {statutoryRetentionDeadline} from '../../src/config/statutoryRetention';
import type {SubscriptionView} from '../../src/commerce/billing/contracts';
const account='va_12345678-1234-1234-1234-123456789012',other='va_12345678-1234-1234-1234-123456789013';
let root:string,path:string,key:Buffer,now:number,store:SubscriptionSales;
const view=():SubscriptionView=>({purchaseRef:'play_'+'a'.repeat(64),productId:'verory_monthly_33',basePlanId:'monthly-33',state:'active',expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:true,allowancePeriodKey:'b'.repeat(64)});
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'maeil-sales-'));path=join(root,'subscription-sales.sqlite');key=randomBytes(32);now=Date.now();store=new SubscriptionSales(path,root,key,()=>now);});
afterEach(()=>{store.close();rmSync(root,{recursive:true,force:true});});
test('verified sale survives restart, is account-bound, encrypted and immutable on repeated verification',()=>{
 const s=view();store.record(account,s);const receipt=store.list(account);expect(receipt).toHaveLength(1);expect(receipt[0].document).toMatch(/12,900원/);expect(receipt[0].document).toContain('통신판매업');
 expect(store.list(other)).toEqual([]);now+=1000;store.record(account,{...s,verifiedAtMs:now});expect(store.list(account)).toEqual(receipt);
 expect(()=>store.record(other,{...s,verifiedAtMs:now})).toThrow('PURCHASE_ACCOUNT_MISMATCH');
 store.close();for(const suffix of ['','-wal'])try{expect(readFileSync(path+suffix).includes(Buffer.from('매일 오픽'))).toBe(false);expect(readFileSync(path+suffix).includes(Buffer.from(account))).toBe(false);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
 store=new SubscriptionSales(path,root,key,()=>now);expect(store.list(account)).toEqual(receipt);
});
test('unverified, wrong-product or stale evidence cannot create a sale; pending purchase has no contract',()=>{
 const s=view();store.record(account,{...s,state:'pending',eligible:false});expect(store.list(account)).toEqual([]);
 for(const changed of [{productId:'other'},{verifiedAtMs:now-30001},{allowancePeriodKey:'bad'},{purchaseRef:'bad'}])expect(()=>store.record(account,{...s,...changed})).toThrow('SALES_EVIDENCE_INVALID');
 expect(store.list(account)).toEqual([]);
});
test('renewal creates a separate contract; service extension extends retention, reads never do; expiration purges',()=>{
 const s=view();store.record(account,s);store.record(account,{...s,allowancePeriodKey:'c'.repeat(64)});expect(store.list(account)).toHaveLength(2);
 const extended=s.expiresAtMs+86400000;store.record(account,{...s,expiresAtMs:extended});
 now=statutoryRetentionDeadline('payment_supply',s.expiresAtMs);expect(store.list(account)).toHaveLength(1);expect(store.list(account)[0].serviceUntilMs).toBe(extended);
 now=statutoryRetentionDeadline('payment_supply',extended);expect(store.list(account)).toEqual([]);
});
test('wrong key and a foreign database are rejected without replacing committed evidence',()=>{
 const s=view();store.record(account,s);store.close();expect(()=>new SubscriptionSales(path,root,randomBytes(32),()=>now)).toThrow('SALES_DATABASE_INVALID');store=new SubscriptionSales(path,root,key,()=>now);expect(store.list(account)).toHaveLength(1);
});

test('deletion inventory includes expired contracts without TTL writes or plaintext disclosure',()=>{
 const s=view();store.record(account,s);const first=store.deletionInventory(account);
 expect(first).toMatchObject({scope:'subscription-sales',count:1,blockers:['SUBSCRIPTION_SALES_RETENTION_REVIEW_REQUIRED']});
 expect(store.deletionInventory(other)).toMatchObject({count:0,blockers:[]});
 expect(JSON.stringify(first)).not.toMatch(/va_|play_|sale_|12,900|payload|owner|document/);
 now=statutoryRetentionDeadline('payment_supply',s.expiresAtMs)+1;
 expect(store.deletionInventory(account)).toEqual(first);store.close();store=new SubscriptionSales(path,root,key,()=>now);
 expect(store.deletionInventory(account)).toEqual(first);expect(()=>store.deletionInventory('')).toThrow('ACCOUNT_REQUIRED');
});
