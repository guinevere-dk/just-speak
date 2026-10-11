import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { CatalogFamily } from '../../domain/questionCatalog';
import { TopicPreferences, toggleTopicPreference } from '../../domain/topicPreferences';
import { getActiveTopicOptions } from '../../data/topics';
import { BetaParticipationSection } from './BetaParticipationSection';
import { BetaAccessSection } from './BetaAccessSection';
import { useAiDisclosure } from './AiDataDisclosure';
import { aiDataDisclosure } from '../../services/aiDataDisclosure';
import { AI_DATA_DISCLOSURE_VERSION } from '../../config/aiDataDisclosure';
import { BRAND_NAME } from '../../config/brand';
import { getAppBuildInfo } from '../../config/appVersion';
import { IDatabase } from '../../data/databaseInterface';
import { QualityImprovementSection } from './QualityImprovementSection';
import { SubscriptionSection } from '../billing/SubscriptionSection';

interface SettingsScreenProps {
  accountSection?:React.ReactNode;
  active?: boolean;
  db: IDatabase;
  userId: string;
  onBack: () => void;
  preferences: TopicPreferences;
  activeFamilies: readonly CatalogFamily[];
  onPreferenceChange: (next: TopicPreferences) => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ accountSection, active, db, userId, onBack, preferences, activeFamilies, onPreferenceChange }) => {
  const [saving, setSaving] = useState(false);
  const [developerTools, setDeveloperTools] = useState(false);
  const versionTaps = useRef({ count: 0, time: 0 });
  const { width, fontScale } = useWindowDimensions();
  const { stack } = layoutForWindow(width, fontScale);
  const disclosure = useAiDisclosure(true);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    let mounted = true;
    void aiDataDisclosure.readVersion().then(version => { if (mounted) setAcknowledged(version === AI_DATA_DISCLOSURE_VERSION); }).catch(() => {});
    return () => { mounted = false; };
  }, []);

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
      <ScreenHeader title="설정" onBack={onBack} disabled={saving} backLabel="말하기 화면으로 돌아가기" testID="settings-back-home" />
      <PageScroll>
        {accountSection??<View style={styles.card} testID="account-not-ready"><Text style={styles.sectionTitle}>계정</Text><Text style={styles.description}>로그인을 준비 중이에요. 기존 질문노트와 녹음은 이 기기에 보관돼요.</Text><SubscriptionSection client={null} accountSessionKey={null}/></View>}
        <Text style={styles.groupTitle}>학습</Text>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>연습 주제</Text>
          <Text style={styles.description}>연습할 주제를 고르세요. 질문노트와 이전 기록은 그대로 볼 수 있어요.</Text>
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
          <Text style={styles.hint}>
            {preferences.mode === 'ALL_TOPICS'
              ? '주제를 누르면 직접 선택으로 바뀝니다.'
              : `선택한 주제 ${preferences.selectedTopicIds.length}개`}
          </Text>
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
        </View>

        <Text style={styles.groupTitle}>개인정보·데이터</Text>
        <BetaParticipationSection active={active} />
        <QualityImprovementSection db={db} userId={userId} active={active} />
        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          testID="settings-ai-data-disclosure"
          accessibilityLabel="AI 데이터 처리 안내 열기"
          onPress={() => void disclosure.run(async () => { setAcknowledged(true); })}
        >
          <View style={styles.row}>
            <Text style={styles.rowTitle}>AI 데이터 처리 안내</Text>
            <Icon name="chevron-right" size={20} color={colors.muted} />
          </View>
          <Text style={styles.description}>
            {acknowledged ? '확인 완료 · 전송 정보와 보관 방식 다시 보기' : '전송하는 정보와 보관 방식 확인하기'}
          </Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>학습 데이터</Text>
          <Text style={styles.description}>질문노트와 녹음은 이 기기에 저장됩니다.</Text>
        </View>

        <Text style={styles.groupTitle}>앱 정보</Text>
        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          accessibilityLabel="앱 버전"
          testID="app-version"
          onPress={() => {
            const now = Date.now();
            versionTaps.current = { count: now - versionTaps.current.time > 4000 ? 1 : versionTaps.current.count + 1, time: now };
            if (versionTaps.current.count >= 7) { setDeveloperTools(value => !value); versionTaps.current.count = 0; }
          }}
        >
          <Text style={styles.sectionTitle}>{BRAND_NAME}</Text>
          <Text style={styles.description}>{getAppBuildInfo().version} · 빌드 {getAppBuildInfo().buildNumber} · 비공개 베타</Text>
        </TouchableOpacity>

        {developerTools ? (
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
