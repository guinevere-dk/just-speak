import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerVersion } from '../../domain/types';
import { saveAnswerPractice } from '../../data/answerLearning';
import { RegisterLeaveGuard } from '../../services/recordingDraft';
import { useRecordingDraft } from '../../ui/useRecordingDraft';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { ActionButton, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

export function AnswerPractice({ db, recordId, script, active, registerLeaveGuard, onSaved }: {
  db: IDatabase; recordId: string; script: AnswerVersion; active: boolean; registerLeaveGuard: RegisterLeaveGuard; onSaved: () => Promise<void>;
}) {
  const [visible, setVisible] = useState(true), [message, setMessage] = useState(''), [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const { draft, state } = useRecordingDraft('practice_speaking', active, registerLeaveGuard, () => savingRef.current, visible);

  const save = async () => {
    const completed = draft.snapshot();
    if (!completed.asset || completed.phase !== 'recorded' || completed.committed || savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try {
      await saveAnswerPractice(db, recordId, script.id, completed.asset, completed.scriptWasVisibleDuringRecording);
      draft.markCommitted();
      setMessage(completed.scriptWasVisibleDuringRecording ? '읽기 1회를 기록했어요.' : '말하기 1회를 기록했어요.');
      await onSaved();
    } catch {
      Alert.alert('연습을 저장하지 못했어요', '녹음은 남아 있어요. 저장을 다시 눌러 주세요.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const toggleScript = () => {
    const next = !visible;
    if (next && state.phase === 'recording' && !state.scriptWasVisibleDuringRecording) {
      setMessage('이번 연습은 읽기로 기록돼요.');
    }
    draft.showScript(next);
    setVisible(next);
  };

  return (
    <View style={styles.container}>
      <View style={styles.scriptHeader}>
        <Text style={styles.sectionTitle}>연습 대본</Text>
        <ActionButton
          label={visible ? '대본 숨기기' : '대본 보기'}
          variant="secondary"
          icon={visible ? 'eye-off' : 'eye'}
          onPress={toggleScript}
          testID="practice-toggle-script"
          disabled={saving || state.phase === 'starting' || state.phase === 'stopping'}
        />
      </View>

      <View style={[styles.scriptCard, !visible && styles.scriptCardHidden]}>
        {visible ? (
          <Text style={styles.scriptText}>{script.content}</Text>
        ) : (
          <Text style={styles.placeholderText}>대본 없이 편하게 말해 보세요.</Text>
        )}
      </View>

      {message ? (
        <View style={styles.messageBanner}>
          <Text style={styles.messageText} accessibilityLiveRegion="polite">{message}</Text>
        </View>
      ) : null}

      <RecorderPanel
        draft={draft}
        state={state}
        active={active}
        disabled={saving}
        scriptVisible={visible}
        onCompleted={save}
      />

      {state.phase === 'recorded' && !state.committed ? (
        <ActionButton
          label="연습 저장"
          icon="check"
          onPress={() => void save()}
          busy={saving}
          testID="practice-save"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  scriptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...type.heading,
    fontSize: 17,
    color: colors.ink,
  },
  scriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    minHeight: 100,
    justifyContent: 'center',
  },
  scriptCardHidden: {
    backgroundColor: colors.surfaceSubtle,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  scriptText: {
    fontSize: 18,
    lineHeight: 30,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  placeholderText: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
  messageBanner: {
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    padding: space.md,
    alignItems: 'center',
  },
  messageText: {
    ...type.small,
    color: colors.primary,
    fontWeight: '700',
  },
});
