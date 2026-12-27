import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {AppState,Modal,ScrollView,Text,View} from 'react-native';
import {AppUpdateService,nativeAppUpdatePort,UpdateState} from '../../services/appUpdateService';
import {subscribeUpdateRecording,updateRecordingBlocked} from '../../services/updateRecordingGuard';
import {getAppBuildInfo} from '../../config/appVersion';
import {ActionButton,ModalSafeAreaProvider,ui} from '../../ui/primitives';
import {getStorePlatformCopy} from '../../config/storePlatformCopy';
import {colors,radius,space} from '../../ui/theme';
import {SafeAreaView} from 'react-native-safe-area-context';
export type AppUpdates={service:AppUpdateService;state:UpdateState};
export function useAppUpdates(shared?:AppUpdates):AppUpdates{
 const reference=useRef<AppUpdateService|null>(null);
 if(!reference.current&&!shared)reference.current=new AppUpdateService(nativeAppUpdatePort(),getAppBuildInfo().buildNumber);
 const service=shared?.service??reference.current!;
 const [state,setState]=useState(service.snapshot());
 useEffect(()=>{if(shared)return;const off=service.subscribe(()=>setState(service.snapshot()));void service.check();let previous=AppState?.currentState;
  const listener=AppState?.addEventListener('change',next=>{if(next==='active'&&previous!=='active'&&service.snapshot().presentation==='required')void service.check();previous=next;});
  return()=>{off();listener?.remove();service.close();};
 },[service,!!shared]);return shared??{service,state};
}
export function AppUpdateSection({updates,onUpdate,blocked=false}:{updates:AppUpdates;onUpdate:()=>void;blocked?:boolean}){
 const {service,state}=updates,busy=state.phase==='checking'||state.phase==='updating',available=!!state.info&&(state.info.available||state.info.inProgress||state.info.downloaded);
 return <View style={ui.section} testID="app-update-settings">
  <ActionButton testID="app-update-check" label="업데이트 확인" busy={state.phase==='checking'} disabled={busy} variant="secondary" onPress={()=>void service.check(true)}/>
  {available?<ActionButton testID="app-update-install" label={state.info?.downloaded?'업데이트 후 다시 시작':'업데이트'} busy={state.phase==='updating'} disabled={busy||blocked} onPress={onUpdate}/>:null}
  {available&&blocked?<Text testID="app-update-blocked-message" style={ui.muted}>진행 중인 작업이 끝난 뒤 업데이트할 수 있어요.</Text>:null}
  {state.message?<Text accessibilityLiveRegion="polite" style={ui.muted}>{state.message}</Text>:null}
  {state.phase==='error'||state.phase==='unavailable'?<ActionButton label={getStorePlatformCopy().openStoreLabel} variant="secondary" onPress={()=>void service.openStore()}/>:null}
 </View>;
}
/** An important Play-offered update gates use until installed. An in-flight
 * recording (including its unsaved result), feedback or purchase finishes first. */
