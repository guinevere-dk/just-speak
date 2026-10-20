import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,TouchableOpacity,View} from 'react-native';
import {AppUpdateService,nativeAppUpdatePort} from '../../services/appUpdateService';
import {getAppBuildInfo} from '../../config/appVersion';
import {ActionButton,ui} from '../../ui/primitives';
export function useAppUpdates(){
 const reference=useRef<AppUpdateService|null>(null);
 if(!reference.current)reference.current=new AppUpdateService(nativeAppUpdatePort(),getAppBuildInfo().buildNumber);
 const service=reference.current;
 const [state,setState]=useState(service.snapshot());
 useEffect(()=>{const off=service.subscribe(()=>setState(service.snapshot()));void service.check();let previous=AppState?.currentState;
  const listener=AppState?.addEventListener('change',next=>{if(next==='active'&&previous!=='active')void service.check();previous=next;});
  return()=>{off();listener?.remove();service.close();};
 },[service]);return {service,state};
}
export type AppUpdates=ReturnType<typeof useAppUpdates>;
export function AppUpdateSection({updates,onUpdate}:{updates:AppUpdates;onUpdate:()=>void}){
 const {service,state}=updates,busy=state.phase==='checking'||state.phase==='updating',available=!!state.info&&(state.info.available||state.info.inProgress||state.info.downloaded);
 return <View style={ui.section} testID="app-update-settings">
  <ActionButton testID="app-update-check" label="업데이트 확인" busy={state.phase==='checking'} disabled={busy} variant="secondary" onPress={()=>void service.check(true)}/>
  {available?<ActionButton testID="app-update-install" label={state.info?.downloaded?'업데이트 후 다시 시작':'업데이트'} busy={state.phase==='updating'} disabled={busy} onPress={onUpdate}/>:null}
  {state.message?<Text accessibilityLiveRegion="polite" style={ui.muted}>{state.message}</Text>:null}
  {state.phase==='error'||state.phase==='unavailable'?<ActionButton label="Play 스토어 열기" variant="quiet" onPress={()=>void service.openStore()}/>:null}
 </View>;
}
/** A small inline notice never steals microphone focus or restarts unfinished work. */
export function AppUpdateNotice({updates,onUpdate,blocked}:{updates:AppUpdates;onUpdate:()=>void;blocked:boolean}){
 const {state}=updates;if(!state.notify)return null;
 return <View style={[ui.section,{paddingVertical:0,paddingHorizontal:16}]} testID="app-update-notice">
  <View style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:48}}>
   <Text style={[ui.muted,{flex:1}]}>{state.info?.inProgress?'진행 중인 업데이트가 있어요.':state.important?'중요한 업데이트가 있어요.':'새 업데이트가 있어요.'}</Text>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="앱 업데이트" accessibilityState={{disabled:blocked||state.phase==='updating'}} testID="app-update-notice-install" disabled={blocked||state.phase==='checking'||state.phase==='updating'} onPress={onUpdate} style={{minHeight:48,justifyContent:'center'}}><Text style={ui.body}>{state.phase==='updating'?'진행 중':'업데이트'}</Text></TouchableOpacity>
  </View>
  {state.message?<Text style={ui.muted}>{state.message}</Text>:null}
 </View>;
}

