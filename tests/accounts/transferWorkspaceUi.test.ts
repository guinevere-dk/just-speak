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
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative.AppBuildInfo;}},TouchableOpacity:'TouchableOpacity',Modal:'Modal',ScrollView:'ScrollView',KeyboardAvoidingView:'KeyboardAvoidingView',Text:'Text',TextInput:'TextInput',View:'View',Keyboard:{dismiss:jest.fn()},BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({Icon:'Icon',ActionButton:'ActionButton',Screen:'Screen',PageScroll:'PageScroll',SafeWindow:'SafeWindow',ui:{}}));
jest.mock('../../src/accounts/transferWorkspaceNative',()=>({createTransferWorkspace:jest.fn(),transferWorkspaceAllowed:(n:any)=>n?.transferWorkspaceEnabled===true&&n?.isDebugBuild===true&&n?.developmentAccountVaultEnabled===true&&n?.developmentGoogleAuthEnabled===true}));
jest.mock('../../src/accounts/learningTransferService',()=>({...jest.requireActual('../../src/accounts/learningTransferService'),readLocalBackupStatus:jest.fn(async()=>({savedAt:null,verifiedAt:null,state:'never'})),inspectLocalLearning:jest.fn(async()=>({notes:7,recordings:21,bytes:6151975,requiredFreeBytes:80*1024*1024,withinLimits:true})),exportLocalLearning:jest.fn(async()=>({statusRecorded:true})),selectLocalLearningFile:jest.fn(async()=>({kind:'learning-file-selection'})),forgetLocalLearningSelection:jest.fn(async()=>{}),verifyLocalLearning:jest.fn(async()=>({counts:{user_question_notes:1}})),restoreLocalLearning:jest.fn(async()=>({counts:{user_question_notes:1},repeated:false}))}));
jest.mock('../../src/features/profile/ProfileApp',()=>({ProfileApp:'ProfileApp'}));
jest.mock('../../src/features/settings/TransferLearningApp',()=>({TransferLearningApp:'TransferLearningApp'}));
jest.mock('../../src/features/settings/TransferLearningReview',()=>({TransferLearningReview:'TransferLearningReview'}));
jest.mock('../../AppMain',()=>{mockMainLoads++;return {default:'Main'};});
const nodes=(v:any):any[]=>v&&typeof v==='object'?(Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)]):[];
let state:any,controller:any,tree:any;
const render=(fn=()=>TransferWorkspace({controller}))=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(e=>e());};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockWrites=0;jest.clearAllMocks();
 state={step:'idle',generation:1,busy:false,account:null,guestCount:1,mode:'backup'};
 controller={view:()=>state,subscribe:jest.fn(),snapshot:()=>({phase:'ready',generation:state.generation,account:{emailVerified:true},session:{snapshot:{ownerKey:'synthetic-owner'}}}),authenticate:jest.fn(async()=>{}),prepareLocal:jest.fn(async()=>{}),chooseLocal:jest.fn(async()=>{}),refreshLocalSummary:jest.fn(async()=>{}),dispose:jest.fn()};
});
afterEach(()=>mockCleanups.splice(0).forEach(c=>c()));
test('cold app selects local profile root; dedicated transfer chooser stays inert and invalid flags fail closed',()=>{
 render(()=>App());expect(mockMainLoads).toBe(0);expect(nodes(tree).find(n=>n.type==='ProfileApp')).toBeDefined();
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
 const service=require('../../src/accounts/learningTransferService');const section=()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true});render(section);expect(find('transfer-password')).toBeUndefined();find('transfer-consent').props.onPress();render(section);
 const submit=find('transfer-export').props.onPress,inspect=find('transfer-inspect').props.onPress;find('transfer-consent').props.onPress();submit();inspect();expect(service.inspectLocalLearning).not.toHaveBeenCalled();expect(service.exportLocalLearning).not.toHaveBeenCalled();find('transfer-consent').props.onPress();state={...state,generation:2};submit();expect(service.exportLocalLearning).not.toHaveBeenCalled();await settle();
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

