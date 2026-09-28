import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import { QUALITY_SIGNAL_REASONS, QualitySignalReason } from '../../config/qualitySignal';
import { dismissQualityConsentPrompt, getQualityConsent, getQualitySignal, isRealAiResult, saveQualitySignal,
  setQualityConsent, uploadQualityCaseIfConsented } from '../../services/qualitySignalService';
import { ActionButton, ui } from '../../ui/primitives';
import { colors, radius, space } from '../../ui/theme';

export function FeedbackSignal({db,userId,recordId,answer}:{db:IDatabase;userId:string;recordId:string;answer:AnswerGenerationOutput|null}) {
  const [vote,setVote]=useState<boolean|null>(null),[reason,setReason]=useState<QualitySignalReason|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[showConsent,setShowConsent]=useState(false);
  useEffect(()=>{
    let mounted=true;setVote(null);setReason(null);setMessage('');setShowConsent(false);
    void Promise.all([getQualitySignal(db,recordId),getQualityConsent(db,userId)]).then(([signal,consent])=>{
      if(!mounted)return;
      setVote(signal?Boolean(signal.helpful):null);setReason(signal?.reason_code??null);
      setShowConsent(isRealAiResult(answer)&&consent.first_prompt_state==='pending');
    }).catch(()=>{});
    return()=>{mounted=false;};
  },[db,userId,recordId,answer?.provider_metadata?.provider]);
  if(!answer||answer.status!=='ready')return null;
  const save=async(helpful:boolean,selected:QualitySignalReason|null=null)=>{
    if(busy)return;setBusy(true);setMessage('');
    try{await saveQualitySignal(db,userId,recordId,helpful,selected);setVote(helpful);setReason(helpful?null:selected);setMessage('의견을 저장했어요.');}
    catch{setMessage('의견을 저장하지 못했어요. 학습 기록은 그대로예요.');}finally{setBusy(false);}
  };
  const allow=async()=>{if(busy)return;setBusy(true);try{await setQualityConsent(db,userId,true,false,'allowed');setShowConsent(false);void uploadQualityCaseIfConsented(db,userId,recordId);}finally{setBusy(false);}};
  const later=async()=>{if(busy)return;setBusy(true);try{await dismissQualityConsentPrompt(db,userId);setShowConsent(false);}finally{setBusy(false);}};
  return <View style={styles.wrap} testID="feedback-helpfulness">
    <Text style={ui.muted}>이 피드백 어땠나요?</Text>
    <View style={styles.actions}>
      <ActionButton label="도움됐어요" icon="thumbs-up" variant={vote===true?'primary':'secondary'} disabled={busy} onPress={()=>void save(true)} />
      <ActionButton label="아쉬워요" icon="thumbs-down" variant={vote===false?'primary':'secondary'} disabled={busy} onPress={()=>void save(false)} />
    </View>
    {vote===false?<View style={styles.reasonSheet} testID="quality-reason-sheet"><Text style={ui.muted}>가장 가까운 이유를 하나 골라 주세요.</Text>
      {Object.entries(QUALITY_SIGNAL_REASONS).map(([key,label])=><ActionButton key={key} label={label} variant={reason===key?'secondary':'quiet'} disabled={busy} onPress={()=>void save(false,key as QualitySignalReason)} />)}
    </View>:null}
    {message?<Text style={ui.muted} accessibilityLiveRegion="polite">{message}</Text>:null}
    {showConsent?<View style={styles.consentCard} testID="quality-first-use-consent">
      <Text style={ui.heading}>VERORY 개선에 도움을 주시겠어요?</Text>
      <Text style={ui.muted}>질문·전사·AI 피드백·평가를 비식별화하여 피드백 품질 개선에 활용할 수 있어요. 선택 사항이며 나중에 설정에서 바꿀 수 있어요.</Text>
      <View style={styles.actions}><ActionButton label="나중에" variant="quiet" disabled={busy} onPress={()=>void later()} /><ActionButton label="허용" variant="primary" disabled={busy} onPress={()=>void allow()} /></View>
    </View>:null}
  </View>;
}

const styles=StyleSheet.create({
  wrap:{gap:space.sm},actions:{flexDirection:'row',flexWrap:'wrap',gap:space.sm},
  reasonSheet:{gap:space.xs,backgroundColor:colors.soft,borderRadius:radius.md,padding:space.md},
  consentCard:{gap:space.sm,borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,backgroundColor:colors.surface},
});
