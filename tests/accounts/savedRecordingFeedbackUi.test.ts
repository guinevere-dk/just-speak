import React from 'react';
import {SavedRecordingFeedback} from '../../src/features/notes/SavedRecordingFeedback';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
let mockSlots:any[]=[],mockCursor=0,mockDeps:any[][]=[],mockEffectCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:((()=>void)|undefined)[]=[];
let mockDeferredDisclosure=false,mockApproved:(()=>Promise<void>)|undefined;
const mockProviders=jest.fn(()=>({transcriptionProvider:{},answerGenerationProvider:{},resultProvider:{}}));
jest.mock('react',()=>({...jest.requireActual('react'),useState:(value:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=value;return [mockSlots[i],(next:any)=>mockSlots[i]=typeof next==='function'?next(mockSlots[i]):next];},useRef:(value:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:value});},useEffect:(fn:()=>any,deps:any[])=>{const i=mockEffectCursor++,old=mockDeps[i];if(!old||deps.some((v,j)=>!Object.is(v,old[j]))){mockDeps[i]=deps;mockEffects.push(()=>{mockCleanup[i]?.();mockCleanup[i]=fn();});}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',Alert:{alert:jest.fn()}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',ui:{}}));
jest.mock('../../src/ui/AudioPlayback',()=>({AudioPlayback:'AudioPlayback'}));
jest.mock('../../src/ai/adapters/gatewayAiProvider',()=>({createGatewayAiProviders:(..._args:any[])=>mockProviders()}));
jest.mock('../../src/features/settings/AiDataDisclosure',()=>({useAiDisclosure:()=>({notice:null,run:async(work:()=>Promise<void>)=>{if(mockDeferredDisclosure)mockApproved=work;else await work();}})}));
let tree:any;const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const draw=(props:any)=>{mockCursor=0;mockEffectCursor=0;tree=SavedRecordingFeedback(props);mockEffects.splice(0).forEach(fn=>fn());};
const id=(value:string)=>nodes(tree).find(n=>n.props?.testID===value);
const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function fixture(remaining=3,pending=false){let active=true;const item={jobId:'learning_audio',stage:pending?'answer_pending':'prepared',readyToSave:false,archived:false};
 const learning={listSubmissions:jest.fn(async()=>pending?[item]:[]),prepareSavedAnswer:jest.fn(async()=>{learning.listSubmissions.mockResolvedValue([item]);return item.jobId;}),resumeSubmission:jest.fn(async()=>({note:{id:'note'},learningRecord:{id:'local_learning_audio'}}))};
 const vault={assertActive:()=>{if(!active)throw Error('VAULT_SESSION_STALE');},learning};
 const experience:any={controller:{vault,refresh:jest.fn(async()=>{}),beforeAnswer:jest.fn(async()=>{}),runAnswer:jest.fn(async(replay,action)=>{await experience.controller.beforeAnswer(replay);try{return await action();}finally{try{await experience.controller.refresh();}catch{}}})},state:{aiReady:true,phase:'ready',allowance:{remaining}}};
 const props={vault,recordId:'local_learning_audio',experience,active:true,registerLeaveGuard:jest.fn(),onSaved:jest.fn(),onPending:jest.fn(),onOpenProfile:jest.fn(),onOpenSubscription:jest.fn()};
 return {props,learning,experience,invalidate:()=>active=false};
}
const press=()=>id('saved-recording-feedback').props.onPress();
beforeEach(()=>{mockSlots=[];mockCursor=0;mockDeps=[];mockEffectCursor=0;mockEffects=[];mockCleanup=[];mockDeferredDisclosure=false;mockApproved=undefined;jest.clearAllMocks();});
afterEach(()=>mockCleanup.forEach(fn=>fn?.()));
test('mount is inert; first explicit request uses new-answer preflight and preserves the source record identity',async()=>{
 const f=fixture();draw(f.props);expect(f.learning.listSubmissions).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();press();press();await settle();
 expect(f.learning.prepareSavedAnswer).toHaveBeenCalledTimes(1);expect(f.learning.prepareSavedAnswer).toHaveBeenCalledWith('local_learning_audio');expect(f.experience.controller.beforeAnswer).toHaveBeenCalledWith(false);expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);expect(f.props.onSaved).toHaveBeenCalledWith('note','local_learning_audio');expect(f.props.onPending).toHaveBeenCalledTimes(1);
});
test('deferred disclosure cannot dispatch early and locks navigation during the eventual approved operation',async()=>{
 const f=fixture();mockDeferredDisclosure=true;let finish!:(v:any)=>void;f.learning.resumeSubmission.mockImplementation(()=>new Promise(r=>finish=r));draw(f.props);press();await settle();expect(f.learning.prepareSavedAnswer).not.toHaveBeenCalled();
 const work=mockApproved!();await settle();const guard=f.props.registerLeaveGuard.mock.calls.at(-1)![0];expect(await guard()).toBe(false);press();await settle();expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);
 finish({note:{id:'note'},learningRecord:{id:'local_learning_audio'}});await work;expect(await guard()).toBe(true);expect(f.props.onSaved).toHaveBeenCalledTimes(1);
});
test('new request at zero opens subscription only after navigation unlocks, with no job or provider dispatch',async()=>{
 const f=fixture(0);draw(f.props);const guard=f.props.registerLeaveGuard.mock.calls.at(-1)![0];let unlocked=false;f.props.onOpenSubscription.mockImplementation(()=>{unlocked=true;void guard().then((result:boolean)=>expect(result).toBe(true));});press();await settle();expect(unlocked).toBe(true);expect(f.learning.prepareSavedAnswer).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();
});
test('same pending request may recover its existing receipt at zero without granting fresh quota',async()=>{
 const f=fixture(0,true);draw(f.props);press();await settle();expect(f.props.onOpenSubscription).not.toHaveBeenCalled();expect(f.experience.controller.beforeAnswer).toHaveBeenCalledWith(true);expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);
});
test.each(['hidden','stale','unmounted'])('late disclosure approval on a %s screen cannot prepare or dispatch',async kind=>{
 const f=fixture();mockDeferredDisclosure=true;draw(f.props);press();await settle();if(kind==='hidden')draw({...f.props,active:false});if(kind==='stale')f.invalidate();if(kind==='unmounted')mockCleanup.forEach(fn=>fn?.());await mockApproved!();expect(f.learning.prepareSavedAnswer).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(f.props.onSaved).not.toHaveBeenCalled();
});
test('uncertain failure exposes recovery without claiming success or deleting the original',async()=>{
 const f=fixture();f.learning.resumeSubmission.mockRejectedValue(new GatewayError('ACCOUNT_RESULT_PENDING'));draw(f.props);press();await settle();draw(f.props);expect(id('saved-recording-feedback-message').props.children).toContain('새로 요청하지 않고');expect(f.props.onSaved).not.toHaveBeenCalled();expect(f.props.onPending).toHaveBeenCalledTimes(1);expect(f.experience.controller.refresh).toHaveBeenCalledTimes(1);
});
test.each(['disabled','consent','foreign'])('unavailable %s state provides an alternative without provider work',async mode=>{
 const f=fixture();if(mode==='disabled')f.experience.state.aiReady=false;
 if(mode==='consent')f.experience.state.phase='consent';
 if(mode==='foreign')(f.experience.controller as any).vault={};
 draw(f.props);press();await settle();draw(f.props);
 expect(f.learning.prepareSavedAnswer).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();
 if(mode==='consent')expect(f.props.onOpenProfile).toHaveBeenCalledTimes(1);
 else{expect(id('saved-recording-feedback')).toBeUndefined();expect(id('saved-feedback-open-profile')).toBeDefined();}
});
test('server balance refresh follows completion and an uncertain response; refresh failure cannot erase committed feedback',async()=>{
 const f=fixture();f.experience.controller.refresh.mockRejectedValue(Error('STATUS_READ_FAILED'));draw(f.props);press();await settle();expect(f.experience.controller.refresh).toHaveBeenCalledTimes(1);expect(f.props.onSaved).toHaveBeenCalledTimes(1);
});

