import React from 'react';
import {Text,View} from 'react-native';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import {ActionButton,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
/** Enrollment owns age/consent. Profile displays status only. */
export function AccountServiceGate({experience,hideUnavailable=false,compactStatus=false}:{experience?:AccountExperienceHandle;hideUnavailable?:boolean;compactStatus?:boolean}){
 if(!experience)return hideUnavailable?null:<Text style={ui.muted}>계정 서비스 연결을 준비 중이에요.</Text>;
 const {controller,state}=experience;
 if(state.phase==='consent')return null;
 if(state.phase==='idle'||state.phase==='error')return <View style={{gap:space.md}}>
  {state.error?<Text accessibilityRole="alert" style={ui.body}>{state.message??'계정 서비스를 확인하지 못했어요. 다시 확인해 주세요.'}</Text>:null}
  {compactStatus?null:<ActionButton testID="profile-service-connect" label={state.error?'다시 확인':'계정 서비스 연결'} busy={state.busy} disabled={state.busy} onPress={()=>void controller.connect().catch(()=>{})}/>}
 </View>;
 return state.busy||state.phase==='connecting'?<Text accessibilityLiveRegion="polite" style={ui.muted}>계정 서비스를 확인하고 있어요.</Text>:state.connectionOnly?<Text style={ui.muted}>AI 생성·결제 준비 중</Text>:null;
}