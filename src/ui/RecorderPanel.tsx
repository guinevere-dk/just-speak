import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AudioService } from '../services/audioService';
import { DraftState, RecordingDraft } from '../services/recordingDraft';
import { ActionButton } from './primitives';
import { AudioPlayback } from './AudioPlayback';
import { colors, radius, space, type } from './theme';

export function RecorderPanel({ draft, state, active, disabled = false, scriptVisible = false, statusText, startLabel = '녹음 시작', showReadyMeter = false, beforeStart, onCompleted, onSubmit }: {
  draft: RecordingDraft; state: DraftState; active: boolean; disabled?: boolean; scriptVisible?: boolean;
  statusText?: string; startLabel?: string; showReadyMeter?: boolean;
  beforeStart?: () => Promise<void>; onCompleted?: () => Promise<void>; onSubmit?: () => Promise<void>;
}) {
  const [seconds, setSeconds] = useState(0), [meter, setMeter] = useState<number | undefined>();
  const [preparing, setPreparing] = useState(false);
  const [stopConfirm, setStopConfirm] = useState(false);
  const stopDecision = React.useRef<((confirmed: boolean) => void) | null>(null);
  const scriptVisibleRef = React.useRef(scriptVisible);
  scriptVisibleRef.current = scriptVisible;
  const stopping = React.useRef(false);
  const starting = React.useRef(false);
  const recording = state.phase === 'recording', paused = state.phase === 'paused';
  const busy = disabled || preparing || state.phase === 'starting' || state.phase === 'stopping';

  useEffect(() => {
    if (!recording && !paused) { setMeter(undefined); return; }
    const poll = () => {
      const status = AudioService.getRecordingState();
      setSeconds(status.durationMillis / 1000); setMeter(recording ? status.metering : undefined);
      if (recording && (!status.isRecording || !status.canRecord || status.hasError)) void draft.interrupt();
    };
    poll(); const timer = setInterval(poll, 120); return () => clearInterval(timer);
  }, [recording, paused, draft]);

  // Reset confirmation state if phase changes externally (e.g. discard, background)
  useEffect(() => {
    if (!recording && !paused) {
      stopDecision.current?.(false);
      stopDecision.current = null;
      setStopConfirm(false);
    }
  }, [recording, paused]);

  useEffect(() => () => {
    stopDecision.current?.(false);
    stopDecision.current = null;
  }, []);

  const act = async (work: () => Promise<void>) => {
    try { await work(); } catch (e: any) {
      Alert.alert('녹음을 확인해 주세요', e?.message === 'PERMISSION_DENIED'
        ? '설정에서 마이크 권한을 허용한 뒤 다시 시도해 주세요.' : '녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.');
    }
  };

  const start = async () => {
    if (starting.current || busy) return;
    starting.current = true; setPreparing(true);
    try { await draft.start(scriptVisible, beforeStart); }
    finally { starting.current = false; setPreparing(false); }
  };

  const handleRequestStop = async () => {
    if ((!recording && !paused) || stopping.current) return;
    stopping.current = true;
    try {
      const completed = await draft.requestStop(() => new Promise<boolean>(resolve => {
        stopDecision.current = resolve;
        setStopConfirm(true);
      }), () => scriptVisibleRef.current);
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

  const level = meter === undefined ? 0 : Math.max(0, Math.min(1, (meter + 60) / 60));
  const time = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

  return (
    <View style={styles.container}>
      {stopConfirm ? (
        <View style={styles.confirmBox} testID="stop-confirm-dialog" accessibilityRole="alert">
          <Text style={styles.confirmTitle}>녹음을 마치겠습니까?</Text>
          <Text style={styles.confirmSubtitle}>지금까지 녹음한 내용을 저장합니다.</Text>
          <View style={styles.confirmButtons}>
            <ActionButton
              label="계속 녹음"
              variant="secondary"
              onPress={handleStopCancel}
              testID="stop-confirm-cancel"
              style={styles.confirmBtn}
            />
            <ActionButton
              label="녹음 마치기"
              variant="primary"
              onPress={handleStopFinalize}
              testID="stop-confirm-finalize"
              style={styles.confirmBtn}
            />
          </View>
        </View>
      ) : recording || paused ? (
        <View style={styles.activePanel}>
          <Text style={[styles.statusBadge, recording && styles.statusBadgeRecording]}>
            {statusText || (recording ? '녹음 중' : '일시정지됨')}
          </Text>
          <Text style={styles.timer} accessibilityLabel={`녹음 시간 ${time}`}>{time}</Text>

          <View
            accessibilityLabel={paused ? '녹음 일시정지' : '실제 마이크 입력 크기'}
            style={styles.meterRow}
          >
            {Array.from({ length: 16 }, (_, i) => {
              const barHeight = 6 + Math.sin((i / 15) * Math.PI) * 16;
              const isLit = !paused && i / 16 < level;
              return (
                <View
                  key={i}
                  style={[
                    styles.meterBar,
                    {
                      height: barHeight,
                      backgroundColor: isLit ? colors.ink : colors.line,
                    },
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.meterCaption}>
            {paused ? '일시정지됨' : meter === undefined ? '마이크 입력 크기를 읽는 중이에요' : '내 목소리 크기'}
          </Text>

          {/* Simultaneous Pause / Resume and Stop buttons */}
          <View style={styles.controlRow}>
            <ActionButton
              label={paused ? '계속하기' : '일시정지'}
              icon={paused ? 'mic' : 'pause'}
              variant="secondary"
              disabled={busy}
              onPress={() => void act(() => paused ? draft.resume(scriptVisible) : draft.pause())}
              testID="record-pause-resume"
              style={styles.controlBtn}
            />
            <ActionButton
              label="정지"
              icon="square"
              variant="primary"
              disabled={busy}
              onPress={() => void act(handleRequestStop)}
              testID="record-stop"
              style={styles.controlBtn}
            />
          </View>
          <ActionButton
            label="이번 녹음 취소"
            variant="quiet"
            disabled={busy}
            onPress={() => void act(() => draft.cancelReplacement())}
          />
        </View>
      ) : state.asset ? (
        <View style={styles.recordedBox}>
          <AudioPlayback key={state.asset.id} asset={state.asset} active={active && !busy}
            compactActions={onSubmit ? <>
              <ActionButton
                label="다시 녹음"
                variant="secondary"
                disabled={busy}
                onPress={() => void act(start)}
                testID="record-start"
                style={styles.compactAction}
              />
              <ActionButton
                label="AI 피드백"
                accessibilityLabel="AI 피드백 받기"
                variant="primary"
                disabled={busy}
                onPress={() => void onSubmit()}
                testID="speaking-submit"
                style={styles.compactAction}
              />
            </> : undefined}
          />
          {!onSubmit ? <ActionButton
            label="다시 녹음"
            icon="rotate-ccw"
            variant="secondary"
            disabled={busy}
            onPress={() => void act(start)}
            testID="record-start"
          /> : null}
        </View>
      ) : (
        <View style={styles.readyBox}>
          <Text style={styles.readyPrompt}>{statusText || '편하게 말해 보세요'}</Text>
          {showReadyMeter ? <View style={styles.meterRow} accessibilityLabel="마이크 입력 대기 중">
            {Array.from({ length: 16 }, (_, i) => <View key={i} style={[styles.meterBar, { height: 6 + Math.sin((i / 15) * Math.PI) * 16, backgroundColor: colors.line }]} />)}
          </View> : null}
          <ActionButton
            label={startLabel}
            icon="mic"
            variant="primary"
            disabled={busy}
            busy={busy}
            onPress={() => void act(start)}
            testID="record-start"
            style={styles.startBtn}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  confirmBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xl,
    alignItems: 'center',
    gap: space.md,
  },
  confirmTitle: {
    ...type.heading,
    fontSize: 18,
    color: colors.ink,
    textAlign: 'center',
  },
  confirmSubtitle: {
    ...type.small,
    color: colors.muted,
    textAlign: 'center',
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: space.sm,
    width: '100%',
    marginTop: space.xs,
  },
  confirmBtn: {
    flex: 1,
  },
  activePanel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    alignItems: 'center',
    gap: space.md,
  },
  statusBadge: {
    ...type.small,
    fontWeight: '700',
    color: colors.muted,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.soft,
  },
  statusBadgeRecording: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  timer: {
    fontSize: 34,
    lineHeight: 44,
    color: colors.ink,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  meterRow: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  meterBar: {
    width: 6,
    borderRadius: radius.full,
  },
  meterCaption: {
    ...type.caption,
    color: colors.muted,
  },
  controlRow: {
    flexDirection: 'row',
    width: '100%',
    gap: space.sm,
  },
  controlBtn: {
    flex: 1,
  },
  readyBox: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
  },
  readyPrompt: {
    ...type.small,
    color: colors.muted,
    textAlign: 'center',
  },
  startBtn: {
    minWidth: 160,
  },
  recordedBox: {
    gap: space.xs,
  },
  compactAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 4,
    paddingVertical: space.xs,
  },
});
