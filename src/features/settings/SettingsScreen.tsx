import {AppUpdateSection,AppUpdates} from './AppUpdateSection';
import {PrivacyPolicyNotice} from './PrivacyPolicyNotice';
import {SubscriptionSupport} from '../billing/SubscriptionTerms';
import {AccountServiceNotice} from '../profile/AccountServiceNotice';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, CreditCard, Info, LayoutGrid, Shield, User } from 'lucide-react-native';
import { PageScroll, Screen, ui } from '../../ui/primitives';
import { DocumentHeader, SurfaceCard } from '../../components/ui';
import { colors as designColors, iconSpec, radius as designRadius, shadows, spacing } from '../../theme/tokens';
import { colors, radius, space, type } from '../../ui/theme';
import { CatalogFamily } from '../../domain/questionCatalog';
import { TopicPreferences } from '../../domain/topicPreferences';
import { BetaParticipationSection } from './BetaParticipationSection';
import { BetaAccessSection } from './BetaAccessSection';
import { useAiDisclosure } from './AiDataDisclosure';
import { BRAND_NAME } from '../../config/brand';
import { formatAppBuildInfo, getAppBuildInfo } from '../../config/appVersion';
import { IDatabase } from '../../data/databaseInterface';
import { QualityImprovementSection } from './QualityImprovementSection';

interface SettingsScreenProps {
  initialDetail?:'topics'|'privacy'|'billing'|'account'|'about'|null;
  onOpenSurvey?:()=>void;
  surveySection?:React.ReactNode;
  updates?:AppUpdates;
  onUpdate?:()=>void;
  updateBlocked?:boolean;
  localOnly?:boolean;
  accountSection?:React.ReactNode|((openBilling:()=>void)=>React.ReactNode);
  active?: boolean;
  db: IDatabase;
  userId: string;
  onBack: () => void;
  preferences: TopicPreferences;
  activeFamilies: readonly CatalogFamily[];
  onPreferenceChange: (next: TopicPreferences) => Promise<void>;
}

