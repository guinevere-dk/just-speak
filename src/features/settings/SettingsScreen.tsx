import React from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export const SettingsScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <SafeAreaView style={styles.container}>
    <TouchableOpacity style={styles.back} onPress={onBack} accessibilityRole="button" accessibilityLabel="말하기 화면으로 돌아가기">
      <Text style={styles.backText}>← 돌아가기</Text>
    </TouchableOpacity>
    <Text style={styles.title}>설정</Text>
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>학습 데이터</Text>
      <Text style={styles.description}>질문노트와 녹음은 이 기기에 저장됩니다.</Text>
    </View>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA', padding: 24 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: '#4F46E5', fontSize: 15, fontWeight: '600' },
  title: { color: '#111827', fontSize: 26, fontWeight: '800', marginTop: 24, marginBottom: 32 },
  section: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 18 },
  sectionTitle: { color: '#111827', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  description: { color: '#4B5563', fontSize: 14, lineHeight: 22 },
});
