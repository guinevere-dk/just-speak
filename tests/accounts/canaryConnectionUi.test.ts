import React from 'react';
let mockEffects:(()=>any)[]=[],mockCallback:(()=>void)|undefined;
jest.mock('react',()=>({...jest.requireActual('react'),useEffect:(f:()=>any)=>mockEffects.push(f),useRef:(v:any)=>({current:v}),useState:(v:any)=>[v,jest.fn()]}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'ActivityIndicator',AppState:{addEventListener:()=>({remove:jest.fn()})}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',ui:{}}));
jest.mock('../../src/services/betaParticipationService',()=>({onBetaChange:()=>jest.fn()}));
jest.mock('../../src/accounts/accountServerConnection',()=>({AccountServerConnection:jest.fn().mockImplementation(()=>({client:{sessionKey:()=> 'fixture-account'},
  subscribe:(f:()=>void)=>{mockCallback=f;return jest.fn();},connect:async()=>{mockCallback?.();},snapshot:()=>({phase:'ready',service:{accepted:true},allowance:null}),dispose:jest.fn()}))}));
jest.mock('../../src/commerce/billing/subscriptionClient',()=>({SubscriptionClient:jest.fn(),androidBillingStore:jest.fn()}));
import {AccountCommerceSection,accountConnectionCopy} from '../../src/features/settings/AccountCommerceSection';
import {SubscriptionClient,androidBillingStore} from '../../src/commerce/billing/subscriptionClient';
import {SubscriptionSection} from '../../src/features/billing/SubscriptionSection';
import {AccountServerConnection} from '../../src/accounts/accountServerConnection';
const nodes=(x:any):any[]=>!x||typeof x!=='object'?[]:Array.isArray(x)?x.flatMap(nodes):[x,...nodes(x.props?.children)];
test('connection canary refuses purchase UI/store initialization even when a caller passes billingEnabled',async()=>{
  mockEffects=[];mockCallback=undefined;jest.clearAllMocks();
  const tree=AccountCommerceSection({controller:{} as any,state:{account:{},session:{},generation:1} as any,
    serverEndpoint:{mode:'connection-canary',baseUrl:'https://example.invalid',getInstallToken:async()=>null,newRequestId:()=>''},billingEnabled:true});
  const cleans=mockEffects.map(f=>f());for(let i=0;i<6;i++)await Promise.resolve();
  expect(androidBillingStore).not.toHaveBeenCalled();expect(SubscriptionClient).not.toHaveBeenCalled();
  expect((AccountServerConnection as unknown as jest.Mock).mock.calls[0][2].connectionOnly).toBe(true);
  expect(nodes(tree).some(x=>x.type===SubscriptionSection)).toBe(false);
  expect(nodes(tree).some(x=>x.props?.testID==='account-canary-boundary')).toBe(true);
  cleans.forEach(f=>typeof f==='function'&&f());
});
test('canary consent describes connection verification without offering AI dispatch or real purchase',()=>{
  expect(accountConnectionCopy(true).accept).toBe('확인하고 계정 연결 검증하기');
  expect(accountConnectionCopy(true).notice).toContain('새 AI 피드백·결제·구매 복원은 실행하지 않아요');
  expect(accountConnectionCopy(false).accept).toBe('확인하고 계정 AI 이용하기');
});
