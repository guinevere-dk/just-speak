import React,{useEffect,useRef} from 'react';
import {AccessibilityInfo,Animated,Image,Text,View} from 'react-native';
import {ActionButton,PageScroll,Screen} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';
import {BRAND_NAME} from '../../config/brand';

type StartupStage='update'|'account'|'feedback';

/** A pulse indicates pending work, never an invented percentage or timer. */
function PendingSegment(){
 const opacity=useRef(new Animated.Value(0.4)).current;
 useEffect(()=>{
  let mounted=true,animation:Animated.CompositeAnimation|undefined;
  const update=(reduced:boolean)=>{
   if(!mounted)return;animation?.stop();opacity.setValue(reduced?1:0.4);
   if(!reduced){animation=Animated.loop(Animated.sequence([Animated.timing(opacity,{toValue:1,duration:800,useNativeDriver:true}),Animated.timing(opacity,{toValue:0.4,duration:800,useNativeDriver:true})]));animation.start();}
  };
  const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',update);
  void AccessibilityInfo.isReduceMotionEnabled().then(update).catch(()=>update(true));
  return()=>{mounted=false;animation?.stop();subscription.remove();};
 },[opacity]);
 return <Animated.View style={{flex:1,backgroundColor:colors.primary,opacity}}/>;
}

/** Shared by local account restoration and its first server allowance read.
 * No network, navigation, minimum display time or account data lives here. */
export function StartupCover({stage='account',failed=false,failureMessage,onRetry,onLocalRecords,onLogin}:{stage?:StartupStage;failed?:boolean;failureMessage?:string;onRetry?:()=>void;onLocalRecords?:()=>void;onLogin?:()=>void}){
 const index=stage==='feedback'?1:0,steps=stage==='update'?[0]:[0,1];
 const status=failed?(failureMessage??(stage==='account'?'계정을 확인하지 못했어요.':'AI 코칭을 확인하지 못했어요.')):(stage==='update'?'업데이트 확인 중':stage==='account'?'계정 확인 중':'AI 코칭 확인 중');
 return <Screen focus testID="startup-cover"><PageScroll testID="startup-cover-scroll" contentContainerStyle={styles.page}>
  <View style={styles.brand}>
   <Image source={require('../../../assets/brand/speaking-mark.png')} style={styles.mark} accessible={false} resizeMode="contain"/>
   <Text testID="startup-brand" accessibilityRole="header" style={styles.title}>{BRAND_NAME}</Text>
  </View>
  <View style={styles.preparation}>
   <View testID="startup-progress" accessibilityRole="progressbar" accessibilityLabel="앱 시작 준비" accessibilityValue={{min:0,max:steps.length,now:index,text:status}} accessibilityState={{busy:!failed}} style={styles.track}>
    {steps.map(step=><View key={step} style={[styles.segment,step<index&&{backgroundColor:colors.primary}]}>{step===index&&!failed?<PendingSegment/>:null}</View>)}
   </View>
   <Text testID="startup-status" accessibilityRole={failed?'alert':undefined} accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>
   {failed?<View testID="startup-actions" style={{gap:space.sm}}>
    {onRetry?<ActionButton testID="startup-retry" label="다시 확인" onPress={onRetry}/>:null}
    {onLocalRecords?<ActionButton testID="startup-local-records" label="저장한 기록 보기" variant="secondary" onPress={onLocalRecords}/>:null}
    {onLogin?<ActionButton testID="startup-login" label="로그인으로 돌아가기" variant="quiet" onPress={onLogin}/>:null}
   </View>:null}
  </View>
 </PageScroll></Screen>;
}
const styles={
 page:{flexGrow:1,justifyContent:'center' as const,paddingVertical:space.xxxl,gap:48},
 brand:{alignItems:'center' as const,gap:space.sm},
 mark:{width:88,height:88,borderRadius:20,marginBottom:space.lg},
 title:{fontSize:36,lineHeight:46,fontWeight:'700' as const,color:colors.ink,textAlign:'center' as const},
 preparation:{width:'100%' as const,maxWidth:260,alignSelf:'center' as const,gap:space.md},
 status:{...type.small,textAlign:'center' as const,color:colors.muted},
 track:{flexDirection:'row' as const,gap:6},
 segment:{flex:1,height:4,borderRadius:radius.full,backgroundColor:colors.line,overflow:'hidden' as const},
};
