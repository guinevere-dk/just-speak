import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  findNodeHandle,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { AppButton, NavTrigger } from '../../components/ui';
import { getAnswerFlowHint } from '../../data/answerFlowHints';
import type { QuestionFamily, QuestionVariant } from '../../domain/types';
import { colors, iconSpec, radius, shadows, spacing, typography } from '../../theme/tokens';

interface AnswerFlowHintProps {
  family: QuestionFamily;
  variant: QuestionVariant;
  available: boolean;
}

/** Read-only preparation help. This component never controls audio or learning records. */
export function AnswerFlowHint({ family, variant, available }: AnswerFlowHintProps) {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const trigger = useRef<React.ComponentRef<typeof TouchableOpacity>>(null);
  const title = useRef<Text>(null);
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const questionKey = `${variant.id}:${variant.variant_version}`;
  const hint = getAnswerFlowHint(family.id, variant);
  const visible = available && openFor === questionKey;

  useEffect(() => {
    setOpenFor(null);
  }, [available, questionKey]);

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
  const availableHeight = Math.max(0, height - insets.top - insets.bottom - spacing.lg);

  return (
    <>
      <NavTrigger
        ref={trigger}
        kind="sheet"
        label="힌트"
        testID="answer-flow-hint-open"
        accessibilityLabel="답변 흐름 힌트 열기"
        disabled={!available}
        active={visible}
        expanded={visible}
        onPress={() => {
          if (available) setOpenFor(questionKey);
        }}
        style={styles.trigger}
      />
      <Modal
        testID="answer-flow-hint-modal"
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={close}
        onShow={() => focus(title.current)}
        onDismiss={() => {
          if (available) focus(trigger.current);
        }}
      >
        <View
          style={[
            styles.scrim,
            {
              paddingTop: insets.top + spacing.lg,
              paddingLeft: insets.left,
              paddingRight: insets.right,
              paddingBottom: insets.bottom,
            },
          ]}
        >
          <View
            style={[styles.sheet, { maxHeight: availableHeight * (fontScale >= 1.3 ? 1 : 0.75) }]}
            accessibilityViewIsModal
          >
            <View style={styles.sheetHeader}>
              <Text ref={title} accessibilityRole="header" style={styles.title}>
                답변 흐름 힌트
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="닫기"
                onPress={close}
                style={styles.closeIconBtn}
              >
                <X
                  size={20}
                  strokeWidth={iconSpec.strokeWidth}
                  color={colors.textMuted}
                  accessible={false}
                />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              <Text style={styles.questionTitle}>{family.title_ko}</Text>
              <Text testID="answer-flow-hint-focus" style={styles.focus}>
                {hint.focus}
              </Text>
              {hint.steps.map(([heading, prompt], index) => (
                <View key={heading} style={styles.step}>
                  <Text style={styles.stepTitle}>
                    {index + 1}. {heading}
                  </Text>
                  <Text style={styles.stepPrompt}>{prompt}</Text>
                </View>
              ))}
              {hint.reassurance ? <Text style={styles.reassurance}>{hint.reassurance}</Text> : null}
              <Text style={styles.reassurance}>떠오르는 내용부터, 편한 순서로 이야기해 보세요.</Text>
            </ScrollView>
            <View style={styles.footer}>
              <AppButton
                testID="answer-flow-hint-close"
                label="닫기"
                variant="secondary"
                fullWidth
                onPress={close}
              />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 38,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: colors.scrim,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
    flexShrink: 1,
    ...shadows.sheet,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  closeIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexShrink: 1,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    flex: 1,
  },
  questionTitle: {
    ...typography.caption,
    color: colors.textMuted,
  },
  focus: {
    ...typography.body,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  step: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  stepTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  stepPrompt: {
    ...typography.body,
    color: colors.textSecondary,
  },
  reassurance: {
    ...typography.caption,
    color: colors.textMuted,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
