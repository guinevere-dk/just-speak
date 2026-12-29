import React, { useEffect, useState } from 'react';
import { Alert, Modal, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DocumentHeader } from '../../components/ui';
import { ActionButton, PageScroll, SafeWindow, Screen, ui } from '../../ui/primitives';
import { BETA_PARTICIPATION_NOTICE, BETA_TERMS_VERSION, BetaParticipationStatus } from '../../config/closedBeta';
import { acceptBetaParticipation, getBetaParticipation, onBetaChange, withdrawBetaParticipation } from '../../services/betaParticipationService';
import { findGatewayError } from '../../ai/contracts/gatewayError';

export function BetaConsentNotice({visible,busy,onAccept,onDecline}:{visible:boolean;busy:boolean;onAccept:()=>void;onDecline:()=>void}) {
  return <Modal visible={visible} onRequestClose={()=>{if(!busy)onDecline();}} animationType="slide">
    <SafeAreaProvider><SafeWindow><Screen><DocumentHeader safeAreaTop={false} title="무료 베타 참여 안내" onBack={()=>{if(!busy)onDecline();}} disabled={busy}/><PageScroll>
      <Text style={ui.heading}>무료 베타에 참여해 주세요</Text>
      <Text style={ui.body}>{BETA_PARTICIPATION_NOTICE}</Text>
      <Text style={ui.muted}>참여 약관 버전 {BETA_TERMS_VERSION} · AI 서비스 처리 안내는 첫 전송 전에 별도로 확인합니다.</Text>
      <ActionButton label="동의하고 베타 시작" onPress={onAccept} busy={busy} testID="beta-consent-accept" />
      <ActionButton label="참여하지 않기" variant="quiet" onPress={onDecline} testID="beta-consent-decline" />
    </PageScroll></Screen></SafeWindow></SafeAreaProvider>
  </Modal>;
}
export function BetaParticipationSection({active=true}:{active?:boolean}) {
  const [status,setStatus]=useState<BetaParticipationStatus|null>(null),[message,setMessage]=useState('');
  const [notice,setNotice]=useState(false),[busy,setBusy]=useState(false);
  const refresh=()=>{void getBetaParticipation().then(setStatus).catch(e=>setMessage(findGatewayError(e)?.message||'참여 상태를 확인하지 못했어요.'));};
  useEffect(()=>{if(active)refresh();return onBetaChange(refresh);},[active]);
  const accept=async()=>{setBusy(true);try{await acceptBetaParticipation();setNotice(false);refresh();}catch(e){setMessage(findGatewayError(e)?.message||'참여 동의를 저장하지 못했어요.');}finally{setBusy(false);}};
  const withdraw=()=>Alert.alert('베타 참여를 철회할까요?','베타 AI 이용이 종료되고 평가용 텍스트와 반응이 삭제됩니다. 기기의 노트·녹음·연습 기록은 그대로 남습니다.',[
    {text:'계속 참여',style:'cancel'}, {text:'철회하기',style:'destructive',onPress:()=>{void (async()=>{
      setBusy(true);try{await withdrawBetaParticipation();refresh();setMessage('참여를 철회했고 평가 데이터를 삭제했어요.');}
      catch{setMessage('철회를 완료하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');}finally{setBusy(false);}
    })();}},
  ]);
  return <View style={ui.section} testID="beta-participation-settings">
    <BetaConsentNotice visible={notice} busy={busy} onAccept={()=>void accept()} onDecline={()=>setNotice(false)} />
    <Text style={ui.heading}>베타 테스트 참여</Text>
    <Text style={ui.body}>{status?.status==='active'?'참여 중':status?.status==='withdrawn'?'참여 철회됨':'참여 동의 필요'}</Text>
    {status?<Text style={ui.muted}>약관 {status.terms_version||'미동의'} · 피드백 {status.remaining}회 남음 ({status.used}/{status.quota_limit} 사용)</Text>:null}
    <Text style={ui.muted}>평가에는 질문·답변 텍스트·생성 결과와 학습 반응을 사용합니다. 녹음 원본은 포함하지 않습니다.</Text>
    {status?.status==='consent_required'?<ActionButton label="참여 안내 보기" onPress={()=>setNotice(true)} />:null}
    {status?.status==='active'?<ActionButton label="베타 참여 철회" variant="quiet" onPress={withdraw} disabled={busy} />:null}
    {message?<Text style={ui.muted} accessibilityLiveRegion="polite">{message}</Text>:null}
  </View>;
}
