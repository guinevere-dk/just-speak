import React from 'react';
import {SubscriptionSection,subscriptionErrorCopy} from '../../src/features/billing/SubscriptionSection';
import type {SubscriptionClient,SubscriptionClientState} from '../../src/commerce/billing/subscriptionClient';
import type {SubscriptionView} from '../../src/commerce/billing/contracts';
let mockValues:any[]=[],mockCursor=0;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(value:unknown)=>[mockValues[mockCursor++]??value,jest.fn()],useRef:(value:unknown)=>({current:value}),useEffect:jest.fn()}));
jest.mock('react-native',()=>({View:'View',Text:'Text',AppState:{addEventListener:jest.fn()},Linking:{openURL:jest.fn()}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',ui:{heading:{},body:{},muted:{}}}));
jest.mock('../../src/services/betaParticipationService',()=>({notifyBetaChange:jest.fn()}));
const nodes=(node:any):any[]=>Array.isArray(node)?node.flatMap(nodes):node&&typeof node==='object'?[node,...nodes(node.props.children)]:[];
const offer={productId:'synthetic-subscription',basePlanId:'synthetic-monthly',formattedPrice:'합성 가격',offerToken:'fixture',currencyCode:'KRW',billingPeriod:'P1M',priceAmountMicros:'12900000000'};
const render=(subscriptionState:string,eligible:boolean)=>{
  mockCursor=0;mockValues=[{status:{available:true,products:[offer],obfuscatedAccountId:'a'.repeat(64),subscriptions:[{productId:offer.productId,basePlanId:offer.basePlanId,purchaseRef:'play_'+'a'.repeat(64),verifiedAtMs:1,state:subscriptionState as SubscriptionView['state'],eligible,expiresAtMs:0,acknowledgementPending:false}]},offers:[offer],pending:subscriptionState==='pending'} satisfies SubscriptionClientState,false,null];
  return nodes(SubscriptionSection({client:{} as SubscriptionClient,accountSessionKey:'synthetic-session'}));
};
test.each([['pending',false],['hold',false],['paused',false],['active',true],['canceled',true],['grace',true]])('%s cannot offer another checkout and always exposes restore/status', (state,eligible)=>{
  const tree=render(state as string,eligible as boolean);expect(tree.some(n=>n.props.testID==='subscription-purchase')).toBe(false);expect(tree.some(n=>n.props.testID==='subscription-restore')).toBe(true);
  expect(tree.find(n=>n.props.testID==='subscription-manage').props.accessibilityRole).toBe('link');
});
test.each(['expired','revoked','unknown'])('%s describes the server-denied state without claiming active entitlement',state=>{
  const tree=render(state,false),copy=tree.filter(n=>n.type==='Text').map(n=>n.props.children).flat().join(' ');
  expect(copy).not.toContain('구독을 이용 중');expect(tree.some(n=>n.props.testID==='subscription-restore')).toBe(true);
});
test('an unconfirmed active response asks for recheck rather than advertising eligibility',()=>{
  const copy=render('active',false).filter(n=>n.type==='Text').map(n=>n.props.children).flat().join(' ');expect(copy).toContain('구독 상태를 다시 확인');expect(copy).not.toContain('구독을 이용 중');
});
test('cancel/account change/pending flow errors use bounded actionable copy',()=>{
  expect(subscriptionErrorCopy({code:'PURCHASE_CANCELED'})).toBe('결제를 취소했어요.');expect(subscriptionErrorCopy(Error('ACCOUNT_CHANGED'))).toContain('현재 계정');expect(subscriptionErrorCopy(Error('PURCHASE_IN_PROGRESS'))).toContain('잠시 기다려');
});
