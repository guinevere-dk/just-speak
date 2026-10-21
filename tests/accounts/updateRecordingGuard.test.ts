import {trackUpdateRecording,subscribeUpdateRecording,updateRecordingBlocked} from '../../src/services/updateRecordingGuard';
import {RecordingDraft} from '../../src/services/recordingDraft';
const tracked:(()=>void)[]=[];
afterEach(()=>{tracked.splice(0).forEach(off=>off());expect(updateRecordingBlocked()).toBe(false);});
test('all draft owners must be safe before a required update can interrupt; cleanup releases only its owner',()=>{
 const record={phase:'paused',asset:null,committed:false};const a={snapshot:()=>record,subscribe:()=>()=>{}},b={...a};
 const changed=jest.fn(),unsub=subscribeUpdateRecording(changed);tracked.push(unsub);
 const offA=trackUpdateRecording(a as any),offB=trackUpdateRecording(b as any);tracked.push(offA,offB);
 expect(updateRecordingBlocked()).toBe(true);offA();expect(updateRecordingBlocked()).toBe(true);offB();expect(updateRecordingBlocked()).toBe(false);expect(changed).toHaveBeenCalledTimes(2);
});
test('tracking a real draft never discards audio and waits until its recorded result is committed',async()=>{
 const asset:any={id:'synthetic',file_uri:'file:///synthetic-test-audio.m4a',category:'initial_story',duration_ms:1000};
 const audio={startRecording:jest.fn(async()=>{}),pauseRecording:jest.fn(async()=>{}),resumeRecording:jest.fn(async()=>{}),discardRecording:jest.fn(async()=>{}),stopRecordingAndVerify:jest.fn(async()=>asset),stopPlayback:jest.fn()};
 const remove=jest.fn(async()=>{}),draft=new RecordingDraft(audio,remove,'initial_story');tracked.push(trackUpdateRecording(draft));
 expect(updateRecordingBlocked()).toBe(false);await draft.start();expect(updateRecordingBlocked()).toBe(true);
 await draft.pause();expect(updateRecordingBlocked()).toBe(true);await draft.stop();expect(updateRecordingBlocked()).toBe(true);
 draft.markCommitted();expect(updateRecordingBlocked()).toBe(false);expect(draft.snapshot().asset).toBe(asset);
 expect(remove).not.toHaveBeenCalled();expect(audio.discardRecording).not.toHaveBeenCalled();
});
