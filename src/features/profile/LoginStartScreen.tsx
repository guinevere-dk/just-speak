import React from 'react';
import {StatusBar,Text,View} from 'react-native';
import {PageScroll,Screen} from '../../ui/primitives';
import {colors,space,type} from '../../ui/theme';
import {BRAND_NAME,BRAND_PRIMARY_TAGLINE} from '../../config/brand';

/** Authentication choices stay in the existing guarded provider component.
 * This page never opens learning tabs or starts authentication by mounting. */
export function LoginStartScreen({accountSection}:{accountSection:React.ReactNode}){
  return <Screen focus testID="login-start-screen"><StatusBar barStyle="dark-content"/><PageScroll contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingVertical:space.xxl,gap:space.xxl}}>
    <View style={{gap:space.md,alignItems:'center'}}>
      <Text accessibilityRole="header" style={{fontSize:36,lineHeight:46,fontWeight:'700',color:colors.ink}}>{BRAND_NAME}</Text>
      <Text style={[type.small,{textAlign:'center'}]}>{BRAND_PRIMARY_TAGLINE}</Text>
    </View>
    {accountSection}
  </PageScroll></Screen>;
}
