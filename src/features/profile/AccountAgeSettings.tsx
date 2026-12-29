import React,{useEffect,useRef,useState} from 'react';
import {Modal,Text} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
import type {AccountAgeDeclaration} from '../../config/accountAge';
import {DocumentHeader} from '../../components/ui';
import {ActionButton,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {SettingsMenu,SettingsMenuRow} from '../settings/SettingsMenu';
import {AccountAgeForm} from './AccountAgeForm';

export function AccountAgeSettings({experience,controller,state}:{experience?:AccountExperienceHandle;controller:VaultAccountController;state:AccountViewState}){
 const [open,setOpen]=useState(false),[error,setError]=useState(false),[busy,setBusy]=useState(false),[initial,setInitial]=useState<AccountAgeDeclaration|undefined>(undefined);
 const epoch=useRef(state.generation),working=useRef(false);
 useEffect(()=>{setOpen(false);setError(false);},[experience?.controller,state.generation]);
 const current=()=>controller.snapshot().generation===epoch.current&&controller.snapshot().session===state.session;
 const close=()=>{if(!working.current)setOpen(false);};
 const save=async(age:AccountAgeDeclaration)=>{
  if(!experience||working.current||!current())return;working.current=true;setBusy(true);setError(false);
  try{await experience.controller.updateAge(age);if(!current())return;const service=experience.controller.snapshot().service;if(!service?.accepted||service.ageDeclaration?.band!==age.band)throw Error('AGE_UPDATE_UNCONFIRMED');await controller.rememberOnboarding(service);if(current())setOpen(false);}
  catch{if(current())setError(true);}finally{working.current=false;setBusy(false);}
 };
 return <>
  <SettingsMenu><SettingsMenuRow testID="settings-age-edit" label="연령대 변경" icon="calendar" last disabled={!experience||experience.state.phase!=='ready'||experience.state.busy} onPress={()=>{if(!experience||experience.state.phase!=='ready')return;const age=experience.state.service?.ageDeclaration;epoch.current=state.generation;setInitial(age?{band:age.band,guardianPermission:age.guardianPermission}:undefined);setError(false);setOpen(true);}}/></SettingsMenu>
  <Modal testID="settings-age-dialog" visible={open} animationType="slide" onRequestClose={close}>
   <SafeAreaProvider><SafeWindow><Screen focus><DocumentHeader safeAreaTop={false} title="연령대 변경" onBack={close} disabled={busy}/><PageScroll contentContainerStyle={{gap:space.lg}}>
    {open?<AccountAgeForm initialChoice={initial} submitLabel="연령대 변경하기" busy={busy||experience?.state.busy} disabled={!experience||experience.state.phase!=='ready'} onSubmit={save} onUnder16={()=>{if(current()){setOpen(false);void controller.logout().catch(()=>{});}}}/>:null}
    {error?<><Text testID="settings-age-error" accessibilityRole="alert" style={ui.body}>변경을 확인하지 못했어요. 상태를 다시 확인해 주세요.</Text><ActionButton label="상태 다시 확인" variant="quiet" busy={busy} onPress={()=>void experience?.controller.connect().catch(()=>{})}/></>:null}
   </PageScroll></Screen></SafeWindow></SafeAreaProvider>
  </Modal>
 </>;
}