const MENU_ICONS = {
  topics: LayoutGrid,
  privacy: Shield,
  billing: CreditCard,
  account: User,
  about: Info,
} as const;

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ initialDetail = null, onOpenSurvey,surveySection,updates,onUpdate,updateBlocked=false,localOnly=false,accountSection, active, db, userId, onBack, preferences, activeFamilies, onPreferenceChange }) => {
  const saving = false;
  const [detail,setDetail]=useState<'topics'|'privacy'|'billing'|'account'|'about'|null>(initialDetail??null);
  const titles={topics:'내 오픽 서베이',privacy:'개인정보·데이터',billing:'횟수권·결제',account:'계정 관리',about:'앱 정보·업데이트'};
  useEffect(()=>{setDetail(initialDetail??null);},[initialDetail]);
  const handleBack=()=>{
    if(saving)return;
    if(detail&&detail!==initialDetail)setDetail(null);
    else onBack();
  };
  useEffect(()=>{
    if(!detail||detail===initialDetail||active===false)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(!saving)setDetail(null);return true;});
    return()=>back.remove();
  },[detail,initialDetail,active,saving]);
  const [developerTools, setDeveloperTools] = useState(false);
  const versionTaps = useRef({ count: 0, time: 0 });
  const disclosure = useAiDisclosure(true);
  const menuKeys=['topics','privacy','billing','account','about'] as const;

  return (
    <Screen>
      {disclosure.notice}
      <DocumentHeader safeAreaTop={false} title={detail?titles[detail]:"설정"} onBack={handleBack} disabled={saving} backLabel={detail&&detail!==initialDetail?"설정으로 돌아가기":"내 정보로 돌아가기"} testID="settings-back-home" />
      <PageScroll>
        {!detail?<View style={styles.menu}>
          {menuKeys.map((key,index)=>{
            const RowIcon=MENU_ICONS[key];
            const isLast=index===menuKeys.length-1;
            return <TouchableOpacity key={key} testID={'settings-section-'+key} accessibilityRole="button" accessibilityLabel={titles[key]} style={[styles.menuRow,isLast&&styles.menuRowLast]} onPress={()=>key==='topics'&&onOpenSurvey?onOpenSurvey():setDetail(key)}>
              <RowIcon size={20} strokeWidth={iconSpec.strokeWidth} color={designColors.textPrimary} accessible={false}/>
              <Text style={[styles.rowTitle,{fontWeight:'500'}]}>{titles[key]}</Text>
              {key==='topics'?<Text style={styles.description}>{preferences.surveyFamilyIds?'적용 중':'선택 사항'}</Text>:null}
              <ChevronRight size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false}/>
            </TouchableOpacity>;
          })}
        </View>:null}
        {detail==='account'?(typeof accountSection==='function'?accountSection(()=>setDetail('billing')):accountSection):null}
        {detail==='topics'?surveySection:null}

        {detail==='privacy'?<>
        <SurfaceCard padded={false} style={styles.policyGroupCard}>
          <PrivacyPolicyNotice listRow/>
          <View style={styles.policyDivider}/>
          <AccountServiceNotice listRow/>
        </SurfaceCard>
        {!localOnly?<BetaParticipationSection active={active} />:null}
        <QualityImprovementSection key={userId} db={db} userId={userId} active={active} />
        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          testID="settings-ai-data-disclosure"
          accessibilityLabel="AI 데이터 처리 안내 열기"
          onPress={() => void disclosure.run(async () => {})}
        >
          <View style={styles.row}>
            <Text style={styles.rowTitle}>AI 데이터 처리 안내</Text>
            <ChevronRight size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} />
          </View>
        </TouchableOpacity>

        </>:null}
        {detail==='billing'?<View style={styles.billingWrap}><SurfaceCard style={styles.card}><Text style={ui.body}>자동 결제 없이 AI 코칭 횟수권을 구매할 수 있어요. 남은 구매 횟수는 로그인 계정에 유지돼요. 내 정보에서 잔액과 횟수권을 확인해 주세요.</Text></SurfaceCard><SubscriptionSupport creditPacks/></View>:null}
        {!detail?<Text testID="settings-installed-version" style={[styles.description,{textAlign:'center',marginTop:space.lg}]}>{BRAND_NAME} · {formatAppBuildInfo(getAppBuildInfo())}</Text>:null}
        {detail==='about'?<>
        <TouchableOpacity
          style={{paddingVertical:space.xl,gap:space.xs,alignItems:'center'}}
          accessibilityRole="button"
          accessibilityLabel="앱 버전"
          testID="app-version"
          onPress={() => {
            const now = Date.now();
            versionTaps.current = { count: now - versionTaps.current.time > 4000 ? 1 : versionTaps.current.count + 1, time: now };
            if (versionTaps.current.count >= 7) { setDeveloperTools(value => !value); versionTaps.current.count = 0; }
          }}
        >
          <Text style={styles.description}>{BRAND_NAME}</Text>
          <Text style={styles.description}>{formatAppBuildInfo(getAppBuildInfo())}</Text>
        </TouchableOpacity>

        </>:null}
        {detail==='about'&&updates&&onUpdate?<AppUpdateSection updates={updates} onUpdate={onUpdate} blocked={updateBlocked}/>:null}
        {detail==='about'&&developerTools&&!localOnly ? (
          <View testID="developer-tools" style={styles.devSection}>
            <Text style={styles.groupTitle}>개발 도구</Text>
            <Text style={styles.description}>
              이 화면은 이용 권한을 부여하지 않습니다. 모든 요청은 서버에서 인증과 한도를 확인합니다.
            </Text>
            <BetaAccessSection />
          </View>
        ) : null}
      </PageScroll>
    </Screen>
  );
};

const styles = StyleSheet.create({
  menu: { backgroundColor: designColors.bgSurface, borderWidth: 0, borderRadius: designRadius.lg, overflow: 'hidden', ...shadows.card },
  menuRow: { minHeight: 60, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: designColors.divider },
  menuRowLast: { borderBottomWidth: 0 },
  policyGroupCard: { overflow: 'hidden', marginVertical: spacing.xs },
  policyDivider: { height: 1, backgroundColor: designColors.divider },
  billingWrap: { gap: spacing.md },
  groupTitle: {
    ...type.caption,
    color: designColors.brandPrimary,
    fontWeight: '700',
    marginTop: space.lg,
    marginBottom: space.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: designColors.bgSurface,
    borderRadius: designRadius.lg,
    borderWidth: 0,
    padding: spacing.lg,
    marginVertical: spacing.xs,
    gap: spacing.xs,
    ...shadows.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  rowTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
    flex: 1,
  },
  description: {
    ...type.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.muted,
  },
  devSection: {
    marginTop: space.md,
    gap: space.sm,
  },
});
