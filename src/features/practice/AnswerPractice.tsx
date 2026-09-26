import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerVersion } from '../../domain/types';
import { saveAnswerPractice } from '../../data/answerLearning';
import { RegisterLeaveGuard } from '../../services/recordingDraft';
import { confirmRecordingLeave, useRecordingDraft } from '../../ui/useRecordingDraft';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { ActionButton, ui } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';

export function AnswerPractice({ db, recordId, script, active, registerLeaveGuard, onSaved, onExit }: {
  db: IDatabase; recordId: string; script: AnswerVersion; active: boolean; registerLeaveGuard: RegisterLeaveGuard;
  onSaved: () => Promise<void>; onExit?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const { draft, state } = useRecordingDraft('practice_speaking', active, registerLeaveGuard, () => savingRef.current, false);

  const isReading = state.scriptWasVisibleDuringRecording || visible;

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

  const exit = async () => {
    try { if (await draft.requestLeave(confirmRecordingLeave, visible)) onExit?.(); }
    catch { Alert.alert('연습을 닫지 못했어요', '녹음을 확인한 뒤 다시 시도해 주세요.'); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.scriptHeader}>
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>{state.phase === 'ready' ? (visible ? '읽기 준비' : '말하기 준비') : isReading ? '읽기 중' : '말하기 중'}</Text>
        </View>
        {onExit ? (
          <ActionButton
            label="연습 닫기"
            variant="quiet"
            icon="x"
            onPress={() => void exit()}
            disabled={saving}
          />
        ) : null}
      </View>

      <View style={styles.scriptCard}>
        <Text style={[styles.scriptText, !visible && styles.scriptBlurred]} aria-hidden={!visible}>
          {script.content}
        </Text>
        {!visible ? (
          <View style={styles.blurOverlay}>
            <Text style={styles.blurNotice}>대본 없이 편하게 말해 보세요</Text>
            <ActionButton
              label="대본 보기"
              variant="secondary"
              icon="eye"
              onPress={toggleScript}
              testID="practice-toggle-script"
              disabled={saving || state.phase === 'starting' || state.phase === 'stopping'}
            />
          </View>
        ) : (
          <View style={styles.scriptVisibleFooter}>
            <ActionButton
              label="대본 숨기기"
              variant="quiet"
              icon="eye-off"
              onPress={toggleScript}
              testID="practice-toggle-script"
              disabled={saving || state.phase === 'starting' || state.phase === 'stopping'}
            />
          </View>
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
        statusText={state.phase === 'ready' ? (visible ? '읽기 준비' : '말하기 준비') : isReading ? '읽기 중' : '말하기 중'}
        startLabel="녹음"
        showReadyMeter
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
  statusPill: {
    backgroundColor: colors.soft,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  statusPillText: {
    ...type.small,
    fontWeight: '700',
    color: colors.ink,
  },
  scriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    minHeight: 120,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  scriptBlurred: {
    opacity: 0.08,
  },
  blurOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.md,
  },
  blurNotice: {
    ...type.small,
    color: colors.muted,
    fontWeight: '500',
  },
  scriptVisibleFooter: {
    alignItems: 'flex-end',
    marginTop: space.xs,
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
