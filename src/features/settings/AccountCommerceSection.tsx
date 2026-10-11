import React,{useEffect,useState} from 'react';
import { AppState, Text, View } from 'react-native';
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

/** Disabled by default until account + server authority + allowance dispatch + Play QA are ready. */
export const ACCOUNT_COMMERCE_ENABLED=false;
export function AccountCommerceSection({controller,state,render}:{controller:VaultAccountController;state:AccountViewState;render?:(section:React.ReactNode)=>React.ReactNode}){
  const [client,setClient]=useState<SubscriptionClient|null>(null),[key,setKey]=useState<string|null>(null);
  const [allowance,setAllowance]=useState<AllowanceView|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;let account:AccountCommerceClient|undefined,billing:SubscriptionClient|undefined,unbind:(()=>void)|undefined;
    setClient(null);setKey(null);setAllowance(null);setError(false);
    if(!ACCOUNT_COMMERCE_ENABLED||!state.account||!state.session)return;
    const refresh=async()=>{try{const value=await account!.allowance();if(active){setAllowance(value);setError(false);}}catch{if(active){setAllowance(null);setError(true);}}};
    void (async()=>{try{
      account=new AccountCommerceClient(state.session!,state.account!,{baseUrl:GATEWAY_BASE_URL,getInstallToken:getOrBootstrapBetaAccess,
        getIdToken:()=>controller.getIdToken(true),newRequestId:()=>require('react-native').NativeModules.AppBuildInfo.accountRequestId()});
      await account.connect();if(!active){account.dispose();return;}
      unbind=bindAccountGateway(state.session!,account);
      billing=new SubscriptionClient(account,androidBillingStore());setClient(billing);setKey(account.sessionKey());await refresh();
    }catch{if(active)setError(true);}})();
    const removeAllowanceChange=onBetaChange(()=>{if(account?.sessionKey())void refresh();});
    const foreground=AppState.addEventListener('change',s=>{if(s==='active'&&account?.sessionKey())void refresh();});
    return()=>{active=false;removeAllowanceChange();foreground.remove();unbind?.();billing?.clearAccount();account?.dispose();};
  },[state.session,state.generation,controller,attempt]);
  const copy=allowance&&allowanceCopy(allowance);
  const section=<View style={ui.section} testID="account-commerce-section">
    {copy?<><Text style={ui.heading}>{copy.balance}</Text><Text style={ui.body}>{copy.renewal}</Text><Text style={ui.muted}>{copy.notice}</Text></>:null}
    {error?<><Text style={ui.body}>이용 횟수와 구독을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.</Text><ActionButton label="다시 확인" variant="quiet" onPress={()=>setAttempt(v=>v+1)}/></>:null}
    <SubscriptionSection client={client} accountSessionKey={state.account?key??`unready-${state.generation}`:null}/>
  </View>;
  return <>{render?render(section):section}</>;
}