test('back button and Android back return to purpose selection without importing main',()=>{
 const exit=jest.fn();render(()=>TransferWorkspace({controller,onExit:exit}));
 find('transfer-back-entry').props.onPress();expect(exit).toHaveBeenCalledTimes(1);
 const back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];
 expect(back()).toBe(true);expect(exit).toHaveBeenCalledTimes(2);expect(mockMainLoads).toBe(0);
});
test('file operations synchronously block cached navigation and auth until completion',async()=>{
 state={...state,step:'ready',notes:7,references:21};const exit=jest.fn();render(()=>TransferWorkspace({controller,onExit:exit}));
 const back=find('transfer-back-entry').props.onPress,open=find('transfer-open-notes').props.onPress;
 const section=nodes(tree).find(n=>n.type===LearningTransferSection);
 find('transfer-auth-consent').props.onPress();render(()=>TransferWorkspace({controller,onExit:exit}));const auth=find('transfer-auth-current').props.onPress;
 section.props.onBusyChange(true);back();open();auth();render(()=>TransferWorkspace({controller,onExit:exit}));
 expect(exit).not.toHaveBeenCalled();expect(controller.authenticate).not.toHaveBeenCalled();expect(find('transfer-open-notes').props.disabled).toBe(true);
 expect(nodes(tree).some(n=>n.type==='TransferLearningReview')).toBe(false);
 section.props.onBusyChange(false);open();render(()=>TransferWorkspace({controller,onExit:exit}));
 const review=nodes(tree).find(n=>n.type==='TransferLearningReview');expect(review.props.session).toBeDefined();expect(controller.dispose).not.toHaveBeenCalled();expect(mockMainLoads).toBe(0);
 review.props.onBack();render(()=>TransferWorkspace({controller,onExit:exit}));expect(find('transfer-open-notes')).toBeDefined();
});
test('stale cached open-notes action cannot enter another account generation',()=>{
 state={...state,step:'ready'};render();const open=find('transfer-open-notes').props.onPress;
 state={...state,generation:2,step:'error'};open();render();expect(nodes(tree).some(n=>n.type==='TransferLearningReview')).toBe(false);
});
test('file busy notification brackets one native operation and releases on cancellation',async()=>{
 const service=require('../../src/accounts/learningTransferService');let reject!:(reason:Error)=>void;
 service.exportLocalLearning.mockImplementationOnce(()=>new Promise((_,r)=>reject=r));const onBusy=jest.fn();
 const section=()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true,onBusyChange:onBusy});
 render(section);expect(find('transfer-password')).toBeUndefined();find('transfer-consent').props.onPress();render(section);
 find('transfer-export').props.onPress();render(section);find('transfer-password').props.onChangeText('synthetic-archive-secret');find('transfer-password-confirm').props.onChangeText('synthetic-archive-secret');render(section);find('transfer-password-submit').props.onPress();expect(onBusy.mock.calls).toEqual([[true]]);
 reject(Error('TRANSFER_CANCELLED'));await settle();expect(onBusy.mock.calls).toEqual([[true],[false]]);
});

test('identity-change unmount during file work still releases navigation after native cleanup',async()=>{
 const service=require('../../src/accounts/learningTransferService');let reject!:(reason:Error)=>void;
 service.exportLocalLearning.mockImplementationOnce(()=>new Promise((_,r)=>reject=r));const onBusy=jest.fn();
 const section=()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true,onBusyChange:onBusy});
 render(section);expect(find('transfer-password')).toBeUndefined();find('transfer-consent').props.onPress();render(section);find('transfer-export').props.onPress();render(section);find('transfer-password').props.onChangeText('synthetic-archive-secret');find('transfer-password-confirm').props.onChangeText('synthetic-archive-secret');render(section);find('transfer-password-submit').props.onPress();
 mockCleanups.splice(0).forEach(c=>c());const writes=mockWrites;reject(Error('AUTH_SESSION_STALE'));await settle();
 expect(onBusy.mock.calls).toEqual([[true],[false]]);expect(mockWrites).toBe(writes);
});

