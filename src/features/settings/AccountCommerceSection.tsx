import React,{useEffect,useRef,useState} from 'react';
import { AppState, Text, TouchableOpacity, View } from 'react-native';
import { BrandLoader } from '../../components/ui/BrandLoader';
import type { VaultAccountController, AccountViewState } from '../../accounts/vaultAccountController';
import { AccountServerConnection } from '../../accounts/accountServerConnection';
import type { ServerAccountClientDependencies } from '../../accounts/serverAccountClient';
import { SubscriptionClient, androidBillingStore } from '../../commerce/billing/subscriptionClient';
import { SubscriptionSection } from '../billing/SubscriptionSection';
import { AllowanceView, allowanceCopy } from '../../commerce/billing/allowancePolicy';
import { ActionButton, Icon, ui } from '../../ui/primitives';
import {space} from '../../ui/theme';
import {onBetaChange} from '../../services/betaParticipationService';
import {ACCOUNT_SERVICE_COPY,AccountServiceView} from '../../config/accountService';

/** Disabled by default until account + server authority + allowance dispatch + Play QA are ready. */
export const ACCOUNT_COMMERCE_ENABLED=false;
export type AccountServerEndpoint=Omit<ServerAccountClientDependencies,'getIdToken'>&{readonly mode?:'connection-canary'};
export function accountConnectionCopy(canary:boolean){return canary?{
  accept:'확인하고 계정 연결 검증하기',
  notice:'계정 연결·동의·무료 횟수 표시를 확인하는 테스트예요. 새 피드백·결제·구매 복원은 실행하지 않아요. 저장된 기록의 연습은 계속 무료예요.'
}:{accept:'확인하고 계정 AI 이용하기',notice:'동의하지 않아도 저장된 기록은 유지됩니다. 계정 AI와 구독은 이용 안내 확인 후 사용할 수 있어요.'};}
export function AccountCommerceSection({controller,state,render,serverEndpoint,billingEnabled=ACCOUNT_COMMERCE_ENABLED}:{controller:VaultAccountController;state:AccountViewState;serverEndpoint?:AccountServerEndpoint;billingEnabled?:boolean;render?:(section:React.ReactNode)=>React.ReactNode}){
  const canary=serverEndpoint?.mode==='connection-canary',canPurchase=billingEnabled&&!canary,connectionCopy=accountConnectionCopy(canary);
  const [client,setClient]=useState<SubscriptionClient|null>(null),[key,setKey]=useState<string|null>(null);
  const [allowance,setAllowance]=useState<AllowanceView|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
  const [service,setService]=useState<AccountServiceView|null>(null),[checked,setChecked]=useState(false),[accepting,setAccepting]=useState(false);
  const [connecting,setConnecting]=useState(false),acceptLocked=useRef(false),retryLocked=useRef(false);
  const pendingService=useRef<AccountServerConnection|null>(null);
  useEffect(()=>{
    let active=true;let account:AccountServerConnection|undefined,billing:SubscriptionClient|undefined,unsubscribe:(()=>void)|undefined;
    setClient(null);setKey(null);setAllowance(null);setError(false);
    setService(null);setChecked(false);setAccepting(false);pendingService.current=null;acceptLocked.current=false;
    const available=!!(serverEndpoint&&state.account&&state.session);retryLocked.current=available;setConnecting(available);
    if(!serverEndpoint||!state.account||!state.session)return;
    const refresh=async()=>{try{await account!.connect();}catch{if(active){setAllowance(null);setError(true);}}};
    void (async()=>{try{
      account=new AccountServerConnection(state.session!,state.account!,{...serverEndpoint,getIdToken:()=>controller.getIdToken(true),connectionOnly:canary});
      pendingService.current=account;
      unsubscribe=account.subscribe(()=>{if(!active)return;const view=account!.snapshot();setService(view.service);setAllowance(view.allowance);setError(view.phase==='error');retryLocked.current=view.phase==='connecting';setConnecting(retryLocked.current);
        if(view.phase==='ready'){setKey(account!.client.sessionKey());if(canPurchase&&!billing){billing=new SubscriptionClient(account!.client,androidBillingStore());setClient(billing);}}else if(view.phase!=='connecting'){setClient(null);setKey(null);billing?.clearAccount();billing=undefined;}});
      await account.connect();if(!active)account.dispose();
    }catch{if(active){setError(true);retryLocked.current=false;setConnecting(false);}}})();
    const removeAllowanceChange=onBetaChange(()=>{if(account?.snapshot().phase==='ready')void refresh();});
    const foreground=AppState.addEventListener('change',s=>{if(s==='active'&&account?.snapshot().phase==='ready')void refresh();});
    return()=>{active=false;pendingService.current=null;removeAllowanceChange();foreground.remove();unsubscribe?.();billing?.clearAccount();account?.dispose();};
  },[state.session,state.generation,controller,attempt,serverEndpoint,canPurchase,canary]);
  const copy=allowance&&allowanceCopy(allowance);
  const accept=async()=>{
    const account=pendingService.current,key=account?.client.sessionKey();if(!account||!key||!service||!checked||acceptLocked.current)return;acceptLocked.current=true;setAccepting(true);
    try{await account.accept(service.version);}
    catch{if(pendingService.current===account)setError(true);}finally{if(pendingService.current===account){acceptLocked.current=false;setAccepting(false);}}
  };
  const retry=()=>{if(retryLocked.current)return;retryLocked.current=true;setConnecting(true);setAttempt(v=>v+1);};
  const section=<View style={ui.section} testID="account-commerce-section">
    {connecting?<View style={{flexDirection:'row',alignItems:'center',gap:space.sm}} accessibilityLiveRegion="polite"><BrandLoader size="small"/><Text style={[ui.body,{flex:1}]}>이용 횟수와 계정 상태를 확인하고 있어요.</Text></View>:null}
    {service&&!service.accepted?<View testID="account-service-consent">
      <Text style={ui.heading}>계정 서비스 이용 안내</Text><Text style={ui.body}>{ACCOUNT_SERVICE_COPY}</Text>
      <TouchableOpacity testID="account-service-check" style={{minHeight:48,paddingVertical:space.md,flexDirection:'row',gap:space.sm,alignItems:'flex-start'}} accessibilityRole="checkbox" accessibilityState={{checked,disabled:accepting}} disabled={accepting} onPress={()=>setChecked(v=>!v)}><Icon name={checked?'check-square':'square'}/><Text style={[ui.body,{flex:1,minWidth:0}]}>서비스 이용 안내를 확인했어요 (연구 참여와 별개)</Text></TouchableOpacity>
      <ActionButton testID="account-service-accept" label={connectionCopy.accept} disabled={!checked} busy={accepting} onPress={()=>void accept()}/>
      <Text style={ui.muted}>{connectionCopy.notice}</Text>
    </View>:null}
    {copy?<><Text style={ui.heading}>{copy.balance}</Text><Text style={ui.body}>{copy.renewal}</Text><Text style={ui.muted}>{copy.notice}</Text></>:null}
    {error?<><Text accessibilityRole="alert" style={ui.body}>이용 횟수와 구독을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.</Text><ActionButton testID="account-server-retry" label="다시 확인" variant="quiet" busy={connecting} onPress={retry}/></>:null}
    {canPurchase?<SubscriptionSection client={client} accountSessionKey={state.account?key??`unready-${state.generation}`:null}/>:<>
      <Text style={ui.heading}>구독</Text><Text style={ui.body}>{serverEndpoint?'구독 구매를 준비 중이에요. 이 빌드에서는 결제하거나 구매를 복원할 수 없어요.':'계정 AI와 구독은 연결 준비 중이에요. 이 빌드에서는 구매하거나 구매를 복원할 수 없어요.'}</Text>
      <Text style={ui.muted}>로그인과 이 기기의 기록 보관은 사용할 수 있어요. 저장된 노트의 읽기·말하기 연습은 계속 무료예요.</Text>
    </>}
    {canary?<Text testID="account-canary-boundary" style={ui.muted}>{connectionCopy.notice}</Text>:null}
  </View>;
  return <>{render?render(section):section}</>;
}
