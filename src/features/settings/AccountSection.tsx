import React, { useState } from 'react';
import { Modal, Text, TextInput, View } from 'react-native';
import { ActionButton, SafeWindow, ui } from '../../ui/primitives';
import type { AccountViewState, VaultAccountController } from '../../accounts/vaultAccountController';
export const DEVICE_ONLY_ACCOUNT_COPY='질문노트와 녹음은 이 기기에만 저장됩니다. 로그인해도 다른 기기와 동기화하거나 백업하지 않습니다. 로그아웃하면 이 계정의 기록이 숨겨지고, 같은 계정으로 다시 로그인하면 이 기기에서 복원됩니다.';
export function AccountSection({controller,state}:{controller:VaultAccountController;state:AccountViewState}) {
  const [open,setOpen]=useState(false),[email,setEmail]=useState(''),[secret,setSecret]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setMessage('');try{await action();setOpen(false);}catch{setMessage('로그인 상태를 확인하지 못했어요. 다시 시도해 주세요.');}finally{setSecret('');setBusy(false);}};
  return <View style={ui.section} testID="account-section">
    <Text style={ui.heading}>계정</Text>
    <Text style={ui.body}>{state.account?.email??(state.account?'로그인됨':'게스트로 사용 중')}</Text>
    <Text style={ui.muted}>{DEVICE_ONLY_ACCOUNT_COPY}</Text>
    {!state.configured?<Text style={ui.muted}>로그인을 준비하고 있어요. 게스트 연습은 계속 이용할 수 있어요.</Text>:state.account?
      <ActionButton testID="account-logout" label="로그아웃" variant="quiet" disabled={busy} onPress={()=>void run(()=>controller.logout())}/>:
      <><ActionButton testID="account-email-open" label="이메일로 로그인" variant="secondary" disabled={busy} onPress={()=>setOpen(true)}/>
      <ActionButton testID="account-google-login" label="Google로 로그인" variant="secondary" disabled={busy} onPress={()=>void run(()=>controller.signInGoogle())}/></>}
    {message?<Text accessibilityRole="alert" style={ui.body}>{message}</Text>:null}
    <Modal visible={open} transparent onRequestClose={()=>{if(!busy){setSecret('');setOpen(false);}}}>
      <SafeWindow><View style={ui.section}>
        <Text style={ui.heading}>이메일로 로그인</Text>
        <TextInput testID="account-email" accessibilityLabel="이메일" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!busy}/>
        <TextInput testID="account-password" accessibilityLabel="비밀번호" value={secret} onChangeText={setSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" editable={!busy}/>
        <ActionButton testID="account-email-login" label="로그인" disabled={busy||!email.trim()||!secret} onPress={()=>{const input=secret;setSecret('');void run(()=>controller.signInEmail(email.trim(),input));}}/>
        <ActionButton label="취소" variant="quiet" disabled={busy} onPress={()=>{setSecret('');setOpen(false);}}/>
      </View></SafeWindow>
    </Modal>
  </View>;
}
export function GuestConnectionDialog({controller,state}:{controller:VaultAccountController;state:AccountViewState}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setMessage('');try{await action();}catch{setMessage('연결할 기록을 다시 확인해 주세요.');}finally{setBusy(false);}};
  return <View style={ui.section} testID="guest-account-connection" accessibilityRole="alert">
    <Text style={ui.heading}>이 기기의 {state.connection?.expectedRecordCount??0}개 기록을 계정에 연결할까요?</Text>
    <Text style={ui.body}>저장된 답변과 과거 질문노트 기준입니다. 다른 계정의 기록은 포함하지 않습니다.</Text>
    <Text style={ui.muted}>{DEVICE_ONLY_ACCOUNT_COPY}</Text>
    <ActionButton testID="guest-account-connect" label="이 계정에 연결" disabled={busy} onPress={()=>void run(()=>controller.connect('connect'))}/>
    <ActionButton testID="guest-account-separate" label="게스트로 남겨두기" variant="secondary" disabled={busy} onPress={()=>void run(()=>controller.connect('separate'))}/>
    <ActionButton testID="guest-account-cancel" label="취소" variant="quiet" disabled={busy} onPress={()=>void run(()=>controller.logout())}/>
    {message?<Text style={ui.body}>{message}</Text>:null}
  </View>;
}
