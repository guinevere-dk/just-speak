import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Linking,Modal,ScrollView,Text,TouchableOpacity,useWindowDimensions,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {AccountExperienceHandle,AccountExperienceState} from '../../accounts/accountExperience';
import {buildStoreCatalogPresentation,CREDIT_PACK_TERMS,CreditPackOffer,formatTierPriceSubline,formatTierSubtitle,sameCreditOffer,StoreCategoryId,storeProduct,StoreTierItem} from '../../commerce/billing/creditPacks';
import {getNativeBuildInfo} from '../../config/platformBuildInfo';
import {SUBSCRIPTION_TERMS,subscriptionSupportMailto} from '../../config/subscriptionTerms';
import {getStorePlatformCopy,isIosPlatform} from '../../config/storePlatformCopy';
import {ActionButton,Icon,ModalSafeAreaProvider,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';

const SAFE_BILLING_DIAGNOSTIC=/^[A-Z][A-Z0-9_]{2,63}$/;
export function formatPreviewBillingDiagnostic(
  state: Pick<AccountExperienceState, 'billingDiagnostic' | 'billingError' | 'creditBilling'> | undefined,
  isIosPreview: boolean
): string | null {
  if (!isIosPreview) return null;
  if (typeof state?.billingDiagnostic === 'string' && SAFE_BILLING_DIAGNOSTIC.test(state.billingDiagnostic)) {
    return `billing:${state.billingDiagnostic}`;
  }
  if (state?.billingError) return 'billing:BILLING_UNAVAILABLE';
  if (state?.creditBilling?.status?.available && (state.creditBilling.offers?.length ?? 0) === 0) {
    return 'billing:STOREKIT_EMPTY_OFFERS';
  }
  if (!state?.creditBilling?.status?.available) return 'billing:STORE_UNAVAILABLE';
  return null;
}

const SAFE_RESTORE_OUTCOME=/^[a-zA-Z0-9_-]{1,32}$/;
export function formatPreviewRestoreDiagnostic(
  stats: { ce?: number; uf?: number; unv?: number; sync?: number } | null | undefined,
  outcome: string,
  isPreviewBuild: boolean
): string | null {
  if (!isPreviewBuild) return null;
  const ce = typeof stats?.ce === 'number' && Number.isFinite(stats.ce) ? stats.ce : 0;
  const uf = typeof stats?.uf === 'number' && Number.isFinite(stats.uf) ? stats.uf : 0;
  const unv = typeof stats?.unv === 'number' && Number.isFinite(stats.unv) ? stats.unv : 0;
  const sync = stats?.sync ? 1 : 0;
  const safeOut = SAFE_RESTORE_OUTCOME.test(outcome) ? outcome : 'err';
  return `restore:ce=${ce}/uf=${uf}/unv=${unv}/sync=${sync}/out=${safeOut}`;
}

export interface MembershipProps {planLabel?:string|null;experience?:AccountExperienceHandle;active?:boolean;authenticated?:boolean;onRequestLogin?:()=>void;subscriptionRequest?:number;initialStoreCategory?:StoreCategoryId;modalOnly?:boolean;onDismiss?:()=>void;}
export function CreditPackMembershipSection({experience,active=false,authenticated=false,onRequestLogin,subscriptionRequest=0,initialStoreCategory='single',modalOnly=false,onDismiss}:MembershipProps){
  const {height}=useWindowDimensions();
  const ios=isIosPlatform();
  const buildProfile=getNativeBuildInfo()?.buildProfile;
  const isIosPreview=ios&&(buildProfile==='preview'||buildProfile==='development');
  const storeCopy=getStorePlatformCopy(ios);
  let topInset=0;
  try{
    const sac=require('react-native-safe-area-context') as {useSafeAreaInsets?:()=>{top?:number}};
    if(typeof sac?.useSafeAreaInsets==='function')topInset=sac.useSafeAreaInsets()?.top??0;
  }catch{/* minimal test mocks */}
  const sheetMaxHeight=Math.min(height*0.92,Math.max(240,height-topInset-16));
  const [open,setOpen]=useState(false),[details,setDetails]=useState(false),[moreOpen,setMoreOpen]=useState(false),[error,setError]=useState(false),[restoreFeedback,setRestoreFeedback]=useState<{tone:'info'|'error';text:string}|null>(null),[restoreDiagnostic,setRestoreDiagnostic]=useState<string|null>(null);
  const panelOpen=useRef(false),autoLoadAttempted=useRef(false),checkoutRunning=useRef(false),handled=useRef(0),alive=useRef(true);
  const state=experience?.state,balance=state?.allowance?.model==='credit-packs'?state.allowance:null,offers=state?.creditBilling?.offers??[];
  const entitlements=state?.creditBilling?.status?.entitlements??state?.entitlements??null;
  const hasCramBoostGuide=!!entitlements?.cramBoostUnlocked;
  const isCramBoostBundle=(productId:string)=>productId!=='verory_cram_boost_pack'&&Boolean(storeProduct(productId)?.grants.cramBoost);
  const canBuy=!!(open&&active&&authenticated&&experience&&state?.phase==='ready'&&!state.busy&&state.purchaseReady&&state.service?.ageDeclaration?.band==='19_plus'&&!state.creditBilling?.pending);
  const live=useRef({canBuy,offers,experience,hasCramBoostGuide});live.current={canBuy,offers,experience,hasCramBoostGuide};
  const close=()=>{panelOpen.current=false;autoLoadAttempted.current=false;live.current.canBuy=false;experience?.controller.cancelPurchaseReview();setRestoreFeedback(null);setRestoreDiagnostic(null);setOpen(false);onDismiss?.();};
  const run=async(action:()=>Promise<unknown>)=>{setError(false);try{await action();}catch{if(alive.current&&live.current.experience===experience)setError(true);}};
  const notifyRestore=(tone:'info'|'error',text:string,outcomeCode:string)=>{
    if(alive.current)setRestoreFeedback({tone,text});
    if(isIosPreview){
      void (async()=>{
        try{
          const {getVeroryStoreKit}=require('../../../modules/verory-ios-native/src') as typeof import('../../../modules/verory-ios-native/src');
          const stats=await getVeroryStoreKit()?.getLastQueryDiagnostics?.();
          if(alive.current)setRestoreDiagnostic(formatPreviewRestoreDiagnostic(stats,outcomeCode,isIosPreview));
        }catch{
          if(alive.current)setRestoreDiagnostic(formatPreviewRestoreDiagnostic(null,outcomeCode,isIosPreview));
        }
      })();
    }
    if(typeof Alert?.alert==='function')setTimeout(()=>{if(alive.current&&panelOpen.current)Alert.alert('구매 복원',text);},350);
  };
  const handleRestore=()=>{
    if(!experience)return;
    setError(false);setRestoreFeedback(null);setRestoreDiagnostic(null);
    void (async()=>{
      try{
        await experience.controller.restore();
        if(!alive.current||live.current.experience!==experience)return;
        const outcome=experience.controller.snapshot().creditBilling?.lastRestoreOutcome??'empty';
        if(outcome==='restored'){
          notifyRestore('info','구매 내역을 복원했어요. 보유 중인 이용권이 반영됐어요.',outcome);
        }else if(outcome==='account_mismatch'){
          notifyRestore('error','이 Apple ID의 구매 내역이 이미 다른 매일 오픽 계정에 연결되어 있어요. 처음 구매했던 계정으로 로그인해 주세요.',outcome);
        }else if(outcome==='failed'){
          notifyRestore('error','구매 복원에 실패했어요. 설정에서 로그인·확인을 마친 뒤 상단 ◀ 매일 오픽으로 돌아와 다시 확인해 주세요.',outcome);
        }else{
          notifyRestore('info','복원할 구매 내역이 없어요.',outcome);
        }
      }catch(e){
        if(!alive.current||live.current.experience!==experience)return;
        const code=(e as {code?:unknown})?.code??(e instanceof Error?e.message:'');
        const diagCode=typeof code==='string'&&code?code:'ERR';
        if(code==='PURCHASE_CANCELED'){
          notifyRestore('info','구매 복원이 취소됐어요. 설정에서 로그인·확인을 마친 뒤 상단 ◀ 매일 오픽으로 돌아와 다시 확인해 주세요.',diagCode);
        }else if(code==='PURCHASE_ACCOUNT_MISMATCH'){
          notifyRestore('error','이 Apple ID의 구매 내역이 이미 다른 매일 오픽 계정에 연결되어 있어요. 처음 구매했던 계정으로 로그인해 주세요.',diagCode);
        }else{
          notifyRestore('error','구매 복원에 실패했어요. 설정에서 로그인·확인을 마친 뒤 상단 ◀ 매일 오픽으로 돌아와 다시 확인해 주세요.',diagCode);
        }
      }
    })();
  };
  const show=(_cat:StoreCategoryId='single')=>{
    if(!active)return;if(!authenticated){onRequestLogin?.();return;}
    experience?.controller.cancelPurchaseReview();panelOpen.current=true;autoLoadAttempted.current=false;setDetails(false);setMoreOpen(false);setError(false);setRestoreFeedback(null);setRestoreDiagnostic(null);setOpen(true);
    const current=experience?.controller.snapshot();
    const hasLoadedOffers=!!(current?.phase==='ready'&&current.creditBilling?.status?.available&&current.creditBilling.offers.length>0&&!current.billingError);
    if(hasLoadedOffers&&!ios){autoLoadAttempted.current=true;return;}
    if(experience&&!current?.busy){
      autoLoadAttempted.current=true;
      void run(async()=>{
        if(experience.controller.snapshot().phase!=='ready')await experience.controller.connect();
        const next=experience.controller.snapshot();
        const readyWithOffers=!!(next.creditBilling?.status?.available&&next.creditBilling.offers.length>0&&!next.billingError);
        if(panelOpen.current&&live.current.experience===experience&&next.phase==='ready'&&(!readyWithOffers||ios))await experience.controller.loadBilling();
      });
    }
  };
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;panelOpen.current=false;autoLoadAttempted.current=false;experience?.controller.cancelPurchaseReview();};},[experience?.controller]);
  useEffect(()=>{if(!active||!authenticated)close();},[active,authenticated]);
  useEffect(()=>{if(active&&authenticated&&subscriptionRequest>handled.current){handled.current=subscriptionRequest;show(initialStoreCategory);}},[subscriptionRequest,active,authenticated,initialStoreCategory]);
  useEffect(()=>{if(active&&authenticated&&experience&&state?.phase==='idle'&&!state.busy)void run(()=>experience.controller.connect());},[active,authenticated,experience?.controller,state?.phase]);
  // Opening during a balance read loads the catalog once after that read ends (never loops).
  useEffect(()=>{if(!open){autoLoadAttempted.current=false;return;}if(active&&authenticated&&experience&&state?.phase==='ready'&&!state.busy&&!state.creditBilling&&!state.billingError&&!autoLoadAttempted.current){autoLoadAttempted.current=true;void run(()=>experience.controller.loadBilling());}},[open,active,authenticated,experience?.controller,state?.phase,state?.busy,state?.creditBilling,state?.billingError]);
  useEffect(()=>{
    if(!ios||!open||!active||!authenticated||!experience)return;
    if(typeof AppState?.addEventListener!=='function')return;
    let previous=AppState.currentState;
    const subscription=AppState.addEventListener('change',next=>{
      const returned=next==='active'&&previous!=='active';
      previous=next;
      if(returned&&panelOpen.current&&!checkoutRunning.current&&live.current.experience===experience){
        void experience.controller.syncBillingOnResume().catch(()=>{});
      }
    });
    return()=>subscription.remove();
  },[ios,open,active,authenticated,experience]);
  const buy=(offer:CreditPackOffer)=>{
    const current=live.current;
    if(!panelOpen.current||!current.canBuy||checkoutRunning.current||!current.experience||!current.offers.some(o=>sameCreditOffer(o,offer)))return;
    if(current.hasCramBoostGuide&&storeProduct(offer.productId)?.grants.cramBoost)return;
    // The tapped card claims one account/price review before publishing busy.
    checkoutRunning.current=true;
    void run(async()=>{try{const ticket=current.experience!.controller.reviewCreditPurchase(offer);await current.experience!.controller.purchaseCreditPack(offer,ticket);}finally{checkoutRunning.current=false;}});
  };
  const link=(url:string)=>{setError(false);void Linking.openURL(url).catch(()=>setError(true));};
  const checking=!!(state?.busy&&['refresh','connect','resume'].includes(state.operation??''));
  const balanceLabel=balance?`AI 코칭 ${balance.remaining}회 남음`:checking?'AI 코칭 횟수 확인 중':'AI 코칭 횟수를 불러오지 못했어요';
  const issue=state?.message??(error||state?.phase==='error'?'횟수를 불러오지 못했어요. 새로고침 아이콘으로 다시 확인해 주세요.':null);
  const catalog=buildStoreCatalogPresentation(hasCramBoostGuide);
  const renderTierCard=(item:StoreTierItem)=>{
    const offer=offers.find(o=>o.productId===item.productId);
    const owned=item.productId==='verory_cram_boost_pack'&&hasCramBoostGuide;
    const blockedByOwnedGuide=hasCramBoostGuide&&Boolean(storeProduct(item.productId)?.grants.cramBoost);
    const disabled=!canBuy||!offer||owned||blockedByOwnedGuide;
    const isAccent=item.emphasis==='accent',isPrimary=item.emphasis==='primary';
    const subtitle=formatTierSubtitle(item,offer,ios);
    const fallbackPrice=ios?'가격 확인 중':item.priceKrw.toLocaleString('ko-KR')+'원';
    const priceLabel=owned?'보유 중':(offer?.formattedPrice??fallbackPrice);
    const priceSubline=formatTierPriceSubline(item,offer,owned);
    return <TouchableOpacity key={item.productId} testID={item.testID} accessibilityRole="button" accessibilityLabel={`${item.tierTitle} ${priceLabel} 구매하기`} accessibilityState={{disabled}} disabled={disabled} onPress={()=>{if(offer&&!owned&&!blockedByOwnedGuide)buy(offer);}} style={[styles.packCard,isAccent&&styles.packCardAccent,isPrimary&&styles.packCardPrimary,disabled&&styles.packDisabled]}>
      {item.credits!==undefined?(
        <View style={styles.packIdentity}><Text style={styles.packCount}>{item.credits}<Text style={styles.packUnit}>회</Text></Text><View style={{flex:1,gap:2}}><Text style={styles.plannedTitle}>{item.tierTitle}</Text>{subtitle?<Text style={styles.unitPrice}>{subtitle}</Text>:null}</View></View>
      ):(
        <View style={{flex:1,gap:2}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'}}>
            <Text style={styles.plannedTitle}>{item.tierTitle}</Text>
            {item.badge?<Text style={[styles.freeChip,isAccent&&styles.accentBadge,isPrimary&&styles.primaryBadge]}>{item.badge}</Text>:null}
          </View>
          <Text style={styles.unitPrice}>{subtitle}</Text>
        </View>
      )}
      <View style={styles.packPrice}>
        <Text style={styles.price}>{priceLabel}</Text>
        <Text style={styles.unitPrice}>{priceSubline}</Text>
      </View>
      <Icon name={owned?'check':'chevron-right'} size={18} color={owned?colors.primary:isAccent?colors.accentButton:colors.muted}/>
    </TouchableOpacity>;
  };

  const modalNode=<Modal testID={modalOnly?'overlay-credit-pack-sheet':'credit-pack-sheet'} visible={open&&active&&authenticated} transparent animationType="slide" onRequestClose={close}>
      <ModalSafeAreaProvider><View style={styles.scrim}><SafeAreaView edges={['bottom','left','right']} style={[styles.sheet,{maxHeight:sheetMaxHeight}]}>
        <ScrollView style={{flexShrink:1,minHeight:0}} contentContainerStyle={styles.content}>
          <View style={styles.titleBlock}><Text style={styles.brand}>매일 오픽</Text><Text accessibilityRole="header" style={styles.title}>이용권 · 패스 구매하기</Text></View>
          <View style={styles.sheetBalance}>
            <Text style={ui.muted}>AI 코칭 {balance?`${balance.remaining}회`:'—'}{entitlements?` · 하프 ${entitlements.halfExamCredits}회 · 실전 ${entitlements.fullExamCredits}회`:''}</Text>
            <Text style={styles.sheetBalanceNumber}>{balance?`${balance.remaining}회`:'—'}</Text>
          </View>
          <Text style={styles.purchaseNote}>자동 결제 없음 · 구매 횟수·모의시험권 만료 없음</Text>
          {!offers.length&&(state?.busy||state?.phase==='connecting')?<View testID="credit-pack-loading" style={styles.loadingBox}><ActivityIndicator size="small" color={colors.ink}/><Text accessibilityLiveRegion="polite" style={ui.muted}>구매 정보를 불러오고 있어요.</Text></View>:(
            <>
              <View testID="credit-pack-options" style={{gap:space.sm}}>
                {catalog.recommended.map(renderTierCard)}
              </View>
              <View style={styles.moreWrap}>
                <TouchableOpacity testID="store-more-toggle" accessibilityRole="button" accessibilityLabel="단품 및 기타 옵션 더보기" accessibilityState={{expanded:moreOpen}} onPress={()=>setMoreOpen(v=>!v)} style={styles.moreToggle}>
                  <Text style={styles.moreToggleText}>단품 및 기타 옵션 더보기</Text>
                  <Icon name={moreOpen?'chevron-up':'chevron-down'} size={18} color={colors.ink}/>
                </TouchableOpacity>
                {moreOpen?<View testID="store-more-options" style={{gap:space.md,paddingTop:space.sm}}>
                  {catalog.accordionGroups.map(group=>{
                    const visibleItems=hasCramBoostGuide?group.items.filter(item=>!isCramBoostBundle(item.productId)):group.items;
                    if(!visibleItems.length)return null;
                    return (
                      <View key={group.id} testID={'store-group-'+group.id} style={{gap:space.sm}}>
                        <Text style={styles.groupHeader}>{group.title}</Text>
                        {visibleItems.map(renderTierCard)}
                      </View>
                    );
                  })}
                </View>:null}
              </View>
            </>
          )}
          {state?.busy&&open&&offers.length>0?<Text accessibilityLiveRegion="polite" style={ui.muted}>{state.operation==='purchase'?'결제를 확인하고 있어요.':state.operation==='restore'?'구매 내역을 확인하고 있어요.':'구매 정보를 불러오고 있어요.'}</Text>:null}
          {state?.creditBilling?.pending?<Text style={ui.muted}>결제 대기 중이에요. 결제 완료와 확인 후 지급돼요.</Text>:null}
          {state?.service?.ageDeclaration&&state.service.ageDeclaration.band!=='19_plus'?<Text style={ui.muted}>새 결제는 보호자 결제 동의 절차를 준비 중이에요. 무료 코칭과 복습은 계속 이용할 수 있어요.</Text>:null}
          {!state?.busy&&(!state?.creditBilling?.status?.available||state.billingError||offers.length===0)?<View style={{gap:space.xs}}><Text testID="credit-pack-sale-unavailable" style={ui.muted}>구매 정보를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</Text>{formatPreviewBillingDiagnostic(state,isIosPreview)?<Text testID="preview-billing-diagnostic" style={{fontSize:12,color:colors.muted}}>진단 코드: {formatPreviewBillingDiagnostic(state,isIosPreview)}</Text>:null}<ActionButton label="구매 정보 다시 확인" variant="quiet" onPress={()=>{autoLoadAttempted.current=true;if(experience)void run(async()=>{if(experience.controller.snapshot().phase!=='ready')await experience.controller.connect();if(panelOpen.current)await experience.controller.loadBilling();});}}/></View>:null}
          {issue?<Text accessibilityRole="alert" style={styles.error}>{issue}</Text>:null}
          <View style={styles.guide}>
            <TouchableOpacity testID="credit-pack-guide-toggle" accessibilityRole="button" accessibilityLabel="이용 안내 · 환불" accessibilityState={{expanded:details}} onPress={()=>setDetails(v=>!v)} style={styles.guideToggle}><Text style={styles.guideLabel}>이용 안내 · 환불</Text><Icon name={details?'chevron-up':'chevron-down'} size={18}/></TouchableOpacity>
            {details?<View testID="credit-pack-terms" style={styles.guideBody}>
              {CREDIT_PACK_TERMS.map(line=><Text key={line} style={ui.muted}>{line}</Text>)}
              {balance?<Text style={ui.muted}>다음 무료 횟수 갱신: {new Date(balance.renewsAtMs).toLocaleDateString('ko-KR')}</Text>:null}
              {balance?.refundDebt?<Text style={ui.muted}>환불된 구매의 사용분 {balance.refundDebt}회가 구매 잔액에 반영됐어요.</Text>:null}
              <Text style={ui.muted}>{ios?SUBSCRIPTION_TERMS.refund.replace(/Google Play/g,'App Store'):SUBSCRIPTION_TERMS.refund}</Text><Text style={ui.muted}>{SUBSCRIPTION_TERMS.withdrawal}</Text><Text style={ui.muted}>{SUBSCRIPTION_TERMS.rights}</Text><Text style={ui.muted}>{SUBSCRIPTION_TERMS.retention.replace(/구독/g,'구매')}</Text>
              {state?.seller?<Text style={ui.muted}>{state.seller.name} · 대표 {state.seller.representative}{'\n'}{state.seller.address}{'\n'}{state.seller.phone} · {state.seller.email}{'\n'}사업자등록 {state.seller.businessRegistration}{'\n'}통신판매업 {state.seller.mailOrderRegistration} · {state.seller.mailOrderAuthority}</Text>:null}
              <Text style={ui.muted}>남은 횟수는 구매한 앱 계정으로 로그인하면 자동으로 불러와요.</Text>
              <View style={styles.supportLinks}>
                <ActionButton label="거래내역" variant="quiet" style={styles.supportLink} onPress={()=>link(storeCopy.ordersUrl)}/><ActionButton label="환불 요청" variant="quiet" style={styles.supportLink} onPress={()=>link(storeCopy.refundUrl)}/><ActionButton label="결제 문의" variant="quiet" style={styles.supportLink} onPress={()=>link(subscriptionSupportMailto())}/>
                <ActionButton label="구매 복원" variant="quiet" style={styles.supportLink} disabled={!experience||state?.busy||state?.phase!=='ready'} onPress={handleRestore}/>
              </View>
            </View>:null}
          </View>
        </ScrollView>
        <View style={styles.footer}>
          {state?.busy&&state.operation==='restore'?<Text accessibilityLiveRegion="polite" style={ui.muted}>구매 내역을 확인하고 있어요...</Text>:restoreFeedback?<Text testID="restore-feedback" accessibilityRole="alert" style={restoreFeedback.tone==='error'?styles.error:ui.muted}>{restoreFeedback.text}</Text>:issue?<Text accessibilityRole="alert" style={styles.error}>{issue}</Text>:null}
          {isIosPreview&&restoreDiagnostic?<Text testID="preview-restore-diagnostic" style={{fontSize:12,color:colors.muted}}>{restoreDiagnostic}</Text>:null}
          {ios?<ActionButton testID="ios-restore-purchases" label="구매 복원" variant="quiet" disabled={!experience||state?.busy||state?.phase!=='ready'} onPress={handleRestore}/>:null}
          <ActionButton label="닫기" variant="secondary" onPress={close}/>
        </View>
      </SafeAreaView></View></ModalSafeAreaProvider>
    </Modal>;
  if(modalOnly)return modalNode;
  return <View testID="profile-service-status" style={{gap:space.md}}>
    <View style={styles.balanceCard}>
      <View style={styles.balanceRow}>
        <View style={styles.balanceInfo}><Text style={ui.heading}>AI 코칭</Text>
          {balance?<View testID="credit-pack-balances" style={styles.chips}>
            <Text style={styles.freeChip}>무료 {balance.freeRemaining}회</Text>
            <Text style={styles.paidChip}>구매 {balance.purchasedRemaining}회</Text>
            {entitlements?<Text style={styles.paidChip}>하프 시험 {entitlements.halfExamCredits}회</Text>:null}
            {entitlements?<Text style={styles.paidChip}>실전 시험 {entitlements.fullExamCredits}회</Text>:null}
            {entitlements?.cramBoostUnlocked?<Text style={styles.freeChip}>벼락치기 소장</Text>:null}
          </View>:null}
        </View>
        <Text testID="profile-ai-balance" accessibilityLabel={balanceLabel} style={styles.balance}>{balance?balance.remaining:'—'}<Text style={styles.balanceUnit}>회</Text></Text>
        {authenticated&&experience?<TouchableOpacity testID="credit-balance-refresh" accessibilityRole="button" accessibilityLabel="AI 코칭 횟수 새로고침" accessibilityState={{disabled:!!state?.busy,busy:checking}} disabled={state?.busy} style={styles.refresh} onPress={()=>void run(()=>experience.controller.refresh())}>
          {checking?<ActivityIndicator size="small" color={colors.muted}/>:<Icon name="refresh-cw" size={18} color={colors.muted}/>}
        </TouchableOpacity>:null}
      </View>
      {balance?.reserved?<Text accessibilityLiveRegion="polite" style={ui.muted}>{balance.reserved}회 처리 중 · 결과가 나오면 차감돼요.</Text>:null}
      {issue&&!open?<Text accessibilityRole="alert" style={styles.error}>{issue}</Text>:null}
    </View>
    <ActionButton testID="profile-credit-packs" label="AI 코칭 구매하기" disabled={!active||!authenticated&&!onRequestLogin} onPress={()=>show('single')}/>
    {modalNode}
  </View>;
}
const styles={
  balanceCard:{padding:space.lg,gap:space.sm,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,backgroundColor:colors.surface},
  balanceRow:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm},balanceInfo:{flex:1,gap:space.sm},
  chips:{flexDirection:'row' as const,flexWrap:'wrap' as const,gap:space.xs},freeChip:{fontSize:12,lineHeight:18,color:colors.muted,backgroundColor:colors.surfaceSubtle,paddingHorizontal:space.sm,paddingVertical:2,borderRadius:radius.full},paidChip:{fontSize:12,lineHeight:18,color:colors.inkSubtle,backgroundColor:colors.soft,paddingHorizontal:space.sm,paddingVertical:2,borderRadius:radius.full},
  balance:{fontSize:30,lineHeight:40,color:colors.ink,fontWeight:'700' as const,fontVariant:['tabular-nums'] as 'tabular-nums'[]},balanceUnit:{fontSize:16,fontWeight:'500' as const},refresh:{width:44,minHeight:48,alignItems:'center' as const,justifyContent:'center' as const},
  scrim:{flex:1,backgroundColor:'#00000055',justifyContent:'flex-end' as const},sheet:{backgroundColor:colors.canvas,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl,width:'100%' as const,maxWidth:560,alignSelf:'center' as const},
  content:{padding:space.xl,paddingBottom:space.sm,gap:space.lg},titleBlock:{gap:space.xs},brand:{fontSize:13,lineHeight:18,color:colors.muted},title:{fontSize:22,lineHeight:30,fontWeight:'700' as const,color:colors.ink},
  sheetBalance:{flexDirection:'row' as const,justifyContent:'space-between' as const,alignItems:'center' as const,paddingVertical:space.xs},sheetBalanceNumber:{fontSize:20,lineHeight:28,fontWeight:'700' as const,color:colors.ink},
  categoryTabs:{flexDirection:'row' as const,gap:space.xs,backgroundColor:colors.surfaceSubtle,padding:3,borderRadius:radius.full},
  categoryTab:{flex:1,alignItems:'center' as const,justifyContent:'center' as const,paddingVertical:8,borderRadius:radius.full},
  categoryTabActive:{backgroundColor:colors.ink},
  categoryTabText:{fontSize:13,lineHeight:18,fontWeight:'600' as const,color:colors.muted},
  categoryTabTextActive:{color:colors.surface},
  plannedTitle:{fontSize:15,lineHeight:20,fontWeight:'700' as const,color:colors.ink},
  loadingBox:{minHeight:140,alignItems:'center' as const,justifyContent:'center' as const,gap:space.sm,paddingVertical:space.xl},
  packCard:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm,paddingHorizontal:space.lg,paddingVertical:space.lg,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,backgroundColor:colors.surface,minHeight:82},packCardAccent:{borderColor:colors.accent,borderWidth:1.5,backgroundColor:colors.accentSoft},packCardPrimary:{borderColor:colors.ink,borderWidth:1.5},accentBadge:{backgroundColor:colors.accentButton,color:colors.surface,fontWeight:'700' as const},primaryBadge:{backgroundColor:colors.ink,color:colors.surface,fontWeight:'700' as const},moreWrap:{borderTopWidth:1,borderTopColor:colors.lineSubtle,paddingTop:space.xs},moreToggle:{minHeight:46,flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const},moreToggleText:{fontSize:14,lineHeight:20,fontWeight:'600' as const,color:colors.ink},groupHeader:{fontSize:12,lineHeight:18,fontWeight:'700' as const,color:colors.muted,paddingTop:space.xs},packDisabled:{opacity:0.55},packIdentity:{flex:1,flexDirection:'row' as const,flexWrap:'wrap' as const,alignItems:'center' as const,gap:space.sm},packCount:{fontSize:26,lineHeight:34,fontWeight:'700' as const,color:colors.ink},packUnit:{fontSize:17},packName:{fontSize:13,lineHeight:20,color:colors.inkSubtle},packPrice:{alignItems:'flex-end' as const,gap:2},price:{fontSize:18,lineHeight:26,fontWeight:'700' as const,color:colors.ink},unitPrice:{fontSize:12,lineHeight:18,color:colors.muted},
  purchaseNote:{fontSize:12,lineHeight:20,color:colors.muted,textAlign:'center' as const},guide:{borderTopWidth:1,borderTopColor:colors.lineSubtle},guideToggle:{minHeight:48,flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:space.sm},guideLabel:{fontSize:14,lineHeight:22,color:colors.inkSubtle},guideBody:{gap:space.md,paddingBottom:space.sm},supportLinks:{flexDirection:'row' as const,flexWrap:'wrap' as const},supportLink:{width:'50%' as const,paddingHorizontal:space.sm},footer:{paddingHorizontal:space.xl,paddingBottom:space.md,paddingTop:space.sm},error:{fontSize:14,lineHeight:22,color:colors.danger},
};
