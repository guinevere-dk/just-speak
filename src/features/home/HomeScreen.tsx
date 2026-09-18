import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { SEED_FAMILIES, SEED_VARIANTS } from '../../data/seedData';

interface HomeScreenProps {
  onStartSpeaking: (family: QuestionFamily, variant: QuestionVariant) => void;
  onStartWriting: (family: QuestionFamily, variant: QuestionVariant) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onStartSpeaking,
  onStartWriting,
}) => {
  const [familyIndex, setFamilyIndex] = useState(0);
  const [variantIndex, setVariantIndex] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);

  const currentFamily = SEED_FAMILIES[familyIndex] || SEED_FAMILIES[0];
  const familyVariants = SEED_VARIANTS.filter((v) => v.family_id === currentFamily.id);
  const currentVariant = familyVariants[variantIndex % familyVariants.length] || familyVariants[0];

  const handleNextQuestion = () => {
    setShowTranslation(false);
    if (variantIndex + 1 < familyVariants.length) {
      setVariantIndex(variantIndex + 1);
    } else {
      setVariantIndex(0);
      setFamilyIndex((familyIndex + 1) % SEED_FAMILIES.length);
    }
  };

  const getTaskLabel = (taskType: string) => {
    switch (taskType) {
      case 'description':
        return '묘사하기';
      case 'routine':
        return '루틴/습관';
      case 'experience':
        return '경험/문제해결';
      case 'comparison':
        return '비교/변화';
      default:
        return '답변 과제';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.appTitle}>그냥 말해</Text>
          <Text style={styles.appSubtitle}>오픽 연습 · 로컬 학습 기반 P0</Text>
        </View>

        {/* Question Card */}
        <View style={styles.card}>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{currentFamily.topic.toUpperCase()}</Text>
            </View>
            <View style={[styles.badge, styles.badgeSecondary]}>
              <Text style={styles.badgeTextSecondary}>{getTaskLabel(currentFamily.task_type)}</Text>
            </View>
          </View>

          <Text style={styles.familyTitle}>{currentFamily.title_ko}</Text>

          <View style={styles.promptBox}>
            <Text style={styles.promptEn}>{currentVariant.prompt_en}</Text>
          </View>

          {showTranslation ? (
            <View style={styles.meaningBox}>
              <Text style={styles.meaningKo}>{currentVariant.meaning_ko}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.translateToggle}
            onPress={() => setShowTranslation(!showTranslation)}
            accessibilityRole="button"
            accessibilityLabel="한국어 뜻 보기 전환"
          >
            <Text style={styles.translateToggleText}>
              {showTranslation ? '한국어 뜻 숨기기 ▲' : '한국어 뜻 보기 ▼'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Cycle Question Button */}
        <TouchableOpacity
          style={styles.cycleButton}
          onPress={handleNextQuestion}
          accessibilityRole="button"
          accessibilityLabel="다른 질문 보기"
        >
          <Text style={styles.cycleButtonText}>질문 바꾸기 ↻</Text>
        </TouchableOpacity>

        {/* Actions */}
        <View style={styles.actionSection}>
          <TouchableOpacity
            style={styles.primaryActionButton}
            onPress={() => onStartSpeaking(currentFamily, currentVariant)}
            accessibilityRole="button"
            accessibilityLabel="말하기로 시작하기"
          >
            <Text style={styles.primaryActionIcon}>🎙️</Text>
            <View style={styles.actionTextContainer}>
              <Text style={styles.primaryActionTitle}>말하기 시작</Text>
              <Text style={styles.primaryActionDesc}>처음 떠오르는 이야기를 음성으로 녹음합니다</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryActionButton}
            onPress={() => onStartWriting(currentFamily, currentVariant)}
            accessibilityRole="button"
            accessibilityLabel="글로 입력하여 시작하기"
          >
            <Text style={styles.secondaryActionIcon}>✍️</Text>
            <View style={styles.actionTextContainer}>
              <Text style={styles.secondaryActionTitle}>글로 답하기</Text>
              <Text style={styles.secondaryActionDesc}>한국어, 영어 또는 섞어서 텍스트로 적습니다</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Local Verification Notice */}
        <View style={styles.footerNotice}>
          <Text style={styles.footerNoticeText}>
            🔒 P0 로컬 검증판: 음성과 데이터는 기기 내부 SQLite에만 저장되며 외부 서버로 전송되지 않습니다.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
    marginTop: 10,
  },
  appTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1A1A1A',
    letterSpacing: -0.5,
  },
  appSubtitle: {
    fontSize: 14,
    color: '#666666',
    marginTop: 4,
    fontWeight: '500',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  badge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeSecondary: {
    backgroundColor: '#F3F4F6',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  badgeTextSecondary: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  familyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 14,
  },
  promptBox: {
    backgroundColor: '#FAFAFA',
    padding: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#4F46E5',
  },
  promptEn: {
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '600',
    color: '#111827',
  },
  meaningBox: {
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 8,
    marginTop: 12,
  },
  meaningKo: {
    fontSize: 14,
    lineHeight: 21,
    color: '#4B5563',
  },
  translateToggle: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  translateToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4F46E5',
  },
  cycleButton: {
    alignSelf: 'center',
    marginTop: 14,
    marginBottom: 24,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  cycleButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  actionSection: {
    gap: 14,
  },
  primaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4F46E5',
    padding: 18,
    borderRadius: 14,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryActionIcon: {
    fontSize: 26,
    marginRight: 14,
  },
  secondaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  secondaryActionIcon: {
    fontSize: 26,
    marginRight: 14,
  },
  actionTextContainer: {
    flex: 1,
  },
  primaryActionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  primaryActionDesc: {
    fontSize: 13,
    color: '#E0E7FF',
    marginTop: 2,
  },
  secondaryActionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
  },
  secondaryActionDesc: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  footerNotice: {
    marginTop: 30,
    padding: 12,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
  },
  footerNoticeText: {
    fontSize: 11,
    color: '#6B7280',
    lineHeight: 16,
    textAlign: 'center',
  },
});