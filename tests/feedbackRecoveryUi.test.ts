import React from 'react';
import {SpeakingFeedbackRevealModal} from '../src/features/story/SpeakingFeedbackRevealModal';
let mockSlots:any[]=[],mockCursor=0,mockDeps:any[][]=[],mockEffectCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:((()=>void)|undefined)[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(value:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=value;return [mockSlots[i],(next:any)=>mockSlots[i]=typeof next==='function'?next(mockSlots[i]):next];},
 useRef:(value:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:value});},useMemo:(fn:any)=>fn(),
 useEffect:(fn:()=>any,deps:any[])=>{const i=mockEffectCursor++,old=mockDeps[i];if(!old||deps.some((v,j)=>!Object.is(v,old[j]))){mockDeps[i]=deps;mockEffects.push(()=>{mockCleanup[i]?.();mockCleanup[i]=fn();});}}
}));
jest.mock('react-native',()=>({View:'View',Text:'Text',Modal:'Modal',ScrollView:'ScrollView',ActivityIndicator:'Spinner',StyleSheet:{create:(s:any)=>s},useWindowDimensions:()=>({width:320,height:640,fontScale:1.8}),
 AccessibilityInfo:{isReduceMotionEnabled:async()=>true,addEventListener:()=>({remove(){}})},
 Animated:{Value:class{setValue(){}interpolate(){return 1;}stopAnimation(){}},View:'AnimatedView',timing:()=>({start:(done:any)=>done?.()}),sequence:()=>({start:(done:any)=>done?.()})}}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:24,bottom:24,left:0,right:0})}));
jest.mock('../src/features/story/FeedbackBugReport',()=>({FeedbackBugReport:'FeedbackBugReport'}));
jest.mock('../src/ui/primitives',()=>({ActionButton:'ActionButton'}));
jest.mock('../src/features/notes/TranscriptStage',()=>({TranscriptStage:'TranscriptStage'}));
jest.mock('../src/features/notes/FloatingCoachingCard',()=>({FloatingCoachingCard:'FloatingCoachingCard'}));
const mockData=jest.fn(),mockState=jest.fn(),mockComplete=jest.fn(),mockStart=jest.fn(),mockProgress=jest.fn();
jest.mock('../src/services/feedbackRevealService',()=>({...jest.requireActual('../src/services/feedbackRevealService'),getFeedbackRevealAnswerData:(...a:any[])=>mockData(...a),getFeedbackRevealState:(...a:any[])=>mockState(...a),completeFeedbackReveal:(...a:any[])=>mockComplete(...a),startFeedbackReveal:(...a:any[])=>mockStart(...a),saveFeedbackRevealProgress:(...a:any[])=>mockProgress(...a)}));
const record={noteId:'synthetic-note',recordId:'synthetic-record',transcript:'Synthetic transcript.',answerGenerationJson:'{}'};
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
let tree:any;const draw=(props:any)=>{mockCursor=0;mockEffectCursor=0;tree=SpeakingFeedbackRevealModal(props);mockEffects.splice(0).forEach(fn=>fn());return tree;};
const settle=async(props:any)=>{for(let i=0;i<8;i++){await Promise.resolve();draw(props);}};
const id=(value:string)=>nodes(tree).find(n=>n.props?.testID===value);
const props=()=>({db:{} as any,userId:'synthetic-owner',pending:{noteId:record.noteId,recordId:record.recordId},onCompleted:jest.fn(),onDefer:jest.fn()});
beforeEach(()=>{mockSlots=[];mockCursor=0;mockDeps=[];mockEffects=[];mockCleanup=[];jest.clearAllMocks();mockState.mockResolvedValue({progress_index:0,feedback_reveal_started_at:null,feedback_reveal_completed_at:null});});
afterEach(()=>mockCleanup.forEach(fn=>fn?.()));

