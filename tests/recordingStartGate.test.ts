import React from 'react';
import {RecorderPanel} from '../src/ui/RecorderPanel';
import {RecordingDraft} from '../src/services/recordingDraft';
let slots:any[]=[],cursor=0,cleanups:(()=>void)[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],(n:any)=>{slots[i]=typeof n==='function'?n(slots[i]):n;}];},useRef:(v:any)=>{const i=cursor++;return slots[i]??(slots[i]={current:v});},useEffect:(fn:()=>any)=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup); }}));
jest.mock('react-native',()=>({Text:'Text',View:'View',StyleSheet:{create:(v:any)=>v},Alert:{alert:jest.fn()}}));
jest.mock('../src/services/audioService',()=>({AudioService:{getRecordingState:jest.fn()}}));
jest.mock('../src/ui/AudioPlayback',()=>({AudioPlayback:'AudioPlayback'}));
jest.mock('../src/ui/primitives',()=>({ActionButton:'ActionButton'}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
beforeEach(()=>{slots=[];cursor=0;cleanups=[];jest.clearAllMocks();});
test('handled exhausted record and rerecord gates never acquire microphone, delete a retained file or display a recording failure',async()=>{
 const asset:any={id:'synthetic-retained',file_uri:'file:///synthetic-retained.m4a'},audio:any={startRecording:jest.fn(async()=>{}),stopPlayback:jest.fn(),stopRecordingAndVerify:jest.fn(async()=>asset)},remove=jest.fn(),draft=new RecordingDraft(audio,remove,'initial_story');
 await draft.start();await draft.stop();audio.startRecording.mockClear();audio.stopPlayback.mockClear();
 let resolve!:(v:boolean)=>void;const gate=jest.fn(()=>new Promise<boolean>(r=>resolve=r)),beforeStart=jest.fn();
 const tree=RecorderPanel({draft,state:draft.snapshot(),active:true,onRequestStart:gate,beforeStart});const start=nodes(tree).find(n=>n.props?.testID==='record-start');start.props.onPress();start.props.onPress();await settle();expect(gate).toHaveBeenCalledTimes(1);resolve(false);await settle();
 expect(audio.startRecording).not.toHaveBeenCalled();expect(audio.stopPlayback).not.toHaveBeenCalled();expect(beforeStart).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();expect(draft.snapshot()).toMatchObject({phase:'recorded',asset});expect(require('react-native').Alert.alert).not.toHaveBeenCalled();
});
test('allowed free recording runs the question guard then starts microphone exactly once',async()=>{
 const audio:any={startRecording:jest.fn(async()=>{}),stopPlayback:jest.fn()},draft=new RecordingDraft(audio,jest.fn(),'initial_story'),order:string[]=[];
 const tree=RecorderPanel({draft,state:draft.snapshot(),active:true,onRequestStart:async()=>{order.push('allowance');return true;},beforeStart:async()=>{order.push('question');}});const start=nodes(tree).find(n=>n.props?.testID==='record-start');start.props.onPress();start.props.onPress();await settle();expect(order).toEqual(['allowance','question']);expect(audio.startRecording).toHaveBeenCalledTimes(1);expect(draft.snapshot().phase).toBe('recording');
});


test.each(['hidden','unmounted'])('a late asynchronous start approval after %s cannot start the microphone',async mode=>{
 const audio:any={startRecording:jest.fn(async()=>{}),stopPlayback:jest.fn()},draft=new RecordingDraft(audio,jest.fn(),'initial_story');let resolve!:(v:boolean)=>void;const gate=()=>new Promise<boolean>(r=>resolve=r);
 const props={draft,state:draft.snapshot(),active:true,onRequestStart:gate},tree=RecorderPanel(props);nodes(tree).find(n=>n.props?.testID==='record-start').props.onPress();await settle();
 if(mode==='hidden'){cursor=0;RecorderPanel({...props,active:false});}else cleanups.forEach(fn=>fn());resolve(true);await settle();expect(audio.startRecording).not.toHaveBeenCalled();expect(draft.snapshot().phase).toBe('ready');
});

afterEach(()=>cleanups.forEach(fn=>fn()));
test('finishing a new answer saves once without pause, confirmation or automatic feedback',async()=>{
 const asset:any={id:'synthetic-stop',file_uri:'file:///synthetic-stop.m4a'};
 const audio:any={startRecording:jest.fn(async()=>{}),stopPlayback:jest.fn(),stopRecordingAndVerify:jest.fn(async()=>asset),pauseRecording:jest.fn(),getRecordingState:()=>({durationMillis:20000,isRecording:true,canRecord:true})};
 const remove=jest.fn(),draft=new RecordingDraft(audio,remove,'initial_story'),submit=jest.fn();await draft.start();
 const props={draft,state:draft.snapshot(),active:true,confirmStop:false,onSubmit:submit},tree=RecorderPanel(props);
 const stop=nodes(tree).find(n=>n.props?.testID==='record-stop');stop.props.onPress();stop.props.onPress();await settle();
 expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);expect(audio.pauseRecording).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();expect(submit).not.toHaveBeenCalled();
 expect(draft.snapshot()).toMatchObject({phase:'recorded',asset});cursor=0;
 const completed=RecorderPanel({...props,state:draft.snapshot()});expect(nodes(completed).some(n=>n.props?.testID==='stop-confirm-dialog')).toBe(false);
 expect(nodes(nodes(completed).find(n=>n.type==='AudioPlayback').props.compactActions).some(n=>n.props?.testID==='speaking-submit')).toBe(true);
});
