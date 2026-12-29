import React,{useEffect,useMemo,useState} from 'react';
import {BackHandler,ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ActionButton,Screen} from '../ui/primitives';
import {CreditPackMembershipSection} from '../features/profile/CreditPackMembershipSection';
import {AccountDeletionSection} from '../features/settings/AccountDeletionSection';
import {LoginAgeDialog} from '../features/profile/AgeEligibility';
import {AccountAgeForm} from '../features/profile/AccountAgeForm';
import {AccountServiceNotice} from '../features/profile/AccountServiceNotice';
import {AGE_COPY} from '../config/accountAge';
import {AiDataDisclosureNotice} from '../features/settings/AiDataDisclosure';
import {AI_DISCLOSURE_COPY} from '../config/aiDataDisclosure';
import {BalanceScenario,QA_BLOCKED,QA_LABEL,syntheticExperience} from './syntheticPresentation';

const allowedIds=new Set(['profile-credit-packs','credit-pack-close','credit-pack-guide-toggle','store-more-toggle','credit-balance-refresh',
  'account-deletion-open','account-deletion-details-toggle','login-age-cancel','ai-disclosure-cancel','ai-disclosure-close','account-service-notice-open']);
const allowedLabels=new Set(['닫기','간단히 보기',AI_DISCLOSURE_COPY.details,'구매 정보 다시 확인','이용 안내 확인']);
const blockedPress=()=>{/* Captured callbacks also cannot dispatch any original action. */};
export function SyntheticLabel(){return <Text testID="qa-synthetic-label" style={{fontSize:12,color:'#123b66',backgroundColor:'#e3efff',padding:8}}>{QA_LABEL}{'\n'}실제 인증·결제 성공 E2E 아님. {QA_BLOCKED}</Text>;}

/** Dev-only render adapter. Each fixed wrapper below always calls exactly one renderer,
 * unconditionally, preserving its hook order. The production components and routes stay
 * unchanged. Seal BEFORE React mounts the tree: never patch Linking or native modules.
 * Unknown press handlers fail closed, including previously captured disabled callbacks.
 */
export function sealSyntheticTree(node:React.ReactNode):React.ReactNode{
  if(Array.isArray(node))return node.map((child,index)=>{
    const sealed=sealSyntheticTree(child);
    return React.isValidElement(sealed)&&sealed.key===null?React.cloneElement(sealed,{key:'qa-slot-'+index}):sealed;
  });
  if(!React.isValidElement(node))return node;
  const element=node as React.ReactElement<any>,p=element.props;
  if(element.type===AccountAgeForm)return <SealedAgeForm key={element.key}/>;
  if(element.type===AccountServiceNotice)return <SealedServiceNotice key={element.key}/>;
  const next:any={};
  if(typeof p.onPress==='function'&&!allowedIds.has(p.testID)&&!allowedLabels.has(p.label)){
    next.disabled=true;next.onPress=blockedPress;
    next.accessibilityState={...p.accessibilityState,disabled:true};
  }
  let children=sealSyntheticTree(p.children);
  // Keep the synthetic label OUTSIDE scrolling content, including nested age notices.
  if(element.type===Screen||element.type===SafeAreaView&&p.edges?.[0]==='bottom'){
    children=<><SyntheticLabel/>{children}</>;
  }
  return React.cloneElement(element,next,children);
}
function SealedAgeForm(){
  const form=AccountAgeForm({onSubmit:()=>{throw Error('QA_AGE_REGISTRATION_BLOCKED');}});
  return <>{sealSyntheticTree(form)}<Text testID="qa-age-policy" style={{fontSize:14}}>{AGE_COPY.child}{'\n'}만 16~18세 이용 허락 진술은 보호자 결제 동의가 아닙니다. 만 19세 이상은 정책상 성인입니다. 이 미리보기는 연령·이용 허락을 등록하지 않습니다.</Text></>;
}
function SealedServiceNotice(){return sealSyntheticTree(AccountServiceNotice());}
function SealedCredits({experience}:{experience:ReturnType<typeof syntheticExperience>}){
  return sealSyntheticTree(CreditPackMembershipSection({experience,active:true,authenticated:true}));
}
function SealedDeletion({experience}:{experience:ReturnType<typeof syntheticExperience>}){
  return sealSyntheticTree(AccountDeletionSection({experience,onOpenBackup:blockedPress,onOpenBilling:blockedPress}));
}
function SealedAge({onClose}:{onClose:()=>void}){
  return sealSyntheticTree(LoginAgeDialog({visible:true,onClose,onContinue:()=>{throw Error('QA_AGE_REGISTRATION_BLOCKED');}}));
}
function SealedDisclosure({reviewOnly,onClose}:{reviewOnly:boolean;onClose:()=>void}){
  return sealSyntheticTree(AiDataDisclosureNotice({visible:true,reviewOnly,onCancel:onClose,
    error:QA_BLOCKED,onConfirm:reviewOnly?undefined:()=>{throw Error('QA_ACKNOWLEDGEMENT_BLOCKED');}}));
}
const scenarios=[['balance','S1 잔액·가격'],['pending','S2 결제 대기'],['error','S2 연결 실패'],['refresh','S2 조회 중'],
  ['debt','S3 환불 부채'],['teen','S4 청소년 구매 제한'],['age','S4 연령 안내'],['deletion','S5 삭제 안내'],
  ['review','S6 AI 안내 열람'],['confirm','S6 AI 확인·취소']] as const;
