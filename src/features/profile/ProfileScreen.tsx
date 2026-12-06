import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {StoreCategoryId} from '../../commerce/billing/creditPacks';
import React from 'react';
import {Text,TouchableOpacity,View} from 'react-native';
import {Icon,PageScroll,Screen,ui} from '../../ui/primitives';
import {ProfileMembershipSection} from './ProfileMembershipSection';
import {CreditPackMembershipSection} from './CreditPackMembershipSection';
import {colors,space} from '../../ui/theme';

export function ProfileScreen({accountSection,onSettings,experience,active=false,authenticated=false,onRequestLogin,subscriptionRequest=0,initialStoreCategory='single',surveySection}:{accountSection:React.ReactNode;onSettings:()=>void;experience?:AccountExperienceHandle;active?:boolean;authenticated?:boolean;onRequestLogin?:()=>void;subscriptionRequest?:number;initialStoreCategory?:StoreCategoryId;surveySection?:React.ReactNode}){
  return <Screen testID="profile-screen">
    <View style={[ui.header,{paddingHorizontal:space.lg}]}>
      <Text style={ui.headerTitle} accessibilityRole="header">내 정보</Text>
      <TouchableOpacity testID="profile-open-settings" accessibilityRole="button" accessibilityLabel="설정 열기" onPress={onSettings} style={ui.iconButton}><Icon name="settings" color={colors.ink}/></TouchableOpacity>
    </View>
    <PageScroll testID="profile-scroll" contentContainerStyle={{gap:space.lg,paddingTop:space.lg}}>
      {accountSection}
      {surveySection}
      {experience&&experience.state.billingModel!=='credit-packs'?<ProfileMembershipSection active={active} experience={experience} authenticated={authenticated} onRequestLogin={onRequestLogin} subscriptionRequest={subscriptionRequest}/>:<CreditPackMembershipSection active={active} experience={experience} authenticated={authenticated} onRequestLogin={onRequestLogin} subscriptionRequest={subscriptionRequest} initialStoreCategory={initialStoreCategory}/>}
    </PageScroll>
  </Screen>;
}
