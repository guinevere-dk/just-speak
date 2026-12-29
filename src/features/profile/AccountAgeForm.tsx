import React,{useEffect,useRef,useState} from 'react';
import {Alert,Modal,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DocumentHeader} from '../../components/ui';
import {ActionButton,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {space,type} from '../../ui/theme';
import {AGE_COPY,AccountAgeChoice,AccountAgeDeclaration,eligibleAgeDeclaration} from '../../config/accountAge';
import {ACCOUNT_SERVICE_COPY} from '../../config/accountService';
import {AccountServiceNotice} from './AccountServiceNotice';
import {AgeEligibilityFields} from './AgeEligibility';

/** One explicit action for common service consent; teens confirm in the notice itself. */
export function AccountAgeForm({onSubmit,onUnder16,disabled=false,busy=false,initialChoice,submitLabel='동의하고 시작하기',submitTestID='login-age-continue'}:{onSubmit:(value:AccountAgeDeclaration)=>Promise<void>|void;onUnder16?:()=>void;disabled?:boolean;busy?:boolean;initialChoice?:AccountAgeDeclaration;submitLabel?:string;submitTestID?:string}){
 const [choice,setChoice]=useState<AccountAgeChoice|null>(initialChoice?{band:initialChoice.band,guardianPermission:false}:null),[teenOpen,setTeenOpen]=useState(false);
 const selected=useRef(choice),noticeOpen=useRef(false),used=useRef(false),alive=useRef(true);
 const latest=useRef({disabled,busy,onSubmit});latest.current={disabled,busy,onSubmit};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;noticeOpen.current=false;};},[]);
 const publish=async(value:AccountAgeDeclaration)=>{
  if(!alive.current||used.current||latest.current.disabled||latest.current.busy||selected.current?.band!==value.band||!eligibleAgeDeclaration(value))return;
  used.current=true;try{await latest.current.onSubmit({...value});}finally{used.current=false;}
 };
 const close=()=>{noticeOpen.current=false;setTeenOpen(false);};
 const proceed=()=>{
  if(!alive.current||used.current||latest.current.disabled||latest.current.busy)return;
  const value=selected.current;if(!value)return;
  if(value.band==='under16'){Alert.alert('가입할 수 없어요','매일 오픽은 만 16세 이상부터 이용할 수 있어요.',[{text:'확인',onPress:()=>{if(alive.current&&selected.current?.band==='under16')onUnder16?.();}}]);return;}
  if(value.band==='16_18'){noticeOpen.current=true;setTeenOpen(true);return;}
  void publish({band:'19_plus',guardianPermission:false});
 };
 return <View testID="account-age-form" style={{gap:space.lg}}>
  <AgeEligibilityFields value={choice} disabled={disabled||busy} onChange={value=>{if(latest.current.disabled||latest.current.busy||used.current)return;selected.current=value;setChoice(value);close();}}/>
  <View><AccountServiceNotice/><Text style={type.caption}>계속하면 서비스 이용 안내에 동의합니다.</Text></View>
  <ActionButton testID={submitTestID} label={choice?.band==='16_18'?'이용 안내 확인':submitLabel} disabled={!choice||disabled||busy} busy={busy} onPress={proceed}/>
  <Modal testID="teen-terms-dialog" visible={teenOpen} animationType="slide" onRequestClose={close}>
   <SafeAreaProvider><SafeWindow><Screen focus><DocumentHeader safeAreaTop={false} title="청소년 이용 안내" onBack={close} testID="teen-terms-close"/>
    <PageScroll contentContainerStyle={{gap:space.xl}}>
     <Text style={ui.heading}>보호자와 함께 확인해 주세요</Text><Text style={ui.body}>{ACCOUNT_SERVICE_COPY}</Text><Text style={ui.body}>{AGE_COPY.teen}</Text>
     <ActionButton testID="teen-terms-confirm" label="보호자와 확인하고 이용 허락을 받았어요" disabled={disabled||busy} busy={busy} onPress={()=>{if(!noticeOpen.current||selected.current?.band!=='16_18')return;close();void publish({band:'16_18',guardianPermission:true});}}/>
    </PageScroll>
   </Screen></SafeWindow></SafeAreaProvider>
  </Modal>
 </View>;
}
