import React from 'react';
import {AppUpdateNotice} from '../../src/features/settings/AppUpdateSection';
import {trackUpdateRecording} from '../../src/services/updateRecordingGuard';
import {AppUpdateService} from '../../src/services/appUpdateService';
let view:any,tree:any,record:any,listener:()=>void,off:(()=>void)|undefined;
jest.mock('react',()=>({...jest.requireActual('react'),useSyncExternalStore:(_:unknown,get:()=>unknown)=>get()}));
jest.mock('react-native',()=>({Modal:'Modal',View:'View',Text:'Text',ScrollView:'ScrollView',AppState:{}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const id=(name:string)=>nodes(tree).find(n=>n.props?.testID===name);
const update=jest.fn(),store=jest.fn(async()=>{});
const draw=(blocked=false)=>{tree=AppUpdateNotice({updates:{state:view,service:{openStore:store}} as any,onUpdate:update,blocked});};
beforeEach(()=>{jest.clearAllMocks();view={phase:'ready',important:true,notify:true,presentation:'required',message:null,info:{available:true,versionCode:77}};record={phase:'ready',asset:null,committed:false};});
afterEach(()=>{off?.();off=undefined;});

test('important updates use an accessible modal with no dismiss action; Android back keeps the gate',()=>{
 draw();expect(tree.type).toBe('Modal');expect(id('app-update-required').props.visible).toBe(true);
 expect(nodes(tree).some(n=>n.props?.accessibilityViewIsModal)).toBe(true);
 expect(id('app-update-notice')).toBeUndefined();expect(JSON.stringify(tree)).not.toMatch(/나중에|닫기|취소/);
 tree.props.onRequestClose();expect(update).not.toHaveBeenCalled();draw();expect(id('app-update-required')).toBeDefined();
 id('app-update-required-install').props.onPress();expect(update).toHaveBeenCalledTimes(1);
});

test('feedback/purchase and an unsaved recording defer the modal until the work is safe',()=>{
 draw(true);expect(tree).toBeNull();draw(false);expect(id('app-update-required')).toBeDefined();
 off=trackUpdateRecording({snapshot:()=>record,subscribe:(fn:()=>void)=>{listener=fn;return()=>{};}} as any);
 for(const phase of ['starting','recording','paused','stopping']){record={...record,phase};listener();draw();expect(tree).toBeNull();}
 record={phase:'recorded',asset:{id:'synthetic-audio'},committed:false};listener();draw();expect(tree).toBeNull();
 record={...record,committed:true};listener();draw();expect(id('app-update-required')).toBeDefined();
});

test('normal updates stay in a nonblocking banner and use a secondary button',()=>{
 view.important=false;view.presentation='notice';draw();expect(id('app-update-required')).toBeUndefined();expect(id('app-update-notice')).toBeDefined();
 expect(id('app-update-notice-install').props.variant).toBe('secondary');expect(JSON.stringify(tree)).toContain('새 업데이트가 있어요.');
 expect(id('app-update-notice-blocked')).toBeUndefined();
 expect(id('app-update-notice-store')).toBeUndefined();
 draw(true);expect(id('app-update-notice-install').props.disabled).toBe(true);
 expect(id('app-update-notice-blocked').props.children).toContain('진행 중인 작업이 끝난 뒤');
 view.message='업데이트를 시작하지 못했어요. Play 스토어에서 확인해 주세요.';
 draw(false);
 expect(id('app-update-notice-store')).toBeDefined();
 id('app-update-notice-store').props.onPress();
 expect(store).toHaveBeenCalledTimes(1);
});

test('a confirmed mandatory gate survives Play cancellation and exposes only update recovery actions',async()=>{
 const native={check:jest.fn(async()=>({available:true,versionCode:77,priority:0,inProgress:false,downloaded:false,immediateAllowed:true})),start:jest.fn(async()=>'cancelled'),complete:jest.fn(),openStore:store};
 const service=new AppUpdateService(native,76,async()=>({version:1,importantVersionCode:77,notifyAll:true}));
 await service.check();view=service.snapshot();draw();expect(id('app-update-required')).toBeDefined();await service.update();
 view=service.snapshot();draw();expect(id('app-update-required')).toBeDefined();expect(id('app-update-required-message').props.children).toContain('취소');
 expect(id('app-update-required-store')).toBeDefined();service.close();
});

test('checking or installing disables repeat taps; a failed check keeps an existing required popup',()=>{
 for(const phase of ['checking','updating']){view.phase=phase;draw();expect(id('app-update-required-install').props.disabled).toBe(true);}
 view.phase='error';view.message='업데이트를 확인하지 못했어요. 다시 시도해 주세요.';draw();expect(id('app-update-required')).toBeDefined();expect(id('app-update-required-install').props.disabled).toBe(false);
 id('app-update-required-store').props.onPress();expect(store).toHaveBeenCalledTimes(1);
});

test('startup normal update uses modal with 지금 업데이트 and 나중에 하기',()=>{
 const later=jest.fn();
 view.important=false;view.presentation='notice';
 tree=AppUpdateNotice({updates:{state:view,service:{openStore:store}} as any,onUpdate:update,blocked:false,startup:true,onLater:later});
 expect(id('app-update-startup-notice')).toBeDefined();
 expect(id('app-update-notice')).toBeUndefined();
 id('app-update-startup-notice-install').props.onPress();expect(update).toHaveBeenCalledTimes(1);
 id('app-update-startup-notice-later').props.onPress();expect(later).toHaveBeenCalledTimes(1);
});

test('no eligible update has no banner or modal',()=>{view={...view,important:false,notify:false,info:null};draw();expect(tree).toBeNull();});
