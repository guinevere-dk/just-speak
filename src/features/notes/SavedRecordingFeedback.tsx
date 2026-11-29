import {FeedbackBugReport} from '../story/FeedbackBugReport';
import {feedbackFailure} from '../story/feedbackFailure';
import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import type {VaultSession} from '../../accounts/localVaultCoordinator';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {RegisterLeaveGuard} from '../../services/recordingDraft';
import {resumeQueuedSubmission} from '../../services/submissionRecoveryService';
import {recoveryCopy} from '../story/SubmissionRecoveryPanel';
import {useAiDisclosure} from '../settings/AiDataDisclosure';
import {ActionButton,ui} from '../../ui/primitives';

/** Explicit action only. Same audio/job survives retry and restart; no auto dispatch. */
export function SavedRecordingFeedback({vault,recordId,experience,active,registerLeaveGuard,onSaved,onPending,onOpenProfile,onOpenSubscription}:{vault:VaultSession;recordId:string;experience?:AccountExperienceHandle;active:boolean;registerLeaveGuard:RegisterLeaveGuard;onSaved:(noteId:string,recordId:string)=>void;onPending:()=>void;onOpenProfile:()=>void;onOpenSubscription:()=>void}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failureCode,setFailureCode]=useState('FEEDBACK_UNAVAILABLE'),[failureAction,setFailureAction]=useState<'account'|'recover'|'keep'>('keep');
 const alive=useRef(true),locked=useRef(false),requested=useRef(false),view=useRef({active}),disclosure=useAiDisclosure(false,true);view.current={active};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[vault,recordId]);
 useEffect(()=>{registerLeaveGuard(async()=>!locked.current&&!requested.current);return()=>registerLeaveGuard(null);},[registerLeaveGuard]);
 const current=()=>{try{vault.assertActive();return alive.current&&view.current.active;}catch{return false;}};
 const request=async()=>{
  if(locked.current||requested.current||!current())return;
  if(!experience||experience.controller.vault!==vault){setFailureCode('AUTH_REQUIRED');setFailureAction('account');setMessage('내 정보에서 계정 연결을 확인해 주세요.');return;}
  if(experience.state.phase==='consent'){onOpenProfile();return;}
  if(!experience.state.aiReady){setFailureCode('SERVICE_NOT_READY');setFailureAction('account');setMessage('지금은 AI 코칭을 이용할 수 없어요. 녹음은 안전하게 보관돼요.');return;}
  requested.current=true;
  try{await disclosure.run(async()=>{
    if(locked.current||!current())return;
    locked.current=true;setBusy(true);setMessage('');let subscribe=false;
    try{
      // A durable retry may resolve an already charged result at zero balance.
      const pending=(await vault.learning.listSubmissions(true)).some(item=>item.jobId==='learning_'+recordId.slice('local_learning_'.length));
      if(!current())return;
      if(!pending&&experience.state.allowance?.remaining===0){subscribe=true;return;}
      const job=await vault.learning.prepareSavedAnswer(recordId);
      try{const result=await resumeQueuedSubmission(vault,job,experience,false);if(current())onSaved(result.note.id,result.learningRecord.id);}
      finally{if(current())onPending();}
    }catch(error){if(current()){setFailureAction(feedbackFailure(error).action);setFailureCode(feedbackFailure(error).code);setMessage(recoveryCopy(error));}}
    finally{
      locked.current=false;if(current())setBusy(false);
      if(subscribe&&current()){requested.current=false;onOpenSubscription();}
    }
  });}catch(error){if(current()){setFailureAction(feedbackFailure(error).action);setFailureCode(feedbackFailure(error).code);setMessage(recoveryCopy(error));}}
  finally{requested.current=false;}

 };
 return <View>{!message?<ActionButton testID="saved-recording-feedback" label="AI 코칭 받기" busy={busy} disabled={!active} onPress={()=>void request()}/>:null}{message?<Text testID="saved-recording-feedback-message" accessibilityRole="alert" style={ui.body}>{message}</Text>:null}{message&&failureAction==='account'?<ActionButton testID="saved-feedback-open-profile" label="계정·이용 상태 확인" variant="secondary" onPress={onOpenProfile}/>:null}{message&&failureAction==='recover'?<ActionButton testID="saved-feedback-open-pending" label="기존 결과 확인" variant="secondary" onPress={onPending}/>:null}{message?<FeedbackBugReport reporter={experience?.controller} screen="saved-feedback" code={failureCode} contextKey={recordId}/>:null}{disclosure.notice}</View>;
}
