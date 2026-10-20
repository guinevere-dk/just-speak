import React from 'react';
import {EmailLoginDialog} from '../../src/features/profile/EmailLoginDialog';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockBackground:(state:string)=>void;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useEffect:(fn:()=>any,deps?:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||!deps||deps.some((v,j)=>!Object.is(v,old[j]))){mockSlots[i]=deps??[];mockEffects.push(fn);}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TextInput:'TextInput',Modal:'Modal',Keyboard:{dismiss:jest.fn()},AppState:{addEventListener:(_:string,fn:any)=>{mockBackground=fn;return {remove:jest.fn()};}}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',SafeWindow:'SafeWindow',Screen:'Screen',ScreenHeader:'ScreenHeader',ui:{body:{}}}));
jest.mock('../../src/features/profile/AccountAgeForm',()=>({AccountAgeForm:(props:any)=>require('react').createElement('ActionButton',{testID:props.submitTestID,label:props.submitLabel,disabled:props.disabled,busy:props.busy,onPress:()=>props.onSubmit({band:'19_plus',guardianPermission:false})})}));
jest.mock('../../src/features/settings/AccountSection',()=>({authErrorCopy:()=> '로그인을 확인하지 못했어요.'}));
let tree:any,state:any,controller:any,onClose:jest.Mock,visible:boolean;
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(typeof v.type==='function'?v.type(v.props):v.props?.children)];
const id=(name:string)=>nodes(tree).find(n=>n.props?.testID===name);
const draw=()=>{mockCursor=0;tree=EmailLoginDialog({visible,controller,state,onClose});mockEffects.splice(0).forEach(fn=>fn());};
const fill=()=>{id('profile-email-address').props.onChangeText('  reviewer@example.invalid  ');id('profile-email-secret').props.onChangeText('synthetic-test-password');draw();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];visible=true;state={configured:true,generation:1};controller={snapshot:()=>state,signInEmail:jest.fn(async()=>{}),signUpEmail:jest.fn(async()=>{}),sendPasswordResetEmail:jest.fn(async()=>{}),signInGoogle:jest.fn()};onClose=jest.fn();draw();draw();});
test('email form passes credentials only to existing SDK controller once and clears its password immediately',async()=>{
 let finish!:()=>void;controller.signInEmail.mockImplementation(()=>new Promise<void>(r=>finish=r));fill();
 const press=id('profile-email-submit').props.onPress;press();press();draw();
 expect(controller.signInEmail).toHaveBeenCalledTimes(1);expect(controller.signInEmail).toHaveBeenCalledWith('reviewer@example.invalid','synthetic-test-password');
 expect(id('profile-email-secret').props.value).toBe('');expect(id('profile-email-secret').props.secureTextEntry).toBe(true);expect(controller.signInGoogle).not.toHaveBeenCalled();
 finish();await Promise.resolve();expect(onClose).toHaveBeenCalledTimes(1);
});
test('failed password login shows a safe error and never reuses or echoes the password',async()=>{
 controller.signInEmail.mockRejectedValue({code:'AUTH_FAILED',message:'synthetic-test-password'});fill();id('profile-email-submit').props.onPress();await Promise.resolve();draw();
 expect(id('profile-email-secret').props.value).toBe('');expect(id('profile-email-error').props.children).toBe('로그인을 확인하지 못했어요.');
 expect(JSON.stringify(tree)).not.toContain('synthetic-test-password');expect(onClose).not.toHaveBeenCalled();
});
test('closed form ignores a cached submit event and hides any late failure',async()=>{
 let fail!:(e:any)=>void;controller.signInEmail.mockImplementation(()=>new Promise((_,r)=>fail=r));fill();const cached=id('profile-email-submit').props.onPress;
 cached();tree.props.onRequestClose();visible=false;draw();cached();fail({code:'AUTH_FAILED'});await Promise.resolve();draw();
 expect(controller.signInEmail).toHaveBeenCalledTimes(1);expect(onClose).toHaveBeenCalledTimes(1);expect(id('profile-email-error')).toBeUndefined();
});
test('an old account generation or unconfigured build cannot submit credentials',()=>{
 fill();const cached=id('profile-email-submit').props.onPress;state={...state,generation:2};cached();expect(controller.signInEmail).not.toHaveBeenCalled();
 state={...state,configured:false};draw();fill();id('profile-email-submit').props.onPress();expect(controller.signInEmail).not.toHaveBeenCalled();
});
test('backgrounding and reopening clear a typed password without logging in',()=>{
 fill();mockBackground('background');draw();expect(id('profile-email-secret').props.value).toBe('');
 fill();visible=false;draw();visible=true;draw();draw();expect(id('profile-email-secret').props.value).toBe('');expect(id('profile-email-address').props.value).toBe('');expect(controller.signInEmail).not.toHaveBeenCalled();
});

