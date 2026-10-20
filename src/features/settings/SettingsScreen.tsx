import {AppUpdateSection,AppUpdates} from './AppUpdateSection';
import {PrivacyPolicyNotice} from './PrivacyPolicyNotice';
import {SubscriptionSupport} from '../billing/SubscriptionTerms';
import {AccountServiceNotice} from '../profile/AccountServiceNotice';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { CatalogFamily } from '../../domain/questionCatalog';
import { TopicPreferences, toggleTopicPreference } from '../../domain/topicPreferences';
import { getActiveTopicOptions } from '../../data/topics';
import { BetaParticipationSection } from './BetaParticipationSection';
import { BetaAccessSection } from './BetaAccessSection';
import { useAiDisclosure } from './AiDataDisclosure';
import { BRAND_NAME } from '../../config/brand';
import { formatAppBuildInfo, getAppBuildInfo } from '../../config/appVersion';
import { IDatabase } from '../../data/databaseInterface';
import { QualityImprovementSection } from './QualityImprovementSection';

interface SettingsScreenProps {
  updates?:AppUpdates;
  onUpdate?:()=>void;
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

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ updates,onUpdate,localOnly=false,accountSection, active, db, userId, onBack, preferences, activeFamilies, onPreferenceChange }) => {
  const [saving, setSaving] = useState(false);
  const [detail,setDetail]=useState<'topics'|'privacy'|'billing'|'account'|'about'|null>(null);
  const titles={topics:'연습 주제',privacy:'개인정보·데이터',billing:'구독·결제',account:'계정·백업',about:'앱 정보·업데이트'};
  useEffect(()=>{
    if(!detail||active===false)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(!saving)setDetail(null);return true;});
    return()=>back.remove();
  },[detail,active,saving]);
  const [developerTools, setDeveloperTools] = useState(false);
  const versionTaps = useRef({ count: 0, time: 0 });
  const { width, fontScale } = useWindowDimensions();
  const { stack } = layoutForWindow(width, fontScale);
  const disclosure = useAiDisclosure(true);
  const [message, setMessage] = useState<string | null>(null);
  const topics = getActiveTopicOptions(activeFamilies);

  const apply = async (next: TopicPreferences) => {
    setSaving(true);
    setMessage(null);
    try {
      await onPreferenceChange(next);
    } catch {
      setMessage('주제 선택을 적용하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (topicId: string) => {
    const next = toggleTopicPreference(preferences, topicId, activeFamilies);
    if (next === preferences) {
      setMessage('연습 주제를 하나 이상 선택해 주세요.');
      return;
    }
    void apply(next);
  };

  return (
    <Screen>
      {disclosure.notice}
      <ScreenHeader title={detail?titles[detail]:"설정"} onBack={()=>detail?setDetail(null):onBack()} disabled={saving} backLabel={detail?"설정으로 돌아가기":"내 정보로 돌아가기"} testID="settings-back-home" />
      <PageScroll>
        {!detail?<View style={styles.menu}>
          {(['topics','privacy','billing','account','about'] as const).map(key=><TouchableOpacity key={key} testID={'settings-section-'+key} accessibilityRole="button" accessibilityLabel={titles[key]} style={styles.menuRow} onPress={()=>setDetail(key)}>
            <Icon name={key==='topics'?'grid':key==='privacy'?'shield':key==='billing'?'credit-card':key==='account'?'user':'info'} size={20} color={colors.ink}/>
            <Text style={[styles.rowTitle,{fontWeight:'500'}]}>{titles[key]}</Text>
            {key==='topics'?<Text style={styles.description}>{preferences.mode==='ALL_TOPICS'?'전체':preferences.selectedTopicIds.length}</Text>:null}
            <Icon name="chevron-right" size={18} color={colors.muted}/>
          </TouchableOpacity>)}
        </View>:null}
        {detail==='account'?(typeof accountSection==='function'?accountSection(()=>setDetail('billing')):accountSection):null}
        {detail==='topics'?<View style={styles.card}>
          <TouchableOpacity
            style={[styles.allOption, preferences.mode === 'ALL_TOPICS' && styles.selectedOption]}
            onPress={() => void apply({ mode: 'ALL_TOPICS', selectedTopicIds: [] })}
            disabled={saving || preferences.mode === 'ALL_TOPICS'}
            accessibilityRole="radio"
            accessibilityState={{ checked: preferences.mode === 'ALL_TOPICS', disabled: saving || preferences.mode === 'ALL_TOPICS' }}
            accessibilityLabel="전체 주제 선택"
            testID="settings-all-topics"
          >
            <Text style={styles.optionText}>전체 주제</Text>
            <Icon name={preferences.mode === 'ALL_TOPICS' ? 'check-circle' : 'circle'} color={colors.primary} size={20} />
          </TouchableOpacity>
          <View style={styles.topicGrid}>
            {topics.map(topic => {
              const checked = preferences.mode === 'CUSTOM' && preferences.selectedTopicIds.includes(topic.id);
              return (
                <TouchableOpacity
                  key={topic.id}
                  style={[styles.topicOption, stack && { width: '100%' }, checked && styles.selectedOption]}
                  onPress={() => toggle(topic.id)}
                  disabled={saving}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: saving }}
                  accessibilityLabel={`주제 선택: ${topic.labelKo}`}
                  testID={`settings-topic-${topic.id}`}
                >
                  <Text style={styles.topicText}>{topic.labelKo}</Text>
                  <Icon name={checked ? 'check-square' : 'square'} color={checked ? colors.primary : colors.muted} size={20} />
                </TouchableOpacity>
              );
            })}
          </View>
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>:null}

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
        {detail==='billing'?<View style={styles.card}><SubscriptionSupport/></View>:null}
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
        {detail==='about'&&updates&&onUpdate?<AppUpdateSection updates={updates} onUpdate={onUpdate}/>:null}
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
