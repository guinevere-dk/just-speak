import {createHash} from 'crypto';
import {isPurchaseToken} from '../../commerce/billing/contracts';

/** Accounting only. This module is deliberately absent from purchase grant,
 * consume, RTDN and production composition. No HTTP/auth implementation exists. */
export interface OrderMoney {currencyCode:string; units:string; nanos:number;}
export interface VerifiedPurchaseAccountingInput {
  packageName:string; orderId:string; purchaseToken:string; productId:string;
  quantity:number; purchaseOptionId:string; catalogPrice?:OrderMoney;
}
export interface SyntheticOrdersReadPort {
  readonly mode:'synthetic-only';
  getOrder(request:{packageName:string;orderId:string},signal:AbortSignal):Promise<{status:number;body?:unknown}>;
}
export type AccountingState='disabled'|'unverified'|'authorization_required'|'observed'|'review';
export type AccountingReason='DISABLED'|'NOT_OBSERVED'|'INPUT_CORRELATION_CONFLICT'|'ORDER_IDENTITY_MISMATCH'|
  'ORDER_PRODUCT_MISMATCH'|'INVALID_ORDER_RESPONSE'|'AUTHORIZATION_REQUIRED'|'ORDER_NOT_FOUND'|
  'TRANSIENT_UNAVAILABLE'|'RETRY_EXHAUSTED'|'REQUEST_REJECTED'|'CURRENCY_DISCREPANCY'|
  'TOTAL_DISCREPANCY'|'TAX_DISCREPANCY'|'LISTING_TOTAL_DIFFERENCE'|'CATALOG_AMOUNT_DIFFERENCE'|
  'REFUND_PENDING'|'REFUND_RECORDED'|'REFUND_DISCREPANCY'|'ORDER_NOT_PROCESSED';
export interface AccountingSnapshot {
  state:string; lastEventTime:string; taxInclusive:boolean; total:OrderMoney; tax:OrderMoney;
  lineItems:{productId:string;quantity:number;listingPrice:OrderMoney;total:OrderMoney;tax:OrderMoney}[];
  // Full and partial refunds are separate facts, never summed together to infer
  // net receipts: the full event may overlap an earlier partial refund.
  refunds:{kind:'full'|'partial';state:'pending'|'processed';eventTime:string;total:OrderMoney;tax:OrderMoney}[];
}
export interface OrderAccountingRecord {
  orderRef:string; purchaseRef:string; inputRef:string; attempts:number;
  state:AccountingState; reasons:AccountingReason[]; checkedAtMs:number|null;
  nextAttemptAtMs:number|null; snapshot?:AccountingSnapshot;
}
export interface OrdersAccountingStore {
  readonly mode:'synthetic-only';
  claim(seed:Pick<OrderAccountingRecord,'orderRef'|'purchaseRef'|'inputRef'>,now:number):
    {claimed:boolean;record:OrderAccountingRecord};
  finish(record:OrderAccountingRecord):OrderAccountingRecord;
}
const NANO=BigInt(1000000000),MIN_I64=BigInt('-9223372036854775808'),MAX_I64=BigInt('9223372036854775807');
export const ORDERS_MAX_ATTEMPTS=3;
export const ORDERS_REFRESH_MS=15*60*1000;
const object=(v:unknown):Record<string,unknown>=>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('INVALID_ORDER_RESPONSE');
  return v as Record<string,unknown>;
};
/** Google Money uses int64 STRING units and signed nanos. Defaults omitted by
 * protobuf JSON are zero. Never coerce units to Number or round into cents. */