test('learning purpose never offers guest claim, empty target creation, backup or restore',()=>{
 state={...state,step:'choice',existing:false};render(()=>TransferWorkspace({controller,purpose:'learning'}));
 expect(find('transfer-bind-connect')).toBeUndefined();expect(find('transfer-bind-separate')).toBeUndefined();
 state={...state,step:'ready',existing:true};render(()=>TransferWorkspace({controller,purpose:'learning'}));
 expect(find('transfer-open-learning')).toBeDefined();expect(nodes(tree).some(n=>n.type===LearningTransferSection)).toBe(false);
});
test('explicit four-tab transition carries the same capability and cached handlers cannot bypass file work',()=>{
 state={...state,step:'ready'};render();const open=find('transfer-open-learning').props.onPress;
 const file=nodes(tree).find(n=>n.type===LearningTransferSection);file.props.onBusyChange(true);open();render();
 expect(nodes(tree).some(n=>n.type==='TransferLearningApp')).toBe(false);
 file.props.onBusyChange(false);open();render();const app=nodes(tree).find(n=>n.type==='TransferLearningApp');
 expect(app.props.session.snapshot.ownerKey).toBe('synthetic-owner');expect(controller.dispose).not.toHaveBeenCalled();
 app.props.onBack();render();expect(find('transfer-open-learning')).toBeDefined();expect(mockMainLoads).toBe(0);
});


test('backup target inspection needs explicit scope consent, never a file password or export and renders only counts/size',async()=>{
 const service=require('../../src/accounts/learningTransferService');const section=()=>LearningTransferSection({controller,state:controller.snapshot(),mode:'backup',requireConsent:true});render(section);
 expect(find('transfer-inspect').props.disabled).toBe(true);find('transfer-inspect').props.onPress();await settle();expect(service.inspectLocalLearning).not.toHaveBeenCalled();
 find('transfer-consent').props.onPress();render(section);find('transfer-inspect').props.onPress();await settle();render(section);expect(service.inspectLocalLearning).toHaveBeenCalledTimes(1);expect(service.exportLocalLearning).not.toHaveBeenCalled();expect(find('transfer-password')).toBeUndefined();
 expect(JSON.stringify(find('transfer-summary').props.children)).toContain('80MB');expect(JSON.stringify(find('transfer-summary').props.children)).toContain('21');
});

test('backup opens its password modal before any export, confirms the password and closes without writing on cancellation',async()=>{
 const service=require('../../src/accounts/learningTransferService');const section=()=>LearningTransferSection({controller,state:controller.snapshot()});render(section);
 expect(find('transfer-password')).toBeUndefined();find('transfer-export').props.onPress();render(section);expect(service.exportLocalLearning).not.toHaveBeenCalled();
 find('transfer-password').props.onChangeText('synthetic-archive-secret');find('transfer-password-confirm').props.onChangeText('different-secret');render(section);find('transfer-password-submit').props.onPress();await settle();expect(service.exportLocalLearning).not.toHaveBeenCalled();
 find('transfer-password-cancel').props.onPress();render(section);expect(find('transfer-password')).toBeUndefined();
});
test('restore selects the file before showing a password and cancelled selection never opens or restores anything',async()=>{
 const service=require('../../src/accounts/learningTransferService');let resolve!:(value:any)=>void;service.selectLocalLearningFile.mockImplementationOnce(()=>new Promise(r=>resolve=r));const section=()=>LearningTransferSection({controller,state:controller.snapshot()});render(section);
 find('transfer-import').props.onPress();render(section);expect(service.selectLocalLearningFile).toHaveBeenCalledTimes(1);expect(find('transfer-password')).toBeUndefined();expect(service.restoreLocalLearning).not.toHaveBeenCalled();
 const selection={kind:'learning-file-selection'};resolve(selection);await settle();render(section);expect(find('transfer-password')).toBeDefined();expect(find('transfer-password-confirm')).toBeUndefined();
 find('transfer-password').props.onChangeText('synthetic-archive-secret');render(section);find('transfer-password-submit').props.onPress();find('transfer-password-submit').props.onPress();await settle();
 expect(service.restoreLocalLearning).toHaveBeenCalledTimes(1);expect(service.restoreLocalLearning).toHaveBeenCalledWith(controller,'synthetic-archive-secret',selection);
});
test('account switch while a picker is open discards its selection without asking for a password or restoring',async()=>{
 const service=require('../../src/accounts/learningTransferService');let resolve!:(value:any)=>void;service.selectLocalLearningFile.mockImplementationOnce(()=>new Promise(r=>resolve=r));const section=()=>LearningTransferSection({controller,state:controller.snapshot()});render(section);find('transfer-import').props.onPress();state={...state,generation:2};const selection={kind:'learning-file-selection'};resolve(selection);await settle();render(section);
 expect(service.forgetLocalLearningSelection).toHaveBeenCalledWith(selection);expect(service.restoreLocalLearning).not.toHaveBeenCalled();expect(find('transfer-password')).toBeUndefined();
});