test('a canonical restored recording at zero balance resumes its exact durable job rather than starting a new paid request',async()=>{
 const f=fixture(0,true),job='learning_tr_restored_audio';f.props.recordId='local_learning_tr_restored_audio';
 f.learning.listSubmissions.mockResolvedValue([{jobId:job,stage:'answer_pending',readyToSave:false,archived:false}]);f.learning.prepareSavedAnswer.mockResolvedValue(job);f.learning.resumeSubmission.mockResolvedValue({note:{id:'restored-note'},learningRecord:{id:f.props.recordId}});
 draw(f.props);press();await settle();expect(f.props.onOpenSubscription).not.toHaveBeenCalled();expect(f.experience.controller.beforeAnswer).toHaveBeenCalledWith(true);expect(f.learning.prepareSavedAnswer).toHaveBeenCalledWith(f.props.recordId);expect(f.learning.resumeSubmission).toHaveBeenCalledWith(job,expect.any(Object));expect(f.props.onSaved).toHaveBeenCalledWith('restored-note',f.props.recordId);
});

test('DEV presentation without an account experience stops before consent, local job preparation or any provider',async()=>{
 const f=fixture();draw({...f.props,experience:undefined});press();await settle();draw({...f.props,experience:undefined});expect(id('saved-recording-feedback-message').props.children).toBe('내 정보에서 계정 연결을 확인해 주세요.');expect(f.learning.listSubmissions).not.toHaveBeenCalled();expect(f.learning.prepareSavedAnswer).not.toHaveBeenCalled();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(f.props.onSaved).not.toHaveBeenCalled();
});
