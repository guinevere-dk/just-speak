import { colors } from '../../ui/theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DocumentHeader } from '../../components/ui';
import { ActionButton, PageScroll, SafeWindow, Screen } from '../../ui/primitives';
import { AI_DISCLOSURE_COPY as copy, disclosureSections } from '../../config/aiDataDisclosure';
import { aiDataDisclosure, DisclosureActionGate, DisclosureState } from '../../services/aiDataDisclosure';

export function AiDataDisclosureNotice({ visible, reviewOnly = false, saving = false, error, onCancel, onConfirm }: {
  visible: boolean; reviewOnly?: boolean; saving?: boolean; error?: string;
  onCancel: () => void; onConfirm?: () => void;
}) {
  const [details, setDetails] = useState(reviewOnly);
  useEffect(() => { if (visible) setDetails(reviewOnly); }, [visible, reviewOnly]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider><SafeWindow><Screen>
      <DocumentHeader safeAreaTop={false} title={details ? 'AI 데이터 처리 안내' : copy.title} onBack={onCancel} testID="ai-disclosure-close" />
      <PageScroll>
        {details ? disclosureSections().map(section => <View key={section.title} style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
          <Text style={styles.body}>{section.body}</Text>
        </View>) : <>
          <Text style={styles.body}>{copy.body}</Text><Text style={styles.body}>{copy.route}</Text>
          <Text style={styles.body}>{copy.choice}</Text>
        </>}
        <View style={{gap:12}}>
        {!reviewOnly && <ActionButton label={details ? '간단히 보기' : copy.details} variant="secondary" onPress={() => setDetails(!details)}/>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {onConfirm && <ActionButton testID="ai-disclosure-confirm" label={saving ? '확인 내용 저장 중' : copy.confirm} busy={saving} onPress={onConfirm}/>}
        {!reviewOnly && <ActionButton testID="ai-disclosure-cancel" label={copy.cancel} variant="secondary" onPress={onCancel}/>}
        </View>

      </PageScroll>
    </Screen></SafeWindow></SafeAreaProvider>
  </Modal>;
}

/** Scope to the initiating screen: unmount/background cancels an unconfirmed continuation. */
export function useAiDisclosure(reviewOnly = false, inlineAction = false) {
  const [state, setState] = useState<DisclosureState>({ phase: 'idle' });
  const [detailsOpen,setDetailsOpen]=useState(false);
  const mounted = useRef(true);
  const gate = useMemo(() => new DisclosureActionGate(aiDataDisclosure, next => { if (mounted.current) setState(next); }), []);
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', next => { if (next !== 'active') gate.cancel(); });
    return () => { mounted.current = false; subscription.remove(); gate.cancel(); };
  }, [gate]);
  return {
    run: (action: () => Promise<void>) => gate.run(action, reviewOnly, inlineAction&&!reviewOnly),
    notice: inlineAction&&!reviewOnly?<View testID="ai-processing-footer" style={styles.footer}>
      {state.error?<Text accessibilityRole="alert" style={styles.error}>{state.error}</Text>:null}
      <TouchableOpacity testID="ai-processing-details" hitSlop={{top:6,bottom:6,left:12,right:12}} accessibilityRole="link" accessibilityLabel="AI 처리 안내: 코칭용 녹음과 질문을 매일 오픽 서버를 거쳐 OpenAI로 전송합니다. 자세히 보기" style={styles.footerLink} onPress={()=>setDetailsOpen(true)}><Text style={styles.footerLinkText}>AI 처리 안내 · 녹음·질문 → OpenAI</Text></TouchableOpacity>
      <AiDataDisclosureNotice visible={detailsOpen} reviewOnly onCancel={()=>setDetailsOpen(false)}/>
    </View>:<AiDataDisclosureNotice reviewOnly={reviewOnly} visible={state.phase === 'prompt' || state.phase === 'saving'}
      saving={state.phase === 'saving'} error={state.error} onCancel={() => gate.cancel()} onConfirm={reviewOnly?undefined:() => { void gate.confirm(); }} />,
  };
}
const styles = StyleSheet.create({
  error:{color:colors.danger,fontSize:14,lineHeight:22},
  footer:{paddingHorizontal:16,paddingVertical:0,alignItems:'center'},
  footerLink:{minHeight:36,justifyContent:'center',alignItems:'center'},
  footerLinkText:{fontSize:13,lineHeight:20,color:colors.muted,textDecorationLine:'underline',textAlign:'center'},
  title: { fontSize: 24, fontWeight: '800', color: colors.ink, marginBottom: 22 },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink, marginBottom: 18 },
  section: { marginBottom: 12 }, heading: { fontSize: 18, fontWeight: '700', color: colors.ink, marginBottom: 10 },
});
