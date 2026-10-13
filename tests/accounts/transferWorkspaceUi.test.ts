import React from 'react';
import App from '../../App';
import {TransferWorkspace,TransferWorkspaceEntry} from '../../src/features/settings/TransferWorkspace';
import {LearningTransferSection} from '../../src/features/settings/LearningTransferSection';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockWrites=0,mockMainLoads=0;
const mockNative:any={AppBuildInfo:{transferWorkspaceEnabled:true,isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true}};
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return [mockSlots[i],(next:any)=>{mockWrites++;mockSlots[i]=next;}];},
 useRef:(initial:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:initial});},
 useMemo:(fn:()=>any)=>fn(),useSyncExternalStore:(_:any,get:()=>any)=>get(),
 useEffect:(effect:()=>any)=>{const i=mockCursor++;if(!(i in mockSlots)){mockSlots[i]=true;mockEffects.push(()=>{const c=effect();if(c)mockCleanups.push(c);});}}
}));
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative.AppBuildInfo;}},Text:'Text',TextInput:'TextInput',View:'View',Keyboard:{dismiss:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Screen:'Screen',PageScroll:'PageScroll',SafeWindow:'SafeWindow',ui:{}}));
jest.mock('../../src/accounts/transferWorkspaceNative',()=>({createTransferWorkspace:jest.fn(),transferWorkspaceAllowed:(n:any)=>n?.transferWorkspaceEnabled===true&&n?.isDebugBuild===true&&n?.developmentAccountVaultEnabled===true&&n?.developmentGoogleAuthEnabled===true}));
jest.mock('../../src/accounts/learningTransferService',()=>({exportLocalLearning:jest.fn(async()=>{}),verifyLocalLearning:jest.fn(async()=>({counts:{user_question_notes:1}})),restoreLocalLearning:jest.fn(async()=>({counts:{user_question_notes:1},repeated:false}))}));
jest.mock('../../AppMain',()=>{mockMainLoads++;return {default:'Main'};});
const nodes=(v:any):any[]=>v&&typeof v==='object'?(Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)]):[];
let state:any,controller:any,tree:any;
const render=(fn=()=>TransferWorkspace({controller}))=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(e=>e());};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockWrites=0;jest.clearAllMocks();
 state={step:'idle',generation:1,busy:false,account:null,guestCount:1,mode:'backup'};
 controller={view:()=>state,subscribe:jest.fn(),snapshot:()=>({phase:'ready',generation:state.generation,account:{emailVerified:true},session:{snapshot:{ownerKey:'synthetic-owner'}}}),authenticate:jest.fn(async()=>{}),prepareLocal:jest.fn(async()=>{}),chooseLocal:jest.fn(async()=>{}),dispose:jest.fn()};
});
afterEach(()=>mockCleanups.splice(0).forEach(c=>c()));
test('cold transfer entry never imports main or creates controller; invalid flags fail closed',()=>{
 render(()=>App());expect(mockMainLoads).toBe(0);expect(nodes(tree).find(n=>n.type===TransferWorkspaceEntry)).toBeDefined();
 mockSlots=[];render(()=>TransferWorkspaceEntry());expect(find('transfer-mode-backup')).toBeDefined();expect(require('../../src/accounts/transferWorkspaceNative').createTransferWorkspace).not.toHaveBeenCalled();
 mockNative.AppBuildInfo.developmentGoogleAuthEnabled=false;render(()=>TransferWorkspaceEntry());expect(find('transfer-workspace-unavailable')).toBeDefined();expect(mockMainLoads).toBe(0);mockNative.AppBuildInfo.developmentGoogleAuthEnabled=true;
});
test('consent revocation suppresses cached auth handler before repaint and secrets clear before pending submit',async()=>{
 render();find('transfer-account-email').props.onChangeText('synthetic@example.invalid');find('transfer-account-secret').props.onChangeText('synthetic-password');find('transfer-auth-consent').props.onPress();render();
 const submit=find('transfer-auth-email').props.onPress;find('transfer-auth-consent').props.onPress();submit();expect(controller.authenticate).not.toHaveBeenCalled();
 find('transfer-auth-consent').props.onPress();submit();submit();render();expect(controller.authenticate).toHaveBeenCalledTimes(1);expect(find('transfer-account-secret').props.value).toBe('');await settle();
 expect(find('transfer-account-secret').props.secureTextEntry).toBe(true);expect(find('transfer-account-secret').props.autoComplete).toBe('off');expect(find('isolated-transfer-workspace')).toBeDefined();expect(require('react-native').Keyboard.dismiss).toHaveBeenCalledTimes(1);
});
test('local preparation requires actual consent; stale binding handler includes original generation',async()=>{
 state={...state,step:'authenticated',account:{email:'synthetic@example.invalid'}};render();find('transfer-local-prepare').props.onPress();expect(controller.prepareLocal).not.toHaveBeenCalled();
 find('transfer-local-consent').props.onPress();render();const prepare=find('transfer-local-prepare').props.onPress;find('transfer-local-consent').props.onPress();prepare();expect(controller.prepareLocal).not.toHaveBeenCalled();
 state={...state,step:'choice',generation:4,existing:false};render();const bind=find('transfer-bind-connect').props.onPress;state={...state,generation:5};bind();await settle();expect(controller.chooseLocal).toHaveBeenCalledWith('connect',true,4);
});
test('restore workspace omits guest claim and backup mode never renders restore action',()=>{
 state={...state,step:'choice',existing:false};render(()=>TransferWorkspace({controller,mode:'restore'}));expect(find('transfer-bind-connect')).toBeUndefined();expect(find('transfer-bind-separate')).toBeDefined();
 mockSlots=[];render(()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true}));expect(find('transfer-export')).toBeDefined();expect(find('transfer-verify')).toBeDefined();expect(find('transfer-import')).toBeUndefined();
 mockSlots=[];render(()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'restore',requireConsent:true}));expect(find('transfer-export')).toBeUndefined();expect(find('transfer-verify')).toBeUndefined();expect(find('transfer-import')).toBeDefined();
});
test('transfer consent revocation and changed generation stop cached operation before native access',async()=>{
 const service=require('../../src/accounts/learningTransferService');const section=()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true});render(section);find('transfer-password').props.onChangeText('synthetic-archive-secret');find('transfer-consent').props.onPress();render(section);
 const submit=find('transfer-export').props.onPress;find('transfer-consent').props.onPress();submit();expect(service.exportLocalLearning).not.toHaveBeenCalled();find('transfer-consent').props.onPress();state={...state,generation:2};submit();expect(service.exportLocalLearning).not.toHaveBeenCalled();await settle();
});
test('pending preparation cannot update unmounted UI or disclose raw error',async()=>{
 let reject!:(e:any)=>void;controller.authenticate.mockImplementation(()=>new Promise((_,r)=>reject=r));render();find('transfer-auth-consent').props.onPress();render();find('transfer-auth-current').props.onPress();mockCleanups.splice(0).forEach(c=>c());const writes=mockWrites;reject(Error('/private/path secret'));await settle();expect(mockWrites).toBe(writes);expect(controller.dispose).toHaveBeenCalledTimes(1);
});
test('Google selection needs both permissions and a revoked cached handler cannot start native auth',async()=>{
 render();find('transfer-auth-google').props.onPress();expect(controller.authenticate).not.toHaveBeenCalled();find('transfer-auth-consent').props.onPress();render();find('transfer-auth-google').props.onPress();expect(controller.authenticate).not.toHaveBeenCalled();
 find('transfer-google-consent').props.onPress();render();const select=find('transfer-auth-google').props.onPress;find('transfer-google-consent').props.onPress();select();expect(controller.authenticate).not.toHaveBeenCalled();
 find('transfer-google-consent').props.onPress();select();select();await settle();expect(controller.authenticate).toHaveBeenCalledTimes(1);expect(controller.authenticate).toHaveBeenCalledWith('google',true,'','',true);
});
test('Google-first-auth influence is displayed rather than promising existing Firebase account enforcement',()=>{
 render();const text=nodes(tree).filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(v=>typeof v==='string').join(' ');expect(text).toContain('Firebase');expect(text).toContain('첫 인증이면 계정 기록이 생성');expect(find('transfer-auth-google').props.disabled).toBe(true);
});
