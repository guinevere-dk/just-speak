import React,{useEffect,useRef,useState} from 'react';
import {AppState,Keyboard,Modal,Text,TextInput,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
import {DocumentHeader} from '../../components/ui';
import {ActionButton,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';
import {authErrorCopy} from '../settings/AccountSection';

import {EMAIL_PASSWORD_GUIDANCE,emailPasswordIssue} from '../../accounts/emailPasswordPolicy';
import {AccountAgeForm} from './AccountAgeForm';
import {AccountAgeDeclaration,eligibleAgeDeclaration} from '../../config/accountAge';

type EmailMode='login'|'signup'|'reset';
/** Firebase SDK only. Secrets live in this form, never in storage or diagnostics. */
export function EmailLoginDialog({visible,controller,state,onClose}:{visible:boolean;controller?:VaultAccountController;state?:AccountViewState;onClose:()=>void}){
 const [email,setEmail]=useState(''),[secret,setSecret]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[mode,setMode]=useState<EmailMode>('login');
 const alive=useRef(true),epoch=useRef(0),locked=useRef(false),password=useRef<TextInput>(null),confirmPassword=useRef<TextInput>(null);
 const latest=useRef({visible,generation:state?.generation});latest.current={visible,generation:state?.generation};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;epoch.current++;};},[]);
 useEffect(()=>{epoch.current++;setEmail('');setSecret('');setConfirmation('');setMessage('');setMode('login');},[visible]);
 useEffect(()=>{const subscription=AppState.addEventListener('change',next=>{if(next!=='active'){setSecret('');setConfirmation('');}});return()=>subscription.remove();},[]);
 const configured=!!controller&&state?.configured===true;
 const passwordIssue=mode==='signup'?emailPasswordIssue(secret):undefined;
 const close=()=>{epoch.current++;setSecret('');setConfirmation('');Keyboard.dismiss();onClose();};
 const choose=(next:EmailMode)=>{if(locked.current)return;epoch.current++;setSecret('');setConfirmation('');setMessage('');setMode(next);};
 const submit=async(age?:AccountAgeDeclaration)=>{
  if(!latest.current.visible||locked.current||!configured||!controller||!email.trim()||(mode!=='reset'&&!secret)||(mode==='signup'&&(!!passwordIssue||secret!==confirmation)))return;
  const operation=epoch.current,generation=state?.generation,input=secret,address=email.trim();
  if(controller.snapshot().generation!==generation)return;
  if(mode==='signup'&&!eligibleAgeDeclaration(age))return;
  locked.current=true;setBusy(true);setSecret('');setConfirmation('');setMessage('');Keyboard.dismiss();
  let requestGeneration=generation;
  try{
   const request=mode==='signup'?controller.signUpEmail(address,input,true,{...age!}):mode==='reset'?controller.sendPasswordResetEmail(address):controller.signInEmail(address,input);
   // The controller revokes private learning access synchronously. Its own new
   // generation is expected; a later, unrelated account change is not.
   requestGeneration=controller.snapshot().generation;
   await request;
   if(alive.current&&epoch.current===operation&&controller.snapshot().generation===requestGeneration){
    if(mode==='reset')setMessage('해당 계정이 있으면 재설정 메일을 보냈어요.');else onClose();
   }
  }catch(error){if(alive.current&&epoch.current===operation&&latest.current.visible&&controller.snapshot().generation===requestGeneration)setMessage(authErrorCopy(error));}
  finally{locked.current=false;if(alive.current){setSecret('');setConfirmation('');setBusy(false);}}
 };
 const title=mode==='signup'?'이메일로 가입':mode==='reset'?'비밀번호 찾기':'이메일로 로그인';
 return <Modal testID="profile-email-dialog" visible={visible} animationType="slide" onRequestClose={close}>
  <SafeAreaProvider><SafeWindow><Screen focus><DocumentHeader safeAreaTop={false} title={title} onBack={close} testID="profile-email-close"/>
   <PageScroll contentContainerStyle={{gap:space.lg}}>
    <TextInput testID="profile-email-address" accessibilityLabel="이메일" placeholder="이메일" style={inputStyle} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" returnKeyType={mode==='reset'?'done':'next'} onSubmitEditing={()=>{if(mode==='reset')void submit();else password.current?.focus();}} maxLength={320} editable={!busy}/>
    {mode!=='reset'?<View style={{gap:space.xs}}><TextInput ref={password} testID="profile-email-secret" accessibilityLabel="매일 오픽 비밀번호" placeholder={mode==='signup'?'비밀번호':'매일 오픽 비밀번호'} style={inputStyle} value={secret} onChangeText={setSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType={mode==='signup'?'newPassword':'password'} autoComplete={mode==='signup'?'new-password':'current-password'} returnKeyType={mode==='signup'?'next':'done'} onSubmitEditing={()=>{if(mode==='signup')confirmPassword.current?.focus();else void submit();}} maxLength={mode==='signup'?4096:128} editable={!busy}/>{mode==='signup'?<Text testID="profile-email-password-guidance" accessibilityRole={secret&&passwordIssue?'alert':undefined} accessibilityLiveRegion="polite" style={[ui.muted,secret&&passwordIssue?{color:colors.danger}:undefined]}>{secret&&passwordIssue?passwordIssue:EMAIL_PASSWORD_GUIDANCE}</Text>:null}</View>:null}
    {mode==='signup'?<TextInput ref={confirmPassword} testID="profile-email-confirm-secret" accessibilityLabel="비밀번호 확인" placeholder="비밀번호 확인" style={inputStyle} value={confirmation} onChangeText={setConfirmation} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" autoComplete="new-password" returnKeyType="done" onSubmitEditing={()=>Keyboard.dismiss()} maxLength={4096} editable={!busy}/>:null}
    {mode==='signup'&&confirmation&&secret!==confirmation?<Text testID="profile-email-password-mismatch" accessibilityRole="alert" style={[ui.muted,{color:colors.danger}]}>비밀번호가 일치하지 않아요.</Text>:null}
    {mode==='signup'?<Text testID="profile-email-signup-notice" style={ui.muted}>가입 후 메일로 이메일 주소를 인증해 주세요.</Text>:null}
    {message?<Text testID="profile-email-error" accessibilityRole="alert" style={ui.body}>{message}</Text>:null}
    {mode==='signup'?<AccountAgeForm submitTestID="profile-email-submit" submitLabel="가입하고 인증 메일 받기" busy={busy} disabled={!configured||!email.trim()||!secret||!!passwordIssue||secret!==confirmation} onSubmit={age=>submit(age)}/>:<ActionButton testID="profile-email-submit" label={mode==='reset'?'재설정 메일 받기':'로그인'} busy={busy} disabled={!configured||!email.trim()||(mode!=='reset'&&!secret)} onPress={()=>void submit()}/>}
    {mode==='login'?<View style={{gap:space.xs}}><ActionButton testID="profile-email-signup" label="처음이라면 가입하기" variant="quiet" disabled={busy} onPress={()=>choose('signup')}/><ActionButton testID="profile-email-reset" label="비밀번호 찾기" variant="quiet" disabled={busy} onPress={()=>choose('reset')}/></View>:<ActionButton testID="profile-email-back-login" label="로그인으로 돌아가기" variant="quiet" disabled={busy} onPress={()=>choose('login')}/>}
   </PageScroll>
  </Screen></SafeWindow></SafeAreaProvider>
 </Modal>;
}
const inputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,paddingVertical:space.md,paddingHorizontal:space.lg,minHeight:50,minWidth:0,color:colors.ink,fontSize:16};
