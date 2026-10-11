import React,{useEffect,useRef,useState} from 'react';
import { AppState, Text, TouchableOpacity, View } from 'react-native';
import type { VaultAccountController, AccountViewState } from '../../accounts/vaultAccountController';
import { AccountCommerceClient } from '../../accounts/accountCommerceClient';
import { SubscriptionClient, androidBillingStore } from '../../commerce/billing/subscriptionClient';
import { SubscriptionSection } from '../billing/SubscriptionSection';
import { AllowanceView, allowanceCopy } from '../../commerce/billing/allowancePolicy';
import { GATEWAY_BASE_URL } from '../../config/gateway';
import { getOrBootstrapBetaAccess } from '../../services/playAccessService';
import { ActionButton, ui } from '../../ui/primitives';
import {onBetaChange} from '../../services/betaParticipationService';
import {bindAccountGateway} from '../../accounts/gatewaySession';
import {ACCOUNT_SERVICE_COPY,AccountServiceView} from '../../config/accountService';

/** Disabled by default until account + server authority + allowance dispatch + Play QA are ready. */
export const ACCOUNT_COMMERCE_ENABLED=false;
export function AccountCommerceSection({controller,state,render}:{controller:VaultAccountController;state:AccountViewState;render?:(section:React.ReactNode)=>React.ReactNode}){
  const [client,setClient]=useState<SubscriptionClient|null>(null),[key,setKey]=useState<string|null>(null);
  const [allowance,setAllowance]=useState<AllowanceView|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
  const [service,setService]=useState<AccountServiceView|null>(null),[checked,setChecked]=useState(false),[accepting,setAccepting]=useState(false);
  const pendingService=useRef<AccountCommerceClient|null>(null);
  useEffect(()=>{
    let active=true;let account:AccountCommerceClient|undefined,billing:SubscriptionClient|undefined,unbind:(()=>void)|undefined;
    setClient(null);setKey(null);setAllowance(null);setError(false);
    setService(null);setChecked(false);setAccepting(false);pendingService.current=null;
    if(!ACCOUNT_COMMERCE_ENABLED||!state.account||!state.session)return;
    const refresh=async()=>{try{const value=await account!.allowance();if(active){setAllowance(value);setError(false);}}catch{if(active){setAllowance(null);setError(true);}}};
    void (async()=>{try{
      account=new AccountCommerceClient(state.session!,state.account!,{baseUrl:GATEWAY_BASE_URL,getInstallToken:getOrBootstrapBetaAccess,
        getIdToken:()=>controller.getIdToken(true),newRequestId:()=>require('react-native').NativeModules.AppBuildInfo.accountRequestId()});
      await account.connect();if(!active){account.dispose();return;}
      const participation=await account.serviceStatus();if(!active){account.dispose();return;}
      setService(participation);if(!participation.accepted){pendingService.current=account;return;}
      unbind=bindAccountGateway(state.session!,account);
      billing=new SubscriptionClient(account,androidBillingStore());setClient(billing);setKey(account.sessionKey());await refresh();
    }catch{if(active)setError(true);}})();
    const removeAllowanceChange=onBetaChange(()=>{if(billing&&account?.sessionKey())void refresh();});
    const foreground=AppState.addEventListener('change',s=>{if(s==='active'&&billing&&account?.sessionKey())void refresh();});
    return()=>{active=false;pendingService.current=null;removeAllowanceChange();foreground.remove();unbind?.();billing?.clearAccount();account?.dispose();};
  },[state.session,state.generation,controller,attempt]);
  const copy=allowance&&allowanceCopy(allowance);
  const accept=async()=>{
    const account=pendingService.current,key=account?.sessionKey();if(!account||!key||!service||!checked||accepting)return;setAccepting(true);
    try{const result=await account.acceptService(service.version);if(pendingService.current===account&&account.sessionKey()===key&&result.accepted)setAttempt(v=>v+1);}
    catch{if(pendingService.current===account)setError(true);}finally{if(pendingService.current===account)setAccepting(false);}
  };
  const section=<View style={ui.section} testID="account-commerce-section">
    {service&&!service.accepted?<View testID="account-service-consent">
      <Text style={ui.heading}>계정 서비스 이용 안내</Text><Text style={ui.body}>{ACCOUNT_SERVICE_COPY}</Text>
      <TouchableOpacity testID="account-service-check" accessibilityRole="checkbox" accessibilityState={{checked,disabled:accepting}} disabled={accepting} onPress={()=>setChecked(v=>!v)}><Text style={ui.body}>{checked?'☑':'□'} 서비스 이용 안내를 확인했어요 (연구 참여와 별개)</Text></TouchableOpacity>
      <ActionButton testID="account-service-accept" label="확인하고 계정 AI 이용하기" disabled={!checked||accepting} onPress={()=>void accept()}/>
      <Text style={ui.muted}>동의하지 않아도 저장된 기록은 유지됩니다. 계정 AI와 구독은 이용 안내 확인 후 사용할 수 있어요.</Text>
    </View>:null}
    {copy?<><Text style={ui.heading}>{copy.balance}</Text><Text style={ui.body}>{copy.renewal}</Text><Text style={ui.muted}>{copy.notice}</Text></>:null}
    {error?<><Text style={ui.body}>이용 횟수와 구독을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.</Text><ActionButton label="다시 확인" variant="quiet" onPress={()=>setAttempt(v=>v+1)}/></>:null}
    {ACCOUNT_COMMERCE_ENABLED?<SubscriptionSection client={client} accountSessionKey={state.account?key??`unready-${state.generation}`:null}/>:<>
      <Text style={ui.heading}>구독</Text><Text style={ui.body}>계정 AI와 구독은 연결 준비 중이에요. 이 빌드에서는 구매하거나 구매를 복원할 수 없어요.</Text>
      <Text style={ui.muted}>로그인과 이 기기의 기록 보관은 사용할 수 있어요. 저장된 노트의 읽기·말하기 연습은 계속 무료예요.</Text>
    </>}
  </View>;
  return <>{render?render(section):section}</>;
}
