import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AudioService } from '../services/audioService';
import { DraftState, RecordingDraft } from '../services/recordingDraft';
import { ActionButton } from './primitives';
import { AudioPlayback } from './AudioPlayback';
import { RecordingFeedbackBar } from './RecordingFeedbackBar';
import { colors, radius, space, type } from './theme';
import { RECORDING_AUTO_STOP_SECONDS } from '../config/recordingLimits';
import { getNativeBuildInfo } from '../config/platformBuildInfo';
import { isIosPlatform } from '../config/storePlatformCopy';

const SAFE_RECORDING_CODE=/^[A-Za-z0-9_.-]{1,48}$/;
export function formatPreviewRecordingDiagnostic(
  stage: 'start' | 'stop',
  error: unknown,
  isPreviewBuild: boolean
): string | null {
  if (!isPreviewBuild) return null;
  const rawCode = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined;
  const rawMsg = error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
  const candidate = typeof rawCode === 'string' && SAFE_RECORDING_CODE.test(rawCode)
    ? rawCode
    : typeof rawMsg === 'string' && SAFE_RECORDING_CODE.test(rawMsg)
      ? rawMsg
      : 'ERR_OTHER';
  return `rec:${stage}:${candidate}`;
}

export function RecorderPanel({ draft, state, active, disabled = false, submitDisabled = false, scriptVisible = false, confirmStop = true, statusText, readyPrompt, goalSeconds, startLabel = '녹음 시작', submitLabel = 'AI 코칭', showReadyMeter = false, inline = false, compact = false, beforeStart, onRequestStart, onCompleted, onRepeatPractice, onSubmit }: {
  draft: RecordingDraft; state: DraftState; active: boolean; disabled?: boolean; submitDisabled?: boolean; scriptVisible?: boolean;
  confirmStop?: boolean; statusText?: string; readyPrompt?: string; goalSeconds?:number; startLabel?: string; submitLabel?: string; showReadyMeter?: boolean; inline?: boolean; compact?: boolean;
  onRequestStart?: () => boolean | Promise<boolean>;
  beforeStart?: () => Promise<void>; onCompleted?: () => Promise<void>; onRepeatPractice?: () => Promise<void>; onSubmit?: () => Promise<void>;
}) {
  const ios = isIosPlatform();
  const buildProfile = getNativeBuildInfo()?.buildProfile;
  const isIosPreview = ios && (buildProfile === 'preview' || buildProfile === 'development');
  const [seconds, setSeconds] = useState(0), [meter, setMeter] = useState<number | undefined>();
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
  const startScope=React.useRef({active,epoch:0,mounted:true});
  if(startScope.current.active!==active)startScope.current.epoch++;
  startScope.current.active=active;
  useEffect(()=>{startScope.current.mounted=true;return()=>{startScope.current.mounted=false;startScope.current.epoch++;};},[]);
  const recording = state.phase === 'recording', paused = state.phase === 'paused';
  const busy = disabled || preparing || state.phase === 'starting' || state.phase === 'stopping';

  useEffect(() => {
    if (!recording && !paused) { setMeter(undefined); return; }
    const poll = () => {
      const status = draft.recordingStatus() ?? AudioService.getRecordingState();
      setSeconds(status.durationMillis / 1000); setMeter(recording ? status.metering : undefined);
      if (status.durationMillis >= RECORDING_AUTO_STOP_SECONDS * 1000 && !autoStopping.current) {
        autoStopping.current = true;
        // Invalidate any confirmation before dismissing it so it cannot resume.
        const completion = draft.autoStop(status.durationMillis);
        stopDecision.current?.(false); stopDecision.current = null; setStopConfirm(false);
        void completion.then(async completed => {if(completed) await completedRef.current?.();})
          .catch((e) => {
            const diag = formatPreviewRecordingDiagnostic('stop', e, isIosPreview);
            Alert.alert('녹음을 확인해 주세요', diag ? `녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.\n\n[진단] ${diag}` : '녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.');
          })
          .finally(() => {autoStopping.current=false;});
        return;
      }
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

  const act = async (work: () => Promise<void>, stage: 'start' | 'stop' = 'start') => {
    try { await work(); } catch (e: any) {
      const base = e?.message === 'PERMISSION_DENIED'
        ? '설정에서 마이크 권한을 허용한 뒤 다시 시도해 주세요.' : '녹음을 마치지 못했어요. 이전 녹음이 있으면 그대로 남아 있어요.';
      const diag = formatPreviewRecordingDiagnostic(stage, e, isIosPreview);
      Alert.alert('녹음을 확인해 주세요', diag ? `${base}\n\n[진단] ${diag}` : base);
    }
  };

  const start = async () => {
    if (starting.current || busy || !active) return;
    const epoch=startScope.current.epoch;
    starting.current = true; setPreparing(true);
    try {
      // A handled navigation/allowance decision happens before taking the microphone
      // or replacing a retained draft, and is not a recording failure.
      if(onRequestStart&&await onRequestStart()===false)return;
      if(!startScope.current.mounted||!startScope.current.active||startScope.current.epoch!==epoch)return;
      await draft.start(scriptVisible, beforeStart);
    }
    finally { starting.current = false; setPreparing(false); }
  };

  const handleRequestStop = async () => {
    if ((!recording && !paused) || stopping.current) return;
    stopping.current = true;
    try {
      const completed = confirmStop ? await draft.requestStop(() => new Promise<boolean>(resolve => {
        stopDecision.current = resolve;
        setStopConfirm(true);
      }), () => scriptVisibleRef.current) : (await draft.stop(), draft.snapshot().phase === 'recorded');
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
    <View style={[styles.container, inline && styles.inlineContainer]}>
      {stopConfirm ? (
        <View style={[styles.confirmBox, inline && styles.inlinePanel]} testID="stop-confirm-dialog" accessibilityRole="alert">
          <Text style={styles.confirmTitle}>녹음을 마치겠습니까?</Text>
          <Text style={styles.confirmSubtitle}>지금까지 녹음한 내용을 저장합니다.</Text>
          <View style={styles.confirmButtons}>
            <ActionButton
              label="취소"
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
        <View style={[styles.activePanel, inline && styles.inlinePanel]}>
          <RecordingFeedbackBar
            seconds={seconds}
            metering={meter}
            recording={recording}
            paused={paused}
            goalSeconds={goalSeconds}
            compact={compact}
            statusText={statusText}
            infoRowTestID="recorder-info-row"
            testIDPrefix="recorder-feedback"
          />
          {/* Simultaneous Pause / Resume and Stop buttons */}
          <Text testID="recording-auto-stop-notice" style={styles.inlineStatus}>녹음은 3분에 자동으로 마쳐요.</Text>
          {goalSeconds&&seconds>=goalSeconds?<Text testID="recording-goal-time" accessibilityLiveRegion="polite" style={styles.inlineStatus}>목표 시간이에요. 이야기를 마무리해 보세요.</Text>:null}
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
              label="녹음 마치기"
              icon="square"
              variant="primary"
              disabled={busy}
              onPress={() => void act(handleRequestStop)}
              testID="record-stop"
              style={styles.controlBtn}
            />
          </View>
          {!inline ? <ActionButton
            label="이번 녹음 취소"
            variant="quiet"
            disabled={busy}
            onPress={() => void act(() => draft.cancelReplacement())}
            style={styles.cancelBtn}
          /> : null}
        </View>
      ) : state.asset ? (
        <View style={styles.recordedBox}>
          <AudioPlayback authorize={draft.authorizePlayback} key={state.asset.id} asset={state.asset} active={active && !busy}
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
                label={submitLabel}
                accessibilityLabel={submitLabel}
                variant="accent"
                disabled={busy || submitDisabled}
                onPress={() => void onSubmit()}
                testID="speaking-submit"
                style={styles.compactAction}
              />
            </> : undefined}
          />
          {!onSubmit ? state.committed && onRepeatPractice ? <ActionButton
            label="한 번 더 연습"
            icon="rotate-ccw"
            variant="primary"
            disabled={busy}
            onPress={() => void act(onRepeatPractice)}
            testID="practice-repeat"
          /> : !state.committed ? <ActionButton
            label="다시 녹음"
            icon="rotate-ccw"
            variant="secondary"
            disabled={busy}
            onPress={() => void act(start)}
            testID="record-start"
          /> : null : null}
        </View>
      ) : (
        <View style={[styles.readyBox, compact && styles.compactReadyBox, inline && styles.inlineReadyBox]}>
          {showReadyMeter ? <View style={styles.infoRow} testID="recorder-info-row">
            <Text style={styles.timer} accessibilityLabel="녹음 시간 00:00">00:00</Text>
            <View style={styles.meterRow} accessibilityLabel="마이크 입력 대기 중">
              {Array.from({ length: 16 }, (_, i) => <View key={i} style={[styles.meterBar, { height: 6 + Math.sin((i / 15) * Math.PI) * 16, backgroundColor: colors.line }]} />)}
            </View>
            {statusText ? <Text style={styles.inlineStatus} numberOfLines={1}>{statusText}</Text> : null}
          </View> : <Text maxFontSizeMultiplier={1.15} numberOfLines={2} style={styles.readyPrompt}>{readyPrompt ?? statusText ?? '편하게 말해 보세요'}</Text>}
          <ActionButton
            label={startLabel}
            icon="mic"
            variant="accent"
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
  inlineContainer: { gap: space.xs },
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
    padding: space.md,
    gap: space.sm,
  },
  inlinePanel: { borderWidth: 0, padding: 0, backgroundColor: 'transparent' },
  infoRow: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: space.sm },
  timer: {
    fontSize: 20,
    lineHeight: 28,
    color: colors.ink,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  meterRow: {
    height: 28,
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  meterBar: {
    flex: 1,
    minWidth: 2,
    maxWidth: 6,
    borderRadius: radius.full,
  },
  inlineStatus: { ...type.caption, color: colors.muted, flexShrink: 0 },
  controlRow: {
    flexDirection: 'row',
    width: '100%',
    gap: space.sm,
  },
  controlBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
  },
  cancelBtn: { alignSelf: 'center', minHeight: 48, paddingVertical: 0 },
  readyBox: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
  },
  compactReadyBox: { paddingVertical: 4, gap: 6 },
  inlineReadyBox: { paddingVertical: 0, gap: space.sm },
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
    minHeight: 48,
    paddingHorizontal: 4,
    paddingVertical: space.xs,
  },
});