export function parseOrderMoney(value:unknown):OrderMoney {
  const v=object(value),units=v.units??'0',nanos=v.nanos??0;
  if(typeof v.currencyCode!=='string'||!/^[A-Z]{3}$/.test(v.currencyCode)||
    typeof units!=='string'||! /^-?(0|[1-9][0-9]{0,18})$/.test(units)||
    typeof nanos!=='number'||!Number.isInteger(nanos)||Math.abs(nanos)>999999999)throw Error('INVALID_ORDER_RESPONSE');
  const whole=BigInt(units);
  if(whole<MIN_I64||whole>MAX_I64||(whole>BigInt(0)&&nanos<0)||(whole<BigInt(0)&&nanos>0))throw Error('INVALID_ORDER_RESPONSE');
  return {currencyCode:v.currencyCode,units:whole.toString(),nanos:Object.is(nanos,-0)?0:nanos};
}
const amount=(m:OrderMoney)=>BigInt(m.units)*NANO+BigInt(m.nanos);
const charge=(v:unknown)=>{const m=parseOrderMoney(v);if(amount(m)<BigInt(0))throw Error('INVALID_ORDER_RESPONSE');return m;};
const textField=(v:unknown,max:number)=>{
  if(typeof v!=='string'||!v.length||v.length>max||/[\x00-\x20\x7f]/.test(v))throw Error('INVALID_ORDER_RESPONSE');return v;
};
const timestamp=(v:unknown)=>{
  const s=textField(v,40);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(s)||!Number.isSafeInteger(Date.parse(s)))throw Error('INVALID_ORDER_RESPONSE');
  const year=Number(s.slice(0,4)),month=Number(s.slice(5,7)),day=Number(s.slice(8,10));
  if(month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||Number(s.slice(11,13))>23||Number(s.slice(14,16))>59||Number(s.slice(17,19))>59)throw Error('INVALID_ORDER_RESPONSE');
  return s;
};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function seedFor(input:VerifiedPurchaseAccountingInput){
  if(!input||!isPurchaseToken(input.purchaseToken)||!Number.isSafeInteger(input.quantity)||input.quantity!==1||
    input.purchaseOptionId!=='buy'||typeof input.packageName!=='string'||!/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(input.packageName)||input.packageName.length>200||
    typeof input.productId!=='string'||!/^[a-z0-9][a-z0-9._-]{0,149}$/.test(input.productId))throw Error('INVALID_ACCOUNTING_INPUT');
  try{textField(input.orderId,256);if(input.catalogPrice)charge(input.catalogPrice);}catch{throw Error('INVALID_ACCOUNTING_INPUT');}
  return {orderRef:'order_'+hash([input.packageName,input.orderId]),purchaseRef:'play_'+createHash('sha256').update(input.purchaseToken).digest('hex'),
    inputRef:hash([input.packageName,input.orderId,input.purchaseToken,input.productId,input.quantity,input.purchaseOptionId,input.catalogPrice??null])};
}
function observe(raw:unknown,input:VerifiedPurchaseAccountingInput):Pick<OrderAccountingRecord,'state'|'reasons'|'snapshot'>{
  const r=object(raw);
  if(r.orderId!==input.orderId||r.purchaseToken!==input.purchaseToken)return {state:'unverified',reasons:['ORDER_IDENTITY_MISMATCH']};
  const states=['PENDING','PROCESSED','CANCELED','PENDING_REFUND','PARTIALLY_REFUNDED','REFUNDED'];
  if(typeof r.state!=='string'||!states.includes(r.state)||!Array.isArray(r.lineItems)||r.lineItems.length<1||r.lineItems.length>20)throw Error('INVALID_ORDER_RESPONSE');
  const rawLines=r.lineItems;
  const details=object(r.orderDetails);
  if(typeof details.taxInclusive!=='boolean')throw Error('INVALID_ORDER_RESPONSE');
  const createTime=timestamp(r.createTime),lastEventTime=timestamp(r.lastEventTime);
  if(Date.parse(lastEventTime)<Date.parse(createTime))throw Error('INVALID_ORDER_RESPONSE');
  const total=charge(r.total),tax=charge(r.tax),reasons=new Set<AccountingReason>();
  const sameCurrency=(a:OrderMoney,b:OrderMoney)=>{if(a.currencyCode===b.currencyCode)return true;reasons.add('CURRENCY_DISCREPANCY');return false;};
  const taxCheck=(t:OrderMoney,paid:OrderMoney)=>{if(sameCurrency(t,paid)&&amount(t)>amount(paid))reasons.add('TAX_DISCREPANCY');};
  taxCheck(tax,total);
  const lineItems=r.lineItems.map(value=>{
    const line=object(value),purchase=object(line.oneTimePurchaseDetails);
    if(rawLines.length!==1||line.productId!==input.productId||purchase.quantity!==input.quantity||
      purchase.purchaseOptionId!==input.purchaseOptionId||purchase.offerId!=null||line.subscriptionDetails!=null||line.paidAppDetails!=null||
      purchase.preorderDetails!=null||purchase.rentalDetails!=null)throw Error('ORDER_PRODUCT_MISMATCH');
    const listed=charge(line.listingPrice),paid=charge(line.total),lineTax=charge(line.tax);taxCheck(lineTax,paid);
    const listedMatches=sameCurrency(listed,paid),taxMatches=sameCurrency(lineTax,paid);
    if(listedMatches&&taxMatches){
      const beforeDiscount=amount(listed)+(details.taxInclusive?BigInt(0):amount(lineTax));
      if(beforeDiscount!==amount(paid))reasons.add('LISTING_TOTAL_DIFFERENCE');
    }
    return {productId:input.productId,quantity:input.quantity,listingPrice:listed,total:paid,tax:lineTax};
  });
  if(lineItems.every(l=>sameCurrency(l.total,total))&&lineItems.reduce((sum,l)=>sum+amount(l.total),BigInt(0))!==amount(total))reasons.add('TOTAL_DISCREPANCY');
  if(lineItems.every(l=>sameCurrency(l.tax,tax))&&lineItems.reduce((sum,l)=>sum+amount(l.tax),BigInt(0))!==amount(tax))reasons.add('TAX_DISCREPANCY');
  if(input.catalogPrice){const catalog=charge(input.catalogPrice);if(sameCurrency(catalog,total)&&amount(catalog)!==amount(total))reasons.add('CATALOG_AMOUNT_DIFFERENCE');}
  const history=r.orderHistory===undefined?{}:object(r.orderHistory),refunds:AccountingSnapshot['refunds']=[];
  for(const event of [history.processedEvent,history.cancellationEvent])if(event!==undefined)timestamp(object(event).eventTime);
  const checkRefund=(detail:unknown)=>{
    const d=object(detail),refundTotal=charge(d.total),refundTax=charge(d.tax);taxCheck(refundTax,refundTotal);
    if(sameCurrency(refundTotal,total)&&amount(refundTotal)>amount(total))reasons.add('REFUND_DISCREPANCY');
    if(sameCurrency(refundTax,tax)&&amount(refundTax)>amount(tax))reasons.add('REFUND_DISCREPANCY');
    return {total:refundTotal,tax:refundTax};
  };
  if(history.refundEvent!==undefined){const e=object(history.refundEvent);refunds.push({kind:'full',state:'processed',eventTime:timestamp(e.eventTime),...checkRefund(e.refundDetails)});}
  const partials=history.partialRefundEvents??[];
  if(!Array.isArray(partials)||partials.length>100)throw Error('INVALID_ORDER_RESPONSE');
  const seen=new Set<string>();
  for(const rawEvent of partials){
    const e=object(rawEvent),created=timestamp(e.createTime);
    if(e.state!=='PENDING'&&e.state!=='PROCESSED_SUCCESSFULLY')throw Error('INVALID_ORDER_RESPONSE');
    const eventTime=e.state==='PROCESSED_SUCCESSFULLY'?timestamp(e.processTime):created;
    if(e.processTime!==undefined&&Date.parse(timestamp(e.processTime))<Date.parse(created))throw Error('INVALID_ORDER_RESPONSE');
    const event={kind:'partial' as const,state:e.state==='PENDING'?'pending' as const:'processed' as const,eventTime,...checkRefund(e.refundDetails)};
    const signature=hash([created,event]);
    if(seen.has(signature))reasons.add('REFUND_DISCREPANCY');else {seen.add(signature);refunds.push(event);}
  }
  const processedPartials=refunds.filter(e=>e.kind==='partial'&&e.state==='processed');
  if(processedPartials.every(e=>e.total.currencyCode===total.currencyCode)&&processedPartials.reduce((s,e)=>s+amount(e.total),BigInt(0))>amount(total))reasons.add('REFUND_DISCREPANCY');
  if(processedPartials.every(e=>e.tax.currencyCode===tax.currencyCode)&&processedPartials.reduce((s,e)=>s+amount(e.tax),BigInt(0))>amount(tax))reasons.add('REFUND_DISCREPANCY');
  if(refunds.some(e=>Date.parse(e.eventTime)>Date.parse(lastEventTime)||Date.parse(e.eventTime)<Date.parse(createTime)))reasons.add('REFUND_DISCREPANCY');
  if(refunds.some(e=>e.state==='pending')||r.state==='PENDING_REFUND')reasons.add('REFUND_PENDING');
  if(refunds.some(e=>e.state==='processed'))reasons.add('REFUND_RECORDED');
  if((r.state==='REFUNDED'&&!refunds.some(e=>e.kind==='full'))||(r.state==='PARTIALLY_REFUNDED'&&!processedPartials.length)||
    (history.refundEvent!==undefined&&r.state!=='REFUNDED'))reasons.add('REFUND_DISCREPANCY');
  if(r.state!=='PROCESSED')reasons.add('ORDER_NOT_PROCESSED');
  const snapshot:AccountingSnapshot={state:r.state,lastEventTime,taxInclusive:details.taxInclusive,total,tax,lineItems,refunds};
  return {state:reasons.size?'review':'observed',reasons:[...reasons].sort(),snapshot};
}

