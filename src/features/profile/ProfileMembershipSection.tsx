import {SubscriptionReceiptList} from '../billing/SubscriptionReceiptList';
import {SubscriptionSupport,SubscriptionTermsDetails} from '../billing/SubscriptionTerms';
import {SUBSCRIPTION_TERMS,PurchaseReviewTicket,sameReviewedOffer,subscriptionSupportMailto} from '../../config/subscriptionTerms';
import type {SubscriptionOffer} from '../../commerce/billing/subscriptionClient';
import {AGE_COPY} from '../../config/accountAge';
import {currentSubscription,subscriptionStateCopy} from '../../commerce/billing/billingPresentation';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import {isApprovedMonthlyOffer} from '../../commerce/billing/approvedProduct';
import {AccountServiceGate} from './AccountServiceGate';
import React,{useEffect,useRef,useState} from 'react';
import {Linking,Modal,ScrollView,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Layers,RefreshCw} from 'lucide-react-native';
import {ActionButton,Icon,ModalSafeAreaProvider,ui} from '../../ui/primitives';
import {BrandLoader} from '../../components/ui';
import {colors as designColors,iconSpec,shadows} from '../../theme/tokens';
import {colors,radius,space,type} from '../../ui/theme';
import {resolveAccountAllowanceState} from './useAiCoachingAllowance';

/** Opening the plan loads the store catalog on demand, without checkout.
 * Balances always come from the separately verified server allowance. */
