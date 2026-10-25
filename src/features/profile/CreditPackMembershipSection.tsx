import React,{useEffect,useRef,useState} from 'react';
import {Linking,Modal,ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {AccountExperienceHandle,CreditPurchaseReview} from '../../accounts/accountExperience';
import {CREDIT_PACKS,CREDIT_PACK_TERMS,CreditPackOffer,sameCreditOffer} from '../../commerce/billing/creditPacks';
import {PLAY_ORDERS_URL,PLAY_REFUND_URL,SUBSCRIPTION_TERMS,subscriptionSupportMailto} from '../../config/subscriptionTerms';
import {ActionButton,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';
import {AccountServiceGate} from './AccountServiceGate';
export interface MembershipProps {planLabel?:string|null;experience?:AccountExperienceHandle;active?:boolean;authenticated?:boolean;onRequestLogin?:()=>void;subscriptionRequest?:number;}
export function CreditPackMembershipSection({experience,active=false,authenticated=false,onRequestLogin,subscriptionRequest=0}:MembershipProps){
  const [open,setOpen]=useState(false),[details,setDetails]=useState(false),[error,setError]=useState(false);
  const [selection,setSelection]=useState<{offer:CreditPackOffer;ticket:CreditPurchaseReview}|null>(null),review=useRef<typeof selection>(null),handled=useRef(0);
  const state=experience?.state,balance=state?.allowance?.model==='credit-packs'?state.allowance:null,offers=state?.creditBilling?.offers??[];
  const clear=()=>{review.current=null;setSelection(null);experience?.controller.cancelPurchaseReview();};
  const liveCanBuy=useRef(false);
  const close=()=>{liveCanBuy.current=false;clear();setOpen(false);};
  const run=(action:()=>Promise<unknown>)=>{setError(false);void action().catch(()=>setError(true));};
  const show=()=>{if(!active)return;if(!authenticated){onRequestLogin?.();return;}clear();setDetails(false);setError(false);setOpen(true);};
  const canBuy=!!(open&&active&&authenticated&&experience&&state?.phase==='ready'&&!state.busy&&state.purchaseReady&&state.service?.ageDeclaration?.band==='19_plus'&&!state.creditBilling?.pending);
  liveCanBuy.current=canBuy;
  useEffect(()=>{if(!active||!authenticated)close();},[active,authenticated]);
  useEffect(()=>{clear();return()=>experience?.controller.cancelPurchaseReview();},[experience?.controller]);
  useEffect(()=>{if(state?.phase!=='ready'||state.busy&&state.operation!=='purchase'||!canBuy)clear();},[state?.phase,state?.busy,state?.operation,canBuy]);
  const offerKey=JSON.stringify(offers);
  useEffect(()=>{clear();},[offerKey]);
  useEffect(()=>{if(active&&authenticated&&subscriptionRequest>handled.current){handled.current=subscriptionRequest;show();}},[subscriptionRequest,active,authenticated]);
  useEffect(()=>{if(active&&authenticated&&experience&&state?.phase==='idle'&&!state.busy)run(()=>experience.controller.connect());},[active,authenticated,experience?.controller,state?.phase]);
  useEffect(()=>{if(open&&active&&authenticated&&experience&&state?.phase==='ready'&&!state.busy&&!state.creditBilling&&!state.billingError)run(()=>experience.controller.loadBilling());},[open,active,authenticated,experience?.controller,state?.phase,state?.busy,state?.creditBilling,state?.billingError]);
  const link=(url:string)=>{setError(false);void Linking.openURL(url).catch(()=>setError(true));};
  return <View testID="profile-service-status" style={{gap:space.lg}}>
    <View style={styles.card}>
      <Text style={ui.heading}>AI 코칭</Text>
      <Text testID="profile-ai-balance" accessibilityLabel={balance?`AI 코칭 ${balance.remaining}회 남음`:'AI 코칭 횟수 확인 전'} style={styles.balance}>{balance?`${balance.remaining}회 남음`:'확인 전'}</Text>
      <Text testID="credit-pack-balances" style={ui.body}>무료 {balance?.freeRemaining??'—'}회 · 구매 {balance?.purchasedRemaining??'—'}회</Text>
      {balance?<Text style={ui.muted}>무료 횟수 갱신 {new Date(balance.renewsAtMs).toLocaleDateString('ko-KR')} · 구매 횟수 만료 없음</Text>:null}
      {balance?.reserved?<Text accessibilityLiveRegion="polite" style={ui.body}>{balance.reserved}회 처리 중 · 정상 결과 생성 후 차감</Text>:null}
      {balance?.refundDebt?<Text style={ui.body}>환불된 구매의 사용분 {balance.refundDebt}회가 구매 잔액에 반영됐어요. 결제 문의에서 확인할 수 있어요.</Text>:null}
      {authenticated&&experience?<ActionButton label="횟수 새로고침" variant="secondary" disabled={state?.busy} onPress={()=>{clear();run(()=>state?.phase==='ready'?experience.controller.refresh():experience.controller.connect());}}/>:null}
    </View>
    <ActionButton testID="profile-credit-packs" label="AI 코칭 횟수권" disabled={!active||!authenticated&&!onRequestLogin} onPress={show}/>
    {!open?<AccountServiceGate experience={experience} hideUnavailable compactStatus/>:null}
    <Modal testID="credit-pack-sheet" visible={open&&active&&authenticated} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.scrim}><SafeAreaView edges={['bottom','left','right']} style={styles.sheet}><ScrollView contentContainerStyle={{padding:space.xl,gap:space.lg}}>
        <Text style={ui.heading}>VERORY AI 코칭 횟수권</Text>
        <ActionButton label="닫기" variant="secondary" onPress={close}/>
        <View style={styles.card}><Text style={ui.heading}>무료 · 0원</Text><Text style={ui.body}>매월 AI 코칭 3회 · 이월 없음</Text></View>
        {CREDIT_PACKS.map(pack=>{const offer=offers.find(o=>o.productId===pack.productId),selected=selection?.offer.productId===pack.productId;return <View key={pack.productId} testID={'pack-'+pack.credits} style={[styles.card,selected&&styles.selected]}>
          <Text style={ui.heading}>{pack.name}</Text><Text style={styles.price}>{offer?.formattedPrice??pack.priceKrw.toLocaleString('ko-KR')+'원'}</Text><Text style={ui.body}>회당 {pack.unitPrice}</Text>
          <ActionButton testID={'select-pack-'+pack.credits} label={selected?'선택됨':pack.name+' 선택'} variant="secondary" disabled={!canBuy||!offer} onPress={()=>{if(!liveCanBuy.current||!offer||!experience)return;clear();setError(false);try{const value={offer:{...offer},ticket:experience.controller.reviewCreditPurchase(offer)};review.current=value;setSelection(value);}catch{setError(true);}}}/>
        </View>;})}
        <View testID="credit-pack-terms" style={{gap:space.sm}}>{CREDIT_PACK_TERMS.map(line=><Text key={line} style={ui.body}>{line}</Text>)}</View>
        {state?.busy?<Text accessibilityLiveRegion="polite" style={ui.body}>{state.operation==='purchase'?'결제 확인 중이에요.':state.operation==='restore'?'구매 확인 중이에요.':'상태 확인 중이에요.'}</Text>:null}
        {state?.creditBilling?.pending?<Text style={ui.body}>결제 대기 중이에요. 결제 완료와 서버 확인 후 횟수가 지급돼요.</Text>:null}
        {state?.service?.ageDeclaration&&state.service.ageDeclaration.band!=='19_plus'?<Text style={ui.body}>미성년자의 새 결제는 보호자 결제 동의 절차를 준비 중이에요. 무료 AI 코칭과 복습은 계속 이용할 수 있어요.</Text>:null}
        {!state?.creditBilling?.status?.available?<Text testID="credit-pack-sale-unavailable" style={ui.body}>횟수권 판매를 준비 중이에요. 상품 정보와 서버 연결을 확인한 뒤 구매할 수 있어요.</Text>:null}
        <ActionButton testID="purchase-credit-pack" label={selection?`${CREDIT_PACKS.find(p=>p.productId===selection.offer.productId)?.name} 구매`:'횟수권을 선택해 주세요'} disabled={!canBuy||!selection} onPress={()=>{const value=review.current;if(!liveCanBuy.current||!value||value!==selection||!offers.some(o=>sameCreditOffer(o,value.offer))||!experience)return;review.current=null;setSelection(null);run(()=>experience.controller.purchaseCreditPack(value.offer,value.ticket));}}/>
        <ActionButton label="구매 확인 · 잔액 복원" variant="secondary" disabled={!experience||state?.busy||state?.phase!=='ready'} onPress={()=>{clear();if(experience)run(()=>experience.controller.restore());}}/>
        <Text style={ui.muted}>소모 처리된 횟수권의 남은 횟수는 구매한 앱 계정으로 로그인하면 서버에서 불러와요.</Text>
        <ActionButton label="이용 조건 · 판매자 · 환불 안내" variant="secondary" accessibilityState={{expanded:details}} onPress={()=>setDetails(v=>!v)}/>
        {details?<View style={{gap:space.md}}>
          <Text style={ui.body}>{SUBSCRIPTION_TERMS.refund}</Text><Text style={ui.body}>{SUBSCRIPTION_TERMS.withdrawal}</Text><Text style={ui.body}>{SUBSCRIPTION_TERMS.rights}</Text><Text style={ui.body}>{SUBSCRIPTION_TERMS.retention.replace(/구독/g,'구매')}</Text>
          {state?.seller?<Text style={ui.body}>{state.seller.name} · 대표 {state.seller.representative}{'\n'}{state.seller.address}{'\n'}{state.seller.phone} · {state.seller.email}{'\n'}사업자등록 {state.seller.businessRegistration}{'\n'}통신판매업 {state.seller.mailOrderRegistration} · {state.seller.mailOrderAuthority}</Text>:null}
          <ActionButton label="Google Play 거래내역" variant="secondary" onPress={()=>link(PLAY_ORDERS_URL)}/><ActionButton label="환불·청약철회 요청" variant="secondary" onPress={()=>link(PLAY_REFUND_URL)}/><ActionButton label="결제 문의" variant="secondary" onPress={()=>link(subscriptionSupportMailto())}/>
        </View>:null}
        {error||state?.message?<Text accessibilityRole="alert" style={ui.body}>{state?.message??'결제 정보를 확인하지 못했어요. 상태를 새로고침해 주세요.'}</Text>:null}
        <AccountServiceGate experience={experience}/>
      </ScrollView></SafeAreaView></View>
    </Modal>
  </View>;
}
const styles={card:{padding:space.lg,gap:space.sm,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,backgroundColor:colors.surface},selected:{borderColor:colors.ink,borderWidth:2},balance:{fontSize:28,lineHeight:38,color:colors.ink,fontWeight:'700' as const},price:{fontSize:26,lineHeight:36,color:colors.ink,fontWeight:'700' as const},scrim:{flex:1,backgroundColor:'#00000055',justifyContent:'flex-end' as const},sheet:{backgroundColor:colors.canvas,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl,maxHeight:'92%' as const,width:'100%' as const,maxWidth:560,alignSelf:'center' as const}};
