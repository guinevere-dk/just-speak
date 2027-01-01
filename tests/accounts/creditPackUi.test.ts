import React from 'react';
import {CreditPackMembershipSection} from '../../src/features/profile/CreditPackMembershipSection';
import {CREDIT_PACKS, ALL_STORE_PRODUCTS} from '../../src/commerce/billing/creditPacks';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useEffect:(fn:()=>any,deps?:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||!deps||deps.some((v,j)=>!Object.is(v,old[j]))){mockSlots[i]=deps??[];mockEffects.push(fn);}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',Modal:'Modal',ScrollView:'ScrollView',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'ActivityIndicator',useWindowDimensions:()=>({height:780}),Linking:{openURL:jest.fn(async()=>{})}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',ui:{}}));
jest.mock('../../src/features/profile/AccountServiceGate',()=>({AccountServiceGate:'AccountServiceGate'}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
const text=(v:any):string=>typeof v==='string'||typeof v==='number'?String(v):Array.isArray(v)?v.map(text).join(''):v?.props?text(v.props.children):'';
let tree:any,experience:any,props:any;
const draw=()=>{mockCursor=0;tree=CreditPackMembershipSection(props);mockEffects.splice(0).forEach(fn=>fn());};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const button=(label:string)=>nodes(tree).find(n=>n.props?.label===label);
const open=()=>{draw();find('profile-credit-packs').props.onPress();draw();};
const openMore=()=>{find('store-more-toggle').props.onPress();draw();};
beforeEach(()=>{
 mockSlots=[];mockCursor=0;mockEffects=[];
 experience={controller:{cancelPurchaseReview:jest.fn(),reviewCreditPurchase:jest.fn(()=>({kind:'credit_pack_purchase_review'})),purchaseCreditPack:jest.fn(async()=>{}),connect:jest.fn(async()=>{}),loadBilling:jest.fn(async()=>{}),restore:jest.fn(async()=>{}),refresh:jest.fn(async()=>{}),snapshot:()=>experience.state},state:{billingModel:'credit-packs',phase:'ready',busy:false,purchaseReady:true,service:{ageDeclaration:{band:'19_plus'}},allowance:{model:'credit-packs',remaining:7,freeRemaining:2,purchasedRemaining:5,renewsAtMs:Date.UTC(2026,10,25),reserved:0},creditBilling:{status:{available:true},pending:false,offers:CREDIT_PACKS.map(p=>({...p,purchaseOptionId:'buy',offerToken:'synthetic-'+p.credits,formattedPrice:p.priceKrw.toLocaleString('ko-KR')+'원'}))}}};props={experience,active:true,authenticated:true};
});
test('compact cards have prices and unit prices, collapsed terms, product brand and bottom close',()=>{
 open();expect(text(tree)).toContain('무료 2회');expect(text(tree)).toContain('구매 5회');expect(find('profile-credit-packs').props.label).toBe('AI 코칭 구매하기');
 expect(find('store-more-options')).toBeUndefined();
 openMore();expect(find('store-more-options')).toBeDefined();
 for(const p of CREDIT_PACKS){expect(text(find('buy-pack-'+p.credits))).toContain(p.credits+'회');expect(text(tree)).toContain(p.priceKrw.toLocaleString('ko-KR')+'원');expect(text(tree)).toContain(p.unitPrice);}
 expect(text(tree)).toContain('매일 오픽');expect(text(tree)).not.toContain('VERORY');expect(text(tree)).not.toContain('무료 · 0원');expect(find('credit-pack-terms')).toBeUndefined();expect(find('purchase-credit-pack')).toBeUndefined();expect(text(tree)).not.toContain('계정 서비스를 확인하고 있어요.');
 const modal=nodes(tree).find(n=>n.type==='Modal');expect(nodes(modal).filter(n=>n.type==='ActionButton').at(-1).props.label).toBe('닫기');
});
test('one card tap launches one reviewed checkout without selection and another purchase button',()=>{
 open();openMore();const tap=find('buy-pack-15').props.onPress;tap();tap();expect(experience.controller.reviewCreditPurchase).toHaveBeenCalledTimes(1);expect(experience.controller.purchaseCreditPack).toHaveBeenCalledTimes(1);expect(experience.controller.purchaseCreditPack.mock.calls[0][0].productId).toBe(CREDIT_PACKS[1].productId);expect(text(tree)).not.toContain('선택됨');
});
test('closing immediately fences a captured card callback',()=>{open();const tap=find('buy-pack-5').props.onPress;button('닫기').props.onPress();tap();expect(experience.controller.purchaseCreditPack).not.toHaveBeenCalled();});
test.each(['pending','teen','not-ready','hidden','busy'])('%s cannot launch checkout',mode=>{
 if(mode==='pending')experience.state.creditBilling.pending=true;if(mode==='teen')experience.state.service.ageDeclaration.band='16_18';if(mode==='not-ready')experience.state.purchaseReady=false;if(mode==='busy')experience.state.busy=true;open();if(mode==='hidden'){props.active=false;draw();expect(find('buy-pack-5')).toBeUndefined();return;}expect(find('buy-pack-5').props.disabled).toBe(true);find('buy-pack-5').props.onPress();expect(experience.controller.reviewCreditPurchase).not.toHaveBeenCalled();
});
test('changed offer fences a captured card; pending use is separate from final debit',()=>{experience.state.allowance.reserved=1;open();const tap=find('buy-pack-5').props.onPress;experience.state.creditBilling.offers[0]={...experience.state.creditBilling.offers[0],offerToken:'changed'};draw();tap();expect(experience.controller.purchaseCreditPack).not.toHaveBeenCalled();expect(text(tree)).toContain('1회 처리 중');});
test('policy, restore and support are available only after expanding the guide',()=>{open();find('credit-pack-guide-toggle').props.onPress();draw();expect(find('credit-pack-terms')).toBeDefined();expect(text(tree)).toContain('무료 횟수부터');expect(button('구매 복원')).toBeDefined();find('credit-pack-guide-toggle').props.onPress();draw();expect(find('credit-pack-terms')).toBeUndefined();expect(button('구매 복원')).toBeUndefined();});
test('balance refresh is an accessible icon and retries after connection error',()=>{experience.state.phase='error';experience.state.allowance=null;draw();const refresh=find('credit-balance-refresh');expect(refresh.props.accessibilityLabel).toBe('AI 코칭 횟수 새로고침');refresh.props.onPress();expect(experience.controller.refresh).toHaveBeenCalledTimes(1);expect(text(tree)).not.toContain('확인 전');});
test('opening while balance refresh is busy loads the catalog once the read finishes',()=>{experience.state.busy=true;experience.state.creditBilling=null;open();expect(experience.controller.loadBilling).not.toHaveBeenCalled();experience.state.busy=false;draw();expect(experience.controller.loadBilling).toHaveBeenCalledTimes(1);draw();expect(experience.controller.loadBilling).toHaveBeenCalledTimes(1);});
test('handleRestore emits restore-feedback and Alert even when experience wrapper object re-renders mid-flight',async()=>{
  jest.useFakeTimers();
  const rn=require('react-native') as any;
  const origPlatform=rn.Platform,origAlert=rn.Alert;
  const alertMock=jest.fn();
  rn.Platform={OS:'ios'};
  rn.Alert={alert:alertMock};
  let resolveRestore!:()=>void;
  experience.controller.restore=jest.fn(()=>new Promise<void>(r=>{resolveRestore=r;}));
  try{
    open();
    find('credit-pack-guide-toggle').props.onPress();
    draw();
    button('구매 복원').props.onPress();
    // Simulate ProfileServices Connected re-render creating a brand new wrapper object while restore is in flight.
    experience.state={...experience.state,busy:true,operation:'restore'};
    props={...props,experience:{controller:experience.controller,state:experience.state}};
    draw();
    experience.state={...experience.state,busy:false,operation:null,creditBilling:{...experience.state.creditBilling,lastRestoreOutcome:'restored'}};
    props={...props,experience:{controller:experience.controller,state:experience.state}};
    resolveRestore();
    await Promise.resolve();
    await Promise.resolve();
    draw();
    expect(text(find('restore-feedback'))).toContain('구매 내역을 복원했어요');
    jest.advanceTimersByTime(350);
    expect(alertMock).toHaveBeenCalledWith('구매 복원',expect.stringContaining('구매 내역을 복원했어요'));
  }finally{
    rn.Platform=origPlatform;
    rn.Alert=origAlert;
    jest.useRealTimers();
  }
});
test('unauthenticated purchase requests login without catalog or invented zero',()=>{props={active:true,authenticated:false,onRequestLogin:jest.fn()};draw();find('profile-credit-packs').props.onPress();expect(props.onRequestLogin).toHaveBeenCalledTimes(1);expect(find('buy-pack-5')).toBeUndefined();expect(text(find('profile-ai-balance'))).toBe('—회');});
test('reopening with already-loaded offers avoids redundant loadBilling and disabled card flash',()=>{
 open();expect(experience.controller.loadBilling).not.toHaveBeenCalled();expect(find('buy-pack-5').props.disabled).toBe(false);
});
test('initial loading with empty offers shows a clean loading indicator instead of flashing disabled cards',()=>{
 experience.state.busy=true;experience.state.creditBilling=null;open();
 expect(find('credit-pack-loading')).toBeDefined();expect(find('credit-pack-options')).toBeUndefined();
});
test('hides 3 cram-boost bundles in accordion and blocks purchase when cramBoostUnlocked is true, while showing all when false',()=>{
 const bundleIds=['verory_beginner_starter','verory_beginner_focus','verory_exam_all_in_one'];
 experience.state.creditBilling.offers=ALL_STORE_PRODUCTS.map(p=>({...p,purchaseOptionId:'buy',offerToken:'tok-'+p.productId,formattedPrice:p.priceKrw.toLocaleString('ko-KR')+'원'}));
 experience.state.creditBilling.status={available:true,entitlements:{cramBoostUnlocked:false,halfExamCredits:0,fullExamCredits:0}};
 open();openMore();
 expect(find('store-pack-verory_beginner_starter')).toBeDefined();
 expect(find('store-pack-verory_beginner_focus')).toBeDefined();
 expect(find('store-pack-verory_exam_all_in_one')).toBeDefined();
 expect(find('store-pack-verory_cram_boost_pack')).toBeDefined();

 button('닫기').props.onPress();draw();
 experience.state.creditBilling.status={available:true,entitlements:{cramBoostUnlocked:true,halfExamCredits:1,fullExamCredits:0}};
 open();openMore();
 for(const id of bundleIds){expect(find('store-pack-'+id)).toBeUndefined();}
 const ownedGuide=find('store-pack-verory_cram_boost_pack');
 expect(ownedGuide).toBeDefined();
 expect(ownedGuide.props.disabled).toBe(true);
 expect(text(ownedGuide)).toContain('보유 중');
 expect(text(ownedGuide)).toContain('평생 소장');
 ownedGuide.props.onPress();
 expect(experience.controller.reviewCreditPurchase).not.toHaveBeenCalled();
});
