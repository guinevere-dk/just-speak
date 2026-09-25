import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AI_DISCLOSURE_COPY as copy, disclosureSections } from '../../config/aiDataDisclosure';
import { aiDataDisclosure, DisclosureActionGate, DisclosureState } from '../../services/aiDataDisclosure';

export function AiDataDisclosureNotice({ visible, reviewOnly = false, saving = false, error, onCancel, onConfirm }: {
  visible: boolean; reviewOnly?: boolean; saving?: boolean; error?: string;
  onCancel: () => void; onConfirm?: () => void;
}) {
  const [details, setDetails] = useState(reviewOnly);
  useEffect(() => { if (visible) setDetails(reviewOnly); }, [visible, reviewOnly]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>{details ? 'AI 데이터 처리 안내' : copy.title}</Text>
        {details ? disclosureSections().map(section => <View key={section.title} style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
          <Text style={styles.body}>{section.body}</Text>
        </View>) : <>
          <Text style={styles.body}>{copy.body}</Text><Text style={styles.body}>{copy.route}</Text>
          <Text style={styles.body}>{copy.choice}</Text>
        </>}
        {!reviewOnly && <TouchableOpacity accessibilityRole="button" style={styles.button}
          onPress={() => setDetails(!details)}><Text style={styles.link}>{details ? '간단히 보기' : copy.details}</Text></TouchableOpacity>}
        {reviewOnly && <Text style={styles.body}>이 화면에서는 확인 기록만 저장하며 AI 요청은 보내지 않습니다.</Text>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {onConfirm && <TouchableOpacity accessibilityRole="button" testID="ai-disclosure-confirm"
          accessibilityState={{ disabled: saving, busy: saving }} disabled={saving} style={[styles.button, styles.primary]}
          onPress={onConfirm}><Text style={styles.primaryText}>{saving ? '확인 내용을 저장 중이에요...' : copy.confirm}</Text></TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" testID="ai-disclosure-cancel" style={styles.button} onPress={onCancel}>
          <Text style={styles.link}>{reviewOnly ? '닫기' : copy.cancel}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

/** Scope to the initiating screen: unmount/background cancels an unconfirmed continuation. */
export function useAiDisclosure(reviewOnly = false) {
  const [state, setState] = useState<DisclosureState>({ phase: 'idle' });
  const mounted = useRef(true);
  const gate = useMemo(() => new DisclosureActionGate(aiDataDisclosure, next => { if (mounted.current) setState(next); }), []);
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', next => { if (next !== 'active') gate.cancel(); });
    return () => { mounted.current = false; subscription.remove(); gate.cancel(); };
  }, [gate]);
  return {
    run: (action: () => Promise<void>) => gate.run(action, reviewOnly),
    notice: <AiDataDisclosureNotice reviewOnly={reviewOnly} visible={state.phase === 'prompt' || state.phase === 'saving'}
      saving={state.phase === 'saving'} error={state.error} onCancel={() => gate.cancel()} onConfirm={() => { void gate.confirm(); }} />,
  };
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0 },
  content: { padding: 24, paddingTop: 40, paddingBottom: 60 },
  title: { fontSize: 24, fontWeight: '800', color: '#111827', marginBottom: 22 },
  body: { fontSize: 16, lineHeight: 26, color: '#374151', marginBottom: 18 },
  section: { marginBottom: 12 }, heading: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 10 },
  button: { minHeight: 52, padding: 14, justifyContent: 'center', alignItems: 'center', marginTop: 10, borderRadius: 12 },
  primary: { backgroundColor: '#4F46E5' }, primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  link: { color: '#4F46E5', fontSize: 16, fontWeight: '600' }, error: { color: '#B45309', fontSize: 15, lineHeight: 24 },
});
