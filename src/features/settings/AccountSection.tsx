import React, { useRef, useState } from 'react';
import { Modal, Text, TextInput, View } from 'react-native';
import { ActionButton, PageScroll, SafeWindow, ui } from '../../ui/primitives';
import { colors, radius, space } from '../../ui/theme';
import type { AccountViewState, VaultAccountController } from '../../accounts/vaultAccountController';
import { getAccountDevelopmentFlags } from '../../config/accountDevelopment';

export const DEVICE_ONLY_ACCOUNT_COPY='프로젝트와 녹음은 이 기기에만 저장됩니다. 로그인해도 다른 기기로 동기화하거나 업로드하지 않습니다. 로그아웃하면 해당 계정 기록이 숨겨지며 같은 계정으로 다시 로그인하면 이 기기에서 복원됩니다.';
export function authErrorCopy(error:unknown):string {
  const code=error&&typeof error==='object'&&'code' in error?String(error.code):error instanceof Error?error.message:'';
  const copy:Record<string,string>={AUTH_CANCELLED:'Google 로그인을 취소했어요.',AUTH_ACCOUNT_CONFLICT:'다른 로그인 방법에 연결된 계정이에요. 기존 방법으로 로그인한 뒤 직접 연결해 주세요. 기록이나 구독을 이메일 주소로 합치지 않습니다.',
    AUTH_REAUTH_REQUIRED:'안전한 연결을 위해 기존 이메일 계정의 비밀번호를 다시 확인해 주세요.',AUTH_EMAIL_UNVERIFIED:'이메일의 인증 링크를 열고 인증 상태를 다시 확인해 주세요.',
    AUTH_NOT_CONFIGURED:'이 빌드는 Firebase 로그인 설정 승인을 기다리고 있어요. 기존 게스트 기록은 그대로 사용할 수 있어요.',AUTH_GOOGLE_NOT_CONFIGURED:'Google 로그인 설정이 아직 완료되지 않았어요.',
    AUTH_SESSION_STALE:'로그인 상태가 바뀌었어요. 다시 로그인해 주세요.',AUTH_WEAK_PASSWORD:'비밀번호는 8자 이상으로 입력해 주세요.',AUTH_RATE_LIMITED:'요청이 많아요. 잠시 뒤 다시 시도해 주세요.'};
  return copy[code]??'로그인을 확인하지 못했어요. 이메일·비밀번호와 인터넷 연결을 확인해 주세요.';
}
type Mode='login'|'signup'|'reset'|'reauth';
const inputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,minHeight:48,color:colors.ink};
/** Unconfigured builds display the same form with external actions disabled. */
export function AccountSection({controller,state}:{controller?:VaultAccountController;state?:AccountViewState}) {
  const [mode,setMode]=useState<Mode|null>(null),[email,setEmail]=useState(''),[secret,setSecret]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const locked=useRef(false),configured=!!controller&&state?.configured===true,account=state?.account;
  const googleConfigured=configured&&getAccountDevelopmentFlags().googleEnabled;
  const choose=(next:Mode|null)=>{setSecret('');setMessage('');setMode(next);};
  const run=async(action:()=>Promise<void>,success?:string)=>{if(locked.current)return;locked.current=true;setBusy(true);setMessage('');try{await action();if(success)setMessage(success);else setMode(null);}catch(error){setMessage(authErrorCopy(error));}finally{setSecret('');locked.current=false;setBusy(false);}};
  const submit=()=>{if(!controller||!configured||!mode)return;const input=secret;setSecret('');
    if(mode==='reset')void run(()=>controller.sendPasswordResetEmail(email.trim()),'해당 계정이 있으면 재설정 안내를 보냈어요. 메일함과 스팸함을 확인해 주세요.');
    else if(mode==='signup')void run(()=>controller.signUpEmail(email.trim(),input));
    else if(mode==='reauth')void run(()=>controller.reauthenticateEmail(input),'비밀번호를 확인했어요. Google 계정 연결을 다시 눌러 주세요.');
    else void run(()=>controller.signInEmail(email.trim(),input));
  };
  const title=mode==='signup'?'이메일로 가입':mode==='reset'?'비밀번호 재설정':mode==='reauth'?'기존 비밀번호 확인':'이메일로 로그인';
  return <View style={ui.section} testID="account-section">
    <Text style={ui.heading}>계정</Text><Text style={ui.body}>{account?.email??(account?'로그인됨':'게스트로 사용 중')}</Text>
    <Text style={ui.muted}>{DEVICE_ONLY_ACCOUNT_COPY}</Text>
    {!configured?<Text accessibilityRole="alert" style={ui.muted}>이 빌드는 로그인 설정 승인을 기다리고 있어요. 이메일 화면을 확인할 수 있으며 가입·메일 발송·Google 로그인은 아직 실행되지 않습니다.</Text>:null}
    {configured&&!googleConfigured?<Text accessibilityRole="alert" style={ui.muted}>Google 로그인 설정을 기다리고 있어요. 이메일로 로그인하거나 가입할 수 있어요.</Text>:null}
    {account?<>
      {account.emailVerified!==true?<View testID="account-verification">
        <Text style={ui.heading}>이메일 인증이 필요해요</Text><Text style={ui.body}>인증 전에는 계정 기록 연결·AI 이용·구독 권한을 사용할 수 없어요. 인증 메일의 링크를 연 뒤 아래에서 확인해 주세요.</Text>
        <ActionButton testID="account-send-verification" label="인증 메일 보내기" disabled={!configured||busy} onPress={()=>void run(()=>controller!.sendEmailVerification(),'인증 안내를 보냈어요. 메일함과 스팸함을 확인해 주세요.')}/>
        <ActionButton testID="account-refresh-verification" label="인증 완료 확인" variant="secondary" disabled={!configured||busy} onPress={()=>void run(()=>controller!.reloadVerification())}/>
      </View>:account.providers?.includes('password')&&!account.providers?.includes('google.com')?<>
        <Text style={ui.muted}>현재 계정에 Google 로그인 방법을 직접 연결합니다. 동일한 이메일이어도 별도 계정의 기록·구독을 자동으로 합치지 않아요.</Text>
        <ActionButton testID="account-reauth-open" label="기존 비밀번호 확인" variant="quiet" disabled={busy} onPress={()=>choose('reauth')}/>
        <ActionButton testID="account-google-link" label="현재 계정에 Google 연결" variant="secondary" disabled={!googleConfigured||busy} onPress={()=>void run(()=>controller!.linkGoogle())}/>
      </>:null}
      <ActionButton testID="account-logout" label="로그아웃 · 게스트로 돌아가기" variant="quiet" disabled={busy} onPress={()=>void run(()=>controller!.logout())}/>
    </>:<>
      <ActionButton testID="account-email-open" label="이메일로 로그인" variant="secondary" disabled={busy} onPress={()=>choose('login')}/>
      <ActionButton testID="account-signup-open" label="이메일로 가입" variant="quiet" disabled={busy} onPress={()=>choose('signup')}/>
      <ActionButton testID="account-reset-open" label="비밀번호 재설정" variant="quiet" disabled={busy} onPress={()=>choose('reset')}/>
      <ActionButton testID="account-google-login" label="Google로 로그인" variant="secondary" disabled={!googleConfigured||busy} onPress={()=>void run(()=>controller!.signInGoogle())}/>
    </>}
    {message&&!mode?<Text accessibilityRole="alert" style={ui.body}>{message}</Text>:null}
    {state?.authError&&!message?<Text accessibilityRole="alert" style={ui.body}>{authErrorCopy({code:state.authError})}</Text>:null}
    {state?.phase==='error'?<ActionButton label="로그인 상태 다시 확인" variant="quiet" onPress={()=>void run(()=>controller!.restore())}/>:null}
    <Modal visible={mode!==null} transparent={false} onRequestClose={()=>{if(!busy)choose(null);}}>
      <SafeWindow><PageScroll><View style={ui.section}>
        <Text style={ui.heading}>{title}</Text>
        {!configured?<Text accessibilityRole="alert" style={ui.body}>로그인 설정 대기 중 · 이 화면에서는 실제 가입이나 메일 발송을 실행할 수 없어요.</Text>:null}
        {mode==='signup'?<Text style={ui.body}>비밀번호 8자 이상으로 가입한 뒤 이메일을 인증해 주세요. 인증 메일은 다음 화면에서 직접 요청합니다. 연구 참여는 별도의 선택 사항입니다.</Text>:null}
        {mode!=='reauth'?<TextInput testID="account-email" accessibilityLabel="이메일" placeholder="이메일" style={inputStyle} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={320} editable={!busy}/>:null}
        {mode!=='reset'?<TextInput testID="account-password" accessibilityLabel="비밀번호" placeholder={mode==='signup'?'비밀번호 (8자 이상)':'비밀번호'} style={inputStyle} value={secret} onChangeText={setSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType={mode==='signup'?'newPassword':'password'} maxLength={128} editable={!busy}/>:null}
        {message?<Text accessibilityRole="alert" style={ui.body}>{message}</Text>:null}
        <ActionButton testID={`account-email-${mode??'login'}`} label={mode==='reset'?'재설정 안내 받기':mode==='signup'?'가입하고 이메일 인증하기':mode==='reauth'?'비밀번호 확인':'로그인'} disabled={!configured||busy||(mode!=='reauth'&&!email.trim())||(mode!=='reset'&&(!secret||(mode==='signup'&&secret.length<8)))} onPress={submit}/>
        <ActionButton testID="account-form-cancel" label="닫기" variant="quiet" disabled={busy} onPress={()=>choose(null)}/>
      </View></PageScroll></SafeWindow>
    </Modal>
  </View>;
}
export function GuestConnectionDialog({controller,state}:{controller:VaultAccountController;state:AccountViewState}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const run=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);setMessage('');try{await action();}catch{setMessage('연결할 기록을 다시 확인해 주세요.');}finally{setBusy(false);}};
  return <View style={ui.section} testID="guest-account-connection" accessibilityRole="alert">
    <Text style={ui.heading}>이 기기의 {state.connection?.expectedRecordCount??0}개 기록을 계정에 연결할까요?</Text>
    <Text style={ui.body}>기존 프로젝트의 로컬 소유자를 변경합니다. 다른 계정의 기록은 합치지 않습니다.</Text><Text style={ui.muted}>{DEVICE_ONLY_ACCOUNT_COPY}</Text>
    <ActionButton testID="guest-account-connect" label="이 계정에 연결" disabled={busy} onPress={()=>void run(()=>controller.connect('connect'))}/>
    <ActionButton testID="guest-account-separate" label="게스트에 남겨두기" variant="secondary" disabled={busy} onPress={()=>void run(()=>controller.connect('separate'))}/>
    <ActionButton testID="guest-account-cancel" label="취소" variant="quiet" disabled={busy} onPress={()=>void run(()=>controller.logout())}/>
    {message?<Text style={ui.body}>{message}</Text>:null}
  </View>;
}
