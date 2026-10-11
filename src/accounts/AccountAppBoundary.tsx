import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getDatabase } from '../data/database';
import { AudioService } from '../services/audioService';
import { QuestionSpeechService } from '../services/questionSpeechService';
import { ActionButton, ui } from '../ui/primitives';
import { AccountSection, GuestConnectionDialog } from '../features/settings/AccountSection';
import { createNativeFirebaseAuthProvider } from './firebaseAuthProvider';
import { openNativeVaultRegistry } from './nativeVaultStorage';
import { LocalVaultCoordinator, VaultSession } from './localVaultCoordinator';
import { VaultAccountController } from './vaultAccountController';
import { AccountCommerceSection } from '../features/settings/AccountCommerceSection';

export function AccountAppBoundary({render}:{render:(session:VaultSession,accountSection:React.ReactNode,generation:number)=>React.ReactNode}) {
  const [controller,setController]=useState<VaultAccountController|null>(null),[error,setError]=useState(false);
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
        setController(active);await active.restore();
      } catch {if(mounted)setError(true);}
    })();
    return()=>{mounted=false;active?.dispose();void close?.().catch(()=>{});};
  },[]);
  if(error)return <View style={ui.section}><Text style={ui.heading}>기록을 안전하게 열지 못했어요</Text><Text style={ui.body}>기록은 삭제되지 않았어요. 앱을 다시 열어 주세요.</Text></View>;
  if(!controller)return <ActivityIndicator/>;
  return <ActiveAccountApp controller={controller} render={render}/>;
}
function ActiveAccountApp({controller,render}:{controller:VaultAccountController;render:(session:VaultSession,section:React.ReactNode,generation:number)=>React.ReactNode}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot);
  if(state.phase==='connection')return <GuestConnectionDialog key={state.generation} controller={controller} state={state}/>;
  if(state.phase==='error')return <View style={ui.section}><Text style={ui.heading}>계정 상태를 확인하지 못했어요</Text><Text style={ui.body}>질문노트와 녹음은 삭제되지 않았어요.</Text><ActionButton label="다시 확인" onPress={()=>void controller.restore().catch(()=>{})}/></View>;
  if(state.phase!=='ready'||!state.session)return <ActivityIndicator/>;
  return <AccountCommerceSection controller={controller} state={state} render={commerce=>render(state.session!,<><AccountSection controller={controller} state={state}/>{commerce}</>,state.generation)}/>;
}
