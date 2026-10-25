import {CreditPackMembershipSection} from '../../src/features/profile/CreditPackMembershipSection';
import {EmailLoginDialog} from '../../src/features/profile/EmailLoginDialog';
import {syntheticSubscriptionSale} from '../helpers/subscriptionLegalFixture';
import {SubscriptionTermsDetails} from '../../src/features/billing/SubscriptionTerms';
import {LoginAgeDialog} from '../../src/features/profile/AgeEligibility';
import React from 'react';
import {ProfileScreen} from '../../src/features/profile/ProfileScreen';
import {ProfileMembershipSection} from '../../src/features/profile/ProfileMembershipSection';
import {LoginProviderDialog} from '../../src/features/profile/LoginProviderDialog';
import {ProfileAccountSection} from '../../src/features/profile/ProfileAccountSection';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockConfigured=true;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useEffect:(fn:()=>any,deps?:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||!deps||deps.some((v,j)=>!Object.is(v,old[j]))){mockSlots[i]=deps??[];mockEffects.push(fn);}}}));
jest.mock('../../assets/auth/google-g.png',()=>1);
jest.mock('react-native',()=>({Image:'Image',Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Modal:'Modal',ScrollView:'ScrollView',useWindowDimensions:()=>({width:390,fontScale:1}),Alert:{alert:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',Screen:'Screen',ui:{iconButton:{minWidth:44,minHeight:44}}}));
jest.mock('../../src/config/accountDevelopment',()=>({getAccountDevelopmentFlags:()=>({googleEnabled:mockConfigured})}));
jest.mock('../../src/features/settings/AccountSection',()=>({authErrorCopy:()=> '인증 확인 실패'}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
let tree:any;const draw=(fn:()=>any)=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(fn=>fn());};const id=(value:string)=>nodes(tree).find(n=>n.props?.testID===value);
const state:any={phase:'ready',configured:true,account:null,generation:1};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockConfigured=true;jest.clearAllMocks();});
test('profile gear is a labelled 44px target before login and does not trigger authentication',()=>{
 const settings=jest.fn();draw(()=>ProfileScreen({accountSection:'synthetic-account-section',onSettings:settings}));
 expect(id('profile-open-settings').props.accessibilityLabel).toBe('설정 열기');expect(id('profile-open-settings').props.style).toMatchObject({minWidth:44,minHeight:44});
 id('profile-open-settings').props.onPress();expect(settings).toHaveBeenCalledTimes(1);
 expect(nodes(tree).some(n=>n.type===CreditPackMembershipSection)).toBe(true);
});
test('Google double press submits only once and no email or password input is mounted',async()=>{
 let finish!:()=>void;const controller:any={snapshot:()=>state,guestLoginInfo:jest.fn(async()=>({recordCount:0,connectToFirstAccount:true})),signInGoogle:jest.fn(()=>new Promise<void>(r=>finish=r))};
 draw(()=>ProfileAccountSection({controller,state}));expect(id('profile-login-open').props.label).toBe('로그인');id('profile-login-open').props.onPress();draw(()=>ProfileAccountSection({controller,state}));const dialog=nodes(tree).find(n=>n.type===LoginProviderDialog);expect(dialog.props.visible).toBe(true);const login=dialog.props.providers[0].onPress;login();login();await Promise.resolve();
 expect(controller.signInGoogle).toHaveBeenCalledTimes(1);draw(()=>ProfileAccountSection({controller,state}));expect(nodes(tree).find(n=>n.type===LoginAgeDialog)).toBeUndefined();expect(nodes(tree).some(n=>n.type==='TextInput')).toBe(false);finish();await Promise.resolve();
});
test('unconfigured local development profile cannot invoke native Google auth',()=>{
 mockConfigured=false;const controller:any={snapshot:()=>state,signInGoogle:jest.fn()};draw(()=>ProfileAccountSection({controller,state}));
 id('profile-login-open').props.onPress();draw(()=>ProfileAccountSection({controller,state}));const dialog=nodes(tree).find(n=>n.type===LoginProviderDialog);expect(dialog.props.visible).toBe(true);expect(dialog.props.providers[0].disabled).toBe(true);dialog.props.providers[0].onPress();expect(controller.signInGoogle).not.toHaveBeenCalled();
});
test('logout is explicit, cancellation does nothing and confirmation preserves the controller boundary',async()=>{
 const controller:any={snapshot:()=>state,logout:jest.fn(async()=>{})};draw(()=>ProfileAccountSection({controller,mode:'settings',state:{...state,account:{email:'synthetic@example.invalid',emailVerified:true}}}));
 id('profile-logout').props.onPress();const buttons=require('react-native').Alert.alert.mock.calls[0][2];expect(buttons[0].style).toBe('cancel');expect(controller.logout).not.toHaveBeenCalled();
 buttons[1].onPress();buttons[1].onPress();expect(controller.logout).toHaveBeenCalledTimes(1);await Promise.resolve();expect(id('profile-login-open')).toBeUndefined();
});

test('an old logout confirmation cannot sign out an account that changed while the dialog was open',()=>{
 let generation=1;const controller:any={snapshot:()=>({...state,generation}),logout:jest.fn()};
 draw(()=>ProfileAccountSection({controller,mode:'settings',state:{...state,account:{email:'synthetic@example.invalid',emailVerified:true}}}));
 id('profile-logout').props.onPress();const confirm=require('react-native').Alert.alert.mock.calls[0][2][1].onPress;
 generation=2;confirm();expect(controller.logout).not.toHaveBeenCalled();
});

test('signed-in profile shows email without an unused nickname, with logout only in settings',()=>{
 draw(()=>ProfileAccountSection({state:{...state,account:{email:'synthetic@example.invalid',displayName:'테스트 닉네임',emailVerified:true}}}));
 expect(id('profile-nickname')).toBeUndefined();expect(id('profile-account-display').props.children).toBe('synthetic@example.invalid');
 expect(id('profile-login-open')).toBeUndefined();expect(id('profile-logout')).toBeUndefined();
});
test('missing nickname leaves no incomplete profile prompt',()=>{
 draw(()=>ProfileAccountSection({state:{...state,account:{email:'synthetic@example.invalid',emailVerified:true}}}));
 expect(id('profile-nickname')).toBeUndefined();expect(id('profile-account-display').props.children).toBe('synthetic@example.invalid');
});
test('subscribe opens a closable plan preview, never a checkout or an invented balance',()=>{
 draw(()=>ProfileMembershipSection({active:true,authenticated:true}));expect(id('profile-ai-balance').props.accessibilityLabel).toBe('피드백 횟수 확인 전');expect(id('profile-subscription-status').props.children).toBe('확인 전');
 expect(id('profile-plan-unavailable')).toBeUndefined();id('profile-subscribe').props.onPress();draw(()=>ProfileMembershipSection({active:true,authenticated:true}));
 expect(id('profile-plan-unavailable').type).toBe('Text');expect(id('profile-plan-unavailable').props.onPress).toBeUndefined();expect(nodes(tree).some(n=>n.props?.testID==='subscription-purchase')).toBe(false);
 id('profile-plan-close').props.onPress();draw(()=>ProfileMembershipSection({active:true,authenticated:true}));expect(id('profile-plan-unavailable')).toBeUndefined();
});

test('closing the provider popup cancels cached provider taps without starting authentication',()=>{
 const controller:any={snapshot:()=>state,signInGoogle:jest.fn()};const render=()=>ProfileAccountSection({controller,state});
 draw(render);id('profile-login-open').props.onPress();draw(render);const dialog=nodes(tree).find(n=>n.type===LoginProviderDialog);
 const select=dialog.props.providers[0].onPress;dialog.props.onClose();select();draw(render);
 expect(controller.signInGoogle).not.toHaveBeenCalled();expect(nodes(tree).find(n=>n.type===LoginProviderDialog).props.visible).toBe(false);
});


test('verified allowance drives both compact cards, while pending purchases cannot launch a second checkout',()=>{
 const experience:any={controller:{purchase:jest.fn(),restore:jest.fn()},state:{phase:'ready',busy:false,service:{ageDeclaration:{band:'19_plus',guardianPermission:false}},allowance:{plan:'free',remaining:2,total:3},billingReady:true,billing:{status:{subscriptions:[{state:'pending',eligible:false}]},offers:[]}}};
 draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('profile-subscription-status').props.children).toBe('Free');expect(id('profile-ai-balance').props.accessibilityLabel).toBe('피드백 2 / 3회 남음');
 id('profile-subscribe').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('profile-plan-pending')).toBeDefined();expect(id('subscription-purchase')).toBeUndefined();
 id('subscription-guide-open').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));id('subscription-restore-toggle').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));id('subscription-restore').props.onPress();expect(experience.controller.restore).toHaveBeenCalledTimes(1);
});

