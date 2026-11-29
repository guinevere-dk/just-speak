import {AppUpdateSection,AppUpdates} from './AppUpdateSection';
import {PrivacyPolicyNotice} from './PrivacyPolicyNotice';
import {SubscriptionSupport} from '../billing/SubscriptionTerms';
import {AccountServiceNotice} from '../profile/AccountServiceNotice';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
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

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onOpenSurvey,surveySection,updates,onUpdate,updateBlocked=false,localOnly=false,accountSection, active, db, userId, onBack, preferences, activeFamilies, onPreferenceChange }) => {
  const saving = false;
  const [detail,setDetail]=useState<'topics'|'privacy'|'billing'|'account'|'about'|null>(null);
  const titles={topics:'내 오픽 서베이',privacy:'개인정보·데이터',billing:'횟수권·결제',account:'계정·백업',about:'앱 정보·업데이트'};
  useEffect(()=>{
    if(!detail||active===false)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(!saving)setDetail(null);return true;});
    return()=>back.remove();
  },[detail,active,saving]);
  const [developerTools, setDeveloperTools] = useState(false);
  const versionTaps = useRef({ count: 0, time: 0 });
  const disclosure = useAiDisclosure(true);

  return (
    <Screen>
      {disclosure.notice}
      <ScreenHeader title={detail?titles[detail]:"설정"} onBack={()=>detail?setDetail(null):onBack()} disabled={saving} backLabel={detail?"설정으로 돌아가기":"내 정보로 돌아가기"} testID="settings-back-home" />
      <PageScroll>
        {!detail?<View style={styles.menu}>
          {(['topics','privacy','billing','account','about'] as const).map(key=><TouchableOpacity key={key} testID={'settings-section-'+key} accessibilityRole="button" accessibilityLabel={titles[key]} style={styles.menuRow} onPress={()=>key==='topics'&&onOpenSurvey?onOpenSurvey():setDetail(key)}>
            <Icon name={key==='topics'?'grid':key==='privacy'?'shield':key==='billing'?'credit-card':key==='account'?'user':'info'} size={20} color={colors.ink}/>
            <Text style={[styles.rowTitle,{fontWeight:'500'}]}>{titles[key]}</Text>
            {key==='topics'?<Text style={styles.description}>{preferences.surveyFamilyIds?'적용 중':'선택 사항'}</Text>:null}
            <Icon name="chevron-right" size={18} color={colors.muted}/>
          </TouchableOpacity>)}
        </View>:null}
        {detail==='account'?(typeof accountSection==='function'?accountSection(()=>setDetail('billing')):accountSection):null}
        {detail==='topics'?surveySection:null}

        {detail==='privacy'?<>
        <PrivacyPolicyNotice/>
        <AccountServiceNotice card/>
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
            <Icon name="chevron-right" size={20} color={colors.muted} />
          </View>
        </TouchableOpacity>

        </>:null}
        {detail==='billing'?<View style={styles.card}><Text style={ui.body}>자동 결제 없이 AI 코칭 횟수권을 구매할 수 있어요. 남은 구매 횟수는 로그인 계정에 유지돼요. 내 정보에서 잔액과 횟수권을 확인해 주세요.</Text><SubscriptionSupport creditPacks/></View>:null}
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
  menu: { backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,overflow:'hidden' },
  menuRow: { minHeight:64,paddingHorizontal:space.lg,paddingVertical:space.md,flexDirection:'row',alignItems:'center',gap:space.md,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.lineSubtle },
  groupTitle: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '700',
    marginTop: space.lg,
    marginBottom: space.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    marginVertical: space.xs,
    gap: space.xs,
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
  sectionTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 4,
  },
  description: {
    ...type.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.muted,
  },
  allOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    marginTop: space.sm,
    backgroundColor: colors.surface,
  },
  selectedOption: {
    borderColor: colors.primary,
    backgroundColor: colors.soft,
  },
  optionText: {
    ...type.body,
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  hint: {
    ...type.caption,
    color: colors.muted,
    marginTop: space.sm,
    marginBottom: space.xs,
  },
  topicGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  topicOption: {
    width: '48%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
  },
  topicText: {
    ...type.body,
    fontSize: 14,
    color: colors.ink,
    flex: 1,
    paddingRight: space.xs,
  },
  message: {
    ...type.small,
    color: colors.danger,
    marginTop: space.xs,
  },
  devSection: {
    marginTop: space.md,
    gap: space.sm,
  },
});
