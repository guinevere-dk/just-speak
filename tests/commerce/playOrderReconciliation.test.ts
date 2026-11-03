import {parseOrderMoney,PlayOrderReconciliation,OrderMoney,ORDERS_REFRESH_MS,VerifiedPurchaseAccountingInput} from '../../src/server/billing/playOrderReconciliation';
import {SyntheticOrdersAccountingStore} from '../../src/server/billing/playOrderReconciliationStore';
import {verifyCreditPackResponse} from '../../src/server/billing/creditPackService';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {binding,deferred} from '../helpers/billingFixtures';
const money=(units:string|number,nanos=0,currencyCode='KRW'):OrderMoney=>({currencyCode,units:String(units),nanos});
let now:number,input:VerifiedPurchaseAccountingInput,store:SyntheticOrdersAccountingStore,port:any,adapter:PlayOrderReconciliation;
const order=():any=>({
  orderId:input.orderId,purchaseToken:input.purchaseToken,state:'PROCESSED',createTime:'2026-11-04T00:00:00Z',lastEventTime:'2026-11-04T00:01:00Z',
  total:money(2900),tax:money(0),orderDetails:{taxInclusive:true},
  lineItems:[{productId:input.productId,productTitle:'private localized label',listingPrice:money(2900),total:money(2900),tax:money(0),oneTimePurchaseDetails:{quantity:1,purchaseOptionId:'buy'}}],
  buyerAddress:{buyerCountry:'KR',buyerState:'private state',buyerPostcode:'private postcode'},orderHistory:{processedEvent:{eventTime:'2026-11-04T00:00:30Z'}},
});
const run=(raw:any)=>{port.getOrder.mockResolvedValue({status:200,body:raw});return adapter.reconcile(input);};
const remake=()=>new PlayOrderReconciliation({enabledForSynthetic:true,port,store,now:()=>now});
beforeEach(()=>{
  now=Date.UTC(2026,10,4,1);input={packageName:'com.justspeak.app',orderId:'GPA.synthetic-accounting',purchaseToken:'synthetic-accounting-purchase-token',productId:CREDIT_PACKS[0].productId,quantity:1,purchaseOptionId:'buy',catalogPrice:money(2900)};
  store=new SyntheticOrdersAccountingStore();port={mode:'synthetic-only',getOrder:jest.fn(async()=>({status:200,body:order()}))};adapter=remake();
});
test('default disabled and absent port never observe an order',async()=>{
  const disabled=new PlayOrderReconciliation({port,store});expect((await disabled.reconcile(input)).state).toBe('disabled');
  expect((await new PlayOrderReconciliation({enabledForSynthetic:true,store}).reconcile(input)).state).toBe('disabled');
  expect(port.getOrder).not.toHaveBeenCalled();expect(store.page()).toEqual([]);
});
test('non-synthetic port or store fails closed even if not enabled',()=>{
  expect(()=>new PlayOrderReconciliation({port:{...port,mode:'live'} as any,store})).toThrow('SYNTHETIC_ORDERS_ONLY');
  expect(()=>new PlayOrderReconciliation({store:{mode:'live'} as any})).toThrow('SYNTHETIC_ORDERS_ONLY');
});
test('actual injected get-only call uses package and order ID and stores a minimal accounting observation',async()=>{
  const record=await adapter.reconcile(input);expect(record).toMatchObject({state:'observed',attempts:1,reasons:[],checkedAtMs:now,nextAttemptAtMs:now+ORDERS_REFRESH_MS});
  expect(port.getOrder).toHaveBeenCalledWith({packageName:input.packageName,orderId:input.orderId},expect.any(AbortSignal));
  const text=JSON.stringify(store.page());for(const secret of [input.purchaseToken,input.orderId,'private localized label','private state','private postcode','buyerAddress','refundReason'])expect(text).not.toContain(secret);
  expect(record.snapshot?.total).toEqual(money(2900));expect(record.orderRef).toMatch(/^order_[a-f0-9]{64}$/);
});
test.each([
  [money('9223372036854775807',999999999),money('9223372036854775807',999999999)],
  [money('-9223372036854775808',-999999999),money('-9223372036854775808',-999999999)],
  [money(0,-1,'USD'),money(0,-1,'USD')],[{currencyCode:'USD'},money(0,0,'USD')],
  [money('-0',-0),money('0',0)],
])('exact signed int64 units and nanos normalize without floating-point loss %#',(raw,expected)=>{expect(parseOrderMoney(raw)).toEqual(expected);});
test.each([
  money('9223372036854775808'),money('-9223372036854775809'),money('1e3'),money('01'),money('+1'),
  money('1.5'),{currencyCode:'USD',units:2,nanos:0},money(1,-1),money(-1,1),money(0,1000000000),
  money(0,-1000000000),money(0,NaN),money(0,Infinity),money(0,0.5),money(0,0,'usd'),money(0,0,'US'),null,
])('malformed Money fails closed %#',raw=>{expect(()=>parseOrderMoney(raw)).toThrow('INVALID_ORDER_RESPONSE');});
test('billionth differences survive validation and are reviewable rather than rounded equal',async()=>{
  const raw=order();input.catalogPrice=money('9007199254740993',1,'USD');raw.total=money('9007199254740993',2,'USD');raw.tax=money(0,0,'USD');
  raw.lineItems[0]={...raw.lineItems[0],total:raw.total,listingPrice:input.catalogPrice,tax:raw.tax};
  const record=await run(raw);expect(record.state).toBe('review');expect(record.reasons).toEqual(['CATALOG_AMOUNT_DIFFERENCE','LISTING_TOTAL_DIFFERENCE']);expect(record.snapshot?.total.units).toBe('9007199254740993');expect(record.snapshot?.total.nanos).toBe(2);
});
test.each(['orderId','purchaseToken'])('mismatched %s never produces a correlated financial snapshot',async field=>{
  const raw=order();raw[field]='other-private-value';const record=await run(raw);expect(record).toMatchObject({state:'unverified',reasons:['ORDER_IDENTITY_MISMATCH'],nextAttemptAtMs:null});expect(record.snapshot).toBeUndefined();
});
test.each(['product','quantity','option','subscription','offer','rental','extra_line'])('unsupported %s is unverified accounting only',async field=>{
  const raw=order(),line=raw.lineItems[0];if(field==='product')line.productId='other';if(field==='quantity')line.oneTimePurchaseDetails.quantity=2;
  if(field==='option')line.oneTimePurchaseDetails.purchaseOptionId='other';if(field==='subscription')line.subscriptionDetails={};if(field==='offer')line.oneTimePurchaseDetails.offerId='offer';
  if(field==='rental')line.oneTimePurchaseDetails.rentalDetails={};if(field==='extra_line')raw.lineItems.push({...line});
  const result=await run(raw);expect(result).toMatchObject({state:'unverified',reasons:['ORDER_PRODUCT_MISMATCH']});expect(result.snapshot).toBeUndefined();
});
test.each(['missing_total','negative_total','missing_tax_inclusive','unknown_state','invalid_date','backward_event','too_many_lines','too_many_refunds'])('invalid %s remains unverified with no raw response retention',async field=>{
  const raw=order();if(field==='missing_total')delete raw.total;if(field==='negative_total')raw.total=money(-1);if(field==='missing_tax_inclusive')delete raw.orderDetails.taxInclusive;
  if(field==='unknown_state')raw.state='UNKNOWN';if(field==='invalid_date')raw.createTime='2026-02-30T00:00:00Z';if(field==='backward_event')raw.lastEventTime='2020-01-01T00:00:00Z';
  if(field==='too_many_lines')raw.lineItems=Array(21).fill(raw.lineItems[0]);if(field==='too_many_refunds')raw.orderHistory.partialRefundEvents=Array(101).fill({});
  const result=await run(raw);expect(result).toMatchObject({state:'unverified',reasons:['INVALID_ORDER_RESPONSE'],nextAttemptAtMs:null});expect(result.snapshot).toBeUndefined();
});
test('tax-exclusive listing plus tax reconciles without treating the listing as paid',async()=>{
  const raw=order();raw.orderDetails.taxInclusive=false;raw.lineItems[0].listingPrice=money(2600);raw.lineItems[0].tax=raw.tax=money(300);
  expect((await run(raw)).state).toBe('observed');
});
test('discount and catalog price difference are accounting review, while independent ProductPurchaseV2 still verifies',async()=>{
  const raw=order();raw.lineItems[0].total=raw.total=money(2400);const record=await run(raw);
  expect(record).toMatchObject({state:'review',reasons:['CATALOG_AMOUNT_DIFFERENCE','LISTING_TOTAL_DIFFERENCE']});
  const purchased={kind:'androidpublisher#productPurchaseV2',obfuscatedExternalAccountId:binding,purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:input.orderId,purchaseCompletionTime:'2026-11-04T00:00:00Z',productLineItem:[{productId:input.productId,productOfferDetails:{quantity:1,purchaseOptionId:'buy',consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]};
  expect(verifyCreditPackResponse(purchased,input.purchaseToken,binding,false).state).toBe('purchased');
  purchased.purchaseStateContext.purchaseState='UNTRUSTED';expect(()=>verifyCreditPackResponse(purchased,input.purchaseToken,binding,false)).toThrow('PLAY_RESPONSE_INVALID');
});
test('buyer currency difference is reviewed without exchange-rate guesses or fraud labels',async()=>{
  const raw=order();raw.total=raw.lineItems[0].total=raw.lineItems[0].listingPrice=money(2,100000000,'USD');raw.tax=raw.lineItems[0].tax=money(0,0,'USD');
  const record=await run(raw);expect(record).toMatchObject({state:'review',reasons:['CURRENCY_DISCREPANCY']});expect(record.snapshot?.total.currencyCode).toBe('USD');
});
test.each(['line_currency','total','tax','tax_exceeds_total'])('%s discrepancy is never purchase fraud or entitlement revocation',async field=>{
  const raw=order();if(field==='line_currency')raw.lineItems[0].total.currencyCode='USD';if(field==='total')raw.total=money(3000);
  if(field==='tax')raw.tax=money(50);if(field==='tax_exceeds_total')raw.tax=raw.lineItems[0].tax=money(3001);
  const record=await run(raw);expect(record.state).toBe('review');expect(record.reasons).toContain(field==='line_currency'?'CURRENCY_DISCREPANCY':field==='total'?'TOTAL_DISCREPANCY':'TAX_DISCREPANCY');
  expect(JSON.stringify(record)).not.toMatch(/fraud|revoke|grant|credits/i);
});
const partial=(state='PROCESSED_SUCCESSFULLY',units=500)=>({createTime:'2026-11-04T00:00:40Z',...(state==='PROCESSED_SUCCESSFULLY'?{processTime:'2026-11-04T00:00:50Z'}:{}),state,refundDetails:{total:money(units),tax:money(0)}});
test('pending and processed partial refunds retain distinct exact facts',async()=>{
  const raw=order();raw.state='PARTIALLY_REFUNDED';raw.orderHistory.partialRefundEvents=[partial(),partial('PENDING',200)];
  const record=await run(raw);expect(record.reasons).toEqual(['ORDER_NOT_PROCESSED','REFUND_PENDING','REFUND_RECORDED']);
  expect(record.snapshot?.refunds.map(r=>[r.kind,r.state,r.total.units])).toEqual([['partial','processed','500'],['partial','pending','200']]);
});
test('later full refund after partial preserves both facts without double-counted inferred net amount',async()=>{
  await adapter.reconcile(input);now+=ORDERS_REFRESH_MS;
  const raw=order();raw.state='REFUNDED';raw.orderHistory.partialRefundEvents=[partial()];raw.orderHistory.refundEvent={eventTime:'2026-11-04T00:01:00Z',refundDetails:{total:money(2900),tax:money(0)},refundReason:'CHARGEBACK'};
  const record=await run(raw);expect(record.attempts).toBe(2);expect(record.reasons).toEqual(['ORDER_NOT_PROCESSED','REFUND_RECORDED']);expect(record.snapshot?.refunds).toHaveLength(2);
  expect(JSON.stringify(record)).not.toMatch(/CHARGEBACK|netAmount|remainingPaid/);
});
test.each(['unknown_state','missing_processed_time','negative_refund','fractional_nanos','backward_time'])('invalid %s refund becomes unverified',async field=>{
  const raw=order(),event:any=partial();raw.orderHistory.partialRefundEvents=[event];if(field==='unknown_state')event.state='FAILED';if(field==='missing_processed_time')delete event.processTime;
  if(field==='negative_refund')event.refundDetails.total=money(-1);if(field==='fractional_nanos')event.refundDetails.total.nanos=0.5;if(field==='backward_time')event.processTime='2026-11-04T00:00:00Z';
  expect((await run(raw)).reasons).toEqual(['INVALID_ORDER_RESPONSE']);
});
test.each(['duplicate','excessive_amount','excessive_tax','missing_full','missing_partial','future_event','cumulative_partial'])('refund %s discrepancy requires review',async field=>{
  const raw=order();raw.state='PARTIALLY_REFUNDED';raw.orderHistory.partialRefundEvents=[partial()];
  if(field==='duplicate')raw.orderHistory.partialRefundEvents.push(partial());if(field==='excessive_amount')raw.orderHistory.partialRefundEvents=[partial('PROCESSED_SUCCESSFULLY',3000)];
  if(field==='excessive_tax')raw.orderHistory.partialRefundEvents[0].refundDetails.tax=money(1);if(field==='missing_full')raw.state='REFUNDED';if(field==='missing_partial')raw.orderHistory.partialRefundEvents=[];
  if(field==='future_event')raw.orderHistory.partialRefundEvents[0].processTime='2027-01-01T00:00:00Z';if(field==='cumulative_partial')raw.orderHistory.partialRefundEvents=[partial('PROCESSED_SUCCESSFULLY',2000),{...partial('PROCESSED_SUCCESSFULLY',2000),createTime:'2026-11-04T00:00:41Z'}];
  expect((await run(raw)).reasons).toContain('REFUND_DISCREPANCY');
});
test.each([401,403])('authorization %i is terminal, sanitized and never auto-retried',async status=>{
  port.getOrder.mockResolvedValue({status,body:{error:input.purchaseToken}});const result=await adapter.reconcile(input);expect(result).toMatchObject({state:'authorization_required',reasons:['AUTHORIZATION_REQUIRED'],nextAttemptAtMs:null});
  now+=86400000;await remake().reconcile(input);expect(port.getOrder).toHaveBeenCalledTimes(1);expect(JSON.stringify(store.page())).not.toContain(input.purchaseToken);
});
test.each([404,408,429,500,503])('%i retries are bounded across adapter instances and stop at three observations',async status=>{
  port.getOrder.mockResolvedValue({status,body:{error:input.purchaseToken}});
  for(let i=1;i<=3;i++){const result=await remake().reconcile(input);expect(result.attempts).toBe(i);expect(result.state).toBe('unverified');await remake().reconcile(input);expect(port.getOrder).toHaveBeenCalledTimes(i);now+=10000;}
  const terminal=await remake().reconcile(input);expect(terminal.reasons).toContain('RETRY_EXHAUSTED');expect(terminal.nextAttemptAtMs).toBeNull();expect(port.getOrder).toHaveBeenCalledTimes(3);
});
test('transient outage then successful retry records money without carrying provider error text',async()=>{
  port.getOrder.mockRejectedValueOnce(Error('private provider error '+input.purchaseToken));const first=await adapter.reconcile(input);expect(first.reasons).toEqual(['TRANSIENT_UNAVAILABLE']);
  now+=1000;const second=await remake().reconcile(input);expect(second).toMatchObject({state:'observed',attempts:2});expect(JSON.stringify(store.page())).not.toContain('private provider error');
});
test('hanging port has bounded duration, sees abort and cannot overwrite a later result',async()=>{
  const waiting=deferred<any>();port.getOrder.mockReturnValueOnce(waiting.promise);const fast=new PlayOrderReconciliation({enabledForSynthetic:true,port,store,now:()=>now,timeoutMs:5});
  const first=await fast.reconcile(input);expect(first.reasons).toEqual(['TRANSIENT_UNAVAILABLE']);expect(port.getOrder.mock.calls[0][1].aborted).toBe(true);
  now+=1000;await remake().reconcile(input);waiting.resolve({status:401});await Promise.resolve();expect(store.page()[0].state).toBe('observed');
});
test('parallel adapter instances reserve one attempt before provider I/O',async()=>{
  const waiting=deferred<any>();port.getOrder.mockReturnValueOnce(waiting.promise);const first=adapter.reconcile(input);const second=await remake().reconcile(input);
  expect(second.reasons).toEqual(['NOT_OBSERVED']);expect(port.getOrder).toHaveBeenCalledTimes(1);waiting.resolve({status:200,body:order()});expect((await first).state).toBe('observed');
});
test('same order with a different input binding is rejected without replacing prior evidence',async()=>{
  const previous=await adapter.reconcile(input);const result=await remake().reconcile({...input,purchaseToken:'different-synthetic-token'});
  expect(result.reasons).toEqual(['INPUT_CORRELATION_CONFLICT']);expect(store.page()[0]).toEqual(previous);expect(port.getOrder).toHaveBeenCalledTimes(1);
});
test('successful observations also have a total bounded refresh budget',async()=>{
  for(let i=1;i<=3;i++){expect((await remake().reconcile(input)).attempts).toBe(i);now+=ORDERS_REFRESH_MS;}
  await remake().reconcile(input);expect(port.getOrder).toHaveBeenCalledTimes(3);expect(store.page()[0].nextAttemptAtMs).toBeNull();
});
test('permanent non-retry HTTP errors are not mistaken for order absence',async()=>{
  port.getOrder.mockResolvedValue({status:400,body:{error:'private'}});expect((await adapter.reconcile(input)).reasons).toEqual(['REQUEST_REJECTED']);now+=ORDERS_REFRESH_MS;await adapter.reconcile(input);expect(port.getOrder).toHaveBeenCalledTimes(1);
});
test('capacity never evicts a failed record and page bounds/copies protect minimal retention',async()=>{
  store=new SyntheticOrdersAccountingStore(2);adapter=remake();await adapter.reconcile(input);await adapter.reconcile({...input,orderId:'GPA.second'});
  await expect(adapter.reconcile({...input,orderId:'GPA.third'})).rejects.toThrow('ACCOUNTING_CAPACITY_REACHED');expect(port.getOrder).toHaveBeenCalledTimes(2);
  const first=store.page(1);expect(store.page(1,first[0].orderRef)).toHaveLength(1);first[0].reasons.push('DISABLED');expect(store.page()[0].reasons).not.toContain('DISABLED');
  for(const size of [0,101,NaN,Infinity,1.1])expect(()=>store.page(size)).toThrow('INVALID_ACCOUNTING_PAGE');expect(()=>store.page(1,'raw-private-id')).toThrow('INVALID_ACCOUNTING_PAGE');
});
test.each([0,-1,5001,NaN,Infinity,1.1])('timeout %s is rejected',timeoutMs=>{expect(()=>new PlayOrderReconciliation({store,timeoutMs})).toThrow('INVALID_ORDERS_TIMEOUT');});
test.each(['token','order','package','product','quantity','option','catalog'])('invalid %s input never enters the port',async field=>{
  const value:any={...input};if(field==='token')value.purchaseToken='bad token';if(field==='order')value.orderId='bad\norder';if(field==='package')value.packageName='../path';if(field==='product')value.productId='Bad product';
  if(field==='quantity')value.quantity=2;if(field==='option')value.purchaseOptionId='rent';if(field==='catalog')value.catalogPrice=money(-1);
  await expect(adapter.reconcile(value)).rejects.toThrow('INVALID_ACCOUNTING_INPUT');expect(port.getOrder).not.toHaveBeenCalled();
});
test.each([NaN,Infinity,-1,Number.MAX_SAFE_INTEGER])('invalid clock %s never enters the port',async value=>{now=value;await expect(adapter.reconcile(input)).rejects.toThrow('INVALID_ACCOUNTING_TIME');expect(port.getOrder).not.toHaveBeenCalled();});
test('caller mutation during provider I/O cannot switch correlated order or purchase identity',async()=>{
  const raw=order(),originalToken=input.purchaseToken,originalOrder=input.orderId,waiting=deferred<any>();port.getOrder.mockReturnValueOnce(waiting.promise);
  const pending=adapter.reconcile(input);input.purchaseToken='mutated-token';input.orderId='mutated-order';input.catalogPrice!.units='1';
  waiting.resolve({status:200,body:raw});const record=await pending;expect(record.state).toBe('observed');expect(port.getOrder.mock.calls[0][0].orderId).toBe(originalOrder);expect(JSON.stringify(record)).not.toContain(originalToken);
});
test('cumulative processed partial refund tax exceeding original tax is reviewed',async()=>{
  const raw=order();raw.state='PARTIALLY_REFUNDED';raw.tax=raw.lineItems[0].tax=money(10);
  const a=partial(),b={...partial(),createTime:'2026-11-04T00:00:41Z',refundDetails:{total:money(500),tax:money(6)}};a.refundDetails.tax=money(6);
  raw.orderHistory.partialRefundEvents=[a,b];expect((await run(raw)).reasons).toContain('REFUND_DISCREPANCY');
});
test('refund event before order creation requires accounting review',async()=>{
  const raw=order();raw.orderHistory.refundEvent={eventTime:'2020-01-01T00:00:00Z',refundDetails:{total:money(2900),tax:money(0)}};raw.state='REFUNDED';
  expect((await run(raw)).reasons).toContain('REFUND_DISCREPANCY');
});