test('only the approved exact monthly33 offer is exposed, and subscription preview never starts checkout on open',()=>{
 const approved=require('../../src/commerce/billing/approvedProduct').APPROVED_MONTHLY_SUBSCRIPTION;
 const offer={...approved,formattedPrice:'₩12,900',offerToken:'synthetic-offer'};
 const experience:any={controller:{purchase:jest.fn(async()=>{}),reviewPurchase:jest.fn(()=>({kind:'subscription_purchase_review'})),cancelPurchaseReview:jest.fn()},state:{phase:'ready',busy:false,service:{ageDeclaration:{band:'19_plus',guardianPermission:false}},allowance:{plan:'free',remaining:3,total:3},billingReady:true,purchaseReady:true,seller:syntheticSubscriptionSale.seller,billing:{status:{subscriptions:[]},offers:[offer]}}};
 draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));id('profile-subscribe').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(experience.controller.purchase).not.toHaveBeenCalled();
 expect(id('subscription-purchase').props.label).toBe('구독하기');
 expect(id('subscription-purchase').props.disabled).toBe(true);id('subscription-purchase').props.onPress();expect(experience.controller.purchase).not.toHaveBeenCalled();
 expect(id('subscription-offer-card').props.accessibilityState.checked).toBe(false);
 id('subscription-offer-card').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));
 expect(id('subscription-offer-card').props.accessibilityState.checked).toBe(true);expect(experience.controller.purchase).not.toHaveBeenCalled();
 expect(nodes(tree).some(n=>n.type===SubscriptionTermsDetails)).toBe(false);
 expect(id('subscription-details-toggle')).toBeUndefined();expect(id('subscription-restore')).toBeUndefined();expect(id('profile-support-toggle')).toBeUndefined();
 const stalePurchase=id('subscription-purchase').props.onPress;id('subscription-guide-open').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));stalePurchase();expect(experience.controller.purchase).not.toHaveBeenCalled();
 id('subscription-details-toggle').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(nodes(tree).some(n=>n.type===SubscriptionTermsDetails)).toBe(true);
 id('subscription-guide-back').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));id('subscription-offer-card').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));
 const purchase=id('subscription-purchase').props.onPress;purchase();purchase();expect(experience.controller.purchase).toHaveBeenCalledTimes(1);
 expect(experience.controller.purchase).toHaveBeenCalledWith(offer,expect.objectContaining({kind:'subscription_purchase_review'}));
 experience.state.billing.offers=[{...offer,priceAmountMicros:'9900000000'}];draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('subscription-purchase')).toBeUndefined();
});

