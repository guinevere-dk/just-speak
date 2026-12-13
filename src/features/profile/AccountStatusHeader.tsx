import React from 'react';
import {ActivityIndicator,Image,Text,TouchableOpacity,useWindowDimensions,View} from 'react-native';
import type {AuthenticatedAccount} from '../../accounts/authProvider';
import type {AllowanceView} from '../../commerce/billing/allowancePolicy';
import {ActionButton,Icon} from '../../ui/primitives';
import {colors,layoutForWindow,radius,space,type} from '../../ui/theme';
import {BRAND_NAME} from '../../config/brand';

export function AccountStatusHeader({identity,allowance,remaining=allowance?.remaining??null,loading=false,error=false,needsConsent=false,onRetry,onOpenProfile,onRequestLogin,inset=true,centerSlot}:{
  identity?:Pick<AuthenticatedAccount,'email'|'displayName'>|null;allowance?:AllowanceView|null;remaining?:number|null;
  inset?:boolean;loading?:boolean;error?:boolean;needsConsent?:boolean;onRetry?:()=>void;onOpenProfile?:()=>void;onRequestLogin?:()=>void;centerSlot?:React.ReactNode;
}){
  const {width,fontScale=1}=useWindowDimensions();
  const credits=allowance?.model==='credit-packs';
  return <View testID="learning-account-header" style={[styles.header,{paddingHorizontal:inset?layoutForWindow(width).gutter:0}]}>
    <View testID="learning-account-brand" style={[styles.brand,{minWidth:Math.ceil(36+100*Math.max(1,fontScale))}]}>
      <View style={styles.wordmark}>
        <Image testID="learning-brand-icon" source={require('../../../assets/brand/speaking-mark.png')} style={styles.mark} accessible={false} resizeMode="contain"/>
        <Text testID="learning-account-name" accessibilityRole="header" style={styles.name} numberOfLines={1}>{BRAND_NAME}</Text>
      </View>
      {!identity&&onRequestLogin?<ActionButton testID="learning-login" label="로그인" variant="secondary" style={styles.login} onPress={onRequestLogin}/>:null}
    </View>
    {centerSlot}
    <View style={styles.feedback}>
      <View testID="learning-account-allowance" style={styles.balance} accessible accessibilityLiveRegion="polite" accessibilityLabel={credits?`AI 코칭 ${remaining}회 남음, 무료 ${allowance.freeRemaining}회, 구매 ${allowance.purchasedRemaining}회${allowance.reserved?`, ${allowance.reserved}회 처리 중`:''}`:loading&&remaining===null?'AI 코칭 횟수 확인 중':remaining!==null?`AI 코칭 ${remaining}${allowance?` / ${allowance.total}`:''}회 남음`:'AI 코칭 횟수 확인 전'}>
        <Text style={styles.label}>AI 코칭</Text>
        <View testID="learning-feedback-value-slot" style={{minHeight:Math.ceil(26*Math.max(1,fontScale)),justifyContent:'center'}}>{loading&&remaining===null?<ActivityIndicator testID="learning-feedback-loading" size="small" color={colors.ink}/>:<Text testID="learning-feedback-count" style={styles.count}>{remaining??'—'}{credits?<Text style={styles.total}>회</Text>:allowance?<Text style={styles.total}> / {allowance.total}</Text>:null}</Text>}</View>
      </View>
      {error&&onRetry&&!loading?<TouchableOpacity testID="learning-feedback-retry" accessibilityRole="button" accessibilityLabel="AI 코칭 횟수 다시 확인" style={styles.action} onPress={onRetry}><Icon name="refresh-cw" size={18} color={colors.ink}/></TouchableOpacity>:null}
      {needsConsent&&onOpenProfile&&!loading?<TouchableOpacity testID="learning-feedback-open-profile" accessibilityRole="button" accessibilityLabel="AI 이용 안내 확인" style={styles.action} onPress={onOpenProfile}><Icon name="chevron-right" size={18} color={colors.ink}/></TouchableOpacity>:null}
    </View>
  </View>;
}
const styles={
  header:{width:'100%' as const,maxWidth:680,alignSelf:'center' as const,flexDirection:'row' as const,flexWrap:'wrap' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:space.md,minHeight:72,paddingVertical:space.md,borderBottomWidth:1,borderBottomColor:colors.lineSubtle,backgroundColor:colors.canvas},
  brand:{flex:1,gap:space.sm},wordmark:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm},mark:{width:28,height:28,borderRadius:6},name:{fontSize:22,lineHeight:30,fontWeight:'700' as const,color:colors.ink,letterSpacing:-0.5},
  login:{alignSelf:'flex-start' as const,minHeight:48,paddingHorizontal:space.md,paddingVertical:space.xs},
  feedback:{flexDirection:'row' as const,alignItems:'center' as const,marginLeft:'auto' as const,backgroundColor:colors.soft,borderRadius:radius.full,paddingLeft:space.md,paddingRight:space.md,paddingVertical:space.sm,gap:space.xs},
  balance:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm},
  label:{...type.caption,color:colors.inkSubtle},count:{fontSize:18,lineHeight:26,fontWeight:'700' as const,color:colors.ink,fontVariant:['tabular-nums' as const]},total:{...type.small},
  action:{minWidth:48,minHeight:48,alignItems:'center' as const,justifyContent:'center' as const},
};