export function AppUpdateNotice({updates,onUpdate,blocked,startup=false,onLater}:{updates:AppUpdates;onUpdate:()=>void;blocked:boolean;startup?:boolean;onLater?:()=>void}){
 const {service,state}=updates;
 const recording=useSyncExternalStore(subscribeUpdateRecording,updateRecordingBlocked);
 const busy=state.phase==='checking'||state.phase==='updating';
 if(!state.notify||!state.presentation)return null;
 if(state.important&&state.presentation==='required'){
  if(blocked||recording)return null;
  return <Modal testID="app-update-required" visible transparent animationType="fade" onRequestClose={()=>{}}>
   <ModalSafeAreaProvider><SafeAreaView style={{flex:1,justifyContent:'center',padding:space.xl,backgroundColor:'rgba(0,0,0,0.4)'}}>
    <View accessibilityViewIsModal style={{maxHeight:'90%',width:'100%',maxWidth:480,alignSelf:'center',backgroundColor:colors.surface,borderRadius:radius.lg}}>
     <ScrollView contentContainerStyle={{padding:space.xl,gap:space.lg}}>
      <Text accessibilityRole="header" style={ui.heading}>중요한 업데이트가 있어요</Text>
      <Text style={ui.body}>업데이트 후 매일 오픽을 이용할 수 있어요.</Text>
      {state.message?<Text testID="app-update-required-message" accessibilityLiveRegion="polite" style={ui.muted}>{state.message}</Text>:null}
      <ActionButton testID="app-update-required-install" label={state.info?.downloaded?'업데이트 후 다시 시작':'지금 업데이트'} busy={busy} disabled={busy} onPress={onUpdate}/>
      {state.phase==='error'||state.message?<ActionButton testID="app-update-required-store" label={getStorePlatformCopy().updateInStoreLabel} variant="secondary" disabled={busy} onPress={()=>void service.openStore()}/>:null}
     </ScrollView>
    </View>
   </SafeAreaView></ModalSafeAreaProvider>
  </Modal>;
 }
 if(startup&&state.presentation==='notice'){
  if(blocked||recording)return null;
  const bodyText=state.info?.inProgress?'진행 중인 업데이트를 이어서 설치할 수 있어요.':state.info?.downloaded?'다운로드한 업데이트를 설치하고 다시 시작할 수 있어요.':'새 버전이 출시되었어요. 지금 업데이트할까요?';
  return <Modal testID="app-update-startup-notice" visible transparent animationType="fade" onRequestClose={onLater??(()=>{})}>
   <ModalSafeAreaProvider><SafeAreaView style={{flex:1,justifyContent:'center',padding:space.xl,backgroundColor:'rgba(0,0,0,0.4)'}}>
    <View accessibilityViewIsModal style={{maxHeight:'90%',width:'100%',maxWidth:480,alignSelf:'center',backgroundColor:colors.surface,borderRadius:radius.lg}}>
     <ScrollView contentContainerStyle={{padding:space.xl,gap:space.lg}}>
      <Text accessibilityRole="header" style={ui.heading}>새 업데이트가 있어요</Text>
      <Text style={ui.body}>{bodyText}</Text>
      {state.message?<Text testID="app-update-startup-notice-message" accessibilityLiveRegion="polite" style={ui.muted}>{state.message}</Text>:null}
      <ActionButton testID="app-update-startup-notice-install" label={state.info?.downloaded?'업데이트 후 다시 시작':'지금 업데이트'} busy={busy} disabled={busy} onPress={onUpdate}/>
      {onLater?<ActionButton testID="app-update-startup-notice-later" label="나중에 하기" variant="secondary" disabled={busy} onPress={onLater}/>:null}
      {state.phase==='error'||state.message?<ActionButton testID="app-update-startup-notice-store" label={getStorePlatformCopy().updateInStoreLabel} variant="quiet" disabled={busy} onPress={()=>void service.openStore()}/>:null}
     </ScrollView>
    </View>
   </SafeAreaView></ModalSafeAreaProvider>
  </Modal>;
 }
 return <View style={[ui.section,{paddingVertical:0,paddingHorizontal:16}]} testID="app-update-notice">
  <View style={{flexDirection:'row',alignItems:'center',gap:space.md,minHeight:48}}>
   <Text style={[ui.muted,{flex:1}]}>{state.info?.inProgress?'진행 중인 업데이트가 있어요.':'새 업데이트가 있어요.'}</Text>
   <ActionButton testID="app-update-notice-install" label="업데이트" variant="secondary" busy={state.phase==='updating'} disabled={blocked||recording||busy} onPress={onUpdate}/>
  </View>
  {blocked||recording?<Text testID="app-update-notice-blocked" style={ui.muted}>진행 중인 작업이 끝난 뒤 업데이트할 수 있어요.</Text>:null}
  {state.message?<Text style={ui.muted}>{state.message}</Text>:null}
  {state.phase==='error'||state.message?<ActionButton testID="app-update-notice-store" label={getStorePlatformCopy().openStoreLabel} variant="quiet" disabled={busy} onPress={()=>void service.openStore()}/>:null}
 </View>;
}