test('unknown account state never displays free or paid benefits and busy checkout does not expose purchase controls',()=>{
 const experience:any={controller:{},state:{phase:'connecting',busy:true,allowance:null,billingReady:false,billing:null}};
 draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('profile-subscription-status').props.children).toBe('확인 전');expect(id('profile-ai-balance').props.accessibilityLabel).toBe('피드백 횟수 확인 전');
 id('profile-subscribe').props.onPress();draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('subscription-purchase')).toBeUndefined();expect(id('subscription-restore')).toBeUndefined();
});


test.each(['verification','error'])('recovery page exposes a confirmed logout exit for %s without completing authentication',async phase=>{
 const guarded={...state,phase,account:{email:'synthetic@example.invalid',emailVerified:phase!=='verification'}};
 const controller:any={snapshot:()=>guarded,logout:jest.fn(async()=>{}),restore:jest.fn(async()=>{})};
 draw(()=>ProfileAccountSection({controller,state:guarded,mode:'recovery'}));
 expect(id('profile-logout')).toBeDefined();if(phase==='error')expect(id('profile-auth-retry')).toBeDefined();
 id('profile-logout').props.onPress();expect(controller.logout).not.toHaveBeenCalled();
 require('react-native').Alert.alert.mock.calls[0][2][1].onPress();await Promise.resolve();expect(controller.logout).toHaveBeenCalledTimes(1);
});

