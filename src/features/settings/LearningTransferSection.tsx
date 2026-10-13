import React,{useEffect,useRef,useState} from 'react';
import {Text,TextInput,View} from 'react-native';
import {ActionButton,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';
import type {AccountViewState} from '../../accounts/vaultAccountController';
import type {LearningTransferController} from '../../accounts/learningTransferService';
import {exportLocalLearning,restoreLocalLearning,verifyLocalLearning} from '../../accounts/learningTransferService';
const inputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,paddingVertical:space.md,paddingHorizontal:space.lg,minHeight:50,minWidth:0,color:colors.ink,fontSize:16};
export function LearningTransferSection({controller,state,mode,requireConsent=false}:{controller:LearningTransferController;state:AccountViewState;mode?:'backup'|'restore';requireConsent?:boolean}){
  const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');const locked=useRef(false);
  const alive=useRef(true);
  const [consent,setConsent]=useState(false);const consentRef=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{setMessage('');setPassword('');setConsent(false);consentRef.current=false;},[state.generation]);
  const available=state.phase==='ready'&&state.account?.emailVerified===true&&!!state.session&&state.session.snapshot.ownerKey!=='guest';
  const run=async(action:'export'|'restore'|'verify')=>{
    if(locked.current||!available||password.length<12||requireConsent&&!consentRef.current||controller.snapshot().generation!==state.generation||mode==='restore'&&action!=='restore'||mode==='backup'&&action==='restore')return;locked.current=true;setBusy(true);setMessage('');
    const generation=state.generation;
    const report=(text:string)=>{if(alive.current&&controller.snapshot().generation===generation)setMessage(text);};
    const captured=password;setPassword('');
    try{if(action==='verify'){const result=await verifyLocalLearning(controller,captured);report(`파일이 현재 답변노트 ${result.counts.user_question_notes}개·학습 기록·녹음 원본과 일치해요. 새 앱의 실제 복원은 별도로 확인해야 해요.`);}
    else if(action==='restore'){const result=await restoreLocalLearning(controller,captured);report(result.repeated?'이미 복원한 파일이에요. 기록을 추가하지 않았어요.':`답변노트 ${result.counts.user_question_notes}개와 학습 기록을 복원했어요.`);}else{await exportLocalLearning(controller,captured);report('암호화한 기록 파일을 저장했어요. 원래 기록은 그대로예요.');}}
    catch(error){const code=(error as any)?.code??(error as Error)?.message;report(code==='TRANSFER_CANCELLED'?'파일 선택을 취소했어요.':code==='TRANSFER_TARGET_NOT_EMPTY'||code==='TRANSFER_TARGET_PREFERENCES_EXIST'?'복원할 계정에 이미 기록이나 학습 설정이 있어요. 덮어쓰지 않았어요.':'복원·저장을 완료하지 못했어요. 같은 로그인 계정, 파일 비밀번호와 파일 상태를 확인해 주세요. 원래 기록은 지우지 않았어요.');}
    finally{locked.current=false;if(alive.current){setBusy(false);setPassword('');}}
  };
  return <View style={ui.section} testID="learning-transfer-section">
    <Text style={ui.heading}>이 기기의 기록 파일</Text>
    <Text style={ui.muted}>로그인한 내 계정의 답변노트·단어장·녹음을 암호화한 파일로 저장합니다. 이 기기 저장소를 선택해 주세요. 복원은 같은 계정의 비어 있는 기록 공간에서만 가능합니다. 로그인 토큰·접속 코드·구독 권한은 옮기지 않아요.</Text>
    {!available?<Text style={ui.muted}>먼저 기존 계정으로 로그인하고 인증을 확인해 주세요.</Text>:null}
    {requireConsent?<><Text style={ui.muted}>{mode==='restore'?'선택한 백업의 내용을 이 계정의 빈 자료에 새 파일과 DB 행으로 복원합니다. 원본이나 다른 계정을 합치지 않습니다.':'현재 계정 기록·참조 음성을 기기 내부에서 읽고 로컬 암호화 파일 생성 또는 재열기 비교만 합니다. 원본을 복원하거나 삭제하지 않습니다.'} 인증 토큰 갱신과 생성 임시복사본의 정리가 포함됩니다. 암호는 사용자만 직접 입력하고 채팅·캡처로 전달하지 마세요.</Text><ActionButton testID="transfer-consent" label={consent?'작업 범위 확인 완료':'이 작업 범위를 확인하고 허용'} variant="quiet" disabled={busy} onPress={()=>{if(!locked.current){consentRef.current=!consentRef.current;setConsent(consentRef.current);}}}/></>:null}
    <TextInput testID="transfer-password" accessibilityLabel="기록 파일 비밀번호" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="noExcludeDescendants" maxLength={128} editable={!!available&&!busy} value={password} onChangeText={setPassword} placeholder="파일 비밀번호 (12자 이상)" style={inputStyle}/>
    <Text style={ui.muted}>파일과 비밀번호를 따로 보관해 주세요. 비밀번호를 잃으면 파일을 복원할 수 없어요. 앱을 삭제하기 전에 저장한 파일을 다시 열어 원본과 일치하는지 검증해 주세요. 새 앱의 실제 복원은 별도로 확인해야 합니다.</Text>
    <Text style={ui.muted}>현재 녹음은 파일당 8MB, 전체 12MB까지 저장할 수 있어요. 한도를 넘으면 저장을 중단하며 기록을 일부만 옮기지 않아요.</Text>
    {mode!=='restore'?<ActionButton testID="transfer-export" label="로컬 기록 파일 저장" variant="secondary" disabled={!available||password.length<12||busy||requireConsent&&!consent} busy={busy} onPress={()=>void run('export')}/>:null}
    {mode!=='restore'?<ActionButton testID="transfer-verify" label="저장한 파일 원본 검증" variant="secondary" disabled={!available||password.length<12||busy||requireConsent&&!consent} onPress={()=>void run('verify')}/>:null}
    {mode!=='backup'?<ActionButton testID="transfer-import" label="로컬 기록 파일 복원" variant="secondary" disabled={!available||password.length<12||busy||requireConsent&&!consent} onPress={()=>void run('restore')}/>:null}
    {message?<Text accessibilityLiveRegion="polite" style={ui.muted}>{message}</Text>:null}
  </View>;
}
