import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AudioService } from '../services/audioService';
import { DraftState, RecordingDraft } from '../services/recordingDraft';
import { ActionButton, RecordingControl, ui } from './primitives';
import { AudioPlayback } from './AudioPlayback';
import { colors, radius, space, type } from './theme';

export function RecorderPanel({ draft, state, active, disabled = false, scriptVisible = false, beforeStart, onCompleted }: {
  draft: RecordingDraft; state: DraftState; active: boolean; disabled?: boolean; scriptVisible?: boolean;
  beforeStart?: () => Promise<void>; onCompleted?: () => Promise<void>;
}) {
  const [seconds, setSeconds] = useState(0), [meter, setMeter] = useState<number | undefined>();
  const [preparing, setPreparing] = useState(false);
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

  const stop = async () => {
    await draft.stop();
    if (draft.snapshot().phase === 'recorded' && !draft.snapshot().committed) await onCompleted?.();
  };

  const level = meter === undefined ? 0 : Math.max(0, Math.min(1, (meter + 60) / 60));

  return (
    <View style={styles.container}>
      <RecordingControl
        recording={recording || paused}
        paused={paused}
        ready={Boolean(state.asset)}
        busy={busy}
        seconds={recording || paused ? seconds : (state.asset?.duration_ms || 0) / 1000}
        onPress={() => void act(recording || paused ? stop : start)}
        testID={recording || paused ? 'record-stop' : 'record-start'}
      />

      {recording || paused ? (
        <View style={styles.activePanel}>
          <View
            accessibilityLabel={paused ? '녹음 일시정지' : '실제 마이크 입력 크기'}
            style={styles.meterRow}
          >
            {Array.from({ length: 16 }, (_, i) => {
              const barHeight = 8 + Math.sin((i / 15) * Math.PI) * 18;
              const isLit = i / 16 < level;
              return (
                <View
                  key={i}
                  style={[
                    styles.meterBar,
                    {
                      height: barHeight,
                      backgroundColor: isLit ? colors.primary : colors.line,
                    },
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.meterCaption}>
            {paused ? '일시정지됨' : meter === undefined ? '마이크 입력 크기를 읽는 중이에요' : '내 목소리 크기'}
          </Text>
          <View style={styles.activeActions}>
            <ActionButton
              label={paused ? '녹음 계속하기' : '녹음 일시정지'}
              icon={paused ? 'mic' : 'pause'}
              variant="secondary"
              disabled={busy}
              onPress={() => void act(() => paused ? draft.resume(scriptVisible) : draft.pause())}
              testID="record-pause-resume"
            />
            <ActionButton
              label="이번 녹음 취소"
              variant="quiet"
              disabled={busy}
              onPress={() => void act(() => draft.cancelReplacement())}
            />
          </View>
        </View>
      ) : state.asset ? (
        <AudioPlayback key={state.asset.id} asset={state.asset} active={active && !busy} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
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
  activeActions: {
    width: '100%',
    gap: space.sm,
  },
});