test('own authentication generation change keeps email and a safe failure in the same form',async()=>{
 controller.signInEmail.mockImplementation(()=>{state={...state,generation:2};return Promise.reject({code:'AUTH_FAILED'});});
 fill();id('profile-email-submit').props.onPress();await Promise.resolve();draw();
 expect(id('profile-email-address').props.value).toBe('  reviewer@example.invalid  ');expect(id('profile-email-secret').props.value).toBe('');expect(id('profile-email-error')).toBeDefined();expect(onClose).not.toHaveBeenCalled();
});
test('signup explicitly requests first verification mail and never attempts password sign-in or Google linking',async()=>{
 id('profile-email-signup').props.onPress();draw();fill();id('profile-email-confirm-secret').props.onChangeText('synthetic-test-password');draw();expect(id('profile-email-submit').props.label).toBe('가입하고 인증 메일 받기');
 id('profile-email-submit').props.onPress();await Promise.resolve();expect(controller.signUpEmail).toHaveBeenCalledWith('reviewer@example.invalid','synthetic-test-password',true,{band:'19_plus',guardianPermission:false});expect(controller.signInEmail).not.toHaveBeenCalled();expect(controller.signInGoogle).not.toHaveBeenCalled();
});
test('signup short password cannot be submitted even through a cached handler',()=>{
 id('profile-email-signup').props.onPress();draw();id('profile-email-address').props.onChangeText('reviewer@example.invalid');id('profile-email-secret').props.onChangeText('short');draw();id('profile-email-submit').props.onPress();expect(controller.signUpEmail).not.toHaveBeenCalled();
});
test('password reset requires only email and preserves a non-enumerating response without logging in',async()=>{
 fill();id('profile-email-reset').props.onPress();draw();expect(id('profile-email-secret')).toBeUndefined();id('profile-email-submit').props.onPress();await Promise.resolve();draw();
 expect(controller.sendPasswordResetEmail).toHaveBeenCalledWith('reviewer@example.invalid');expect(id('profile-email-error').props.children).toBe('해당 계정이 있으면 재설정 메일을 보냈어요.');expect(controller.signInEmail).not.toHaveBeenCalled();expect(controller.signUpEmail).not.toHaveBeenCalled();expect(onClose).not.toHaveBeenCalled();
});
test('another account generation hides a pending email error',async()=>{
 let fail!:(e:any)=>void;controller.signInEmail.mockImplementation(()=>{state={...state,generation:2};return new Promise((_,r)=>fail=r);});fill();id('profile-email-submit').props.onPress();state={...state,generation:3};draw();fail({code:'AUTH_FAILED'});await Promise.resolve();draw();expect(id('profile-email-error')).toBeUndefined();expect(onClose).not.toHaveBeenCalled();
});

const signup=()=>{id('profile-email-signup').props.onPress();draw();fill();};
const confirm=()=>{id('profile-email-confirm-secret').props.onChangeText('synthetic-test-password');draw();};
const expectCleared=()=>{expect(id('profile-email-secret').props.value).toBe('');expect(id('profile-email-confirm-secret').props.value).toBe('');};

test('signup blocks missing or mismatched confirmation in both button and submit handler',()=>{
 signup();expect(id('profile-email-submit').props.disabled).toBe(true);id('profile-email-submit').props.onPress();
 expect(id('profile-email-password-mismatch')).toBeUndefined();
 id('profile-email-confirm-secret').props.onChangeText('different-synthetic-password');draw();
 expect(id('profile-email-submit').props.disabled).toBe(true);expect(id('profile-email-password-mismatch').props.children).toBe('비밀번호가 일치하지 않아요.');
 id('profile-email-confirm-secret').props.onSubmitEditing();id('profile-email-submit').props.onPress();expect(controller.signUpEmail).not.toHaveBeenCalled();
 confirm();expect(id('profile-email-submit').props.disabled).toBe(false);expect(id('profile-email-password-mismatch')).toBeUndefined();
 id('profile-email-secret').props.onChangeText('changed-synthetic-password');draw();
 expect(id('profile-email-submit').props.disabled).toBe(true);id('profile-email-submit').props.onPress();expect(controller.signUpEmail).not.toHaveBeenCalled();
});

