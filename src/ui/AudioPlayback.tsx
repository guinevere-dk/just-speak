import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AudioPlayer } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { AppButton, SurfaceCard } from '../components/ui';
import { AudioAsset } from '../domain/types';
import { AudioService } from '../services/audioService';
import { colors, iconSpec, spacing, typography } from '../theme/tokens';

export const audioTime = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export function AudioPlayback({
  asset,
  active = true,
  compactActions,
  leadingCompactAction,
  authorize,
}: {
  asset: AudioAsset;
  authorize?: (asset: AudioAsset) => Promise<AudioAsset>;
  active?: boolean;
  compactActions?: React.ReactNode;
  leadingCompactAction?: React.ReactNode;
}) {
  const player = useRef<AudioPlayer | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const duration = (asset.duration_ms || 0) / 1000;

  useEffect(() => {
    generation.current++;
    if (!active) {
      if (player.current) AudioService.stopPlayback(player.current);
      player.current = null;
      setPlaying(false);
    }
    setTime(0);
    const timer = setInterval(() => {
      try {
        if (player.current) {
          setTime(player.current.currentTime);
          setPlaying(player.current.playing);
        }
      } catch {
        player.current = null;
        setPlaying(false);
      }
    }, 200);
    return () => {
      generation.current++;
      clearInterval(timer);
      if (player.current) AudioService.stopPlayback(player.current);
      player.current = null;
    };
  }, [asset.id, active]);

  const toggle = async () => {
    if (lock.current || !active) return;
    lock.current = true;
    const run = generation.current;
    try {
      const owned = authorize ? await authorize(asset) : asset;
      if (run !== generation.current) return;
      if (!player.current) {
        player.current = await AudioService.playAudio(owned.file_uri, undefined, () => run === generation.current);
      } else if (player.current.playing) {
        player.current.pause();
      } else {
        if (player.current.currentTime >= duration - 0.1) await player.current.seekTo(0);
        if (run !== generation.current) return;
        player.current.play();
      }
      if (run !== generation.current) {
        if (player.current) AudioService.stopPlayback(player.current);
        player.current = null;
        return;
      }
      setPlaying(player.current.playing);
    } catch {
      player.current = null;
      setPlaying(false);
      Alert.alert('녹음을 재생하지 못했어요', '이 기기에 녹음 파일이 있는지 확인해 주세요.');
    } finally {
      lock.current = false;
    }
  };

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
  const PlayIcon = playing ? Pause : Play;

  return (
    <SurfaceCard compact={Boolean(compactActions)} style={[styles.card, compactActions ? styles.compactCard : null]}>
      {!compactActions ? (
        <AppButton
          label={playing ? '재생 일시정지' : '녹음 듣기'}
          variant="secondary"
          leftIcon={
            <PlayIcon
              size={16}
              strokeWidth={iconSpec.strokeWidth}
              color={!active || asset.state === 'missing' ? colors.disabledText : colors.textPrimary}
              accessible={false}
            />
          }
          onPress={() => void toggle()}
          testID="audio-playback"
          disabled={!active || asset.state === 'missing'}
        />
      ) : null}
      <View style={styles.track}>
        <View style={[styles.progress, { width: `${progressPercent}%` }]} />
      </View>
      <View style={styles.footer}>
        <Text style={styles.timeText}>
          {audioTime(time)} / {audioTime(duration)}
        </Text>
        {asset.state === 'missing' ? (
          <Text style={styles.missingText}>녹음 파일을 찾을 수 없어요</Text>
        ) : null}
      </View>
      {compactActions ? (
        <View style={styles.actionsRow}>
          {leadingCompactAction}
          <AppButton
            label={playing ? '일시정지' : '듣기'}
            variant="secondary"
            size="sm"
            leftIcon={
              <PlayIcon
                size={15}
                strokeWidth={iconSpec.strokeWidth}
                color={!active || asset.state === 'missing' ? colors.disabledText : colors.textPrimary}
                accessible={false}
              />
            }
            onPress={() => void toggle()}
            testID="audio-playback"
            disabled={!active || asset.state === 'missing'}
            style={styles.compactAction}
          />
          {compactActions}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  compactCard: {
    gap: spacing.xs,
    marginVertical: 0,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  compactAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  track: {
    height: 4,
    backgroundColor: colors.bgTrack,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  progress: {
    height: '100%',
    backgroundColor: colors.brandPrimary,
    borderRadius: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  missingText: {
    ...typography.micro,
    color: colors.danger,
  },
});
