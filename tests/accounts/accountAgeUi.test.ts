import React from 'react';
import {AgeEligibilityFields} from '../../src/features/profile/AgeEligibility';
import {AccountAgeForm} from '../../src/features/profile/AccountAgeForm';
import {AccountServiceGate} from '../../src/features/profile/AccountServiceGate';
import {AccountServiceNotice} from '../../src/features/profile/AccountServiceNotice';
import {AGE_COPY} from '../../src/config/accountAge';
import {ACCOUNT_SERVICE_COPY} from '../../src/config/accountService';
let slots:any[]=[],cursor=0,effects:(()=>void)[]=[],cleanup:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],(x:any)=>{slots[i]=typeof x==='function'?x(slots[i]):x;}];},useRef:(v:any)=>{const i=cursor++;return slots[i]??(slots[i]={current:v});},useEffect:(fn:()=>any,deps:any[])=>{const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>!Object.is(d,old[j]))){slots[i]=deps;effects.push(()=>{cleanup[i]?.();const result=fn();if(typeof result==='function')cleanup[i]=result;});}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Modal:'Modal',Alert:{alert:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.type===AgeEligibilityFields?AgeEligibilityFields(v.props):v.props?.children))];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id),draw=(fn:()=>any)=>{cursor=0;tree=fn();effects.splice(0).forEach(f=>f());};
beforeEach(()=>{slots=[];cursor=0;effects=[];cleanup={};jest.clearAllMocks();});afterEach(()=>Object.values(cleanup).forEach(f=>f()));
test('age selection is brief, has no extra checkbox or birthdate field, and adult has no teen popup',async()=>{
 const next=jest.fn(),view=()=>AccountAgeForm({onSubmit:next});draw(view);expect(find('login-age-continue').props.disabled).toBe(true);
 const texts=nodes(tree).filter(n=>n.type==='Text').map(n=>n.props.children);expect(texts).toContain('연령에 맞는 서비스 제공을 위해 확인해요.');expect(texts).not.toContain(AGE_COPY.explanation);expect(texts).not.toContain(AGE_COPY.teen);expect(nodes(tree).some(n=>n.props?.accessibilityRole==='checkbox'||n.type==='TextInput')).toBe(false);
 find('age-band-19_plus').props.onPress();draw(view);find('login-age-continue').props.onPress();find('login-age-continue').props.onPress();expect(next).toHaveBeenCalledTimes(1);expect(next).toHaveBeenCalledWith({band:'19_plus',guardianPermission:false});expect(find('teen-terms-confirm')).toBeUndefined();await Promise.resolve();
});
test('under16 selection blocks even a cached adult continue event and displays the signup restriction',()=>{
 const next=jest.fn(),exit=jest.fn(),view=()=>AccountAgeForm({onSubmit:next,onUnder16:exit});draw(view);find('age-band-19_plus').props.onPress();draw(view);const stale=find('login-age-continue').props.onPress;find('age-band-under16').props.onPress();stale();expect(next).not.toHaveBeenCalled();
 const alert=require('react-native').Alert.alert;expect(alert).toHaveBeenCalledWith('가입할 수 없어요',expect.any(String),expect.any(Array));alert.mock.calls[0][2][0].onPress();expect(exit).toHaveBeenCalledTimes(1);
});
test('teen opens terms first and only its single guardian declaration button submits once',()=>{
 const next=jest.fn(),view=()=>AccountAgeForm({onSubmit:next});draw(view);find('age-band-16_18').props.onPress();draw(view);find('login-age-continue').props.onPress();draw(view);expect(next).not.toHaveBeenCalled();expect(nodes(tree).some(n=>n.props?.accessibilityRole==='checkbox')).toBe(false);
 const confirm=find('teen-terms-confirm').props.onPress;confirm();confirm();expect(next).toHaveBeenCalledTimes(1);expect(next).toHaveBeenCalledWith({band:'16_18',guardianPermission:true});
});
test('closing the teen notice invalidates its cached confirmation; reopening requires a new action',()=>{
 const next=jest.fn(),view=()=>AccountAgeForm({onSubmit:next});draw(view);find('age-band-16_18').props.onPress();draw(view);find('login-age-continue').props.onPress();draw(view);const confirm=find('teen-terms-confirm').props.onPress;
 find('teen-terms-dialog').props.onRequestClose();confirm();draw(view);expect(next).not.toHaveBeenCalled();expect(find('teen-terms-confirm')).toBeUndefined();
 find('age-band-19_plus').props.onPress();confirm();expect(next).not.toHaveBeenCalled();
});
test('disabled state and unmount fence cached signup actions; teen modal owns safe insets',()=>{
 const next=jest.fn();let disabled=false;const view=()=>AccountAgeForm({onSubmit:next,disabled});draw(view);find('age-band-16_18').props.onPress();draw(view);find('login-age-continue').props.onPress();draw(view);
 const provider=nodes(tree).find(n=>n.type==='SafeAreaProvider');expect(provider.props.children.type).toBe('SafeWindow');const confirm=find('teen-terms-confirm').props.onPress;disabled=true;draw(view);confirm();expect(next).not.toHaveBeenCalled();Object.values(cleanup).forEach(f=>f());disabled=false;draw(view);confirm();expect(next).not.toHaveBeenCalled();
});
test('profile no longer repeats enrollment or displays teen guardian controls',()=>{
 const accept=jest.fn();draw(()=>AccountServiceGate({experience:{controller:{accept},state:{phase:'consent',busy:false}} as any}));expect(tree).toBeNull();expect(accept).not.toHaveBeenCalled();
});
test('detailed policies stay in an explicitly opened read-only notice',()=>{
 const view=()=>AccountServiceNotice();draw(view);const text=()=>nodes(tree).filter(n=>n.type==='Text').map(n=>n.props.children);expect(text()).not.toContain(ACCOUNT_SERVICE_COPY);find('account-service-notice-open').props.onPress();draw(view);
 for(const copy of [ACCOUNT_SERVICE_COPY,AGE_COPY.explanation,AGE_COPY.child,AGE_COPY.teen,AGE_COPY.purchase])expect(text()).toContain(copy);
 find('account-service-notice-close').props.onBack();draw(view);expect(text()).not.toContain(ACCOUNT_SERVICE_COPY);
});
