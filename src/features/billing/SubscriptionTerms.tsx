import React,{useState} from 'react';
import {Linking,Text,View} from 'react-native';
import {NavTrigger,SurfaceCard} from '../../components/ui';
import {colors as designColors,spacing,typography} from '../../theme/tokens';
import {ui} from '../../ui/primitives';
import {space} from '../../ui/theme';
import {PLAY_SUBSCRIPTIONS_URL,PLAY_REFUND_URL,PLAY_ORDERS_URL,SUBSCRIPTION_TERMS,SubscriptionSeller,subscriptionSupportMailto} from '../../config/subscriptionTerms';
/** Inert until a user presses a public link. No app login, billing SDK or acknowledgement required. */
export function SubscriptionSupport({creditPacks=false}:{creditPacks?:boolean}={}){
 const [failed,setFailed]=useState(false);
 const open=(url:string)=>{setFailed(false);void Linking.openURL(url).catch(()=>setFailed(true));};
 const items=[
  {id:'subscription-public-manage',label:'Google Play 구독 관리·취소',url:PLAY_SUBSCRIPTIONS_URL},
  {id:'subscription-refund-request',label:'환불·청약철회 요청',url:PLAY_REFUND_URL},
  {id:'subscription-order-history',label:'Google Play 거래내역',url:PLAY_ORDERS_URL},
  {id:'subscription-support-email',label:'결제 문의',url:subscriptionSupportMailto()},
 ].filter(item=>!creditPacks||item.id!=='subscription-public-manage');
 return <View testID="subscription-support" style={{gap:space.sm}}>
  <SurfaceCard padded={false} style={styles.listCard}>
   {items.map((item,index)=>(
    <View key={item.id} style={[styles.rowWrap,index<items.length-1&&styles.rowDivider]}>
     <NavTrigger
      testID={item.id}
      kind="jump"
      label={item.label}
      accessibilityRole="link"
      onPress={()=>open(item.url)}
      style={styles.rowTrigger}
      textStyle={styles.rowLabel}
      iconColor={designColors.textMuted}
     />
    </View>
   ))}
  </SurfaceCard>
  {failed?<Text accessibilityRole="alert" style={ui.body}>연결하지 못했어요. {SUBSCRIPTION_TERMS.support}</Text>:null}
 </View>;
}
/** Full terms are available before checkout without adding another confirmation step. */
export function SubscriptionTermsDetails({seller}:{seller?:Readonly<SubscriptionSeller>}){
 return <View testID="subscription-terms-details" style={{gap:space.md}}>
  {(['benefit','supply','renewal','cancel','refund','withdrawal','rights','minor','retention'] as const).map(key=><Text key={key} testID={'subscription-terms-'+key} style={ui.body}>{SUBSCRIPTION_TERMS[key]}</Text>)}
  {seller?<View testID="subscription-seller" style={{gap:space.sm}}><Text style={ui.body}>{seller.name} · 대표 {seller.representative}</Text><Text style={ui.body}>{seller.address}</Text><Text style={ui.body}>{seller.phone} · {seller.email}</Text><Text style={ui.body}>사업자등록 {seller.businessRegistration}</Text><Text style={ui.body}>통신판매업 {seller.mailOrderRegistration} · {seller.mailOrderAuthority}</Text></View>:null}
  <SubscriptionSupport/>
 </View>;
}
const styles={
 listCard:{overflow:'hidden' as const},
 rowWrap:{backgroundColor:designColors.bgSurface},
 rowDivider:{borderBottomWidth:1,borderBottomColor:designColors.divider},
 rowTrigger:{minHeight:54,paddingHorizontal:spacing.lg,paddingVertical:spacing.sm,justifyContent:'space-between' as const},
 rowLabel:{flex:1,...typography.bodyStrong,color:designColors.textPrimary},
};