test.each([{recordCount:0,connectToFirstAccount:true},{recordCount:7,connectToFirstAccount:true},{recordCount:7,connectToFirstAccount:false}])('login does not inspect legacy records or interrupt authentication: %j',async legacy=>{
 let finish!:()=>void;const metadata=jest.fn(async()=>legacy),controller:any={snapshot:()=>state,guestLoginInfo:metadata,guestRecordCount:metadata,signInGoogle:jest.fn(()=>new Promise<void>(r=>finish=r))};
 const render=()=>ProfileAccountSection({controller,state});draw(render);id('profile-login-open').props.onPress();draw(render);
 nodes(tree).find(n=>n.type===LoginProviderDialog).props.providers[0].onPress();draw(render);
 expect(nodes(tree).find(n=>n.type===LoginAgeDialog)).toBeUndefined();
 for(let i=0;i<5;i++)await Promise.resolve();expect(controller.signInGoogle).toHaveBeenCalledTimes(1);expect(metadata).not.toHaveBeenCalled();expect(require('react-native').Alert.alert).not.toHaveBeenCalled();finish();
});
test('settings retain logout without querying or displaying Guest records',()=>{
 const metadata=jest.fn(async()=>7),controller:any={snapshot:()=>state,guestRecordCount:metadata};
 draw(()=>ProfileAccountSection({controller,state:{...state,account:{email:'synthetic@example.invalid',emailVerified:true}},mode:'settings'}));
 expect(metadata).not.toHaveBeenCalled();expect(id('profile-guest-location')).toBeUndefined();expect(id('profile-logout')).toBeDefined();
});
test('a stale provider selection cannot authenticate another account generation',()=>{
 let generation=1;const controller:any={snapshot:()=>({...state,generation}),signInGoogle:jest.fn()};
 const render=()=>ProfileAccountSection({controller,state});draw(render);id('profile-login-open').props.onPress();draw(render);
 const press=nodes(tree).find(n=>n.type===LoginProviderDialog).props.providers[0].onPress;
 generation++;press();expect(controller.signInGoogle).not.toHaveBeenCalled();expect(require('react-native').Alert.alert).not.toHaveBeenCalled();
});


import {currentSubscription} from '../../src/commerce/billing/billingPresentation';
const sub=(state:string,expiresAtMs:number,eligible=false,verifiedAtMs=expiresAtMs)=>({purchaseRef:state,productId:'verory_monthly_33',basePlanId:'monthly-33',state,expiresAtMs,eligible,verifiedAtMs,acknowledgementPending:false} as any);
test.each(['pending','hold','paused'])('current %s outranks old expiry independently of array ordering and displays the matching state',state=>{
 const old=sub('expired',Date.UTC(2026,9,1)),current=sub(state,Date.UTC(2026,10,1));expect(currentSubscription([old,current])).toBe(current);expect(currentSubscription([current,old])).toBe(current);
 const experience:any={controller:{},state:{phase:'ready',busy:false,billingReady:true,billing:{offers:[],status:{available:true,subscriptions:[old,current]}}}};
 mockSlots=[true];draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));expect(id('profile-plan-pending').props.children).not.toContain('만료');
 const text=JSON.stringify(tree);expect(text).not.toContain(new Date(old.expiresAtMs).toLocaleDateString('ko-KR'));expect(id('subscription-purchase')).toBeUndefined();
});
test('eligible receipt wins over pending; recent expired selection is stable and input array is preserved',()=>{
 const expired=sub('expired',1),recent=sub('expired',50,false,100),active=sub('active',70,true),pending=sub('pending',80);recent.purchaseRef='recent';
 const values=[expired,pending,active,recent];expect(currentSubscription(values)).toBe(active);expect(values).toEqual([expired,pending,active,recent]);expect(currentSubscription([expired,recent])).toBe(recent);expect(currentSubscription([])).toBeUndefined();
});
test.each([['purchase','결제 확인'],['restore','구매 복원'],['refresh','상태 확인']])('busy %s shows its operation rather than an unavailable product', (operation,copy)=>{
 const experience:any={controller:{},state:{phase:'connecting',busy:true,operation,billingReady:false}};mockSlots=[true];draw(()=>ProfileMembershipSection({active:true,experience,authenticated:true}));
 expect(id('profile-billing-progress').props.children).toContain(copy);expect(id('profile-plan-unavailable')).toBeUndefined();expect(id('subscription-purchase')).toBeUndefined();expect(id('subscription-restore')).toBeUndefined();
});


