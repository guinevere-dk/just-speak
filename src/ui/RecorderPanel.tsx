import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Mic, Pause, RotateCcw, Square } from 'lucide-react-native';
import { AppButton, SurfaceCard } from '../components/ui';
import { RECORDING_AUTO_STOP_SECONDS } from '../config/recordingLimits';
import { AudioService } from '../services/audioService';
import { DraftState, RecordingDraft } from '../services/recordingDraft';
import { colors, iconSpec, layout, radius, spacing, typography } from '../theme/tokens';
import { AudioPlayback } from './AudioPlayback';
import { RecordingFeedbackBar } from './RecordingFeedbackBar';

export function RecorderPanel({
  draft,
  state,
  active,
  disabled = false,
  submitDisabled = false,
  scriptVisible = false,
  confirmStop = true,
  statusText,
  readyPrompt,
  goalSeconds,
  startLabel = '녹음 시작',
  submitLabel = 'AI 코칭',
  showReadyMeter = false,
  inline = false,
  compact = false,
  readyFooter,
  beforeStart,
  onRequestStart,
  onCompleted,
  onRepeatPractice,
  onSubmit,
}: {
  draft: RecordingDraft;
  state: DraftState;
  active: boolean;
  disabled?: boolean;
  submitDisabled?: boolean;
  scriptVisible?: boolean;
  confirmStop?: boolean;
  statusText?: string;
  readyPrompt?: string;
  goalSeconds?: number;
  startLabel?: string;
  submitLabel?: string;
  showReadyMeter?: boolean;
  inline?: boolean;
  compact?: boolean;
  readyFooter?: React.ReactNode;
  onRequestStart?: () => boolean | Promise<boolean>;
  beforeStart?: () => Promise<void>;
  onCompleted?: () => Promise<void>;
  onRepeatPractice?: () => Promise<void>;
  onSubmit?: () => Promise<void>;
}) {
  const [seconds, setSeconds] = useState(0);
  const [meter, setMeter] = useState<number | undefined>();
  const [preparing, setPreparing] = useState(false);
  const [stopConfirm, setStopConfirm] = useState(false);
  const stopDecision = React.useRef<((confirmed: boolean) => void) | null>(null);
  const scriptVisibleRef = React.useRef(scriptVisible);
  scriptVisibleRef.current = scriptVisible;
  const stopping = React.useRef(false);
  const starting = React.useRef(false);
  const autoStopping = React.useRef(false);
  const completedRef = React.useRef(onCompleted);
  completedRef.current = onCompleted;
  const startScope = React.useRef({ active, epoch: 0, mounted: true });
  if (startScope.current.active !== active) startScope.current.epoch++;
  startScope.current.active = active;
  useEffect(() => {
    startScope.current.mounted = true;
    return () => {
      startScope.current.mounted = false;
      startScope.current.epoch++;
    };
  }, []);
  const recording = state.phase === 'recording';
  const paused = state.phase === 'paused';
  const busy = disabled || preparing || state.phase === 'starting' || state.phase === 'stopping';

  useEffect(() => {
    if (!recording && !paused) {
      setMeter(undefined);
      return;
    }
    const poll = () => {
      const status = draft.recordingStatus() ?? AudioService.getRecordingState();
      setSeconds(status.durationMillis / 1000);
      setMeter(recording ? status.metering : undefined);
      if (status.durationMillis >= RECORDING_AUTO_STOP_SECONDS * 1000 && !autoStopping.current) {
        autoStopping.current = true;
        const completion = draft.autoStop(status.durationMillis);
        stopDecision.current?.(false);
        stopDecision.current = null;
        setStopConfirm(false);
        void completion
          .then(async completed => {
            if (completed) await completedRef.current?.();
          })
          .catch(() =>
            Alert.alert('녹음을 확인해 주세요', '녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.'),
          )
          .finally(() => {
            autoStopping.current = false;
          });
        return;
      }
      if (recording && (!status.isRecording || !status.canRecord || status.hasError)) {
        void draft.interrupt();
      }
    };
    poll();
    const timer = setInterval(poll, 120);
    return () => clearInterval(timer);
  }, [recording, paused, draft]);

  useEffect(() => {
    if (!recording && !paused) {
      stopDecision.current?.(false);
      stopDecision.current = null;
      setStopConfirm(false);
    }
  }, [recording, paused]);

  useEffect(
    () => () => {
      stopDecision.current?.(false);
      stopDecision.current = null;
    },
    [],
  );

  const act = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (e: any) {
      Alert.alert(
        '녹음을 확인해 주세요',
        e?.message === 'PERMISSION_DENIED'
          ? '설정에서 마이크 권한을 허용한 뒤 다시 시도해 주세요.'
          : '녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.',
      );
    }
  };

  const start = async () => {
    if (starting.current || busy || !active) return;
    const epoch = startScope.current.epoch;
    starting.current = true;
    setPreparing(true);
    try {
      if (onRequestStart && (await onRequestStart()) === false) return;
      if (!startScope.current.mounted || !startScope.current.active || startScope.current.epoch !== epoch) return;
      await draft.start(scriptVisible, beforeStart);
    } finally {
      starting.current = false;
      setPreparing(false);
    }
  };

  const handleRequestStop = async () => {
    if ((!recording && !paused) || stopping.current) return;
    stopping.current = true;
    try {
      const completed = confirmStop
        ? await draft.requestStop(
            () =>
              new Promise<boolean>(resolve => {
                stopDecision.current = resolve;
                setStopConfirm(true);
              }),
            () => scriptVisibleRef.current,
          )
        : (await draft.stop(), draft.snapshot().phase === 'recorded');
      if (completed && draft.snapshot().phase === 'recorded' && !draft.snapshot().committed) {
        await onCompleted?.();
      }
    } finally {
      stopping.current = false;
      setStopConfirm(false);
      stopDecision.current = null;
    }
  };

  const handleStopCancel = () => {
    stopDecision.current?.(false);
    stopDecision.current = null;
    setStopConfirm(false);
  };

  const handleStopFinalize = () => {
    stopDecision.current?.(true);
    stopDecision.current = null;
    setStopConfirm(false);
  };

  return (
    <View style={[styles.container, inline ? styles.inlineContainer : styles.stableZone]}>
      {stopConfirm ? (
        <SurfaceCard style={[styles.confirmBox, inline && styles.inlinePanel]} testID="stop-confirm-dialog" accessibilityRole="alert">
          <Text style={styles.confirmTitle}>녹음을 마치겠습니까?</Text>
          <Text style={styles.confirmSubtitle}>지금까지 녹음한 내용을 저장합니다.</Text>
          <View style={styles.confirmButtons}>
            <AppButton
              label="취소"
              variant="secondary"
              onPress={handleStopCancel}
              testID="stop-confirm-cancel"
              style={styles.confirmBtn}
            />
            <AppButton
              label="녹음 마치기"
              variant="primary"
              onPress={handleStopFinalize}
              testID="stop-confirm-finalize"
              style={styles.confirmBtn}
            />
          </View>
        </SurfaceCard>
      ) : recording || paused ? (
        <SurfaceCard compact={compact} padded={!inline} style={[styles.activePanel, inline && styles.inlinePanel]}>
          <RecordingFeedbackBar
            seconds={seconds}
            metering={meter}
            recording={recording}
            paused={paused}
            goalSeconds={goalSeconds}
            compact={compact}
            statusText={statusText}
            headerRight={
              !inline ? (
                <AppButton
                  label="이번 녹음 취소"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  testID="record-cancel"
                  onPress={() => void act(() => draft.cancelReplacement())}
                  style={styles.cancelBtn}
                  textStyle={styles.cancelBtnText}
                />
              ) : undefined
            }
            infoRowTestID="recorder-info-row"
            testIDPrefix="recorder-feedback"
          />
          {goalSeconds && seconds >= goalSeconds ? (
            <Text testID="recording-goal-time" accessibilityLiveRegion="polite" style={styles.inlineStatus}>
              목표 시간이에요. 이야기를 마무리해 보세요.
            </Text>
          ) : null}
          <View style={styles.controlRow}>
            <AppButton
              label={paused ? '계속하기' : '일시정지'}
              variant="secondary"
              leftIcon={
                paused ? (
                  <Mic size={16} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} accessible={false} />
                ) : (
                  <Pause size={16} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} accessible={false} />
                )
              }
              disabled={busy}
              onPress={() => void act(() => (paused ? draft.resume(scriptVisible) : draft.pause()))}
              testID="record-pause-resume"
              style={styles.controlBtn}
            />
            <AppButton
              label="녹음 마치기"
              variant="primary"
              leftIcon={
                <Square
                  size={15}
                  strokeWidth={iconSpec.strokeWidth}
                  color={busy ? colors.disabledText : colors.textInverse}
                  accessible={false}
                />
              }
              disabled={busy}
              onPress={() => void act(handleRequestStop)}
              testID="record-stop"
              style={styles.controlBtn}
            />
          </View>
        </SurfaceCard>
      ) : state.asset ? (
        <View style={styles.recordedBox}>
          <AudioPlayback authorize={draft.authorizePlayback}
            key={state.asset.id}
            asset={state.asset}
            active={active && !busy}
            compactActions={
              onSubmit ? (
                <>
                  <AppButton
                    label="다시 녹음"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onPress={() => void act(start)}
                    testID="record-start"
                    style={styles.compactAction}
                  />
                  <AppButton
                    label={submitLabel}
                    accessibilityLabel={submitLabel}
                    variant="primary"
                    size="sm"
                    disabled={busy || submitDisabled}
                    onPress={() => void onSubmit()}
                    testID="speaking-submit"
                    style={styles.compactAction}
                  />
                </>
              ) : undefined
            }
          />
          {!onSubmit ? (
            state.committed && onRepeatPractice ? (
              <AppButton
                label="한 번 더 연습"
                variant="primary"
                fullWidth
                leftIcon={
                  <RotateCcw
                    size={16}
                    strokeWidth={iconSpec.strokeWidth}
                    color={colors.textInverse}
                    accessible={false}
                  />
                }
                disabled={busy}
                onPress={() => void act(onRepeatPractice)}
                testID="practice-repeat"
              />
            ) : !state.committed ? (
              <AppButton
                label="다시 녹음"
                variant="secondary"
                fullWidth
                leftIcon={
                  <RotateCcw
                    size={16}
                    strokeWidth={iconSpec.strokeWidth}
                    color={colors.textPrimary}
                    accessible={false}
                  />
                }
                disabled={busy}
                onPress={() => void act(start)}
                testID="record-start"
              />
            ) : null
          ) : null}
        </View>
      ) : (
        <View style={[styles.readyBox, compact && styles.compactReadyBox, inline && styles.inlineReadyBox]}>
          {showReadyMeter ? (
            <View style={styles.infoRow} testID="recorder-info-row">
              <Text style={styles.timer} accessibilityLabel="녹음 시간 00:00">00:00</Text>
              <View style={styles.meterRow} accessibilityLabel="마이크 입력 대기 중">
                {Array.from({ length: 16 }, (_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.meterBar,
                      {
                        height: 6 + Math.sin((i / 15) * Math.PI) * 16,
                        backgroundColor: colors.border,
                      },
                    ]}
                  />
                ))}
              </View>
              {statusText ? (
                <Text style={styles.inlineStatus} numberOfLines={1}>
                  {statusText}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.readyPrompt}>
              {readyPrompt ?? statusText ?? '영어로 막히면 한국어로 말해도 돼요.'}
            </Text>
          )}
          <AppButton
            label={startLabel}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon={
              <Mic
                size={18}
                strokeWidth={iconSpec.strokeWidth}
                color={disabled ? colors.disabledText : colors.textInverse}
                accessible={false}
              />
            }
            disabled={busy}
            busy={busy}
            onPress={() => void act(start)}
            testID="record-start"
          />
          {readyFooter}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  stableZone: {
    minHeight: layout.recordingZoneMinHeight,
    justifyContent: 'flex-start',
  },
  inlineContainer: {
    gap: spacing.xs,
  },
  confirmBox: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  confirmTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  confirmSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.xs,
  },
  confirmBtn: {
    flex: 1,
  },
  activePanel: {
    gap: spacing.sm,
  },
  inlinePanel: {
    padding: 0,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: spacing.sm,
  },
  timer: {
    ...typography.timer,
    color: colors.textPrimary,
  },
  meterRow: {
    height: 28,
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  meterBar: {
    flex: 1,
    minWidth: 2,
    maxWidth: 6,
    borderRadius: radius.full,
  },
  inlineStatus: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  controlRow: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.sm,
  },
  controlBtn: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.sm,
  },
  cancelBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  cancelBtnText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  readyBox: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  compactReadyBox: {
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  inlineReadyBox: {
    paddingVertical: 0,
    gap: spacing.sm,
  },
  readyPrompt: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  recordedBox: {
    gap: spacing.xs,
  },
  compactAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
});
