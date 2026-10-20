import React from 'react';
import {NativeModules} from 'react-native';
import {LocalDevelopmentApp} from '../../src/dev/LocalDevelopmentApp';
const mockDatabase=jest.fn(),mockOpen=jest.fn(),mockGuest=jest.fn();
const mockClose=jest.fn(async()=>{}),mockInvalidate=jest.fn();
const mockSession={invalidate:mockInvalidate,learning:{getAnswerItems:jest.fn(async()=>[])}};
const mockEffects:(()=>void|(()=>void))[]=[];
const mockSet=jest.fn();
jest.mock('react',()=>({...jest.requireActual('react'),useRef:(value:any)=>({current:value}),useEffect:(fn:any)=>mockEffects.push(fn),useState:()=>[null,mockSet]}));
jest.mock('react-native',()=>({NativeModules:{AppBuildInfo:{}},ActivityIndicator:'Spinner',Text:'Text',View:'View'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({SafeWindow:'SafeWindow'}));
jest.mock('../../src/data/database',()=>({getDatabase:()=>mockDatabase()}));
jest.mock('../../src/accounts/nativeVaultStorage',()=>({openNativeVaultRegistry:()=>mockOpen()}));
jest.mock('../../src/accounts/localVaultCoordinator',()=>({LocalVaultCoordinator:class{guest(){return mockGuest();}}}));
jest.mock('../../AppMain',()=>({AppContent:'AppContent'}));
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
beforeEach(()=>{
  jest.clearAllMocks();mockEffects.length=0;
  (globalThis as any).__DEV__=true;
  NativeModules.AppBuildInfo={isDebugBuild:true,localFastDevelopmentEnabled:true};
  mockDatabase.mockResolvedValue({});mockOpen.mockResolvedValue({registry:{},audio:{},close:mockClose});mockGuest.mockResolvedValue(mockSession);
});
test.each([
  [false,true,true],[true,false,true],[true,true,false],
])('closed native/development gate never opens or initializes any learning database (%s/%s/%s)',async(dev,debug,enabled)=>{
  (globalThis as any).__DEV__=dev;NativeModules.AppBuildInfo={isDebugBuild:debug,localFastDevelopmentEnabled:enabled};
  LocalDevelopmentApp();mockEffects.forEach(effect=>effect());await settle();
  expect(mockDatabase).not.toHaveBeenCalled();expect(mockOpen).not.toHaveBeenCalled();expect(mockGuest).not.toHaveBeenCalled();
});
test('local development opens only a guest capability and revokes/closes it on Fast Refresh unmount',async()=>{
  LocalDevelopmentApp();const clean=mockEffects[0]() as ()=>void;await settle();
  expect(mockGuest).toHaveBeenCalledTimes(1);expect(mockSet).toHaveBeenCalledWith(mockSession);
  clean();expect(mockInvalidate).toHaveBeenCalledTimes(1);expect(mockClose).toHaveBeenCalledTimes(1);
});
test('unmounted asynchronous guest result is never published and its storage is closed',async()=>{
  let finish!:(value:any)=>void;mockGuest.mockReturnValue(new Promise(resolve=>{finish=resolve;}));
  LocalDevelopmentApp();const clean=mockEffects[0]() as ()=>void;await settle();clean();finish(mockSession);await settle();
  expect(mockSet).not.toHaveBeenCalledWith(mockSession);expect(mockInvalidate).toHaveBeenCalled();expect(mockClose).toHaveBeenCalledTimes(1);
});
test('failed guest initialization closes opened storage without a legacy or authentication fallback',async()=>{
  mockGuest.mockRejectedValue(Error('UNAVAILABLE'));LocalDevelopmentApp();mockEffects[0]();await settle();
  expect(mockClose).toHaveBeenCalledTimes(1);expect(mockSet).toHaveBeenCalledWith(true);expect(mockGuest).toHaveBeenCalledTimes(1);
});