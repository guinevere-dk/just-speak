import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { parseActivationReference } from '../../config/betaActivation';
import { activateBetaLink } from '../../services/betaActivationService';
import { findGatewayError } from '../../ai/contracts/gatewayError';
import { BetaConsentNotice } from './BetaParticipationSection';

export function useBetaActivation(enabled=true) {
  const [pending,setPending]=useState<string|null>(null),[busy,setBusy]=useState(false);
  const current=useRef<string|null>(null),running=useRef(false);
  useEffect(()=>{
    if(!enabled)return;
    let mounted=true;
    const receive=(url:string|null)=>{if(mounted && url && !running.current && parseActivationReference(url)){current.current=url;setPending(url);}};
    void Linking.getInitialURL().then(receive).catch(()=>{});
    const listener=Linking.addEventListener('url',event=>receive(event.url));
    return()=>{mounted=false;listener.remove();};
  },[enabled]);
  const accept=async()=>{
    if(!enabled||!pending||running.current)return;
    const url=pending;running.current=true;setBusy(true);setPending(null);
    try {await activateBetaLink(url,undefined,true);current.current=null;setPending(null);Alert.alert('베타 이용 준비가 됐어요','피드백을 총 50회 이용할 수 있어요.');}
    catch(e){setPending(url);Alert.alert('베타 참여를 완료하지 못했어요',findGatewayError(e)?.message||'다시 시도해 주세요.');}
    finally{running.current=false;setBusy(false);}
  };
  if(!enabled)return null;
  return React.createElement(BetaConsentNotice,{visible:!!pending,busy,onAccept:()=>void accept(),onDecline:()=>{if(!running.current){current.current=null;setPending(null);}}});
}
