import React,{useEffect,useRef,useState} from 'react';
import {Text} from 'react-native';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
import type {AccountOnboardingRecord,SignupAgeIntent} from '../../accounts/accountOnboarding';
import type {AccountAgeDeclaration} from '../../config/accountAge';
import {ActionButton,PageScroll,Screen,ScreenHeader,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {AccountAgeForm} from './AccountAgeForm';
import {StartupCover} from './StartupCover';

export function EnrollmentLoading(){return <StartupCover stage="feedback"/>;}
/** Server receipts decide completed enrollment. Local receipts only preserve offline local access. */
export function AccountEnrollmentBoundary({controller,accountState,experience,children}:{controller:VaultAccountController;accountState:AccountViewState;experience:AccountExperienceHandle;children:React.ReactNode}){
 const [record,setRecord]=useState<AccountOnboardingRecord|undefined>(undefined),[busy,setBusy]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const alive=useRef(true),attempted=useRef(new Set<string>()),remembered=useRef('');
 const entered=useRef(false),[,redraw]=useState(0);
 const {state,controller:service}=experience;
 useEffect(()=>{alive.current=true;let current=true;setError(false);void controller.onboardingRecord().then(value=>{if(current)setRecord(value);}).catch(()=>{if(current)setError(true);});return()=>{current=false;alive.current=false;};},[controller,accountState.generation,retry]);
 const current=()=>alive.current&&controller.snapshot().generation===accountState.generation&&controller.snapshot().session===accountState.session;
 const accept=async(age:AccountAgeDeclaration)=>{if(!current()||busy||state.busy||state.phase!=='consent'||!state.service)return;setBusy(true);setError(false);try{await service.accept(state.service.version,{...age});}catch{if(current())setError(true);}finally{if(current())setBusy(false);}};
 const deliver=async(draft:SignupAgeIntent)=>{
  if(!current()||busy||state.busy)return;attempted.current.add(draft.id);setBusy(true);setError(false);
  try{const captured=await controller.beginOnboarding(draft.id);if(!current())return;setRecord(value=>value?{...value,draft:captured}:value);const now=service.snapshot();if(now.phase!=='consent'||now.service?.version!==captured.version)throw Error('ONBOARDING_CHANGED');await service.accept(captured.version,captured.age);}
  catch{if(current())setError(true);}finally{if(current())setBusy(false);}
 };
 useEffect(()=>{if(state.phase==='consent'&&!state.busy&&!busy&&record?.draft&&!record.draft.attempted&&!attempted.current.has(record.draft.id))void deliver(record.draft);},[state.phase,state.busy,record?.draft?.id,busy]);
 useEffect(()=>{
  if(record===undefined||state.phase!=='ready'||!state.service?.accepted||!state.service.ageDeclaration||!state.allowance)return;
  const receipt=state.service.ageDeclaration,key=JSON.stringify([state.service.version,receipt]);if(remembered.current===key)return;remembered.current=key;
  void controller.rememberOnboarding(state.service).then(()=>{if(current())setRecord({draft:null,confirmed:{...receipt}});}).catch(()=>{remembered.current='';});
 },[record===undefined,state.phase,state.service,Boolean(state.allowance)]);
 const retryConnection=async()=>{if(!current()||busy||state.busy)return;setError(false);try{await service.connect();const now=service.snapshot();if(now.phase==='consent'&&record?.draft)await deliver(record.draft);}catch{if(current())setError(true);}};
 // One gate for this account generation's first connection. Returning users
 // with a confirmed local receipt enter immediately while connect() refreshes
 // in the background; server re-consent still revokes entry immediately.
 if(state.phase==='consent')entered.current=false;
 const returningConfirmed=Boolean(record?.confirmed&&!record.draft&&state.phase!=='consent');
 if(returningConfirmed||(state.phase==='ready'&&state.service?.accepted&&state.allowance&&!state.busy&&!busy))entered.current=true;
 if(entered.current)return <>{children}</>;
 if(!record&&!error)return <EnrollmentLoading/>;
 const waiting=busy||state.busy||state.phase==='idle'||state.phase==='connecting';
 if(waiting)return <EnrollmentLoading/>;
 if(error||state.phase==='error'||state.phase==='ready')return <StartupCover stage="feedback" failed failureMessage={state.message??undefined}
  onRetry={()=>{if(!current())return;if(!record)setRetry(value=>value+1);void retryConnection();}}
  onLocalRecords={record?.confirmed?()=>{if(current()){entered.current=true;redraw(value=>value+1);}}:undefined}
  onLogin={()=>{if(current())void controller.logout().catch(()=>{});}}/>;
 return <Screen focus><ScreenHeader title="가입 마무리" onBack={()=>void controller.logout().catch(()=>{})} backLabel="로그인으로 돌아가기" disabled={waiting}/><PageScroll contentContainerStyle={{gap:space.xl}}>
  {state.phase==='consent'&&record&&!record.draft?<AccountAgeForm onSubmit={accept} onUnder16={()=>void controller.logout().catch(()=>{})}/>:<>
   <Text style={ui.body}>{record?.draft?'가입 때 확인한 정보로 계속할게요.':'가입 정보를 확인하지 못했어요.'}</Text>
   <ActionButton testID="enrollment-retry" label="다시 확인" onPress={()=>{if(!record)setRetry(value=>value+1);else void retryConnection();}}/>
  </>}
  {error||state.error?<Text testID="enrollment-error" accessibilityRole="alert" style={ui.muted}>연결을 확인하지 못했어요. 입력한 가입 정보와 기존 기록은 유지됩니다.</Text>:null}
 </PageScroll></Screen>;
}