export function ProfileMembershipSection({planLabel,experience,active=false,authenticated=false,onRequestLogin,subscriptionRequest=0}:{planLabel?:string|null;experience?:AccountExperienceHandle;active?:boolean;authenticated?:boolean;onRequestLogin?:()=>void;subscriptionRequest?:number}={}){
  const [planOpen,setPlanOpen]=useState(false),[review,setReview]=useState<{offer:SubscriptionOffer;ticket:PurchaseReviewTicket}|null>(null),[reviewError,setReviewError]=useState(false),[supportOpen,setSupportOpen]=useState(false),[detailsOpen,setDetailsOpen]=useState(false),[guideOpen,setGuideOpen]=useState(false),[restoreOpen,setRestoreOpen]=useState(false);
  const activeReview=useRef<{offer:SubscriptionOffer;ticket:PurchaseReviewTicket}|null>(null);
  const cancelReview=()=>{activeReview.current=null;setReview(null);experience?.controller.cancelPurchaseReview?.();};
  const closePlan=()=>{cancelReview();setPlanOpen(false);};
  useEffect(()=>{cancelReview();return()=>{experience?.controller.cancelPurchaseReview?.();};},[experience?.controller]);

  const handledSubscriptionRequest=useRef(0);
  const openPlan=()=>{if(!active)return;if(!authenticated){setPlanOpen(false);onRequestLogin?.();return;}cancelReview();setGuideOpen(false);setRestoreOpen(false);setDetailsOpen(false);setSupportOpen(false);setReviewError(false);setPlanOpen(true);};
  useEffect(()=>{
    if(!active||subscriptionRequest<=handledSubscriptionRequest.current)return;
    handledSubscriptionRequest.current=subscriptionRequest;openPlan();
  },[subscriptionRequest,authenticated,active]);
  useEffect(()=>{if(!active)closePlan();},[active]);
  useEffect(()=>{if(!authenticated)closePlan();},[authenticated]);
  const allowanceState=experience?resolveAccountAllowanceState(experience,authenticated):null;
  const state=experience?.state,allowance=allowanceState?.allowance??null;
  // Opening Profile is the explicit status-read action. Hidden tabs and mounting
  // remain inert; failures require a deliberate retry and never loop.
  useEffect(()=>{
    if(active&&authenticated&&experience&&state?.phase==='idle'&&!state.busy)void Promise.resolve().then(()=>experience.controller.connect()).catch(()=>{});
  },[active,authenticated,experience?.controller,state?.phase]);
  useEffect(()=>{if(state?.phase!=='ready'||(state.busy&&state.operation!=='purchase'))cancelReview();},[state?.phase,state?.busy,state?.operation]);

  useEffect(()=>{
    if(!active||!planOpen||!authenticated||!experience||state?.phase!=='ready'||state.busy||state.billing||state.billingError)return;
    let current=true;
    void Promise.resolve().then(()=>{if(current)return experience.controller.loadBilling?.();}).catch(()=>{});
    return()=>{current=false;};
  },[active,planOpen,authenticated,experience?.controller,state?.phase,state?.busy,state?.billing,state?.billingError]);

  const label=allowance?(allowance.plan==='paid'?'구독':'Free'):(planLabel??'확인 전');
  const offer=state?.billing?.offers.find(isApprovedMonthlyOffer);
  useEffect(()=>{cancelReview();},[offer?.offerToken,offer?.formattedPrice,offer?.priceAmountMicros]);
  const current=currentSubscription(state?.billing?.status?.subscriptions);
  const renewalLabel=allowance?.plan==='free'?'무료 횟수 갱신':current?.state==='canceled'?'유료 이용 종료':'이용 횟수 갱신';
  const renewalAt=allowance?.plan==='paid'&&current?.state==='canceled'?current.expiresAtMs:allowance?.renewsAtMs;
  const subscribed=state?.billing?!!state.billing.status?.subscriptions.some(value=>value.eligible):allowance?.plan==='paid';
  const restricted=!!state?.billing?.status?.subscriptions.some(value=>['pending','hold','paused'].includes(value.state));
  const canPurchase=!!(active&&planOpen&&!guideOpen&&authenticated&&experience&&state?.phase==='ready'&&!state.busy&&state.billingReady&&state.purchaseReady&&state.seller&&state.service?.ageDeclaration?.band==='19_plus'&&offer&&!subscribed&&!restricted);
  useEffect(()=>{if(!canPurchase)cancelReview();},[canPurchase]);
  const manageSubscription=()=>void Linking.openURL('https://play.google.com/store/account/subscriptions?sku=verory_monthly_33&package=com.justspeak.app').catch(()=>setReviewError(true));
  const run=async(action:()=>Promise<void>)=>{try{await action();}catch{/* Render only the coordinator's sanitized error state. */}};
  return <View testID="profile-service-status" style={{gap:space.lg}}>
    <View testID="profile-summary-cards" style={styles.cards}>
      <View testID="profile-plan-card" style={styles.card}>
        <Layers size={22} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false}/>
        <Text testID="profile-subscription-status" accessibilityLabel={allowance?`요금제 ${label}`:"요금제 확인 전"} style={styles.plan}>{label}</Text>
      </View>
      <View testID="profile-usage-card" style={styles.card}>
        <View style={styles.usageHeading}><Text style={styles.label}>피드백</Text>
          {authenticated&&experience&&state?.phase!=='consent'?<TouchableOpacity testID="profile-feedback-refresh" accessibilityRole="button" accessibilityLabel="피드백 횟수 다시 확인" accessibilityState={{disabled:!!state?.busy,busy:!!state?.busy}} disabled={!!state?.busy} style={[ui.iconButton,ui.secondary]} onPress={()=>{if(state?.busy)return;cancelReview();void run(()=>state?.phase==='ready'?experience.controller.refresh():experience.controller.connect());}}>
            {state?.busy&&state.operation!=='resume'?<BrandLoader size="small" color={designColors.brandPrimary}/>:<RefreshCw size={20} strokeWidth={iconSpec.strokeWidth} color={designColors.textPrimary} accessible={false}/>}
          </TouchableOpacity>:null}
        </View>
        <Text testID="profile-ai-balance" accessibilityLabel={allowance?`피드백 ${allowance.remaining} / ${allowance.total}회 남음`:"피드백 횟수 확인 전"} style={styles.balance}>{allowance?.remaining??'—'} <Text style={styles.total}>/ {allowance?.total??'—'}</Text></Text>
      </View>
    </View>
    {authenticated&&!planOpen&&state?.phase!=='ready'?<AccountServiceGate experience={experience} hideUnavailable compactStatus/>:null}
    <ActionButton testID="profile-subscribe" label={subscribed?"구독 관리":"구독하기"} disabled={!authenticated&&!onRequestLogin} onPress={openPlan}/>
    <Modal testID="profile-plan-preview" visible={active&&planOpen&&authenticated} transparent animationType="slide" onRequestClose={closePlan}>
      <ModalSafeAreaProvider><View style={styles.scrim}><View style={styles.sheet}>
        <SafeAreaView edges={['bottom','left','right']}>
          <ScrollView contentContainerStyle={{padding:space.xl,gap:space.xl}}>
            <View style={styles.row}>{guideOpen?<TouchableOpacity testID="subscription-guide-back" accessibilityRole="button" accessibilityLabel="구독 카드로 돌아가기" style={[ui.iconButton,ui.secondary]} onPress={()=>setGuideOpen(false)}><Icon name="arrow-left" color={colors.ink}/></TouchableOpacity>:null}<Text style={[ui.heading,{flex:1}]}>{guideOpen?'구독 안내':subscribed?'구독 관리':'매일 오픽 구독'}</Text><TouchableOpacity testID="profile-plan-close" accessibilityRole="button" accessibilityLabel="구독 안내 닫기" style={[ui.iconButton,ui.secondary]} onPress={closePlan}><Icon name="x" color={colors.ink}/></TouchableOpacity></View>
            {guideOpen?<View testID="subscription-guide" style={{gap:space.md}}>
              <ActionButton testID="subscription-details-toggle" label="구독 약관 · 판매자 정보" variant="secondary" accessibilityState={{expanded:detailsOpen}} onPress={()=>{setDetailsOpen(v=>!v);setRestoreOpen(false);setSupportOpen(false);}}/>
              {detailsOpen?<SubscriptionTermsDetails seller={state?.seller??undefined}/>:null}
              {state?.billing?.status?.available&&experience?<SubscriptionReceiptList experience={experience}/>:null}
              <ActionButton testID="subscription-restore-toggle" label="구매 복원 · 상태 확인" variant="secondary" accessibilityState={{expanded:restoreOpen}} onPress={()=>{setRestoreOpen(v=>!v);setDetailsOpen(false);setSupportOpen(false);}}/>
              {restoreOpen?<View style={{gap:space.sm}}>
                {state?.billingReady&&!state.busy&&experience?<ActionButton testID="subscription-restore" label="구매 복원" variant="secondary" onPress={()=>{cancelReview();void run(()=>experience.controller.restore());}}/>:null}
                {state?.phase==='ready'&&experience?<ActionButton testID="profile-service-refresh" label="상태 새로고침" variant="secondary" disabled={state.busy} onPress={()=>{cancelReview();void run(()=>experience.controller.refresh());}}/>:null}
              </View>:null}
              <ActionButton testID="profile-support-toggle" label="결제 도움말" variant="secondary" accessibilityState={{expanded:supportOpen}} onPress={()=>{setSupportOpen(v=>!v);setDetailsOpen(false);setRestoreOpen(false);}}/>
              {supportOpen?<><SubscriptionSupport/>{state?.service?.ageDeclaration?.band==='16_18'?<ActionButton testID="subscription-guardian-inquiry" label="보호자 결제 문의" variant="secondary" onPress={()=>void Linking.openURL(subscriptionSupportMailto('guardian')).catch(()=>setReviewError(true))}/>:null}</>:null}
              {state?.busy?<Text testID="subscription-guide-progress" accessibilityLiveRegion="polite" style={ui.muted}>{state.operation==='restore'?'구매 복원 중이에요.':'상태 확인 중이에요.'}</Text>:<AccountServiceGate experience={experience}/>}
              {state?.message&&!state.error?<Text accessibilityLiveRegion="polite" style={ui.muted}>{state.message}</Text>:null}
            </View>:<>
            <View style={{gap:space.md}}>
              <TouchableOpacity testID="subscription-offer-card" accessibilityRole="radio" accessibilityLabel={`월간 구독, ${offer?.formattedPrice??'12,900원'}, 피드백 30회 추가, 무료 3회 포함 월 총 33회`} accessibilityState={{checked:!!review,disabled:!canPurchase}} disabled={!canPurchase} style={[styles.offerCard,review?styles.selectedCard:null]} onPress={()=>{
                if(!canPurchase||!offer||!experience)return;
                cancelReview();setReviewError(false);
                try{const value={offer:{...offer},ticket:experience.controller.reviewPurchase(offer)};activeReview.current=value;setReview(value);}catch{setReviewError(true);}
              }}>
                <View style={styles.row}><Text style={ui.heading}>월간 구독</Text>{subscribed?<Text style={styles.badge}>이용 중</Text>:<Icon name={review?'check-circle':'circle'} size={24} color={colors.ink}/>}</View>
                <Text style={styles.price}>{offer?.formattedPrice??'12,900원'}<Text style={styles.total}> / 월</Text></Text>
                <Text style={styles.offerBenefit}>피드백 30회 추가</Text>
                <Text style={styles.summaryText}>무료 3회 포함 · 매월 총 33회</Text>
              </TouchableOpacity>
              {state?.busy?<Text testID="profile-billing-progress" accessibilityLiveRegion="polite" style={ui.muted}>{state.operation==='purchase'?'결제 확인 중이에요.':state.operation==='restore'?'구매 복원 중이에요.':'상태 확인 중이에요.'}</Text>:state?.billingReady&&experience?<>
                {subscribed?<><Text testID="profile-plan-active" style={ui.body}>{current?subscriptionStateCopy(current):'구독 이용 중'}</Text><ActionButton testID="subscription-manage" label="Google Play에서 구독 관리" onPress={manageSubscription}/></>:restricted?<><Text testID="profile-plan-pending" style={ui.body}>{current?subscriptionStateCopy(current):'Google Play에서 결제 상태를 확인해 주세요.'}</Text><ActionButton testID="subscription-manage" label="Google Play에서 상태 확인" onPress={manageSubscription}/></>:state.service?.ageDeclaration?.band!=='19_plus'?<Text testID="profile-guardian-purchase" style={ui.body}>{AGE_COPY.purchase+' '+SUBSCRIPTION_TERMS.minor}</Text>:!state.purchaseReady?<Text testID="subscription-sale-not-ready" style={ui.body}>{SUBSCRIPTION_TERMS.unavailable}</Text>:offer?<>
                  <ActionButton testID="subscription-purchase" label="구독하기" disabled={!review} onPress={()=>{
                    const value=activeReview.current;
                    if(!canPurchase||!value||value!==review||!sameReviewedOffer(value.offer,offer))return;
                    activeReview.current=null;setReview(null);
                    void run(()=>experience.controller.purchase(value.offer,value.ticket));
                  }}/>
                </>:<Text style={ui.muted}>현재 구매 가능한 요금제가 없어요.</Text>}
              </>:<Text testID="profile-plan-unavailable" style={ui.muted}>{state?.billingError?'구독 정보를 확인하지 못했어요. 구독 안내에서 상태를 다시 확인해 주세요.':'구독 정보를 불러오고 있어요.'}</Text>}
              {reviewError?<Text accessibilityRole="alert" style={ui.body}>구독 조건을 준비하지 못했어요. 구독 안내에서 상태를 다시 확인해 주세요.</Text>:null}
              {!subscribed?<View testID="subscription-key-terms" style={styles.keyTerms}>
                <Text style={styles.summaryText}>매월 자동 결제 · 남은 횟수 이월 없음</Text>
                <Text style={styles.summaryText}>다음 결제 전 Google Play에서 취소</Text>
                <Text style={styles.summaryText}>구독 없이도 무료 3회·로컬 연습 이용 가능</Text>
              </View>:null}
              {allowance?.plan==='paid'&&Number.isFinite(renewalAt)?<Text testID="profile-renewal" style={ui.muted}>{renewalLabel} {new Date(renewalAt!).toLocaleDateString('ko-KR')}</Text>:null}
              {current?.acknowledgementPending?<Text style={ui.muted}>구매 확인을 마무리하고 있어요. 구매 복원으로 다시 확인할 수 있어요.</Text>:null}
            </View>
            <View style={styles.footer}>
              {!subscribed&&canPurchase?<Text style={styles.legalNote}>구독하기를 누르면 구독 약관에 동의해요.</Text>:null}
              <TouchableOpacity testID="subscription-guide-open" accessibilityRole="link" accessibilityLabel="구독 안내" style={styles.footerLink} onPress={()=>{cancelReview();setGuideOpen(true);}}><Text style={styles.footerLinkText}>구독 안내</Text></TouchableOpacity>
              {state?.message&&!state.error?<Text testID="subscription-review-message" accessibilityRole="alert" style={ui.muted}>{state.message}</Text>:null}
              {!state?.busy?<AccountServiceGate experience={experience}/>:null}
            </View>
            </>}
          </ScrollView>
        </SafeAreaView>
      </View></View></ModalSafeAreaProvider>
    </Modal>
  </View>;
}
const styles={
  cards:{flexDirection:'row' as const,alignItems:'stretch' as const,gap:space.md},
  card:{flex:1,minWidth:0,minHeight:132,backgroundColor:designColors.bgSurface,borderWidth:0,borderRadius:radius.lg,padding:space.lg,gap:space.md,justifyContent:'space-between' as const,...shadows.card},
  plan:{...type.title,color:colors.ink,flexShrink:1},
  row:{flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:space.md,flexWrap:'wrap' as const},
  usageHeading:{flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,flexWrap:'wrap' as const,gap:space.xs},
  label:{...type.small,color:colors.inkSubtle,flexShrink:1},
  balance:{fontSize:28,lineHeight:36,fontWeight:'700' as const,color:colors.ink},
  total:{...type.small,color:colors.muted,fontWeight:'400' as const},
  offerCard:{borderWidth:0,borderRadius:radius.lg,backgroundColor:designColors.bgSurface,padding:space.lg,gap:space.sm,...shadows.card},
  selectedCard:{borderWidth:1,borderColor:designColors.brandPrimary,backgroundColor:designColors.brandPrimarySoft},
  badge:{...type.small,color:colors.ink,backgroundColor:colors.soft,paddingHorizontal:space.sm,borderRadius:radius.sm},
  offerBenefit:{...type.title,color:colors.ink},
  summaryText:{...type.small,color:colors.inkSubtle},
  keyTerms:{gap:space.sm,paddingVertical:space.sm},
  footer:{gap:space.xs,alignItems:'center' as const},
  footerLink:{minHeight:44,justifyContent:'center' as const,paddingHorizontal:space.md},
  footerLinkText:{...type.small,color:colors.inkSubtle,textDecorationLine:'underline' as const},
  legalNote:{...type.small,color:colors.inkSubtle},
  price:{fontSize:30,lineHeight:40,fontWeight:'700' as const,color:colors.ink},
  scrim:{flex:1,backgroundColor:'#00000055',justifyContent:'flex-end' as const},
  sheet:{backgroundColor:colors.canvas,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl,maxHeight:'90%' as const,width:'100%' as const,maxWidth:560,alignSelf:'center' as const},
};
