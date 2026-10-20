import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {BackHandler,Keyboard,Text,TextInput,View} from 'react-native';
import {ActionButton,PageScroll,Screen,ui} from '../../ui/primitives';
import {createTransferWorkspace,transferWorkspaceAllowed} from '../../accounts/transferWorkspaceNative';
import {NativeModules,Platform} from 'react-native';
import {colors,radius,space} from '../../ui/theme';
import type {TransferMode,TransferWorkspaceController} from '../../accounts/transferWorkspaceController';
import {LearningTransferSection} from './LearningTransferSection';
const input={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,minHeight:50,minWidth:0,color:colors.ink,fontSize:16};
export function TransferWorkspace({controller:provided,mode='backup',onExit,purpose='transfer'}:{controller?:TransferWorkspaceController;mode?:TransferMode;onExit?:()=>void;purpose?:'transfer'|'learning'}){
  const controller=useMemo(()=>provided??createTransferWorkspace(mode),[provided,mode]);
  const state=useSyncExternalStore(controller.subscribe,controller.view);
  const [email,setEmail]=useState(''),[secret,setSecret]=useState(''),[authConsent,setAuthConsent]=useState(false),[localConsent,setLocalConsent]=useState(false),[message,setMessage]=useState('');
  const locked=useRef(false),alive=useRef(true),fileBusy=useRef(false);
  const [transferring,setTransferring]=useState(false),[review,setReview]=useState(false),[learning,setLearning]=useState(false);
  const setFileBusy=(busy:boolean)=>{fileBusy.current=busy;if(alive.current)setTransferring(busy);};
  const leave=()=>{if(!locked.current&&!fileBusy.current&&!controller.view().busy){Keyboard.dismiss();onExit?.();}};
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if((review||learning)&&controller.view().step==='ready')return false;leave();return true;});
    return()=>back.remove();
  },[controller,onExit,review,learning]);
  useEffect(()=>{setReview(false);setLearning(false);},[state.generation]);
  const permissions=useRef({auth:false,local:false});
  const googlePermission=useRef(false);
  const [googleConsent,setGoogleConsent]=useState(false);
  const secretInput=useRef<TextInput|null>(null);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.dispose();};},[controller]);
  const run=async(work:()=>Promise<void>)=>{if(locked.current||fileBusy.current)return;locked.current=true;setMessage('');try{await work();}catch{if(alive.current)setMessage('준비 또는 인증을 완료하지 못했습니다. 원본은 삭제하지 않았습니다. 계정·범위 확인이 필요한 상태에서 작업을 진행하지 마세요.');}finally{locked.current=false;if(alive.current)setSecret('');}};
  const authenticate=(method:'email'|'current'|'google')=>{
    if(!permissions.current.auth||locked.current||fileBusy.current||state.busy||controller.view().generation!==state.generation)return;const password=secret,selected=email.trim();setSecret('');
    if(method==='email'&&(!selected||!password))return;
    if(method==='google'&&!googlePermission.current)return;
    permissions.current.local=false;setLocalConsent(false);
    Keyboard.dismiss();void run(()=>controller.authenticate(method,true,method==='email'?selected:'',method==='email'?password:'',method==='google'&&googlePermission.current));
  };
  const snapshot=controller.snapshot();
  if(learning&&state.step==='ready'&&snapshot.session){
    const LearningApp=require('./TransferLearningApp').TransferLearningApp;
    return <LearningApp key={state.generation} session={snapshot.session} onBack={()=>{setLearning(false);void run(()=>controller.refreshLocalSummary(state.generation));}}/>;
  }
  if(review&&state.step==='ready'&&snapshot.session){
    const Review=require('./TransferLearningReview').TransferLearningReview;
    return <Review key={state.generation} session={snapshot.session} onBack={()=>setReview(false)}/>;
  }
  return <Screen>
    {onExit?<ActionButton testID="transfer-back-entry" label="시작 화면으로 돌아가기" variant="quiet" disabled={state.busy||transferring} onPress={leave}/>:null}
    <PageScroll testID="isolated-transfer-workspace"><View style={ui.section}>
    <Text style={ui.heading}>{purpose==='learning'?'일반 앱 준비':mode==='backup'?'원본 유지 백업·검증':'빈 계정 자료에 복원'}</Text>
    <Text style={ui.muted}>{purpose==='learning'?'기존 계정의 이 기기 학습 자료를 확인한 뒤 일반 앱으로 이동합니다.':'백업·복원 준비 화면입니다.'} 화면을 여는 것만으로 로그인 복원이나 토큰 갱신을 시작하지 않습니다.</Text>
    <Text style={ui.body}>먼저 사용할 기존 인증 계정을 명시적으로 선택하세요. 인증 버튼을 누르면 Firebase 인증·토큰 갱신 네트워크 요청이 가능합니다. 계정 자료 연결은 이후 별도 선택이며 새 가입·Google 권한 연결은 여기서 수행하지 않습니다.</Text>
    <ActionButton testID="transfer-auth-consent" label={authConsent?'기존 계정 인증 범위 확인 완료':'기존 계정 인증·토큰 갱신을 허용'} variant="quiet" disabled={state.busy||transferring} onPress={()=>{if(!locked.current&&!fileBusy.current){permissions.current.auth=!permissions.current.auth;setAuthConsent(permissions.current.auth);}}}/>
    <Text style={ui.body}>기존 계정 이메일</Text>
    <TextInput keyboardType="email-address" returnKeyType="next" onSubmitEditing={()=>secretInput.current?.focus()} testID="transfer-account-email" accessibilityLabel="기존 계정 이메일" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="noExcludeDescendants" editable={!state.busy&&!transferring} style={input}/>
    <Text style={ui.body}>계정 비밀번호 (백업 파일 암호와 다름)</Text>
    <TextInput ref={secretInput} returnKeyType="done" onSubmitEditing={()=>authenticate('email')} testID="transfer-account-secret" accessibilityLabel="기존 계정 비밀번호" secureTextEntry value={secret} onChangeText={setSecret} autoComplete="off" autoCapitalize="none" autoCorrect={false} importantForAutofill="noExcludeDescendants" editable={!state.busy&&!transferring} style={input}/>
    <ActionButton testID="transfer-auth-email" label="이 기존 계정으로 인증" disabled={!authConsent||!email.trim()||!secret||state.busy||transferring} onPress={()=>authenticate('email')}/>
    <ActionButton testID="transfer-auth-current" label="이미 로그인된 기존 SDK 계정 확인" variant="secondary" disabled={!authConsent||state.busy||transferring} onPress={()=>authenticate('current')}/>
    <Text style={ui.muted}>Google-only 계정은 아래 별도 확인 후 선택할 수 있습니다. 이미 Google 사용을 허용한 계정이어도 Firebase에서 첫 인증이면 계정 기록이 생성될 수 있습니다. 기존 본인 Firebase 계정인지 확인하고 인증 영향까지 승인한 경우에만 진행하세요. 새 권한·가입 화면이나 모르는 계정이 보이면 중단하세요.</Text>
    <ActionButton testID="transfer-google-consent" label={googleConsent?'Google 인증 영향 확인 완료':'Google 계정 선택·Firebase 인증 영향을 확인하고 허용'} variant="quiet" disabled={state.busy||transferring} onPress={()=>{if(!locked.current&&!fileBusy.current){googlePermission.current=!googlePermission.current;setGoogleConsent(googlePermission.current);}}}/>
    <ActionButton testID="transfer-auth-google" label="기존 승인 Google 계정 선택으로 인증" variant="secondary" disabled={!authConsent||!googleConsent||state.busy||transferring} onPress={()=>authenticate('google')}/>
    {state.account?<Text style={ui.body}>선택된 인증 계정: {state.account.email??'이메일 표시 없음'} · 인증 완료. 다른 계정이면 자료 준비를 시작하지 마세요.</Text>:null}
    {state.step==='authenticated'?<>
      <Text style={ui.muted}>로컬 자료 준비는 기존 DB를 열고 no-backup 소유권 registry를 검증·필요 시 초기화합니다. 현재 guest 자료를 계정에 연결하는 선택은 다음 단계입니다. 원본 파일을 이동·삭제하지 않습니다.</Text>
      <ActionButton testID="transfer-local-consent" label={localConsent?'로컬 metadata 준비 범위 확인 완료':'로컬 metadata 준비를 허용'} variant="quiet" onPress={()=>{if(!locked.current&&!fileBusy.current){permissions.current.local=!permissions.current.local;setLocalConsent(permissions.current.local);}}} disabled={state.busy||transferring}/>
      <ActionButton testID="transfer-local-prepare" label="소유권 선택 단계 준비" disabled={!localConsent||state.busy} onPress={()=>{if(permissions.current.local&&!locked.current)void run(()=>controller.prepareLocal(true,state.generation));}}/>
    </>:null}
    {state.step==='choice'?<>
      <Text style={ui.body}>현재 guest 기록: {state.guestCount}개. 파일 이동·삭제 없이 로컬 소유권 metadata만 바뀝니다.</Text>
      {state.existing?<ActionButton testID="transfer-bind-existing" label="선택 계정의 기존 소유 자료만 열기" disabled={state.busy||transferring} onPress={()=>void run(()=>controller.chooseLocal('existing',true,state.generation))}/>:purpose==='learning'?<Text style={ui.body}>이 계정의 기존 학습 자료를 찾지 못했어요. 사용하던 계정인지 확인해 주세요.</Text>:<>
        {mode==='backup'?<ActionButton testID="transfer-bind-connect" label={`guest 기록 ${state.guestCount}개를 선택 계정에 연결하기`} disabled={state.busy||transferring} onPress={()=>void run(()=>controller.chooseLocal('connect',true,state.generation))}/>:null}
        <ActionButton testID="transfer-bind-separate" label={mode==='restore'?'기존 guest를 유지하고 이 계정의 빈 복원 대상 만들기':'guest를 유지하고 이 계정의 별도 빈 자료 만들기'} variant="secondary" disabled={state.busy||transferring} onPress={()=>void run(()=>controller.chooseLocal('separate',true,state.generation))}/>
      </>}
    </>:null}
    {state.step==='ready'?<><Text style={ui.body}>이 계정 소유 범위: 노트 {state.notes}개 · 참조 {state.references}개. 기대한 범위와 다르면 백업·복원을 실행하지 마세요.</Text>
      <ActionButton testID="transfer-open-learning" label="일반 4탭 앱으로 이동" disabled={state.busy||transferring} onPress={()=>{if(!locked.current&&!fileBusy.current&&controller.view().step==='ready'&&controller.view().generation===state.generation){Keyboard.dismiss();setLearning(true);}}}/>
      {purpose==='transfer'?<><Text style={ui.muted}>{mode==='backup'?'사용자가 파일 선택기에서 내부 공유 Download의 새 파일 이름을 선택합니다. 저장 후 파일을 닫고 같은 파일을 다시 골라 별도 검증하세요. 검증은 원본을 읽어 비교하며 복원하지 않습니다.':'같은 계정 소유 백업만 빈 대상에 복원합니다. 원본 기록 ID는 재생성되며 중복 영수증은 재삽입하지 않습니다. 선택·암호·동일 owner·DB/catalog 검증 실패는 중단됩니다.'} 암호는12~128자이며 사용자만 입력·보관합니다. 원본/이전 백업을 덮어쓰지 말고 cloud provider는 선택하지 마세요.</Text>
      <ActionButton testID="transfer-open-notes" label="답변노트와 녹음 열기" disabled={state.busy||transferring} onPress={()=>{if(!locked.current&&!fileBusy.current&&controller.view().step==='ready'&&controller.view().generation===state.generation){Keyboard.dismiss();setReview(true);}}}/>
      <LearningTransferSection controller={controller} state={snapshot} mode={mode} requireConsent onBusyChange={setFileBusy}/></>:null}
    </>:null}
    {message?<Text accessibilityLiveRegion="polite" style={ui.muted}>{message}</Text>:null}
  </View></PageScroll></Screen>;
}
export function TransferWorkspaceEntry({onBack}:{onBack?:()=>void}={}){
  const [mode,setMode]=useState<TransferMode|'learning'|null>(null);
  useEffect(()=>{if(mode||!onBack)return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onBack();return true;});return()=>back.remove();},[mode,onBack]);
  const allowed=Platform.OS==='android'&&transferWorkspaceAllowed(NativeModules?.AppBuildInfo);
  if(!allowed)return <Screen><PageScroll testID="transfer-workspace-unavailable"><Text style={ui.body}>이 빌드에서는 백업·복원 준비를 사용할 수 없습니다. 일반 화면으로 자동 전환하지 않습니다.</Text></PageScroll></Screen>;
  if(mode)return <TransferWorkspace key={mode} mode={mode==='learning'?'backup':mode} purpose={mode==='learning'?'learning':'transfer'} onExit={()=>setMode(null)}/>;
  return <Screen><PageScroll testID="transfer-workspace-entry"><View style={ui.section}>
    {onBack?<ActionButton testID="transfer-back-profile" label="내 정보로 돌아가기" variant="quiet" onPress={onBack}/>:null}
    <Text style={ui.heading}>이 기기의 학습 자료 열기</Text><Text style={ui.body}>아직 계정 SDK·토큰 갱신·자료 조회를 시작하지 않았습니다. 작업 목적을 선택한 후 계정 인증과 로컬 자료 연결을 각각 확인하세요.</Text>
    <ActionButton testID="transfer-mode-learning" label="일반 앱 열기" onPress={()=>{if(onBack)onBack();else setMode('learning');}}/>
    <ActionButton testID="transfer-mode-backup" label="원본 유지 백업·재열기 검증 준비" onPress={()=>setMode('backup')}/>
    <ActionButton testID="transfer-mode-restore" label="빈 계정 대상 복원 준비" variant="secondary" onPress={()=>setMode('restore')}/>
  </View></PageScroll></Screen>;
}
