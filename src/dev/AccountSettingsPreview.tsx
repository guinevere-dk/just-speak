import React,{useState} from 'react';
import {Modal,Text} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {ActionButton,ui} from '../ui/primitives';
import {SettingsScreen} from '../features/settings/SettingsScreen';
import {SettingsMenu} from '../features/settings/SettingsMenu';
import {AccountDeletionSection} from '../features/settings/AccountDeletionSection';
import {BackupFlowPreview} from './BackupFlowPreview';
/** Explicit presentation only. No auth, deletion, purchase, AI or external links are invoked. */
export function AccountSettingsPreview(){
 const [open,setOpen]=useState(false),[backupRequest,setBackupRequest]=useState(0);
 return <>
  <ActionButton testID="dev-account-settings-preview" label="계정·백업 화면 미리보기" variant="secondary" onPress={()=>setOpen(true)}/>
  <Modal visible={open} onRequestClose={()=>setOpen(false)} animationType="slide">
   <SafeAreaProvider><SafeAreaView style={{flex:1}}>
    <SettingsScreen localOnly db={{} as any} userId="dev-synthetic" active={open} onBack={()=>setOpen(false)} preferences={{mode:'ALL_TOPICS',selectedTopicIds:[]}} activeFamilies={[]} onPreferenceChange={async()=>{}} accountSection={openBilling=><SettingsMenu><AccountDeletionSection menuRow onOpenBilling={openBilling} onOpenBackup={()=>setBackupRequest(value=>value+1)}/></SettingsMenu>}/>
    <BackupFlowPreview openRequest={backupRequest} hideEntry/>
    <Text style={ui.muted}>DEV 합성 화면 · 실제 계정 작업 없음</Text>
   </SafeAreaView></SafeAreaProvider>
  </Modal>
 </>;
}
