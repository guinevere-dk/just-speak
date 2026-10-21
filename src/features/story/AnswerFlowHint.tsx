import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, AppState, findNodeHandle, Modal, ScrollView, StyleSheet,
  Text, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAnswerFlowHint } from '../../data/answerFlowHints';
import type { QuestionFamily, QuestionVariant } from '../../domain/types';
import { ActionButton, Icon, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

interface AnswerFlowHintProps {
  family: QuestionFamily;
  variant: QuestionVariant;
  available: boolean;
}

/** Read-only preparation help. This component never controls audio or learning records. */
export function AnswerFlowHint({ family, variant, available }: AnswerFlowHintProps) {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const trigger = useRef<React.ElementRef<typeof TouchableOpacity>>(null);
  const title = useRef<Text>(null);
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const questionKey = `${variant.id}:${variant.variant_version}`;
  const hint = getAnswerFlowHint(family.id, variant);
  const visible = available && openFor === questionKey;

  useEffect(() => { setOpenFor(null); }, [available, questionKey]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => {
      if (value !== 'active') setOpenFor(null);
    });
    return () => subscription.remove();
  }, []);

  if (!hint) return null;
  const close = () => setOpenFor(null);
  const focus = (target: Parameters<typeof findNodeHandle>[0]) => {
    const node = target && findNodeHandle(target);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  };
  const availableHeight = Math.max(0, height - insets.top - insets.bottom - space.lg);

  return <>
      <TouchableOpacity ref={trigger} testID="answer-flow-hint-open" accessibilityRole="button"
        accessibilityLabel="답변 흐름 힌트 열기" accessibilityState={{ disabled: !available, expanded: visible }}
        disabled={!available} style={[ui.action, ui.quiet, styles.trigger]}
        onPress={() => { if (available) setOpenFor(questionKey); }}>
        <Icon name="help-circle" size={18} color={colors.muted} />
        <Text style={styles.triggerLabel}>힌트</Text>
      </TouchableOpacity>
    <Modal testID="answer-flow-hint-modal" visible={visible} transparent animationType="none"
      onRequestClose={close} onShow={() => focus(title.current)}
      onDismiss={() => { if (available) focus(trigger.current); }}>
      <View style={[styles.scrim, { paddingTop: insets.top + space.lg,
        paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
        <View style={[styles.sheet, { maxHeight: availableHeight * (fontScale >= 1.3 ? 1 : 0.75) }]}
          accessibilityViewIsModal>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Text ref={title} accessibilityRole="header" style={styles.title}>답변 흐름 힌트</Text>
            <Text style={styles.questionTitle}>{family.title_ko}</Text>
            <Text testID="answer-flow-hint-focus" style={styles.focus}>{hint.focus}</Text>
            {hint.steps.map(([heading, prompt], index) => <View key={heading} style={styles.step}>
              <Text style={styles.stepTitle}>{index + 1}. {heading}</Text>
              <Text style={styles.stepPrompt}>{prompt}</Text>
            </View>)}
            {hint.reassurance ? <Text style={styles.reassurance}>{hint.reassurance}</Text> : null}
            <Text style={styles.reassurance}>떠오르는 내용부터, 편한 순서로 이야기해 보세요.</Text>
          </ScrollView>
          <View style={styles.footer}>
            <ActionButton testID="answer-flow-hint-close" label="닫기" variant="secondary" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  trigger: { minHeight: 48, paddingHorizontal: space.sm, paddingVertical: space.sm },
  triggerLabel: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: colors.muted },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { width: '100%', maxWidth: 560, backgroundColor: colors.surface, borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl, overflow: 'hidden', flexShrink: 1 },
  scroll: { flexShrink: 1 },
  content: { padding: space.xl, gap: space.md },
  title: { ...type.title, color: colors.ink },
  questionTitle: { ...type.small, color: colors.muted },
  focus: { ...type.body, color: colors.ink, marginBottom: space.sm },
  step: { gap: space.xs, marginBottom: space.sm },
  stepTitle: { ...type.subheading, color: colors.ink },
  stepPrompt: { ...type.body, color: colors.inkSubtle },
  reassurance: { ...type.small, color: colors.muted },
  footer: { padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
