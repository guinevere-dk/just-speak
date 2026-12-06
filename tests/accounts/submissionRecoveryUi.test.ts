import React from 'react';
import {SubmissionRecoveryPanel} from '../../src/features/story/SubmissionRecoveryPanel';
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
const draw=(props:any)=>{mockCursor=0;mockEffectCursor=0;tree=SubmissionRecoveryPanel(props);mockEffects.splice(0).forEach(fn=>fn());};
const id=(value:string)=>nodes(tree).find(n=>n.props?.testID===value);
const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
function fixture(readyToSave=false,archived=false){let active=true;const learning={resumeSubmission:jest.fn(async()=>({note:{id:'note'},learningRecord:{id:'learning_audio'}})),retrySubmission:jest.fn(async()=>({note:{id:'note'},learningRecord:{id:'learning_audio'}})),archiveSubmission:jest.fn(async()=>{}),reopenSubmission:jest.fn(async()=>{}),discardSubmission:jest.fn(async()=>{}),getSubmissionAudio:jest.fn(async()=>({id:'audio',file_uri:'file:///synthetic/audio.m4a'}))};
 const vault={assertActive:()=>{if(!active)throw Error('VAULT_SESSION_STALE');},learning};
 const experience:any={controller:{vault,refresh:jest.fn(async()=>{}),beforeAnswer:jest.fn(async()=>{}),runAnswer:jest.fn(async(replay,action)=>{await experience.controller.beforeAnswer(replay);try{return await action();}finally{try{await experience.controller.refresh();}catch{}}})}};
 const props={vault,experience,items:[{jobId:'learning_audio',question:'Synthetic?',topic:'Home',createdAt:'synthetic',readyToSave,archived}],active:true,onSaved:jest.fn(),onChanged:jest.fn(),onBack:jest.fn(),registerLeaveGuard:jest.fn()};
 (learning as any).listSubmissions=jest.fn(async()=>props.items);
 return {props,learning:learning as typeof learning&{listSubmissions:jest.Mock},experience,invalidate:()=>active=false};
}
beforeEach(()=>{mockSlots=[];mockCursor=0;mockDeps=[];mockEffectCursor=0;mockEffects=[];mockCleanup=[];mockDeferredDisclosure=false;mockApproved=undefined;jest.clearAllMocks();});
afterEach(()=>mockCleanup.forEach(fn=>fn?.()));

test('mount is network-free; local cached save needs no account refresh and double taps coalesce while navigation is blocked',async()=>{
 const f=fixture(true);let finish!:(v:any)=>void;f.learning.resumeSubmission.mockImplementation(()=>new Promise(r=>finish=r));draw(f.props);
 expect(mockProviders).not.toHaveBeenCalled();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();
 const press=id('submission-resume-learning_audio').props.onPress;press();press();await settle();
 expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);expect(f.experience.controller.beforeAnswer).not.toHaveBeenCalled();
 const guard=f.props.registerLeaveGuard.mock.calls.at(-1)![0] as any;expect(await guard()).toBe(false);
 finish({note:{id:'note'},learningRecord:{id:'learning_audio'}});await settle();expect(await guard()).toBe(true);expect(f.props.onSaved).toHaveBeenCalledTimes(1);expect(mockProviders).not.toHaveBeenCalled();
});

test('deferred disclosure approval retains operation locking and uses replay authorization even at zero balance',async()=>{
 const f=fixture();mockDeferredDisclosure=true;let finish!:(v:any)=>void;f.learning.resumeSubmission.mockImplementation(()=>new Promise(r=>finish=r));draw(f.props);
 id('submission-resume-learning_audio').props.onPress();await settle();expect(f.experience.controller.beforeAnswer).not.toHaveBeenCalled();
 const work=mockApproved!();await settle();expect(f.experience.controller.beforeAnswer).toHaveBeenCalledWith(true);expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);
 const guard=f.props.registerLeaveGuard.mock.calls.at(-1)![0] as any;expect(await guard()).toBe(false);
 id('submission-resume-learning_audio').props.onPress();await settle();expect(f.learning.resumeSubmission).toHaveBeenCalledTimes(1);
 finish({note:{id:'note'},learningRecord:{id:'learning_audio'}});await work;expect(f.props.onSaved).toHaveBeenCalledTimes(1);
});

test('account invalidation during refresh prevents any result fetch or stale navigation',async()=>{
 const f=fixture();let release!:()=>void;f.experience.controller.beforeAnswer.mockImplementation(()=>new Promise<void>(r=>release=r));draw(f.props);id('submission-resume-learning_audio').props.onPress();await settle();
 f.invalidate();release();await settle();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(f.props.onSaved).not.toHaveBeenCalled();
});

test('uncertain recovery is shown as pending with no success callback or automatic archive',async()=>{
 const f=fixture();f.learning.resumeSubmission.mockRejectedValue(new GatewayError('ACCOUNT_RESULT_PENDING'));draw(f.props);id('submission-resume-learning_audio').props.onPress();await settle();draw(f.props);
 expect(id('submission-recovery-message').props.children).toContain('새로 요청하지 않고');expect(f.props.onSaved).not.toHaveBeenCalled();expect(f.learning.archiveSubmission).not.toHaveBeenCalled();
});

test('explicit archive preserves the job and returns without another confirmation; hidden callbacks remain fenced',async()=>{
 const f=fixture();draw(f.props);const press=id('submission-archive-learning_audio').props.onPress;press();await settle();
 expect(f.learning.archiveSubmission).toHaveBeenCalledTimes(1);expect(f.props.onBack).toHaveBeenCalledTimes(1);
 draw({...f.props,active:false});press();await settle();expect(f.learning.archiveSubmission).toHaveBeenCalledTimes(1);
});

