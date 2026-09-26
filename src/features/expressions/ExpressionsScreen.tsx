import React from 'react';
import { Icon, Screen } from '../../ui/primitives';
import { StyleSheet, Text, View } from 'react-native';

export const ExpressionsScreen: React.FC = () => {
  return (
    <Screen style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>표현장</Text>
        <Text style={styles.subtitle}>나만의 핵심 표현과 복습 카드</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.card}>
          <Icon name="bookmark" size={40} />
          <Text style={styles.cardTitle}>아직 저장한 표현이 없어요</Text>
          <Text style={styles.cardDesc}>
            답변노트의 추천 답변과 유용한 표현을 확인해 주세요.
          </Text>
        </View>
      </View>
    </Screen>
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
});
