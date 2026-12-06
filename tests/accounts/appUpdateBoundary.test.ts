import React from 'react';
import {AppUpdateBoundary,UPDATE_STARTUP_WAIT_MS} from '../../src/features/settings/AppUpdateBoundary';
import {AppUpdateNotice,useAppUpdates} from '../../src/features/settings/AppUpdateSection';
import {StartupCover} from '../../src/features/profile/StartupCover';
let mockSlots:any[]=[],mockCursor=0,mockEffects:{index:number;fn:()=>any;deps?:any[]}[]=[],mockInstances:any[]=[],tree:any;
let mockNative:any,mockPolicy:any;
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(value:any)=>{const index=mockCursor++;if(!(index in mockSlots))mockSlots[index]=value;return [mockSlots[index],(next:any)=>{mockSlots[index]=typeof next==='function'?next(mockSlots[index]):next;}];},
 useRef:(value:any)=>{const index=mockCursor++;return mockSlots[index]??(mockSlots[index]={current:value});},
 useEffect:(fn:()=>any,deps?:any[])=>{const index=mockCursor++,old=mockSlots[index];if(!old||!deps||deps.some((v,i)=>!Object.is(v,old.deps?.[i]))){mockEffects.push({index,fn,deps});}}
}));
jest.mock('react-native',()=>({AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))},View:'View',Text:'Text',Modal:'Modal',ScrollView:'ScrollView'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ui:{}}));
jest.mock('../../src/config/appVersion',()=>({getAppBuildInfo:()=>({buildNumber:77})}));
jest.mock('../../src/services/appUpdateService',()=>{
 const actual=jest.requireActual('../../src/services/appUpdateService');
 return {...actual,nativeAppUpdatePort:()=>mockNative,AppUpdateService:jest.fn().mockImplementation((port:any,installed:number)=>{const service=new actual.AppUpdateService(port,installed,async()=>mockPolicy);mockInstances.push(service);return service;})};
});
const info={available:true,versionCode:78,priority:0,inProgress:false,downloaded:false,immediateAllowed:true};
const draw=(render:()=>any)=>{mockCursor=0;tree=render();for(const effect of mockEffects.splice(0)){mockSlots[effect.index]?.cleanup?.();mockSlots[effect.index]={deps:effect.deps,cleanup:effect.fn()};}return tree;};
const settle=async(render:()=>any)=>{for(let i=0;i<8;i++){await Promise.resolve();draw(render);}};
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
beforeEach(()=>{jest.useFakeTimers();mockSlots=[];mockCursor=0;mockEffects=[];mockInstances=[];jest.clearAllMocks();mockPolicy={version:1,importantVersionCode:78,notifyAll:true};mockNative={check:jest.fn(async()=>info),start:jest.fn(async()=>'cancelled'),complete:jest.fn(async()=>{}),openStore:jest.fn(async()=>{})};});
afterEach(()=>{mockSlots.forEach(slot=>slot?.cleanup?.());jest.clearAllTimers();jest.useRealTimers();});

test('important update is presented before account/vault/allowance children can mount',async()=>{
 const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});
 draw(render);expect(tree.type).toBe(StartupCover);expect(tree.props.stage).toBe('update');expect(account).not.toHaveBeenCalled();
 await settle(render);expect(account).not.toHaveBeenCalled();expect(mockNative.check).toHaveBeenCalledTimes(1);
 const notice=nodes(tree).find(node=>node.type===AppUpdateNotice);expect(notice.props.updates.state.presentation).toBe('required');
 jest.advanceTimersByTime(UPDATE_STARTUP_WAIT_MS+1);draw(render);expect(account).not.toHaveBeenCalled();
 notice.props.onUpdate();await settle(render);expect(mockNative.start).toHaveBeenCalledTimes(1);expect(account).not.toHaveBeenCalled();
 expect(nodes(tree).find(node=>node.type===AppUpdateNotice)).toBeDefined();
});

