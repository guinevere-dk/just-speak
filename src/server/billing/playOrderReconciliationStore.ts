import {ORDERS_MAX_ATTEMPTS,OrderAccountingRecord,OrdersAccountingStore} from './playOrderReconciliation';
const copy=(v:OrderAccountingRecord):OrderAccountingRecord=>JSON.parse(JSON.stringify(v));
/** Explicitly synthetic in-memory journal. Not a production durable queue, backup
 * generation, deletion watermark store or restart guarantee. Capacity is fixed;
 * failed entries are never evicted to silently reset their attempt budgets. */
export class SyntheticOrdersAccountingStore implements OrdersAccountingStore {
  readonly mode='synthetic-only' as const;
  private readonly rows=new Map<string,OrderAccountingRecord>();
  private readonly inFlight=new Set<string>();
  constructor(private readonly capacity=1000){if(!Number.isSafeInteger(capacity)||capacity<1||capacity>1000)throw Error('INVALID_ACCOUNTING_CAPACITY');}
  claim(seed:Pick<OrderAccountingRecord,'orderRef'|'purchaseRef'|'inputRef'>,now:number){
    const old=this.rows.get(seed.orderRef);
    if(old&&old.inputRef!==seed.inputRef)return {claimed:false,record:{...seed,attempts:old.attempts,state:'unverified' as const,reasons:['INPUT_CORRELATION_CONFLICT' as const],checkedAtMs:null,nextAttemptAtMs:null}};
    if(old&&(this.inFlight.has(seed.orderRef)||old.attempts>=ORDERS_MAX_ATTEMPTS||old.nextAttemptAtMs===null||now<old.nextAttemptAtMs))return {claimed:false,record:copy(old)};
    if(!old&&this.rows.size>=this.capacity)throw Error('ACCOUNTING_CAPACITY_REACHED');
    // Synchronous claim reserves the attempt before any asynchronous provider work.
    const row:OrderAccountingRecord={...seed,attempts:(old?.attempts??0)+1,state:'unverified',reasons:['NOT_OBSERVED'],checkedAtMs:now,nextAttemptAtMs:null};
    this.rows.set(seed.orderRef,row);this.inFlight.add(seed.orderRef);return {claimed:true,record:copy(row)};
  }
  finish(record:OrderAccountingRecord){
    const old=this.rows.get(record.orderRef);
    if(!old||!this.inFlight.has(record.orderRef)||old.attempts!==record.attempts||old.inputRef!==record.inputRef)throw Error('ACCOUNTING_CLAIM_REQUIRED');
    this.rows.set(record.orderRef,copy(record));this.inFlight.delete(record.orderRef);return copy(record);
  }
  /** Opaque hashed references only; stable cursor and strict page bound. */
  page(limit=25,afterOrderRef?:string):OrderAccountingRecord[]{
    if(!Number.isSafeInteger(limit)||limit<1||limit>100||afterOrderRef!==undefined&&!/^order_[0-9a-f]{64}$/.test(afterOrderRef))throw Error('INVALID_ACCOUNTING_PAGE');
    return [...this.rows.keys()].sort().filter(k=>!afterOrderRef||k>afterOrderRef).slice(0,limit).map(k=>copy(this.rows.get(k)!));
  }
}
