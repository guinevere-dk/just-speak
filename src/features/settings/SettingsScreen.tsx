import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CatalogFamily } from '../../domain/questionCatalog';
import { TopicPreferences, toggleTopicPreference } from '../../domain/topicPreferences';
import { getActiveTopicOptions } from '../../data/topics';
import { BetaAccessSection } from './BetaAccessSection';
import { useAiDisclosure } from './AiDataDisclosure';
import { aiDataDisclosure } from '../../services/aiDataDisclosure';
import { AI_DATA_DISCLOSURE_VERSION } from '../../config/aiDataDisclosure';

interface SettingsScreenProps {
  onBack: () => void;
  preferences: TopicPreferences;
  activeFamilies: readonly CatalogFamily[];
  onPreferenceChange: (next: TopicPreferences) => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBack, preferences, activeFamilies, onPreferenceChange }) => {
  const [saving, setSaving] = useState(false);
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
      setMessage('주제 선택을 저장하지 못했어요. 다시 시도해 주세요.');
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
    <SafeAreaView style={styles.container}>
      {disclosure.notice}
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.back} onPress={onBack} disabled={saving} accessibilityRole="button" accessibilityLabel="말하기 화면으로 돌아가기"
          accessibilityState={{ disabled: saving }} testID="settings-back-home">
          <Text style={styles.backText}>← 돌아가기</Text>
        </TouchableOpacity>
        <Text style={styles.title}>설정</Text>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>연습 주제</Text>
          <Text style={styles.description}>연습할 주제를 고르세요. 질문노트와 이전 기록은 그대로 볼 수 있어요.</Text>
          <TouchableOpacity style={[styles.allOption, preferences.mode === 'ALL_TOPICS' && styles.selectedOption]}
            onPress={() => void apply({ mode: 'ALL_TOPICS', selectedTopicIds: [] })}
            disabled={saving || preferences.mode === 'ALL_TOPICS'} accessibilityRole="radio"
            accessibilityState={{ checked: preferences.mode === 'ALL_TOPICS', disabled: saving || preferences.mode === 'ALL_TOPICS' }}
            accessibilityLabel="전체 주제 선택" testID="settings-all-topics">
            <Text style={styles.optionText}>전체 주제</Text>
            <Text style={styles.check}>{preferences.mode === 'ALL_TOPICS' ? '✓' : ''}</Text>
          </TouchableOpacity>
          <Text style={styles.hint}>{preferences.mode === 'ALL_TOPICS'
            ? '주제를 누르면 직접 선택으로 바뀝니다.'
            : `선택한 주제 ${preferences.selectedTopicIds.length}개`}</Text>
          <View style={styles.topicGrid}>
            {topics.map(topic => {
              const checked = preferences.mode === 'CUSTOM' && preferences.selectedTopicIds.includes(topic.id);
              return (
                <TouchableOpacity key={topic.id} style={[styles.topicOption, checked && styles.selectedOption]}
                  onPress={() => toggle(topic.id)} disabled={saving} accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: saving }} accessibilityLabel={`주제 선택: ${topic.labelKo}`}
                  testID={`settings-topic-${topic.id}`}>
                  <Text style={styles.topicText}>{topic.labelKo}</Text>
                  <Text style={styles.check}>{checked ? '✓' : ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>
        <BetaAccessSection />
        <TouchableOpacity style={styles.section} accessibilityRole="button" testID="settings-ai-data-disclosure"
          onPress={() => void disclosure.run(async () => { setAcknowledged(true); })}>
          <Text style={styles.sectionTitle}>AI 데이터 처리 안내</Text>
          <Text style={styles.description}>전송하는 정보와 보관 방식을 다시 확인할 수 있어요.</Text>
          {acknowledged && <Text style={styles.description}>확인 완료</Text>}
        </TouchableOpacity>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>학습 데이터</Text>
          <Text style={styles.description}>질문노트와 녹음은 이 기기에 저장됩니다.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  content: { padding: 24, paddingBottom: 48 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: '#4F46E5', fontSize: 15, fontWeight: '600' },
  title: { color: '#111827', fontSize: 26, fontWeight: '800', marginTop: 24, marginBottom: 32 },
  section: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 18, marginBottom: 16 },
  sectionTitle: { color: '#111827', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  description: { color: '#4B5563', fontSize: 14, lineHeight: 22 },
  allOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 14, marginTop: 16 },
  selectedOption: { borderColor: '#4F46E5', backgroundColor: '#EEF2FF' },
  optionText: { color: '#111827', fontSize: 15, fontWeight: '600' },
  check: { color: '#4F46E5', fontSize: 18, fontWeight: '700' },
  hint: { color: '#6B7280', fontSize: 12, marginTop: 12, marginBottom: 10 },
  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  topicOption: { width: '48%', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, marginBottom: 10 },
  topicText: { color: '#111827', fontSize: 14 },
  message: { color: '#B45309', fontSize: 13, marginTop: 4 },
});