test('matching signup submits once, masks both inputs and clears them immediately and after failure',async()=>{
 let fail!:(error:any)=>void;controller.signUpEmail.mockImplementation(()=>new Promise((_,reject)=>fail=reject));signup();confirm();
 expect(id('profile-email-secret').props.secureTextEntry).toBe(true);expect(id('profile-email-secret').props.returnKeyType).toBe('next');
 expect(id('profile-email-confirm-secret').props.secureTextEntry).toBe(true);expect(id('profile-email-confirm-secret').props.returnKeyType).toBe('done');
 const press=id('profile-email-submit').props.onPress;id('profile-email-confirm-secret').props.onSubmitEditing();press();draw();expectCleared();
 expect(controller.signUpEmail).toHaveBeenCalledTimes(1);expect(controller.signUpEmail).toHaveBeenCalledWith('reviewer@example.invalid','synthetic-test-password',true,{band:'19_plus',guardianPermission:false});
 fail({code:'AUTH_FAILED',message:'synthetic-test-password'});await Promise.resolve();draw();expectCleared();
 expect(id('profile-email-error')).toBeDefined();expect(JSON.stringify(tree)).not.toContain('synthetic-test-password');expect(onClose).not.toHaveBeenCalled();
});

test('signup disposes both passwords on background, close, reopening and mode changes',()=>{
 signup();confirm();mockBackground('background');draw();expectCleared();
 fill();confirm();tree.props.onRequestClose();draw();expectCleared();expect(onClose).toHaveBeenCalledTimes(1);
 fill();confirm();visible=false;draw();visible=true;draw();draw();
 expect(id('profile-email-confirm-secret')).toBeUndefined();expect(id('profile-email-secret').props.value).toBe('');
 id('profile-email-signup').props.onPress();draw();expectCleared();fill();confirm();id('profile-email-back-login').props.onPress();draw();
 expect(id('profile-email-confirm-secret')).toBeUndefined();expect(id('profile-email-secret').props.value).toBe('');
 id('profile-email-signup').props.onPress();draw();expectCleared();expect(controller.signUpEmail).not.toHaveBeenCalled();
});

test('confirmation appears only during signup, leaving login and reset unchanged',()=>{
 expect(id('profile-email-confirm-secret')).toBeUndefined();expect(id('profile-email-secret').props.returnKeyType).toBe('done');
 id('profile-email-reset').props.onPress();draw();expect(id('profile-email-confirm-secret')).toBeUndefined();expect(id('profile-email-secret')).toBeUndefined();
});

test('signup gives a short rule then names the exact length violation without sending credentials',()=>{
 id('profile-email-signup').props.onPress();draw();
 expect(id('profile-email-password-guidance').props.children).toBe('8~128자 · 특수문자 사용 가능');
 id('profile-email-address').props.onChangeText('reviewer@example.invalid');
 id('profile-email-secret').props.onChangeText('short');id('profile-email-confirm-secret').props.onChangeText('short');draw();
 expect(id('profile-email-password-guidance').props.children).toBe('8자 이상 입력해 주세요.');
 expect(id('profile-email-submit').props.disabled).toBe(true);id('profile-email-submit').props.onPress();
 const long='x'.repeat(129);id('profile-email-secret').props.onChangeText(long);id('profile-email-confirm-secret').props.onChangeText(long);draw();
 expect(id('profile-email-secret').props.maxLength).toBeGreaterThan(128);expect(id('profile-email-confirm-secret').props.maxLength).toBeGreaterThan(128);
 expect(id('profile-email-password-guidance').props.children).toBe('128자 이하로 입력해 주세요.');
 expect(id('profile-email-submit').props.disabled).toBe(true);id('profile-email-confirm-secret').props.onSubmitEditing();
 expect(controller.signUpEmail).not.toHaveBeenCalled();
});

test.each(['a! 12345','x'.repeat(128)])('signup accepts valid boundaries and preserves symbols and spaces exactly',async input=>{
 id('profile-email-signup').props.onPress();draw();id('profile-email-address').props.onChangeText('reviewer@example.invalid');
 id('profile-email-secret').props.onChangeText(input);id('profile-email-confirm-secret').props.onChangeText(input);draw();
 expect(id('profile-email-submit').props.disabled).toBe(false);expect(id('profile-email-password-guidance').props.children).toBe('8~128자 · 특수문자 사용 가능');
 id('profile-email-submit').props.onPress();await Promise.resolve();expect(controller.signUpEmail).toHaveBeenCalledWith('reviewer@example.invalid',input,true,{band:'19_plus',guardianPermission:false});
});

test('existing short-password login does not apply new-account signup rules',async()=>{
 fill();id('profile-email-secret').props.onChangeText('six123');draw();
 expect(id('profile-email-password-guidance')).toBeUndefined();expect(id('profile-email-submit').props.disabled).toBe(false);
 id('profile-email-submit').props.onPress();await Promise.resolve();expect(controller.signInEmail).toHaveBeenCalledWith('reviewer@example.invalid','six123');
});