test('logged-out subscribe opens the existing login choice instead of a disabled plan preview or checkout',()=>{
 const requestLogin=jest.fn(),render=()=>ProfileMembershipSection({active:true,authenticated:false,onRequestLogin:requestLogin});
 draw(render);expect(id('profile-subscribe').props.disabled).toBe(false);id('profile-subscribe').props.onPress();draw(render);
 expect(requestLogin).toHaveBeenCalledTimes(1);expect(id('profile-plan-unavailable')).toBeUndefined();expect(id('subscription-purchase')).toBeUndefined();
 expect(id('profile-ai-balance').props.accessibilityLabel).toBe('피드백 횟수 확인 전');
});
test('authenticated account with no service configuration keeps the plan preview and never asks for login again',()=>{
 const requestLogin=jest.fn(),render=()=>ProfileMembershipSection({active:true,authenticated:true,onRequestLogin:requestLogin});
 draw(render);id('profile-subscribe').props.onPress();draw(render);expect(id('profile-plan-unavailable')).toBeDefined();expect(requestLogin).not.toHaveBeenCalled();
});
test('an explicit subscription request opens once, closes without reopening, and never starts checkout',()=>{
 const purchase=jest.fn(),experience:any={controller:{purchase},state:{phase:'ready',allowance:{plan:'free',total:3,remaining:0},billingReady:false}};
 let request=0;const render=()=>ProfileMembershipSection({active:true,authenticated:true,experience,subscriptionRequest:request});draw(render);
 request=1;draw(render);draw(render);expect(id('profile-plan-close')).toBeDefined();expect(purchase).not.toHaveBeenCalled();
 id('profile-plan-close').props.onPress();draw(render);expect(id('profile-plan-close')).toBeUndefined();
 request=2;draw(render);draw(render);expect(id('profile-plan-close')).toBeDefined();expect(purchase).not.toHaveBeenCalled();
});
test('external login request shows provider choices only and a consumed request never reopens after cancellation or account change',()=>{
 const controller:any={snapshot:()=>state,signInGoogle:jest.fn(),guestLoginInfo:jest.fn()};let request=0;
 const render=()=>ProfileAccountSection({controller,state,loginRequest:request});draw(render);request=1;draw(render);draw(render);
 let dialog=nodes(tree).find(n=>n.type===LoginProviderDialog);expect(dialog.props.visible).toBe(true);expect(controller.signInGoogle).not.toHaveBeenCalled();expect(controller.guestLoginInfo).not.toHaveBeenCalled();
 dialog.props.onClose();draw(render);expect(nodes(tree).find(n=>n.type===LoginProviderDialog).props.visible).toBe(false);
 request=2;draw(render);draw(render);dialog=nodes(tree).find(n=>n.type===LoginProviderDialog);expect(dialog.props.visible).toBe(true);
});
test('profile forwards explicit authentication and login/plan requests without deriving login state from server connection',()=>{
 const requestLogin=jest.fn();draw(()=>ProfileScreen({accountSection:null,onSettings:jest.fn(),authenticated:true,onRequestLogin:requestLogin,subscriptionRequest:4}));
 expect(nodes(tree).find(n=>n.type===CreditPackMembershipSection).props).toMatchObject({authenticated:true,onRequestLogin:requestLogin,subscriptionRequest:4});
});


