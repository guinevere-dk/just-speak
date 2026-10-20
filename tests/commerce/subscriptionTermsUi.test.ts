import React from 'react';
import {SubscriptionSupport,SubscriptionTermsDetails} from '../../src/features/billing/SubscriptionTerms';
import {syntheticSubscriptionSale} from '../helpers/subscriptionLegalFixture';
import {captureSubscriptionSaleReadiness,PLAY_SUBSCRIPTIONS_URL,PLAY_REFUND_URL,PLAY_ORDERS_URL,subscriptionSupportMailto} from '../../src/config/subscriptionTerms';
let error=false;
jest.mock('react',()=>({...jest.requireActual('react'),useState:()=>[error,(v:boolean)=>{error=v;}]}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Linking:{openURL:jest.fn(async()=>{})}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',ui:{}}));
const nodes=(x:any):any[]=>!x||typeof x!=='object'?[]:Array.isArray(x)?x.flatMap(nodes):[x,...nodes(x.props?.children)];
const find=(tree:any,id:string)=>nodes(tree).find(n=>n.props?.testID===id);
beforeEach(()=>{error=false;jest.clearAllMocks();});
test('manage/refund/order support mounts inert and opens fixed public routes without app login or request submission',async()=>{
 const open=require('react-native').Linking.openURL;const tree=SubscriptionSupport();expect(open).not.toHaveBeenCalled();
 for(const [id,url] of [['subscription-public-manage',PLAY_SUBSCRIPTIONS_URL],['subscription-refund-request',PLAY_REFUND_URL],['subscription-order-history',PLAY_ORDERS_URL]]){
  find(tree,id).props.onPress();expect(open).toHaveBeenLastCalledWith(url);
 }
 find(tree,'subscription-support-email').props.onPress();expect(open).toHaveBeenLastCalledWith(subscriptionSupportMailto());
 expect(decodeURIComponent(subscriptionSupportMailto())).toContain('support.dksoft@gmail.com');expect(decodeURIComponent(subscriptionSupportMailto('guardian'))).toContain('신분증');
});
test('link failure gives support contact and does not claim a refund request was received',async()=>{
 require('react-native').Linking.openURL.mockRejectedValueOnce(Error('SYNTHETIC_PRIVATE_ERROR'));find(SubscriptionSupport(),'subscription-refund-request').props.onPress();await Promise.resolve();await Promise.resolve();
 const text=JSON.stringify(SubscriptionSupport());expect(text).toContain('support.dksoft@gmail.com');expect(text).not.toContain('SYNTHETIC_PRIVATE_ERROR');expect(text).not.toContain('접수했어요');
});
test('expandable terms retain benefits, cancellation, refund rights and seller without another purchase step',()=>{
 const tree=SubscriptionTermsDetails({seller:syntheticSubscriptionSale.seller});
 expect(find(tree,'subscription-terms-rights').props.children).toContain('일괄 포기');expect(find(tree,'subscription-terms-cancel').props.children).toContain('자동 환불되지는');expect(find(tree,'subscription-terms-minor').props.children).toContain('법정대리인이 취소');
 expect(find(tree,'subscription-seller')).toBeDefined();expect(find(tree,'subscription-terms-check')).toBeUndefined();expect(find(tree,'subscription-confirm-purchase')).toBeUndefined();
});

test('unknown seller or incomplete fulfillment readiness cannot silently enable sale',()=>{
 expect(captureSubscriptionSaleReadiness(undefined)).toBeNull();expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,contractDeliveryReady:false})).toBeNull();expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,statutoryRetentionReady:false})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,address:''}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,address:'OTHER ADDRESS'}})).toBeNull();
 for(const field of ['mailOrderRegistration','mailOrderAuthority'])expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,[field]:''}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,mailOrderRegistration:'1'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,mailOrderAuthority:'평택세무서장'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({seller:syntheticSubscriptionSale.seller})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,name:'DKSoft'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,businessRegistration:'000-00-00000'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,representative:'OTHER REPRESENTATIVE'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,phone:'000-0000-0000'}})).toBeNull();
 expect(captureSubscriptionSaleReadiness({...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller,phone:'010 5483 0311'}})).not.toBeNull();


 const original={...syntheticSubscriptionSale,seller:{...syntheticSubscriptionSale.seller}},captured=captureSubscriptionSaleReadiness(original);expect(captured).toEqual(original.seller);original.seller.address='CHANGED';expect(captured?.address).not.toBe('CHANGED');
});
