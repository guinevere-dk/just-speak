import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {StoreCategoryId} from '../../commerce/billing/creditPacks';
import React from 'react';
import {Text,TouchableOpacity,View} from 'react-native';
import {Settings,User} from 'lucide-react-native';
import {PageScroll,Screen,ui} from '../../ui/primitives';
import {NavTrigger,SurfaceCard} from '../../components/ui';
import {ProfileMembershipSection} from './ProfileMembershipSection';
import {CreditPackMembershipSection} from './CreditPackMembershipSection';
import {colors,iconSpec,spacing,typography} from '../../theme/tokens';

export function ProfileScreen({accountSection,onSettings,onOpenAccountManagement,experience,active=false,authenticated=false,onRequestLogin,subscriptionRequest=0,initialStoreCategory='single',surveySection}:{accountSection:React.ReactNode;onSettings:()=>void;onOpenAccountManagement?:()=>void;experience?:AccountExperienceHandle;active?:boolean;authenticated?:boolean;onRequestLogin?:()=>void;subscriptionRequest?:number;initialStoreCategory?:StoreCategoryId;surveySection?:React.ReactNode}){
  return <Screen testID="profile-screen">
    <View style={[ui.header,{paddingHorizontal:spacing.lg}]}>
      <Text style={ui.headerTitle} accessibilityRole="header">내 정보</Text>
      <TouchableOpacity testID="profile-open-settings" accessibilityRole="button" accessibilityLabel="설정 열기" onPress={onSettings} style={ui.iconButton}>
        <Settings size={22} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} accessible={false}/>
      </TouchableOpacity>
    </View>
    <PageScroll testID="profile-scroll" contentContainerStyle={{gap:spacing.lg,paddingTop:spacing.lg}}>
      {accountSection}
      {experience&&experience.state.billingModel!=='credit-packs'?<ProfileMembershipSection active={active} experience={experience} authenticated={authenticated} onRequestLogin={onRequestLogin} subscriptionRequest={subscriptionRequest}/>:<CreditPackMembershipSection active={active} experience={experience} authenticated={authenticated} onRequestLogin={onRequestLogin} subscriptionRequest={subscriptionRequest} initialStoreCategory={initialStoreCategory}/>}
      {surveySection}
      <SurfaceCard testID="profile-management-card" compact>
        <NavTrigger
          testID="profile-open-account-management"
          kind="push"
          label="계정 관리"
          leftIcon={<User size={18} strokeWidth={iconSpec.strokeWidth} color={colors.textSecondary} accessible={false}/>}
          onPress={onOpenAccountManagement??onSettings}
          style={styles.menuNavRow}
          textStyle={styles.menuNavText}
        />
      </SurfaceCard>
    </PageScroll>
  </Screen>;
}

const styles={
  menuNavRow:{justifyContent:'space-between' as const,paddingHorizontal:spacing.xs,minHeight:48},
  menuNavText:{flex:1,...typography.bodyStrong,color:colors.textPrimary},
};