test('closing, reopening or changing a selected offer invalidates cached purchase taps',()=>{
 const approved=require('../../src/commerce/billing/approvedProduct').APPROVED_MONTHLY_SUBSCRIPTION,offer={...approved,formattedPrice:'₩12,900',offerToken:'synthetic-offer'};
 const experience:any={controller:{purchase:jest.fn(async()=>{}),reviewPurchase:jest.fn(()=>({kind:'subscription_purchase_review'})),cancelPurchaseReview:jest.fn()},state:{phase:'ready',busy:false,service:{ageDeclaration:{band:'19_plus'}},purchaseReady:true,seller:syntheticSubscriptionSale.seller,billingReady:true,billing:{status:{subscriptions:[]},offers:[offer]}}};
 const render=()=>ProfileMembershipSection({active:true,experience,authenticated:true});draw(render);id('profile-subscribe').props.onPress();draw(render);id('subscription-offer-card').props.onPress();draw(render);
 const cached=id('subscription-purchase').props.onPress;
 id('profile-plan-close').props.onPress();cached();expect(experience.controller.purchase).not.toHaveBeenCalled();
 id('profile-subscribe').props.onPress();draw(render);expect(id('subscription-purchase').props.disabled).toBe(true);
 id('subscription-offer-card').props.onPress();draw(render);cached();expect(experience.controller.purchase).not.toHaveBeenCalled();
 const previous=id('subscription-purchase').props.onPress;
 experience.state.billing.offers=[{...offer,offerToken:'changed-offer'}];draw(render);previous();expect(experience.controller.purchase).not.toHaveBeenCalled();
 draw(render);expect(id('subscription-purchase').props.disabled).toBe(true);
 id('subscription-offer-card').props.onPress();draw(render);id('subscription-purchase').props.onPress();expect(experience.controller.purchase).toHaveBeenCalledTimes(1);
});

test('missing sale readiness hides new checkout while retaining restore and public support',()=>{
 const approved=require('../../src/commerce/billing/approvedProduct').APPROVED_MONTHLY_SUBSCRIPTION,experience:any={controller:{restore:jest.fn(async()=>{})},state:{phase:'ready',busy:false,service:{ageDeclaration:{band:'19_plus'}},purchaseReady:false,billingReady:true,billing:{status:{subscriptions:[]},offers:[{...approved,formattedPrice:'₩12,900',offerToken:'synthetic-offer'}]}}};
 const render=()=>ProfileMembershipSection({active:true,experience,authenticated:true});draw(render);id('profile-subscribe').props.onPress();draw(render);expect(id('subscription-sale-not-ready')).toBeDefined();expect(id('subscription-purchase')).toBeUndefined();id('subscription-guide-open').props.onPress();draw(render);id('subscription-restore-toggle').props.onPress();draw(render);id('subscription-restore').props.onPress();expect(experience.controller.restore).toHaveBeenCalledTimes(1);
});


test.each([['free','active','무료 횟수 갱신'],['paid','canceled','유료 이용 종료']])('counter timing for %s/%s never implies another automatic charge', (plan,providerState,label)=>{
 const end=Date.UTC(2026,10,17),experience:any={controller:{},state:{phase:'ready',busy:false,allowance:{plan,total:plan==='free'?3:33,remaining:1,renewsAtMs:end},billing:{offers:[],status:{subscriptions:plan==='paid'?[sub(providerState,end,true)]:[]}}}};
 const render=()=>ProfileMembershipSection({active:true,experience,authenticated:true});draw(render);id('profile-subscribe').props.onPress();draw(render);
 if(plan==='free'){expect(id('profile-renewal')).toBeUndefined();return;}
 expect(id('profile-renewal').props.children.join('')).toContain(label);expect(id('profile-renewal').props.children.join('')).not.toContain('다음 갱신');
});

