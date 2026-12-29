import React from 'react';
import {Linking} from 'react-native';
import {syntheticExperience,QA_LABEL} from '../../src/dev/syntheticPresentation';
import {sealSyntheticTree,SyntheticAccountPreview,SyntheticLabel} from '../../src/dev/SyntheticAccountPreview';
import {CreditPackMembershipSection} from '../../src/features/profile/CreditPackMembershipSection';
import {AccountDeletionSection} from '../../src/features/settings/AccountDeletionSection';
import {LoginAgeDialog} from '../../src/features/profile/AgeEligibility';
import {AiDataDisclosureNotice} from '../../src/features/settings/AiDataDisclosure';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>any)[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useMemo:(fn:any)=>fn(),useEffect:(fn:()=>any,deps?:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||!deps||deps.some((v,j)=>!Object.is(v,old[j]))){mockSlots[i]=deps??[];mockEffects.push(fn);}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',Modal:'Modal',ScrollView:'ScrollView',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:(x:any)=>x},useWindowDimensions:()=>({height:1000}),BackHandler:{addEventListener:()=>({remove:jest.fn()})},Linking:{openURL:jest.fn(()=>{throw Error('EXTERNAL_LINK_FORBIDDEN');})}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',SafeWindow:'SafeWindow',Screen:'Screen',ScreenHeader:'ScreenHeader',ui:{}}));
jest.mock('../../src/features/settings/SettingsMenu',()=>({SettingsMenuRow:'SettingsMenuRow'}));
jest.mock('../../src/accounts/accountExperience',()=>({AccountExperience:jest.fn(()=>{throw Error('REAL_ACCOUNT_FORBIDDEN');})}));
jest.mock('../../src/commerce/billing/creditPackClient',()=>({CreditPackClient:jest.fn(()=>{throw Error('PLAY_CLIENT_FORBIDDEN');})}));
jest.mock('../../src/data/database',()=>({getDatabase:jest.fn(()=>{throw Error('SQLITE_FORBIDDEN');})}));
jest.mock('../../src/services/aiDataDisclosure',()=>({aiDataDisclosure:new Proxy({}, {get(){throw Error('ACK_STORAGE_FORBIDDEN');}}),DisclosureActionGate:class{constructor(){throw Error('AI_DISPATCH_FORBIDDEN');}}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
const words=(v:any):string=>typeof v==='string'||typeof v==='number'?String(v):Array.isArray(v)?v.map(words).join(''):v?.props?words(v.props.children):'';
const find=(tree:any,id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const button=(tree:any,label:string)=>nodes(tree).find(n=>n.props?.label===label);
const draw=(render:()=>any,seal=true)=>{mockCursor=0;const result=render();const tree=seal?sealSyntheticTree(result):result;mockEffects.splice(0).forEach(fn=>fn());return tree;};
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];jest.clearAllMocks();jest.spyOn(globalThis,'fetch').mockImplementation(()=>{throw Error('NETWORK_FORBIDDEN');});});
afterEach(()=>{
 expect(globalThis.fetch).not.toHaveBeenCalled();
 expect(jest.requireMock('../../src/accounts/accountExperience').AccountExperience).not.toHaveBeenCalled();
 expect(jest.requireMock('../../src/commerce/billing/creditPackClient').CreditPackClient).not.toHaveBeenCalled();
 expect(jest.requireMock('../../src/data/database').getDatabase).not.toHaveBeenCalled();
 jest.restoreAllMocks();
});

test.each(['balance','pending','error','refresh','debt','teen'] as const)('%s is immutable presentation data without offers, tokens or account IDs',scenario=>{
 const e=syntheticExperience(scenario,jest.fn());expect(Object.isFrozen(e)).toBe(true);expect(Object.isFrozen(e.state.creditBilling?.offers)).toBe(true);
 expect(e.state.purchaseReady).toBe(false);expect(e.state.creditBilling?.offers).toEqual([]);
 expect(JSON.stringify(e)).not.toMatch(/offerToken|purchaseToken|https:|email|uid|firebase|principal/i);
 if(scenario==='error'||scenario==='refresh')expect(e.state.allowance).toBeNull();
 else if(scenario==='debt')expect(e.state.allowance).toMatchObject({remaining:3,available:3,purchasedRemaining:0,reserved:0,refundDebt:4});
 else expect(e.state.allowance).toMatchObject({remaining:18,available:16,freeRemaining:3,purchasedRemaining:15,reserved:2});
});
test.each(['connect','loadBilling','reviewCreditPurchase','purchaseCreditPack','requestDeletion','restore','refresh'])('%s always rejects, reports blocked method and never issues a receipt',async method=>{
 const denied=jest.fn(),e=syntheticExperience('balance',denied);
 await expect(Promise.resolve().then(()=>(e.controller as any)[method]())).rejects.toThrow('QA_SYNTHETIC_ACTION_BLOCKED');expect(denied).toHaveBeenCalledWith(method);
});
test('real paid renderer: automatic load rejects, repeated/captured purchase and external-link callbacks remain sealed after close',async()=>{
 const blocked=jest.fn(),e=syntheticExperience('balance',blocked),render=()=>CreditPackMembershipSection({experience:e,active:true,authenticated:true});
 let tree=draw(render);find(tree,'profile-credit-packs').props.onPress();tree=draw(render);await settle();
 expect(blocked).toHaveBeenCalledWith('loadBilling');expect(words(tree)).toContain('연결·구매·삭제');
 find(tree,'store-more-toggle').props.onPress();tree=draw(render);
 for(const credits of [5,15,30]){const b=find(tree,'buy-pack-'+credits);expect(b.props.disabled).toBe(true);b.props.onPress();b.props.onPress();}
 find(tree,'credit-pack-guide-toggle').props.onPress();tree=draw(render);
 for(const label of ['거래내역','환불 요청','결제 문의','구매 복원']){const b=button(tree,label);expect(b.props.disabled).toBe(true);b.props.onPress();b.props.onPress();}
 const captured=find(tree,'buy-pack-15').props.onPress;find(tree,'credit-pack-close').props.onBack();captured();tree=draw(render);expect(find(tree,'credit-pack-sheet')).toBeDefined();
 expect(nodes(tree).some(n=>n.props?.testID==='buy-pack-5')).toBe(false);expect(Linking.openURL).not.toHaveBeenCalled();
 expect(blocked.mock.calls.every(([method])=>method==='loadBilling')).toBe(true);
});
test('error retry and refresh reach only the denying stub, never inventing a zero balance',async()=>{
 const blocked=jest.fn(),e=syntheticExperience('error',blocked),render=()=>CreditPackMembershipSection({experience:e,active:true,authenticated:true});
 let tree=draw(render);expect(words(find(tree,'profile-ai-balance'))).toBe('—회');
 find(tree,'credit-balance-refresh').props.onPress();find(tree,'profile-credit-packs').props.onPress();tree=draw(render);
 button(tree,'구매 정보 다시 확인').props.onPress();await settle();expect(blocked).toHaveBeenCalledWith('refresh');expect(blocked).toHaveBeenCalledWith('connect');expect(Linking.openURL).not.toHaveBeenCalled();
});
test('real deletion renderer cannot POST, email, navigate to backup or report completion',()=>{
 const blocked=jest.fn(),nav=jest.fn(),e=syntheticExperience('balance',blocked),render=()=>AccountDeletionSection({experience:e,onOpenBackup:nav,onOpenBilling:nav});
 let tree=draw(render);find(tree,'account-deletion-open').props.onPress();tree=draw(render);find(tree,'account-deletion-details-toggle').props.onPress();tree=draw(render);
 for(const id of ['account-deletion-submit','account-deletion-email','account-deletion-open-backup','account-deletion-manage-subscription']){const b=find(tree,id);expect(b.props.disabled).toBe(true);b.props.onPress();b.props.onPress();}
 expect(words(tree)).toContain('요청 접수는 삭제 완료와 달라요');expect(find(tree,'account-deletion-message')).toBeUndefined();expect(blocked).not.toHaveBeenCalled();expect(nav).not.toHaveBeenCalled();expect(Linking.openURL).not.toHaveBeenCalled();
});
test.each([true,false])('real AI notice reviewOnly=%s allows cancel but never acknowledgement or dispatch',reviewOnly=>{
 const confirm=jest.fn(),cancel=jest.fn(),tree=draw(()=>AiDataDisclosureNotice({visible:true,reviewOnly,onCancel:cancel,onConfirm:reviewOnly?undefined:confirm}));
 const screen=nodes(tree).find(n=>n.type==='Screen'),scroll=nodes(tree).find(n=>n.type==='PageScroll');
 expect(nodes(screen.props.children).some(n=>n.type===SyntheticLabel)).toBe(true);
 expect(nodes(scroll.props.children).some(n=>n.type===SyntheticLabel)).toBe(false);
 if(!reviewOnly){const b=find(tree,'ai-disclosure-confirm');expect(b.props.disabled).toBe(true);b.props.onPress();b.props.onPress();find(tree,'ai-disclosure-cancel').props.onPress();}
 else{expect(find(tree,'ai-disclosure-cancel')).toBeUndefined();find(tree,'ai-disclosure-close').props.onBack();}
 expect(cancel).toHaveBeenCalled();expect(confirm).not.toHaveBeenCalled();
});
test('age dialog replaces nested form with sealed real form: adult submit and teen guardian submission disabled',()=>{
 const submit=jest.fn(),tree=draw(()=>LoginAgeDialog({visible:true,onClose:jest.fn(),onContinue:submit}));
 const form=nodes(tree).find(n=>typeof n.type==='function'&&n.type.name==='SealedAgeForm');expect(form).toBeDefined();
 mockSlots=[];let formTree=draw(()=>form.type());const adult=find(formTree,'login-age-continue');expect(adult.props.disabled).toBe(true);adult.props.onPress();
 const fields=nodes(formTree).find(n=>n.props?.onChange);fields.props.onChange({band:'16_18',guardianPermission:false});formTree=draw(()=>form.type());
 find(formTree,'login-age-continue').props.onPress();formTree=draw(()=>form.type());const guardian=find(formTree,'teen-terms-confirm');expect(guardian.props.disabled).toBe(true);guardian.props.onPress();expect(submit).not.toHaveBeenCalled();
});
test('preview closes/reenters with ephemeral state only and no vault capability',()=>{
 const close=jest.fn();let tree=draw(()=>SyntheticAccountPreview({onClose:close}),false);expect(find(tree,'qa-scenario-balance')).toBeDefined();
 find(tree,'qa-scenario-balance').props.onPress();tree=draw(()=>SyntheticAccountPreview({onClose:close}),false);expect(words(tree)).toContain('사용 가능 16회');
 find(tree,'qa-preview-back').props.onPress();tree=draw(()=>SyntheticAccountPreview({onClose:close}),false);find(tree,'qa-preview-back').props.onPress();expect(close).toHaveBeenCalledTimes(1);
 mockSlots=[];tree=draw(()=>SyntheticAccountPreview({onClose:close}),false);expect(find(tree,'qa-scenario-balance')).toBeDefined();expect(QA_LABEL).toContain('실제 계정·잔액·결제 아님');
});