test('archived work can be reopened and its recording authorized without dispatching AI',async()=>{
 const f=fixture(false,true);draw(f.props);expect(id('submission-resume-learning_audio')).toBeUndefined();id('submission-reopen-learning_audio').props.onPress();await settle();expect(f.learning.reopenSubmission).toHaveBeenCalledWith('learning_audio');expect(f.props.onChanged).toHaveBeenCalledTimes(1);
 id('submission-audio-learning_audio').props.onPress();await settle();draw(f.props);const player=nodes(tree).find(n=>n.type==='AudioPlayback');expect(player).toBeDefined();await player.props.authorize();expect(f.learning.getSubmissionAudio).toHaveBeenCalledTimes(2);expect(mockProviders).not.toHaveBeenCalled();
});


test('a stale cached-only UI flag cannot authorize provider work when durable results are missing',async()=>{
 const f=fixture(true);f.learning.listSubmissions.mockResolvedValue([{...f.props.items[0],readyToSave:false}]);draw(f.props);id('submission-resume-learning_audio').props.onPress();await settle();draw(f.props);
 expect(f.experience.controller.beforeAnswer).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();expect(id('submission-recovery-message').props.children).toContain('새로 요청하지 않고');
});

test('an experience for a different vault cannot refresh credentials or recover this owner job',async()=>{
 const f=fixture();(f.experience.controller as any).vault={other:true};draw(f.props);id('submission-resume-learning_audio').props.onPress();await settle();
 expect(f.experience.controller.beforeAnswer).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();
});

test('terminal failure keeps original audio and never restores an ineffective resume after listening',async()=>{
 const f=fixture(),p={...f.props,initialFailure:new GatewayError('INVALID_UPSTREAM_OUTPUT')};draw(p);await settle();draw(p);
 expect(id('submission-failure-message').props.children).toContain('녹음은 안전하게 보관되며');
 expect(id('submission-resume-learning_audio')).toBeUndefined();id('submission-audio-learning_audio').props.onPress();await settle();draw(p);
 expect(nodes(tree).some(n=>n.type==='AudioPlayback')).toBe(true);expect(id('submission-resume-learning_audio')).toBeUndefined();expect(f.learning.resumeSubmission).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();
});

test('pending item hides retry until existing result check fails, then swaps check for primary retry',async()=>{
 const f=fixture(false,false);draw(f.props);
 expect(id('submission-resume-learning_audio')).toBeDefined();
 expect(id('submission-retry-learning_audio')).toBeUndefined();
 f.learning.resumeSubmission.mockRejectedValue(new GatewayError('ACCOUNT_RESULT_PENDING'));
 id('submission-resume-learning_audio').props.onPress();await settle();draw(f.props);
 expect(id('submission-resume-learning_audio')).toBeUndefined();
 const retryBtn=id('submission-retry-learning_audio');
 expect(retryBtn).toBeDefined();
 expect(retryBtn.props.variant).toBe('primary');
});

test('archived/failed submission can be manually retried via retrySubmission with fresh authorization',async()=>{
 const f=fixture(false,true);draw(f.props);
 const retryBtn=id('submission-retry-learning_audio');
 expect(retryBtn).toBeDefined();
 retryBtn.props.onPress();await settle();
 expect(f.experience.controller.beforeAnswer).toHaveBeenCalledWith(false);
 expect(f.learning.retrySubmission).toHaveBeenCalledTimes(1);
 expect(f.props.onSaved).toHaveBeenCalledWith('note','learning_audio');
});

test('discard prompts confirmation and deletes stored submission on confirm',async()=>{
 const {Alert}=require('react-native');
 const f=fixture(false,true);
 f.props.items=[f.props.items[0],{...f.props.items[0],jobId:'second_audio'}];
 let allowLeave:()=>Promise<boolean>=async()=>true;
 f.props.registerLeaveGuard.mockImplementation((fn:(()=>Promise<boolean>)|null)=>{allowLeave=fn??(async()=>true);});
 const safeBack=jest.fn(async()=>{expect(await allowLeave()).toBe(true);});
 f.props.onBack=safeBack;
 draw(f.props);
 const discardBtn=id('submission-discard-learning_audio');
 expect(discardBtn).toBeDefined();
 discardBtn.props.onPress();
 expect(Alert.alert).toHaveBeenCalledTimes(1);
 const buttons=Alert.alert.mock.calls[0][2];
 const confirm=buttons.find((b:any)=>b.style==='destructive');
 expect(f.learning.discardSubmission).not.toHaveBeenCalled();
 await confirm.onPress();await settle();
 expect(f.learning.discardSubmission).toHaveBeenCalledWith('learning_audio');
 expect(f.props.onChanged).toHaveBeenCalledTimes(1);
 expect(safeBack).toHaveBeenCalledTimes(1);
});

test('inNotes hides redundant archive button on pending items and reopen button on non-ready archived items',()=>{
 const pending=fixture(false,false);draw({...pending.props,inNotes:true});
 expect(id('submission-archive-learning_audio')).toBeUndefined();
 expect(id('submission-resume-learning_audio')).toBeDefined();
 expect(id('submission-discard-learning_audio')).toBeDefined();

 const archived=fixture(false,true);draw({...archived.props,inNotes:true});
 expect(id('submission-reopen-learning_audio')).toBeUndefined();
 expect(id('submission-retry-learning_audio')).toBeDefined();
 expect(id('submission-audio-learning_audio')).toBeDefined();
 expect(id('submission-discard-learning_audio')).toBeDefined();
});
