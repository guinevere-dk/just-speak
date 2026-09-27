import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { AnswerGenerationOutput } from '../../ai/contracts';
import { IDatabase } from '../../data/databaseInterface';
import { NEGATIVE_REASONS, NegativeReason } from '../../config/closedBeta';
import { completeBetaAnswer, getBetaVote, sendBetaSignal } from '../../services/betaParticipationService';
import { ActionButton, ui } from '../../ui/primitives';

export function FeedbackSignal({db,recordId,answer}:{db:IDatabase;recordId:string;answer:AnswerGenerationOutput|null}) {
  const [vote,setVote]=useState<boolean|null>(null),[reason,setReason]=useState<NegativeReason|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const ref=answer?.beta_evaluation;
  useEffect(()=>{
    let mounted=true;setVote(null);setReason(null);setMessage('');
    if(ref && answer) void (async()=>{await completeBetaAnswer(db,recordId,answer);const data=await getBetaVote(ref);if(mounted){setVote(data.helpful);setReason(data.reason);}})().catch(()=>{});
    return()=>{mounted=false;};
  },[db,recordId,ref?.id]);
  if(!ref) return null;
  const save=async(helpful:boolean,selected:NegativeReason|null=null)=>{
    if(busy)return;setBusy(true);setMessage('');
    try{await sendBetaSignal(ref,{kind:'vote',helpful,reason:selected});setVote(helpful);setReason(selected);setMessage('의견을 저장했어요.');}
    catch{setMessage('의견을 보내지 못했어요. 학습 기록은 그대로예요.');}finally{setBusy(false);}
  };
  return <View style={{gap:8}} testID="feedback-helpfulness">
    <Text style={ui.muted}>이 피드백이 도움됐나요?</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      <ActionButton label="도움됐어요" icon="thumbs-up" variant={vote===true?'primary':'secondary'} disabled={busy} onPress={()=>void save(true)} />
      <ActionButton label="아쉬워요" icon="thumbs-down" variant={vote===false?'primary':'secondary'} disabled={busy} onPress={()=>void save(false)} />
    </View>
    {vote===false?<View style={{gap:4}}><Text style={ui.muted}>이유를 남겨 주세요 (선택)</Text>
      {Object.entries(NEGATIVE_REASONS).map(([key,label])=><ActionButton key={key} label={label} variant={reason===key?'secondary':'quiet'} disabled={busy} onPress={()=>void save(false,key as NegativeReason)} />)}
    </View>:null}
    {message?<Text style={ui.muted} accessibilityLiveRegion="polite">{message}</Text>:null}
  </View>;
}