test('normal update prompts on startup screen and releases account startup when dismissed, sharing the launch service',async()=>{
 mockPolicy.importantVersionCode=0;const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});
 draw(render);expect(account).not.toHaveBeenCalled();await settle(render);
 expect(account).not.toHaveBeenCalled();
 const notice=nodes(tree).find(node=>node.type===AppUpdateNotice);
 expect(notice).toBeDefined();expect(notice.props.startup).toBe(true);expect(notice.props.updates.state.presentation).toBe('notice');
 jest.advanceTimersByTime(UPDATE_STARTUP_WAIT_MS+1);draw(render);expect(account).not.toHaveBeenCalled();
 notice.props.onLater();draw(render);
 expect(account).toHaveBeenCalled();const updates=account.mock.calls.at(-1)![0] as any;
 expect(updates.service).toBe(mockInstances[0]);expect(updates.state.presentation).toBe('notice');expect(mockNative.check).toHaveBeenCalledTimes(1);
 // Mounting Settings/AppContent as a consumer cannot create a second owner or close this one.
 const ownerSlots=mockSlots;mockSlots=[];const close=jest.spyOn(updates.service,'close');draw(()=>useAppUpdates(updates));
 expect(tree).toBe(updates);expect(mockInstances).toHaveLength(1);expect(mockNative.check).toHaveBeenCalledTimes(1);
 mockSlots.forEach(slot=>slot?.cleanup?.());expect(close).not.toHaveBeenCalled();mockSlots=ownerSlots;
});

test('no update releases account startup immediately and shares the same launch service',async()=>{
 mockPolicy.importantVersionCode=0;mockNative.check.mockResolvedValue({...info,available:false,versionCode:0});
 const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});
 draw(render);expect(account).not.toHaveBeenCalled();await settle(render);
 expect(account).toHaveBeenCalled();const updates=account.mock.calls.at(-1)![0] as any;
 expect(updates.service).toBe(mockInstances[0]);expect(updates.state.presentation).toBeNull();expect(mockNative.check).toHaveBeenCalledTimes(1);
});

test('an unavailable Play bridge or failed check does not trap account startup',async()=>{
 mockNative=null;const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});draw(render);await settle(render);expect(account).toHaveBeenCalled();expect(mockInstances[0].snapshot().phase).toBe('unavailable');
});

test('a startup read failure releases account startup without a fabricated update',async()=>{
 mockNative.check.mockRejectedValue(Error('offline'));const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});draw(render);await settle(render);
 expect(account).toHaveBeenCalled();expect(mockInstances[0].snapshot()).toMatchObject({phase:'error',presentation:null});expect(nodes(tree).some(node=>node.type===AppUpdateNotice)).toBe(false);
});

test('a stalled launch check has a bounded wait and cannot add a late mandatory popup during use',async()=>{
 let finish!:(v:any)=>void;mockNative.check.mockImplementation(()=>new Promise(resolve=>finish=resolve));
 const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});draw(render);await settle(render);expect(account).not.toHaveBeenCalled();
 jest.advanceTimersByTime(UPDATE_STARTUP_WAIT_MS);draw(render);expect(account).toHaveBeenCalled();
 finish(info);await settle(render);expect(mockInstances[0].snapshot()).toMatchObject({important:true,presentation:null});
 expect(nodes(tree).some(node=>node.type===AppUpdateNotice)).toBe(false);expect(mockNative.start).not.toHaveBeenCalled();
});

test('later manual checks keep an already admitted account mounted',async()=>{
 mockNative.check.mockResolvedValue({...info,available:false,versionCode:0});const account=jest.fn((_updates:any)=>'account'),render=()=>AppUpdateBoundary({children:account});draw(render);await settle(render);expect(account).toHaveBeenCalled();
 const service=mockInstances[0];let finish!:(v:any)=>void;mockNative.check.mockImplementation(()=>new Promise(resolve=>finish=resolve));const checking=service.check(true);draw(render);expect(tree.props.children).toBe('account');
 finish(info);await checking;await settle(render);expect(service.snapshot().presentation).toBeNull();expect(tree.props.children).toBe('account');
});