test('read rejection offers preserved notes and a bug report without an ineffective retry',async()=>{
 mockData.mockRejectedValue(Error('SYNTHETIC_READ_FAILURE'));const p=props();draw(p);await settle(p);
 expect(id('feedback-read-retry')).toBeUndefined();expect(id('feedback-read-defer')).toBeDefined();
 expect(nodes(tree).some(n=>n.type==='FeedbackBugReport')).toBe(true);
 id('feedback-read-defer').props.onPress();expect(p.onDefer).toHaveBeenCalledTimes(1);
 expect(mockData).toHaveBeenCalledTimes(1);expect(p.onCompleted).not.toHaveBeenCalled();expect(mockComplete).not.toHaveBeenCalled();expect(mockProgress).not.toHaveBeenCalled();expect(mockStart).not.toHaveBeenCalled();
});
test.each([null,{...record,noteId:'foreign-note'}])('missing or mismatched record has safe defer and Android Back exits without completion',async value=>{
 mockData.mockResolvedValue(value);const p=props();draw(p);await settle(p);expect(id('feedback-read-retry')).toBeUndefined();
 id('feedback-read-defer').props.onPress();nodes(tree).find(n=>n.type==='Modal').props.onRequestClose();expect(p.onDefer).toHaveBeenCalledTimes(2);
 expect(p.onCompleted).not.toHaveBeenCalled();expect(mockComplete).not.toHaveBeenCalled();expect(mockProgress).not.toHaveBeenCalled();expect(mockStart).not.toHaveBeenCalled();
 expect(nodes(tree).some(n=>n.type==='ScrollView')).toBe(true);
});
test('late completed read after owner change cannot route into another account',async()=>{
 let finish!:(v:any)=>void;mockData.mockImplementationOnce(()=>new Promise(resolve=>finish=resolve)).mockResolvedValue(null);
 mockState.mockResolvedValueOnce({progress_index:0,feedback_reveal_completed_at:'synthetic-complete'});const p=props();draw(p);
 const next={...p,userId:'synthetic-other-owner',pending:{noteId:'other-note',recordId:'other-record'}};draw(next);finish(record);await settle(next);
 expect(p.onCompleted).not.toHaveBeenCalled();expect(id('feedback-read-defer')).toBeDefined();expect(mockStart).not.toHaveBeenCalled();
});
test('an already committed completion opens the note without writing it again',async()=>{
 mockData.mockResolvedValue(record);mockState.mockResolvedValue({progress_index:0,feedback_reveal_completed_at:'synthetic-complete'});
 const p=props();draw(p);await settle(p);expect(p.onCompleted).toHaveBeenCalledTimes(1);expect(p.onCompleted).toHaveBeenCalledWith(record.noteId,record.recordId);expect(mockComplete).not.toHaveBeenCalled();expect(mockStart).not.toHaveBeenCalled();
});
test.each([false,true])('saved feedback opens directly, restoring coaching=%s without a second start button',async started=>{
 mockData.mockResolvedValue(record);mockStart.mockResolvedValue(undefined);
 if(started)mockState.mockResolvedValue({progress_index:0,feedback_reveal_started_at:'synthetic-start',feedback_reveal_completed_at:null});
 const p=props();draw(p);await settle(p);
 expect(mockStart).toHaveBeenCalledTimes(started?0:1);expect(id('feedback-preview-start')).toBeUndefined();
 expect(nodes(tree).some(n=>n.type==='FloatingCoachingCard')).toBe(true);
 expect(nodes(tree).find(n=>n.type==='TranscriptStage').props.plain).toBe(true);
 expect(mockComplete).not.toHaveBeenCalled();expect(p.onCompleted).not.toHaveBeenCalled();
});

 test('double advance commits once and a late completion cannot navigate after owner change',async()=>{
  jest.useFakeTimers();try{
   mockData.mockResolvedValue(record);mockStart.mockResolvedValue(undefined);let finish!:(v:any)=>void;mockComplete.mockImplementationOnce(()=>new Promise(r=>finish=r));
   const p=props();draw(p);await settle(p);jest.runOnlyPendingTimers();draw(p);
   const advance=nodes(tree).find(n=>n.type==='FloatingCoachingCard').props.onAdvance;advance();advance();await settle(p);expect(mockComplete).toHaveBeenCalledTimes(1);
   const next={...p,userId:'another-owner',pending:{recordId:'other-record',noteId:'other-note'}};mockData.mockResolvedValue(null);draw(next);finish(undefined);await settle(next);expect(p.onCompleted).not.toHaveBeenCalled();
  }finally{jest.useRealTimers();}
 });
