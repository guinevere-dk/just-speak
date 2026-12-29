import type {RegisterLeaveGuard} from '../../services/recordingDraft';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,Text,View} from 'react-native';
import {DocumentHeader} from '../../components/ui';
import {ActionButton,PageScroll,Screen,ui} from '../../ui/primitives';
import {AudioPlayback} from '../../ui/AudioPlayback';
import type {VaultSession} from '../../accounts/localVaultCoordinator';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {SubmissionSummary} from '../../services/submissionJournal';
import type {AudioAsset} from '../../domain/types';
import {resumeQueuedSubmission,retryQueuedSubmission} from '../../services/submissionRecoveryService';
import {useAiDisclosure} from '../settings/AiDataDisclosure';
import {space} from '../../ui/theme';
import {submissionStatus} from './submissionStatus';
import {FeedbackBugReport} from './FeedbackBugReport';
import {feedbackFailure,FeedbackFailure} from './feedbackFailure';

/** Existing owner job only; archive keeps every recording and never starts a replacement request. */
export function SubmissionRecoveryPanel({vault,items,experience,active=true,inNotes=false,initialFailure,onOpenProfile,onSaved,onChanged,onBack,registerLeaveGuard}:{vault:VaultSession;items:SubmissionSummary[];experience?:AccountExperienceHandle;active?:boolean;inNotes?:boolean;
 initialFailure?:unknown;onOpenProfile?:()=>void;registerLeaveGuard?:RegisterLeaveGuard;onSaved:(noteId:string,recordId:string)=>void;onChanged:()=>void;onBack:()=>void}){
 const [busy,setBusy]=useState(false),[failure,setFailure]=useState<FeedbackFailure|null>(initialFailure?feedbackFailure(initialFailure):null),[audio,setAudio]=useState<{job:string;asset:AudioAsset}|null>(null),[checkedEmpty,setCheckedEmpty]=useState<Record<string,boolean>>({});
 const alive=useRef(true),locked=useRef(false),requested=useRef(false),view=useRef({active}),disclosure=useAiDisclosure(false,true);view.current={active};
 useEffect(()=>{if(!active||!registerLeaveGuard)return;registerLeaveGuard(async()=>!locked.current&&!requested.current);return()=>registerLeaveGuard(null);},[active,registerLeaveGuard]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[vault]);
 const current=()=>{try{vault.assertActive();return alive.current;}catch{return false;}};
 const run=async(work:()=>Promise<void>,clearFailure=false)=>{
  if(locked.current||!view.current.active||!current())return;locked.current=true;setBusy(true);if(clearFailure)setFailure(null);
  try{await work();}catch(error){if(current())setFailure(feedbackFailure(error));}
  finally{locked.current=false;if(current())setBusy(false);}
 };
 const resume=async(item:SubmissionSummary)=>{
  if(locked.current||requested.current||!view.current.active||!current())return;requested.current=true;
  const work=()=>run(async()=>{
   try{
    const result=await resumeQueuedSubmission(vault,item.jobId,experience,item.readyToSave);
    if(current()){onChanged();if(view.current.active)onSaved(result.note.id,result.learningRecord.id);}
   }catch(err){
    if(current()&&!item.readyToSave)setCheckedEmpty(prev=>({...prev,[item.jobId]:true}));
    throw err;
   }
  },true);
  try{if(item.readyToSave)await work();else await disclosure.run(work);}finally{requested.current=false;}
 };
 const retry=async(item:SubmissionSummary)=>{
  if(locked.current||requested.current||!view.current.active||!current())return;requested.current=true;
  const work=()=>run(async()=>{
   const result=await retryQueuedSubmission(vault,item.jobId,experience);
   if(current()){onChanged();if(view.current.active)onSaved(result.note.id,result.learningRecord.id);}
  },true);
  try{if(item.readyToSave)await work();else await disclosure.run(work);}finally{requested.current=false;}
 };
 const archive=async(item:SubmissionSummary)=>{
  if(locked.current||requested.current||!view.current.active||!current())return;
  let done=false;
  await run(async()=>{await vault.learning.archiveSubmission(item.jobId);done=true;});
  if(done&&current()&&view.current.active){onChanged();onBack();}
 };
 const discard=(item:SubmissionSummary)=>{
  if(locked.current||requested.current||!view.current.active||!current())return;
  Alert.alert('보관한 녹음 삭제','AI 코칭을 완료하지 않은 녹음을 목록에서 삭제할까요?\n삭제한 녹음은 복구할 수 없어요.',[
   {text:'취소',style:'cancel'},
   {text:'삭제',style:'destructive',onPress:async()=>{
    let done=false;
    await run(async()=>{await vault.learning.discardSubmission(item.jobId);done=true;});
    if(done&&current()&&view.current.active){onChanged();onBack();}
   }},
  ]);
 };
 return <Screen focus testID="submission-recovery">
  <DocumentHeader safeAreaTop={false} title={failure?'코칭 확인':'보관된 답변'} onBack={onBack} disabled={busy}/>
  <PageScroll>
  {items.map(item=>{
   const checked=Boolean(checkedEmpty[item.jobId]);
   const showResume=!item.archived&&(item.readyToSave||(!checked&&(!failure||failure.action==='recover')));
   const showRetry=!item.readyToSave&&(item.archived||checked||(failure!==null&&failure.action!=='recover'));
   return <View key={item.jobId} style={[ui.section,{gap:space.md}]} testID={'submission-'+item.jobId}>
    <Text style={ui.heading}>{item.topic}</Text>
    <View testID="submission-status-facts" style={{gap:space.xs}}>{submissionStatus(item).map((text,index)=><Text key={text} testID={'submission-status-'+index} style={index===2?ui.body:ui.muted}>{text}</Text>)}</View>
    {failure?<Text testID="submission-failure-message" style={ui.body}>{failure.message}</Text>:null}
    {failure?.action==='recover'?<Text testID="submission-recovery-message" style={ui.muted}>새로 요청하지 않고 기존 결과를 확인해요.</Text>:null}
    {!item.archived?<>
     {showResume?<ActionButton testID={'submission-resume-'+item.jobId} label={item.readyToSave?'저장된 결과 열기':['prepared','answer_prepared'].includes(item.stage)?'이어서 처리':'기존 결과 확인'} busy={busy} onPress={()=>void resume(item)}/>:null}
     {showRetry?<ActionButton testID={'submission-retry-'+item.jobId} label="AI 코칭 다시 요청" busy={busy} variant="primary" onPress={()=>void retry(item)}/>:null}
     {failure?.action==='account'&&onOpenProfile?<ActionButton testID="submission-open-profile" label="계정·이용 상태 확인" disabled={busy} onPress={onOpenProfile}/>:null}
     {!inNotes?<ActionButton testID={'submission-archive-'+item.jobId} label="답변노트에 보관" disabled={busy} variant="quiet" onPress={()=>archive(item)}/>:null}
    </>:<>
     {!item.readyToSave?<ActionButton testID={'submission-retry-'+item.jobId} label="AI 코칭 다시 요청" busy={busy} variant="primary" onPress={()=>void retry(item)}/>:null}
     {!inNotes||item.readyToSave?<ActionButton testID={'submission-reopen-'+item.jobId} label="기존 작업 확인" disabled={busy} variant={item.readyToSave?'secondary':'quiet'} onPress={()=>void run(async()=>{await vault.learning.reopenSubmission(item.jobId);if(current())onChanged();})}/>:null}
    </>}
    <ActionButton testID={'submission-audio-'+item.jobId} label="녹음 듣기" disabled={busy} variant="secondary" onPress={()=>void run(async()=>{const asset=await vault.learning.getSubmissionAudio(item.jobId);if(current())setAudio({job:item.jobId,asset});})}/>
    <ActionButton testID={'submission-discard-'+item.jobId} label="보관한 녹음 삭제" disabled={busy} variant="quiet" onPress={()=>discard(item)}/>
    {audio?.job===item.jobId?<AudioPlayback asset={audio.asset} active={active} authorize={()=>vault.learning.getSubmissionAudio(item.jobId)}/>:null}
    <FeedbackBugReport reporter={experience?.controller} screen="submission-recovery" code={failure?.code??(item.readyToSave?'LOCAL_SAVE_PENDING':'RESULT_PENDING')} contextKey={item.jobId}/>
   </View>;
  })}
 {disclosure.notice}
 </PageScroll></Screen>;
}
export function recoveryCopy(error:unknown){return feedbackFailure(error).message;}
