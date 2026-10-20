import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {ActionButton,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {getAccountVerificationClientEnabled} from '../../config/accountVerificationClient';
import {prepareNativeVerificationRegistration,VerificationRegistration} from '../../accounts/accountVerificationClient';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
type Props={controller:VaultAccountController;state:AccountViewState};
export function VerificationRegistrationSection(props:Props){
 return getAccountVerificationClientEnabled()?<VerificationRegistrationControls {...props}/>:null;
}
/** Internal verification build only; no automatic auth, registration or network. */
export function VerificationRegistrationControls({controller,state}:Props){
 const [result,setResult]=useState<VerificationRegistration|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const lock=useRef<number|null>(null),version=useRef(0),alive=useRef(true);
 const ready=state.phase==='ready'&&!!state.account&&state.account.emailVerified===true;
 useEffect(()=>{alive.current=true;version.current++;lock.current=null;setBusy(false);setResult(null);setError(false);return()=>{alive.current=false;version.current++;};},[controller,state.generation,state.account?.issuer,state.account?.subject,state.account?.emailVerified]);
 const prepare=async()=>{
  if(!ready||lock.current!==null||!getAccountVerificationClientEnabled())return;
  const ticket=version.current;lock.current=ticket;setBusy(true);setError(false);setResult(null);
  try{const value=await prepareNativeVerificationRegistration(controller);if(alive.current&&ticket===version.current)setResult(value);}
  catch{if(alive.current&&ticket===version.current)setError(true);}
  finally{if(lock.current===ticket)lock.current=null;if(alive.current&&ticket===version.current)setBusy(false);}
 };
 return <View testID="verification-registration" style={[ui.section,{gap:space.sm}]}>
  <Text style={ui.heading}>출시 전 연결 확인</Text>
  <Text style={ui.muted}>별도 검증 서버 · AI·결제 꺼짐</Text>
  <ActionButton testID="verification-registration-prepare" label="계정·기기 등록 정보 준비" disabled={!ready} busy={busy} onPress={()=>void prepare()}/>
  {!ready?<Text style={ui.body}>내 정보에서 로그인한 뒤 준비해 주세요.</Text>:null}
  {ready&&result?<View testID="verification-registration-result" style={{gap:space.sm}}>
   <Text style={ui.body}>계정 확인 코드</Text><Text testID="verification-identity-hash" selectable style={ui.muted}>{result.identitySha256}</Text>
   <Text style={ui.body}>기기 확인 코드</Text><Text testID="verification-installation-hash" selectable style={ui.muted}>{result.installationSha256}</Text>
   <Text style={ui.muted}>등록용 코드가 준비됐어요. 서버 등록 후 내 정보에서 이용 횟수를 확인해 주세요.</Text>
  </View>:null}
  {error?<Text accessibilityRole="alert" style={ui.body}>등록 정보를 준비하지 못했어요. 로그인과 Play 설치 상태를 확인한 뒤 다시 시도해 주세요.</Text>:null}
 </View>;
}
