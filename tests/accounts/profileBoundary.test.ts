jest.mock('../../src/features/settings/AdminMonitorSection',()=>({AdminMonitorSection:'AdminMonitorSection'}));
import React from 'react';
import {StartupCover} from '../../src/features/profile/StartupCover';
import {AppUpdateBoundary} from '../../src/features/settings/AppUpdateBoundary';
import {AccountAppBoundary,AccountLoadingPage} from '../../src/accounts/AccountAppBoundary';
import {ProfileApp} from '../../src/features/profile/ProfileApp';
import {LoginStartScreen} from '../../src/features/profile/LoginStartScreen';
import {ProfileAccountSection} from '../../src/features/profile/ProfileAccountSection';
import {vaultFixture,accountA} from './fixture';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockStorage:any,mockAuth:any,mockActiveCursor=0;
const mockForbidden=jest.fn(()=>{throw Error('REMOTE_COMMERCE_FORBIDDEN');});
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useEffect:(fn:()=>any)=>{const i=mockCursor++;if(!(i in mockSlots)){mockSlots[i]=true;mockEffects.push(()=>{const off=fn();if(off)mockCleanups.push(off);});}},useSyncExternalStore:(_:any,get:()=>any)=>get()}));
jest.mock('react-native',()=>({NativeModules:{AppBuildInfo:{transferWorkspaceEnabled:true}},Platform:{OS:'android'},ToastAndroid:{show:jest.fn(),LONG:1},Text:'Text',View:'View',ActivityIndicator:'Spinner'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/accounts/transferWorkspaceNative',()=>({transferWorkspaceAllowed:()=>true}));
jest.mock('../../src/data/database',()=>({getDatabase:async()=>({})}));
jest.mock('../../src/accounts/nativeVaultStorage',()=>({openNativeVaultRegistry:async()=>mockStorage}));
jest.mock('../../src/accounts/firebaseAuthProvider',()=>({createNativeFirebaseAuthProvider:()=>mockAuth}));
jest.mock('../../src/services/audioService',()=>({AudioService:{stopPlayback:jest.fn()}}));
jest.mock('../../src/services/questionSpeechService',()=>({QuestionSpeechService:{stopQuestionSpeech:jest.fn(async()=>{})}}));
jest.mock('../../src/features/settings/AccountCommerceSection',()=>({AccountCommerceSection:(..._args:any[])=>mockForbidden()}));
jest.mock('../../src/features/settings/AccountSection',()=>({AccountSection:'AccountSection',authErrorCopy:()=>''}));
jest.mock('../../src/features/settings/LearningTransferSection',()=>({LearningTransferSection:'LearningTransferSection'}));
jest.mock('../../src/ui/primitives',()=>({Screen:'Screen',PageScroll:'PageScroll',ActionButton:'ActionButton',ui:{}}));
jest.mock('../../AppMain',()=>({AppContent:'AppContent'}));
let fixture:Awaited<ReturnType<typeof vaultFixture>>,tree:any;
const draw=(render:any)=>{mockCursor=0;tree=AccountAppBoundary({localProfile:true,serverEndpoint:{mode:'connection-canary'} as any,render});mockActiveCursor=mockCursor;mockEffects.splice(0).forEach(fn=>fn());};
const settle=async(render:any)=>{for(let i=0;i<12;i++){await new Promise(r=>setImmediate(r));draw(render);}};
const profileRoot=()=>{const gate=ProfileApp();expect(gate.type).toBe(AppUpdateBoundary);return gate.props.children({service:{},state:{}});};
const active=()=>{mockCursor=mockActiveCursor;return tree.type(tree.props);};
beforeEach(async()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];jest.clearAllMocks();fixture=await vaultFixture();mockStorage={...fixture.storage,close:async()=>{}};mockAuth={configured:async()=>false,onAuthChanged:()=>()=>{}};});
afterEach(()=>{mockCleanups.splice(0).forEach(fn=>fn());fixture.close();expect(mockForbidden).not.toHaveBeenCalled();});
test('normal profile root passes only local account mode and never a canary endpoint',()=>{
 mockCursor=0;tree=ProfileApp();expect(tree.type).toBe(AppUpdateBoundary);tree=tree.props.children({service:{},state:{}});expect(tree.type).toBe(AccountAppBoundary);expect(tree.props.localProfile).toBe(true);expect(tree.props.serverEndpoint).toBeUndefined();
});
test('unconfigured guest gets four-tab render and settings while commerce remains unmounted even with an endpoint',async()=>{
 const render=jest.fn(()=> 'ScopedTabs');draw(render);await settle(render);active();expect(render).toHaveBeenCalledTimes(1);
 const [session,section]=render.mock.calls[0] as unknown as any[];expect(section.type).toBe(ProfileAccountSection);expect(section.props.state.account).toBeNull();
 expect((await session.learning.getAnswerItems())[0].id).toBe('baseline');expect(section.props.controller).toBeDefined();
});
test('persisted SDK identity opens the existing restored owner directly without commerce or transfer setup',async()=>{
 await fixture.claim(accountA);const before=await fixture.snapshot(),hash=fixture.hash(),account={...accountA,email:'synthetic@example.invalid',emailVerified:true};
 mockAuth={configured:async()=>true,current:async()=>account,onAuthChanged:()=>()=>{}};
 const render=jest.fn(()=> 'ScopedTabs');draw(render);await settle(render);active();const [session,section]=render.mock.calls[0] as unknown as any[];
 expect(section.props.state.account).toBe(account);expect((await session.learning.getAnswerItems())[0].id).toBe('baseline');expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});


test.each(['verification','error'])('local profile %s guard selects recovery UI and never mounts learning tabs',async phase=>{
 const account={...accountA,email:'synthetic@example.invalid',emailVerified:phase!=='verification'};
 mockAuth={configured:async()=>true,current:async()=>{if(phase==='error')throw Error('SYNTHETIC_NETWORK_FAILURE');return account;},currentIdentity:async()=>account,onAuthChanged:()=>()=>{}};
 const before=await fixture.snapshot(),hash=fixture.hash(),render=jest.fn();draw(render);await settle(render);const page=active();
 const section=page.props.children;expect(section.type).toBe(ProfileAccountSection);expect(section.props.mode).toBe('recovery');expect(section.props.state.phase).toBe(phase);
 expect(render).not.toHaveBeenCalled();expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});


test('ordinary profile boundary claims guest records on first authorized login and reopens them after sign-out restoration',async()=>{
 let account:any=null;const signed={...accountA,email:'synthetic@example.invalid',emailVerified:true};
 mockAuth={configured:async()=>true,current:async()=>account,onAuthChanged:()=>()=>{},signOut:async()=>{account=null;},signInGoogleAuthorized:jest.fn(async()=>account=signed),signInGoogle:jest.fn()};
 const before=await fixture.snapshot(),hash=fixture.hash(),render=jest.fn(()=> 'ScopedTabs');draw(render);await settle(render);active();
 const firstPage=active();expect(firstPage.type).toBe(LoginStartScreen);const firstSection=firstPage.props.accountSection,controller=firstSection.props.controller;
 expect(await fixture.storage.registry.guestRecordCount()).toBe(1);
 await controller.signInGoogle();active();const [session,section]=render.mock.calls.at(-1) as unknown as any[];
 expect(section.props.state.account).toBe(signed);expect((await session.learning.getAnswerItems())[0].id).toBe('baseline');
 expect(mockAuth.signInGoogleAuthorized).toHaveBeenCalledTimes(1);expect(mockAuth.signInGoogle).not.toHaveBeenCalled();
 expect(require('react-native').ToastAndroid.show).not.toHaveBeenCalled();
 await controller.logout();await controller.restore();active();expect(await controller.snapshot().session.learning.getAnswerItems()).toEqual([]);
 account=signed;await controller.restore();active();expect((await controller.snapshot().session.learning.getAnswerItems())[0].id).toBe('baseline');expect(require('react-native').ToastAndroid.show).not.toHaveBeenCalled();
 expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});


test('subscription login requests reach only the provider-dialog counter and stale generation requests are ignored',async()=>{
 const render=jest.fn(()=> 'ScopedTabs');draw(render);await settle(render);active();
 let [,section,,,access]=render.mock.calls.at(-1) as unknown as any[];expect(section.props.loginRequest).toBe(0);
 const request=access.requestLogin;request();active();[,section]=render.mock.calls.at(-1) as unknown as any[];expect(section.props.loginRequest).toBe(1);
 const snapshot=access.controller.snapshot(),read=jest.spyOn(access.controller,'snapshot').mockReturnValue({...snapshot,generation:snapshot.generation+1});request();active();[,section]=render.mock.calls.at(-1) as unknown as any[];expect(section.props.loginRequest).toBe(0);read.mockRestore();
 active();[,section]=render.mock.calls.at(-1) as unknown as any[];expect(section.props.loginRequest).toBe(1);expect(access.controller.snapshot().account).toBeNull();
});
test('profile composition forwards the boundary login request to ordinary tabs without invoking it',()=>{
 mockCursor=0;tree=profileRoot();const requestLogin=jest.fn(),session={snapshot:{ownerKey:'synthetic-authenticated-owner'}},access={controller:{},state:{account:{displayName:'Synthetic learner',email:'synthetic@example.invalid',uid:'not-for-display'}},requestLogin};
 const services=tree.props.render(session,null,1,null,access),tabs=services.props.children(undefined);
 expect(tabs.props.initialTab).toBe('speaking');expect(tabs.props.onRequestLogin).toBe(requestLogin);expect(tabs.props.accountIdentity).toEqual({displayName:'Synthetic learner',email:'synthetic@example.invalid'});expect(requestLogin).not.toHaveBeenCalled();
});


test('production profile entry requires login and never mounts services or learning for a guest or mismatched owner',()=>{
 mockCursor=0;tree=profileRoot();const render=tree.props.render,requestLogin=jest.fn(),controller={},session={snapshot:{ownerKey:'guest'}};
 for(const account of [null,{displayName:'Synthetic learner',email:'synthetic@example.invalid'}]){
  const page=render(session,null,1,null,{controller,state:{account},requestLogin});expect(page.type).toBe(LoginStartScreen);expect(page.props.accountSection.type).toBe(ProfileAccountSection);expect(page.props.accountSection.props.mode).toBe('welcome');expect(page.props.accountSection.props.controller).toBe(controller);
 }
 expect(requestLogin).not.toHaveBeenCalled();
});

test('login-first composition preserves existing guest records through first login, logout and same-account restoration',async()=>{
 mockCursor=0;const composition=profileRoot().props.render;mockSlots=[];mockCursor=0;mockEffects=[];
 let account:any=null;const signed={...accountA,email:'synthetic@example.invalid',emailVerified:true};
 mockAuth={configured:async()=>true,current:async()=>account,onAuthChanged:()=>()=>{},signOut:async()=>{account=null;},signInGoogleAuthorized:jest.fn(async()=>account=signed),signInGoogle:jest.fn()};
 const before=await fixture.snapshot(),hash=fixture.hash(),render=jest.fn(composition);draw(render);await settle(render);const first=active();expect(first.type).toBe(LoginStartScreen);expect(render).not.toHaveBeenCalled();
 const controller=first.props.accountSection.props.controller;await controller.signInGoogle();active();expect(render.mock.results.at(-1)!.value.type).not.toBe(LoginStartScreen);expect((await controller.snapshot().session.learning.getAnswerItems())[0].id).toBe('baseline');
 await controller.logout();expect(active().type).toBe(LoginStartScreen);expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
 account=signed;await controller.restore();active();expect(render.mock.results.at(-1)!.value.type).not.toBe(LoginStartScreen);expect((await controller.snapshot().session.learning.getAnswerItems())[0].id).toBe('baseline');expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});

test('ordinary account settings omit enrollment diagnostics and retain only account actions',()=>{
 mockCursor=0;const app=profileRoot();const state:any={phase:'ready',generation:1,session:{snapshot:{ownerKey:'account-a'}},account:{emailVerified:true}};
 const access:any={controller:{},state,requestLogin:jest.fn()};const services:any=app.props.render(state.session,null,1,'account-actions',access);
 const content=services.props.children(undefined);const sections=content.props.settingsSection(jest.fn()).props.children;
 expect(sections).toHaveLength(4);expect(sections[1].type).toBe('AdminMonitorSection');expect(sections[2]).toBe('account-actions');expect(sections[3].props.menuRow).toBe(true);
});

test('deletion backup shortcut opens only the same active account backup route and ignores an old generation',()=>{
 const session:any={snapshot:{ownerKey:'account-a'}},state:any={phase:'ready',generation:1,session,account:{emailVerified:true}};let now=state;const controller:any={snapshot:()=>now};const access:any={controller,state,requestLogin:jest.fn()};
 mockCursor=0;let app=profileRoot();let services:any=app.props.render(session,null,1,null,access);let content=services.props.children(undefined);const shortcut=content.props.settingsSection(jest.fn()).props.children[3].props.onOpenBackup;shortcut();
 mockCursor=0;app=profileRoot();services=app.props.render(session,null,1,null,access);const backup=services.props.children(undefined);expect(backup.type.name).toBe('AccountBackupScreen');expect(backup.props.controller).toBe(controller);expect(backup.props.state.session).toBe(session);backup.props.onBack();
 now={...state,generation:2,session:{}};shortcut();mockCursor=0;app=profileRoot();services=app.props.render(session,null,1,null,access);content=services.props.children(undefined);expect(content.type).toBe('AppContent');
});

test('deletion subscription shortcut routes only the current account to billing settings without a server call',()=>{
 const session:any={snapshot:{ownerKey:'account-a'}},state:any={phase:'ready',generation:1,session,account:{emailVerified:true}};let now=state;const controller:any={snapshot:()=>now},access:any={controller,state,requestLogin:jest.fn()},openBilling=jest.fn();
 mockCursor=0;const app=profileRoot(),services=app.props.render(session,null,1,null,access),content=services.props.children(undefined),action=content.props.settingsSection(openBilling).props.children[3].props.onOpenBilling;
 expect(openBilling).not.toHaveBeenCalled();action();expect(openBilling).toHaveBeenCalledTimes(1);now={...state,generation:2,session:{}};action();expect(openBilling).toHaveBeenCalledTimes(1);
});

test('logged-out password authentication preserves an unkeyed login root through loading and failure without rendering learning',async()=>{
 let fail!:(e:any)=>void;mockAuth={configured:async()=>true,current:async()=>null,onAuthChanged:()=>()=>{},signInEmail:jest.fn(()=>new Promise((_,r)=>fail=r))};
 const before=await fixture.snapshot(),hash=fixture.hash(),render=jest.fn();draw(render);await settle(render);const initial=active(),controller=initial.props.accountSection.props.controller;
 expect(initial.type).toBe(LoginStartScreen);expect(initial.key).toBeNull();const pending=controller.signInEmail('reviewer@example.invalid','synthetic-input');
 const loading=active();expect(loading.type).toBe(LoginStartScreen);expect(loading.key).toBeNull();expect(loading.props.accountSection.key).toBeNull();expect(controller.snapshot().session).toBeNull();
 await new Promise(r=>setImmediate(r));fail(new (require('../../src/accounts/authProvider').AccountAuthError)('AUTH_FAILED'));await expect(pending).rejects.toMatchObject({code:'AUTH_FAILED'});
 const recovered=active();expect(recovered.type).toBe(LoginStartScreen);expect(recovered.key).toBeNull();expect(recovered.props.accountSection.type).toBe(initial.props.accountSection.type);expect(render).not.toHaveBeenCalled();expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});

 test('account restoration uses the shared first-stage cover without mounting learning',()=>{const page=AccountLoadingPage();expect(page.type).toBe(StartupCover);expect(page.props.stage).toBe('account');});

test('explicit offline entry opens stored answer notes while a normal verified entry starts speaking',()=>{
 mockCursor=0;const app=profileRoot(),session:any={snapshot:{ownerKey:'account-a'}},access:any={controller:{},state:{account:{emailVerified:true}},requestLogin:jest.fn()};
 const services=app.props.render(session,null,1,null,access);
 expect(services.props.children({state:{phase:'error'}}).props.initialTab).toBe('notes');
 expect(services.props.children({state:{phase:'ready'}}).props.initialTab).toBe('speaking');
});
