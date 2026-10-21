import type {RecordingDraft} from './recordingDraft';

const drafts=new Set<object>(),listeners=new Set<()=>void>();
function setBlocked(owner:object,blocked:boolean){
 const before=drafts.size>0;if(blocked)drafts.add(owner);else drafts.delete(owner);
 if(before!==(drafts.size>0))listeners.forEach(fn=>fn());
}
/** Display deferral only. Never pauses, discards or saves user audio. */
export const updateRecordingBlocked=()=>drafts.size>0;
export const subscribeUpdateRecording=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function trackUpdateRecording(draft:Pick<RecordingDraft,'snapshot'|'subscribe'>){
 const sync=()=>{const state=draft.snapshot();setBlocked(draft,!['ready','recorded'].includes(state.phase)||!!state.asset&&!state.committed);};
 const off=draft.subscribe(sync);sync();
 return()=>{off();setBlocked(draft,false);};
}