test('only opening an authenticated profile reads status; hidden mounts, logged-out users and errors never auto-retry',async()=>{
 const experience:any={controller:{connect:jest.fn(async()=>{})},state:{phase:'idle',busy:false,billingReady:false}};
 const drawProfile=(active:boolean,authenticated:boolean)=>draw(()=>ProfileMembershipSection({experience,active,authenticated}));
 drawProfile(false,true);expect(experience.controller.connect).not.toHaveBeenCalled();
 drawProfile(true,false);expect(experience.controller.connect).not.toHaveBeenCalled();
 drawProfile(true,true);await Promise.resolve();expect(experience.controller.connect).toHaveBeenCalledTimes(1);
 drawProfile(true,true);expect(experience.controller.connect).toHaveBeenCalledTimes(1);
 experience.state.phase='error';drawProfile(true,true);drawProfile(false,true);drawProfile(true,true);
 expect(experience.controller.connect).toHaveBeenCalledTimes(1);
});


test('welcome offers direct login without an age checkbox or pre-login age popup',()=>{
 const controller:any={snapshot:()=>state,signInGoogle:jest.fn(),signInEmail:jest.fn()};const render=()=>ProfileAccountSection({controller,state,mode:'welcome'});draw(render);
 expect(id('welcome-simple-login-label').props.children).toBe('간편 로그인');expect(id('welcome-minimum-age')).toBeUndefined();expect(id('welcome-email-login').props.disabled).toBe(false);expect(id('welcome-google-login').props.disabled).toBe(false);
 expect(nodes(tree).find(n=>n.type===LoginAgeDialog)).toBeUndefined();expect(controller.signInGoogle).not.toHaveBeenCalled();
});
test('welcome mail opens login directly; age belongs to its signup stage',()=>{
 const controller:any={snapshot:()=>state,signInGoogle:jest.fn(),signInEmail:jest.fn()};const render=()=>ProfileAccountSection({controller,state,mode:'welcome'});draw(render);id('welcome-email-login').props.onPress();draw(render);
 expect(nodes(tree).find(n=>n.type===EmailLoginDialog).props.visible).toBe(true);expect(nodes(tree).find(n=>n.type===LoginAgeDialog)).toBeUndefined();expect(controller.signInGoogle).not.toHaveBeenCalled();expect(controller.signInEmail).not.toHaveBeenCalled();
});
test('welcome Google starts the SDK chooser directly once without collecting an age on every login',async()=>{
 let finish!:()=>void;const controller:any={snapshot:()=>state,signInGoogle:jest.fn(()=>new Promise<void>(r=>finish=r))};const render=()=>ProfileAccountSection({controller,state,mode:'welcome'});draw(render);const press=id('welcome-google-login').props.onPress;press();press();draw(render);
 expect(controller.signInGoogle).toHaveBeenCalledTimes(1);expect(controller.signInGoogle).toHaveBeenCalledWith();expect(nodes(tree).find(n=>n.type===LoginAgeDialog)).toBeUndefined();finish();await Promise.resolve();
});
test('old welcome taps cannot start another account generation',()=>{
 let generation=1;const controller:any={snapshot:()=>({...state,generation}),signInGoogle:jest.fn(),signInEmail:jest.fn()};const render=()=>ProfileAccountSection({controller,state,mode:'welcome'});draw(render);const google=id('welcome-google-login').props.onPress,mail=id('welcome-email-login').props.onPress;generation++;google();mail();draw(render);
 expect(controller.signInGoogle).not.toHaveBeenCalled();expect(controller.signInEmail).not.toHaveBeenCalled();expect(nodes(tree).some(n=>n.type===EmailLoginDialog)).toBe(false);
});
test('profile retries from a compact labelled icon without inventing a failed balance',async()=>{
 const experience:any={controller:{connect:jest.fn(async()=>{}),refresh:jest.fn(async()=>{})},state:{phase:'error',busy:false,error:true,message:'계정 서비스를 확인하지 못했어요.',allowance:null}};
 const render=()=>ProfileMembershipSection({active:true,experience,authenticated:true});draw(render);
 expect(id('profile-feedback-refresh').type).toBe('TouchableOpacity');
 expect(id('profile-feedback-refresh').props.accessibilityLabel).toBe('피드백 횟수 다시 확인');
 expect(id('profile-ai-balance').props.accessibilityLabel).toBe('피드백 횟수 확인 전');
 id('profile-feedback-refresh').props.onPress();expect(experience.controller.connect).toHaveBeenCalledTimes(1);
 expect(experience.controller.refresh).not.toHaveBeenCalled();
 experience.state={phase:'ready',busy:false,allowance:{plan:'free',remaining:0,total:3}};draw(render);
 id('profile-feedback-refresh').props.onPress();expect(experience.controller.refresh).toHaveBeenCalledTimes(1);
 experience.state={phase:'connecting',busy:true,allowance:null};draw(render);
 expect(id('profile-feedback-refresh').props.disabled).toBe(true);id('profile-feedback-refresh').props.onPress();
 expect(experience.controller.connect).toHaveBeenCalledTimes(1);
});