type Scenario=typeof scenarios[number][0];
export function SyntheticAccountPreview({onClose}:{onClose:()=>void}){
  const [scenario,setScenario]=useState<Scenario|null>(null),[blocked,setBlocked]=useState('');
  const experience=useMemo(()=>syntheticExperience((scenario??'balance') as BalanceScenario,
    method=>setBlocked(method+' 거절: '+QA_BLOCKED)),[scenario]);
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(scenario)setScenario(null);else onClose();return true;});return()=>sub.remove();},[scenario,onClose]);
  const back=()=>{setBlocked('');setScenario(null);};
  return <View style={{flex:1}}><SyntheticLabel/>
    <ActionButton testID="qa-preview-back" label={scenario?'QA 목록으로':'미리보기 닫기'} variant="quiet" onPress={scenario?back:onClose}/>
    <ScrollView contentContainerStyle={{padding:12,gap:12}}>
      {!scenario?scenarios.map(([id,label])=><ActionButton key={id} testID={'qa-scenario-'+id} label={label} onPress={()=>{setBlocked('');setScenario(id);}}/>):null}
      {scenario?<Text style={{fontSize:14}}>{scenarios.find(([id])=>id===scenario)?.[1]}</Text>:null}
      {blocked?<Text testID="qa-blocked-call" accessibilityRole="alert">{blocked}</Text>:null}
      {scenario&&['balance','pending','error','refresh','debt','teen'].includes(scenario)?<>
        <Text style={{fontSize:14}}>로컬 예시 카탈로그 · 실제 Play 가격 아님.{scenario==='error'||scenario==='refresh'?' 잔액 미확인 (0 아님).':scenario==='debt'?' 총 남음 3회 / 예약 0회 / 사용 가능 3회. 환불 부채 4회 · 구매 잔액 0회. 예시 조회일 2026-10-31.':' 총 남음 18회 / 예약 2회 / 사용 가능 16회. 예시 조회일 2026-10-31.'}</Text>
        {scenario==='teen'?<Text>만 16~18세 이용 허락 진술은 보호자 결제 동의가 아니며 새 구매는 제한됩니다.</Text>:null}
        <SealedCredits key={scenario} experience={experience}/>
      </>:null}
      {scenario==='deletion'?<SealedDeletion experience={experience}/>:null}
      {scenario==='age'?<SealedAge onClose={back}/>:null}
      {scenario==='review'||scenario==='confirm'?<SealedDisclosure reviewOnly={scenario==='review'} onClose={back}/>:null}
    </ScrollView>
  </View>;
}
