import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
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
import {LearningTransferSection} from '../features/settings/LearningTransferSection';

/** Only the app root owns safe-area/IME insets. Guard pages still need the
 * bounded, padded scroll column used by settings. */
export function AccountStatePage({children}:React.PropsWithChildren){
  return <Screen focus><PageScroll testID="account-state-page">{children}</PageScroll></Screen>;
}
export function AccountLoadingPage(){
  return <AccountStatePage><View style={{flex:1,minHeight:160,justifyContent:'center',alignItems:'center',gap:space.md}} accessibilityLiveRegion="polite">
    <ActivityIndicator accessibilityLabel="계정 확인 중"/>
    <Text style={[ui.body,{textAlign:'center'}]}>계정을 안전하게 확인하고 있어요.</Text>
  </View></AccountStatePage>;
}

export function AccountAppBoundary({render,serverEndpoint}:{render:(session:VaultSession,accountSection:React.ReactNode,generation:number)=>React.ReactNode;serverEndpoint?:AccountServerEndpoint}) {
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
        });
        if(!mounted){active.dispose();await close();return;}
        setController(active);await restoreInitialAccountState(active);
      } catch {if(mounted&&!active)setError(true);}
    })();
    return()=>{mounted=false;active?.dispose();void close?.().catch(()=>{});};
  },[attempt]);
  if(error)return <AccountStatePage><View style={ui.section}><Text style={ui.heading}>기록을 안전하게 열지 못했어요</Text><Text style={ui.body}>기록은 삭제되지 않았어요. 다시 확인해 주세요.</Text><ActionButton label="기록 다시 확인" onPress={()=>{setError(false);setController(null);setAttempt(value=>value+1);}}/></View></AccountStatePage>;
  if(!controller)return <AccountLoadingPage/>;
  return <ActiveAccountApp controller={controller} render={render} serverEndpoint={serverEndpoint}/>;
}
function ActiveAccountApp({controller,render,serverEndpoint}:{controller:VaultAccountController;render:(session:VaultSession,section:React.ReactNode,generation:number)=>React.ReactNode;serverEndpoint?:AccountServerEndpoint}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot);
  if(state.phase==='verification'||state.phase==='error')return <AccountStatePage><AccountSection controller={controller} state={state}/></AccountStatePage>;
  if(state.phase!=='ready'||!state.session)return <AccountLoadingPage/>;
  return <AccountCommerceSection controller={controller} state={state} serverEndpoint={serverEndpoint} render={commerce=>render(state.session!,<><AccountSection controller={controller} state={state}/><LearningTransferSection controller={controller} state={state}/>{commerce}</>,state.generation)}/>;
}
