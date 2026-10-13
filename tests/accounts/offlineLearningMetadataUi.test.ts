import React from 'react';
import App from '../../App';
import {OfflineLearningMetadataScreen} from '../../src/features/settings/OfflineLearningMetadataScreen';
import {METADATA_TABLES} from '../../src/accounts/learningMetadata';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockWrites=0,mockMainLoads=0;
const mockNative:any={AppBuildInfo:{localLearningMetadataPreviewEnabled:true,isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,developmentAccountCanaryEnabled:true},LearningMetadata:{inspect:jest.fn()}};
jest.mock('react',()=>({...jest.requireActual('react'),useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return [mockSlots[i],(next:any)=>{mockWrites++;mockSlots[i]=next;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useEffect:(effect:()=>any)=>{const i=mockCursor++;if(!(i in mockSlots)){mockSlots[i]=true;mockEffects.push(()=>{const c=effect();if(c)mockCleanups.push(c);});}}}));
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative.AppBuildInfo;},get LearningMetadata(){return mockNative.LearningMetadata;}},View:'View',Text:'Text'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',Screen:'Screen',SafeWindow:'SafeWindow',ui:{}}));
jest.mock('../../AppMain',()=>{mockMainLoads++;return {default:'Main',AppContent:jest.fn()};});
const nodes=(v:any):any[]=>v&&typeof v==='object'?(Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)]):[];
let tree:any;const onContinue=jest.fn();
const render=(allowed=true)=>{mockCursor=0;tree=OfflineLearningMetadataScreen({allowed,onContinue});mockEffects.splice(0).forEach(e=>e());};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();render();};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockWrites=0;onContinue.mockClear();mockNative.LearningMetadata.inspect.mockReset();});
afterEach(()=>mockCleanups.splice(0).forEach(c=>c()));
test('cold preview does not evaluate main app/auth/storage imports; only explicit continuation loads normal app',()=>{
  const result=App();expect(mockMainLoads).toBe(0);expect(nodes(result).some(n=>n.type===OfflineLearningMetadataScreen)).toBe(true);expect(mockNative.LearningMetadata.inspect).not.toHaveBeenCalled();
  nodes(result).find(n=>n.type===OfflineLearningMetadataScreen).props.onContinue();mockCursor=0;App();expect(mockMainLoads).toBe(1);
});
test('requested preview with incomplete native flags remains on disabled page',()=>{
  const old=mockNative.AppBuildInfo;mockNative.AppBuildInfo={...old,developmentAccountCanaryEnabled:false};
  const result=App();expect(nodes(result).find(n=>n.type===OfflineLearningMetadataScreen).props.allowed).toBe(false);mockNative.AppBuildInfo=old;
});
test('missing metadata bridge or missing build info cannot route an opted-in preview into normal app',()=>{
  const old=mockNative.LearningMetadata;mockNative.LearningMetadata=undefined;
  expect(nodes(App()).find(n=>n.type===OfflineLearningMetadataScreen).props.allowed).toBe(false);
  mockCursor=0;mockNative.LearningMetadata={previewEnabled:true,inspect:jest.fn()};const flags=mockNative.AppBuildInfo;mockNative.AppBuildInfo=undefined;
  expect(nodes(App()).find(n=>n.type===OfflineLearningMetadataScreen).props.allowed).toBe(false);mockNative.AppBuildInfo=flags;mockNative.LearningMetadata=old;
});
test('inspection is explicit, suppresses repeat taps and prevents leaving during pending read',async()=>{
  let resolve!:(v:any)=>void;mockNative.LearningMetadata.inspect.mockReturnValue(new Promise(r=>resolve=r));render();expect(mockNative.LearningMetadata.inspect).not.toHaveBeenCalled();
  const inspect=find('metadata-inspect').props.onPress;inspect();inspect();find('metadata-continue').props.onPress();render();expect(mockNative.LearningMetadata.inspect).toHaveBeenCalledTimes(1);expect(onContinue).not.toHaveBeenCalled();expect(find('metadata-continue').props.disabled).toBe(true);
  resolve({schema:8,counts:Object.fromEntries(METADATA_TABLES.map(t=>[t,0])),noteProfiles:0,noteFamilies:0,wordbook:null,referencedAssets:0,referencedAudio:{files:0,totalBytes:0,maxFileBytes:0,missing:0,unsafe:0},storedAudio:{files:0,totalBytes:0,maxFileBytes:0,missing:0,unsafe:0}});await settle();expect(nodes(tree).some(n=>n.type.name==='LearningMetadataNumbers')).toBe(true);find('metadata-continue').props.onPress();expect(onContinue).toHaveBeenCalledTimes(1);
});
test('permission failure does not expose raw error/path or invent zero counts; late result after unmount does not write',async()=>{
  mockNative.LearningMetadata.inspect.mockRejectedValue(Error('/private/path EACCES'));render();find('metadata-inspect').props.onPress();await settle();expect(find('metadata-unavailable')).toBeDefined();expect(JSON.stringify(tree)).not.toContain('/private/path');expect(find('metadata-numbers')).toBeUndefined();
  let reject!:(e:any)=>void;mockNative.LearningMetadata.inspect.mockReturnValue(new Promise((_,r)=>reject=r));find('metadata-inspect').props.onPress();mockCleanups.splice(0).forEach(c=>c());const writes=mockWrites;reject(Error('private'));for(let i=0;i<10;i++)await Promise.resolve();expect(mockWrites).toBe(writes);
});