/** One bounded GET-shaped observation per invocation; caller owns scheduling.
 * Default disabled. Explicit synthetic ports only; no credentials or raw token
 * are sent to the port. Source input must come from the verified server receipt,
 * never device claims. Its authenticity is NOT decided by accounting results. */
export class PlayOrderReconciliation {
  private readonly timeoutMs:number;
  constructor(private readonly deps:{enabledForSynthetic?:boolean;port?:SyntheticOrdersReadPort;store:OrdersAccountingStore;now?:()=>number;timeoutMs?:number}){
    if(deps.store.mode!=='synthetic-only'||deps.port&&deps.port.mode!=='synthetic-only')throw Error('SYNTHETIC_ORDERS_ONLY');
    this.timeoutMs=deps.timeoutMs??1000;
    if(!Number.isSafeInteger(this.timeoutMs)||this.timeoutMs<1||this.timeoutMs>5000)throw Error('INVALID_ORDERS_TIMEOUT');
  }
  async reconcile(input:VerifiedPurchaseAccountingInput):Promise<OrderAccountingRecord>{
    // Snapshot server receipt fields before asynchronous I/O; a mutable caller
    // cannot change the identity correlated with an already reserved attempt.
    input={packageName:input?.packageName,orderId:input?.orderId,purchaseToken:input?.purchaseToken,productId:input?.productId,quantity:input?.quantity,purchaseOptionId:input?.purchaseOptionId,...(input?.catalogPrice?{catalogPrice:{...input.catalogPrice}}:{})};
    const seed=seedFor(input),now=(this.deps.now??Date.now)();
    if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-ORDERS_REFRESH_MS)throw Error('INVALID_ACCOUNTING_TIME');
    if(this.deps.enabledForSynthetic!==true||!this.deps.port)return {...seed,attempts:0,state:'disabled',reasons:['DISABLED'],checkedAtMs:null,nextAttemptAtMs:null};
    const claim=this.deps.store.claim(seed,now);if(!claim.claimed)return claim.record;
    const record=claim.record,controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
    let result:Pick<OrderAccountingRecord,'state'|'reasons'|'snapshot'>,retry=false;
    try{
      const response=await Promise.race([
        Promise.resolve().then(()=>this.deps.port!.getOrder({packageName:input.packageName,orderId:input.orderId},controller.signal)),
        new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('ORDERS_TIMEOUT'));},this.timeoutMs);}),
      ]);
      if(!response||!Number.isInteger(response.status))throw Error('INVALID_ORDER_RESPONSE');
      if(response.status===200){result=observe(response.body,input);retry=result.state==='observed'||result.state==='review';}
      else if(response.status===401||response.status===403)result={state:'authorization_required',reasons:['AUTHORIZATION_REQUIRED']};
      else if(response.status===404){result={state:'unverified',reasons:['ORDER_NOT_FOUND']};retry=true;}
      else if(response.status===408||response.status===429||response.status>=500&&response.status<=599){result={state:'unverified',reasons:['TRANSIENT_UNAVAILABLE']};retry=true;}
      else result={state:'unverified',reasons:['REQUEST_REJECTED']};
    }catch(error){
      // Provider bodies/messages are never persisted or returned.
      const code=error instanceof Error?error.message:'';
      if(code==='INVALID_ORDER_RESPONSE'||code==='ORDER_PRODUCT_MISMATCH')result={state:'unverified',reasons:[code]};
      else {result={state:'unverified',reasons:['TRANSIENT_UNAVAILABLE']};retry=true;}
    }finally{if(timer!==undefined)clearTimeout(timer);controller.abort();}
    const checked=(this.deps.now??Date.now)();
    const checkedAtMs=Number.isSafeInteger(checked)&&checked>=now&&checked<=Number.MAX_SAFE_INTEGER-ORDERS_REFRESH_MS?checked:now;
    const nextAttemptAtMs=retry&&record.attempts<ORDERS_MAX_ATTEMPTS?checkedAtMs+(result.state==='unverified'?1000*Math.pow(2,record.attempts-1):ORDERS_REFRESH_MS):null;
    if(retry&&record.attempts===ORDERS_MAX_ATTEMPTS&&result.state==='unverified')result.reasons.push('RETRY_EXHAUSTED');
    return this.deps.store.finish({...record,...result,checkedAtMs,nextAttemptAtMs});
  }
}
