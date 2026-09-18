import React from 'react';
import { StyleSheet, Text, View, SafeAreaView } from 'react-native';

export const ExpressionsScreen: React.FC = () => {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>표현장</Text>
        <Text style={styles.subtitle}>나만의 핵심 표현과 복습 카드</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.card}>
          <Text style={styles.icon}>💡</Text>
          <Text style={styles.cardTitle}>표현장 (V1 후속 마일스톤)</Text>
          <Text style={styles.cardDesc}>
            대본과 답변에서 추출된 유용한 영어 표현을 모아두고 복습하는 공간입니다.
          </Text>

          <View style={styles.noticeBox}>
            <Text style={styles.noticeTitle}>📌 P0 로컬 검증판 안내</Text>
            <Text style={styles.noticeText}>
              P0에서는 질문 선택, 처음 이야기 저장, 10회 읽기, 대본 숨기고 다시 말하기, 질문노트 누적 기록 및 기기 내부 영속성 검증에 집중하고 있습니다.
              표현장 스케줄러와 표현 추출은 V1 단계에서 제공됩니다.
            </Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  icon: {
    fontSize: 48,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 8,
  },
  cardDesc: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 20,
  },
  noticeBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    padding: 14,
    width: '100%',
  },
  noticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4338CA',
    marginBottom: 4,
  },
  noticeText: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 18,
  },
});