test('account operation progress keeps the receipt component mounted so its late read can display',()=>{
 const {SubscriptionReceiptList}=require('../../src/features/billing/SubscriptionReceiptList');
 const experience:any={controller:{cancelPurchaseReview:jest.fn()},state:{phase:'ready',busy:false,billingReady:true,billing:{status:{available:true,subscriptions:[]},offers:[]}}};
 const render=()=>ProfileMembershipSection({active:true,experience,authenticated:true});mockSlots=[true];draw(render);expect(nodes(tree).some(n=>n.type===SubscriptionReceiptList)).toBe(false);id('subscription-guide-open').props.onPress();draw(render);expect(nodes(tree).some(n=>n.type===SubscriptionReceiptList)).toBe(true);
 experience.state={...experience.state,busy:true,operation:'operations',billingReady:false};draw(render);expect(nodes(tree).some(n=>n.type===SubscriptionReceiptList)).toBe(true);
});


test('hidden profile defers external subscription requests and cannot leave an invisible modal intercepting touches',()=>{
 let active=false,request=1;const experience:any={controller:{cancelPurchaseReview:jest.fn()},state:{phase:'ready',billingReady:false}};
 const render=()=>ProfileMembershipSection({active,authenticated:true,experience,subscriptionRequest:request});draw(render);draw(render);
 expect(id('profile-plan-preview').props.visible).toBe(false);active=true;draw(render);draw(render);expect(id('profile-plan-preview').props.visible).toBe(true);
 active=false;draw(render);draw(render);expect(id('profile-plan-preview').props.visible).toBe(false);
 active=true;draw(render);draw(render);expect(id('profile-plan-preview').props.visible).toBe(false);
 request=2;draw(render);draw(render);expect(id('profile-plan-preview').props.visible).toBe(true);
 id('profile-plan-close').props.onPress();draw(render);expect(id('profile-plan-preview').props.visible).toBe(false);
});


test('store catalog loads once when the authenticated active subscription sheet opens, not on profile entry',async()=>{
 const experience:any={controller:{loadBilling:jest.fn(async()=>{}),cancelPurchaseReview:jest.fn()},state:{phase:'ready',busy:false,billing:null,billingError:false,allowance:{plan:'paid',remaining:32,total:33}}};
 let active=true;const render=()=>ProfileMembershipSection({experience,active,authenticated:true});draw(render);await Promise.resolve();
 expect(experience.controller.loadBilling).not.toHaveBeenCalled();expect(id('profile-subscribe').props.label).toBe('구독 관리');
 id('profile-subscribe').props.onPress();draw(render);await Promise.resolve();draw(render);await Promise.resolve();expect(experience.controller.loadBilling).toHaveBeenCalledTimes(1);
 experience.state={...experience.state,billingError:true};draw(render);active=false;draw(render);active=true;draw(render);await Promise.resolve();
 expect(experience.controller.loadBilling).toHaveBeenCalledTimes(1);
});
