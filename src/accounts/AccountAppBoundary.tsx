import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { getDatabase } from '../data/database';
import { AudioService } from '../services/audioService';
import { QuestionSpeechService } from '../services/questionSpeechService';
import { ActionButton, PageScroll, Screen, ui } from '../ui/primitives';
import {space} from '../ui/theme';
import { AccountSection } from '../features/settings/AccountSection';
import { createNativeFirebaseAuthProvider } from './firebaseAuthProvider';
import { openNativeVaultRegistry } from './nativeVaultStorage';
import { LocalVaultCoordinator, VaultSession } from './localVaultCoordinator';
import { VaultAccountController } from './vaultAccountController';
import { AccountCommerceSection,AccountServerEndpoint } from '../features/settings/AccountCommerceSection';
import { restoreInitialAccountState } from './accountRestoration';
import {ProfileAccountSection} from '../features/profile/ProfileAccountSection';
import {LoginStartScreen} from '../features/profile/LoginStartScreen';
import {LearningTransferSection} from '../features/settings/LearningTransferSection';
import {createNativeOnboardingStore} from './accountOnboarding';
import {StartupCover} from '../features/profile/StartupCover';

/** Only the app root owns safe-area/IME insets. Guard pages still need the
 * bounded, padded scroll column used by settings. */
export function AccountStatePage({children}:React.PropsWithChildren){
  return <Screen focus><PageScroll testID="account-state-page">{children}</PageScroll></Screen>;
}
export function AccountLoadingPage(){
  return <StartupCover stage="account"/>;
}

export type ProfileAccountAccess={controller:VaultAccountController;state:import('./vaultAccountController').AccountViewState;requestLogin:()=>void};

export function AccountAppBoundary({render,serverEndpoint,localProfile=false}:{render:(session:VaultSession,accountSection:React.ReactNode,generation:number,settingsSection?:React.ReactNode,access?:ProfileAccountAccess)=>React.ReactNode;serverEndpoint?:AccountServerEndpoint;localProfile?:boolean}) {
  const [controller,setController]=useState<VaultAccountController|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let mounted=true,active:VaultAccountController|null=null,close:(()=>Promise<void>)|undefined;
    void (async()=>{
      try {
        const db=await getDatabase();
        const storage=await openNativeVaultRegistry(db,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2));close=storage.close;
        const coordinator=new LocalVaultCoordinator(storage.registry,storage.audio);
        active=new VaultAccountController(storage.registry,coordinator,createNativeFirebaseAuthProvider(),async()=>{
          AudioService.stopPlayback();await QuestionSpeechService.stopQuestionSpeech();
        },localProfile?{authorizedGoogleOnly:true,onboarding:createNativeOnboardingStore()}:{});
        if(!mounted){active.dispose();await close();return;}
        setController(active);await restoreInitialAccountState(active);
      } catch {if(mounted&&!active)setError(true);}
    })();
    return()=>{mounted=false;active?.dispose();void close?.().catch(()=>{});};
  },[attempt,localProfile]);
  if(error)return <AccountStatePage><View style={ui.section}><Text style={ui.heading}>기록을 안전하게 열지 못했어요</Text><Text style={ui.body}>기록은 삭제되지 않았어요. 다시 확인해 주세요.</Text><ActionButton label="기록 다시 확인" onPress={()=>{setError(false);setController(null);setAttempt(value=>value+1);}}/></View></AccountStatePage>;
  if(!controller)return <AccountLoadingPage/>;
  return <ActiveAccountApp controller={controller} render={render} serverEndpoint={serverEndpoint} localProfile={localProfile}/>;
}
function ActiveAccountApp({controller,render,serverEndpoint,localProfile=false}:{controller:VaultAccountController;render:(session:VaultSession,section:React.ReactNode,generation:number,settingsSection?:React.ReactNode,access?:ProfileAccountAccess)=>React.ReactNode;serverEndpoint?:AccountServerEndpoint;localProfile?:boolean}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot);
  const [loginRequest,setLoginRequest]=useState({generation:-1,id:0});
  const requestLogin=()=>{const current=controller.snapshot();if(current.generation===state.generation&&current.phase==='ready'&&!current.account)setLoginRequest(value=>({generation:state.generation,id:value.id+1}));};
  if(localProfile){
    // Keep only the logged-out form mounted through its own auth attempt. No
    // learning session is rendered while loading or after failed authentication.
    if(!state.account&&state.configured)return <LoginStartScreen accountSection={<ProfileAccountSection controller={controller} state={state} mode="welcome"/>}/>;
    const section=<ProfileAccountSection controller={controller} state={state} loginRequest={loginRequest.generation===state.generation?loginRequest.id:0}/>;
    if(state.phase==='verification'||state.phase==='error')return <AccountStatePage><ProfileAccountSection controller={controller} state={state} mode="recovery"/></AccountStatePage>;
    if(state.phase!=='ready'||!state.session)return <AccountLoadingPage/>;
    return <>{render(state.session,section,state.generation,<ProfileAccountSection controller={controller} state={state} mode="settings"/>,{controller,state,requestLogin})}</>;
  }
  if(state.phase==='verification'||state.phase==='error')return <AccountStatePage><AccountSection controller={controller} state={state}/></AccountStatePage>;
  if(state.phase!=='ready'||!state.session)return <AccountLoadingPage/>;
  return <AccountCommerceSection controller={controller} state={state} serverEndpoint={serverEndpoint} render={commerce=>render(state.session!,<><AccountSection controller={controller} state={state}/><LearningTransferSection controller={controller} state={state}/>{commerce}</>,state.generation)}/>;
}
