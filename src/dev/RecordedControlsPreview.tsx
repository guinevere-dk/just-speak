import {SafeAreaView} from 'react-native-safe-area-context';
import React,{useState} from 'react';
import {Modal,Text} from 'react-native';
import {Asset} from 'expo-asset';
import {AccountStatusHeader} from '../features/profile/AccountStatusHeader';
import {RecorderPanel} from '../ui/RecorderPanel';
import {ActionButton,PageScroll,Screen,ui} from '../ui/primitives';
import type {RecordingDraft,DraftState} from '../services/recordingDraft';
/** Explicit DEV tone only. No account, database, recording, upload or AI provider. */
export function RecordedControlsPreview(){
 const [state,setState]=useState<DraftState|null>(null);
 const open=async()=>{const source=Asset.fromModule(require('./fixtures/synthetic-tone.m4a'));await source.downloadAsync();
  setState({phase:'recorded',committed:false,scriptWasVisibleDuringRecording:false,asset:{id:'dev-explicit-tone',file_uri:source.localUri??source.uri,duration_ms:31000,state:'ready'}} as unknown as DraftState);};
 const draft={snapshot:()=>state,authorizePlayback:async(asset:unknown)=>asset,start:async()=>{}} as unknown as RecordingDraft;
 return <><ActionButton label="녹음 완료 가로 배치 미리보기" testID="dev-recorded-preview" onPress={()=>void open()}/>
 <Modal visible={!!state} onRequestClose={()=>setState(null)}>{state?<SafeAreaView style={{flex:1}}><Screen focus><AccountStatusHeader identity={{displayName:'DEV 사용자',email:'qa@example.invalid'}} remaining={null} error onRetry={()=>{}}/>
  <PageScroll><Text style={ui.body}>녹음 완료</Text><Text style={ui.muted}>DEV 합성 음원 · 계정 조회 실패 상태 · 전송 없음</Text>
   <RecorderPanel state={state} draft={draft} active confirmStop={false} onSubmit={async()=>{}}/>
   <ActionButton label="미리보기 닫기" variant="quiet" onPress={()=>setState(null)}/>
  </PageScroll></Screen></SafeAreaView>:null}</Modal></>;
}
