import React from 'react';
import {Image,StatusBar,Text,View} from 'react-native';
import {PageScroll,Screen} from '../../ui/primitives';
import {colors,space,type} from '../../ui/theme';
import {BRAND_NAME,BRAND_PRIMARY_TAGLINE} from '../../config/brand';

/** Authentication choices stay in the existing guarded provider component.
 * This page never opens learning tabs or starts authentication by mounting. */
export function LoginStartScreen({accountSection}:{accountSection:React.ReactNode}){
  return <Screen focus testID="login-start-screen"><StatusBar barStyle="dark-content"/><PageScroll contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingVertical:space.xxl,gap:space.xxl}}>
    <View style={{gap:space.md,alignItems:'center'}}>
      <Image testID="login-brand-icon" source={require('../../../assets/brand/speaking-mark.png')} style={{width:88,height:88,borderRadius:20}} accessible={false} resizeMode="contain"/>
      <Text accessibilityRole="header" style={{fontSize:36,lineHeight:46,fontWeight:'700',color:colors.ink}}>{BRAND_NAME}</Text>
      <Text style={[type.small,{textAlign:'center'}]}>{BRAND_PRIMARY_TAGLINE}</Text>
      <Text style={[type.small,{textAlign:'center',color:colors.inkSubtle}]}>영어로 막히면 한국어로 말해도 돼요.{'\n'}내 이야기로 자연스러운 영어 추천 답변을 만들어 드려요.</Text>
    </View>
    {accountSection}
  </PageScroll></Screen>;
}
