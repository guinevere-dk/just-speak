import React, { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { AudioPlayer } from 'expo-audio';
import { AudioAsset } from '../domain/types';
import { AudioService } from '../services/audioService';
import { ActionButton, ui } from './primitives';
import { colors } from './theme';

export const audioTime = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
export function AudioPlayback({ asset, active = true }: { asset: AudioAsset; active?: boolean }) {
  const player = useRef<AudioPlayer | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);
  const [time, setTime] = useState(0), [playing, setPlaying] = useState(false);
  const duration = (asset.duration_ms || 0) / 1000;
  useEffect(() => {
    generation.current++;
    if (!active) { AudioService.stopPlayback(); player.current = null; setPlaying(false); }
    setTime(0);
    const timer = setInterval(() => {
      try {
        if (player.current) { setTime(player.current.currentTime); setPlaying(player.current.playing); }
      } catch { player.current = null; setPlaying(false); }
    }, 200);
    return () => { generation.current++; clearInterval(timer); if (player.current) AudioService.stopPlayback(); player.current = null; };
  }, [asset.id, active]);
  const toggle = async () => {
    if (lock.current || !active) return;
    lock.current = true;
    const run = generation.current;
    try {
      if (!player.current) player.current = await AudioService.playAudio(asset.file_uri);
      else if (player.current.playing) player.current.pause();
      else { if (player.current.currentTime >= duration - 0.1) await player.current.seekTo(0); player.current.play(); }
      if (run !== generation.current) { AudioService.stopPlayback(); player.current = null; return; }
      setPlaying(player.current.playing);
    } catch { player.current = null; setPlaying(false); Alert.alert('녹음을 재생하지 못했어요', '이 기기에 녹음 파일이 있는지 확인해 주세요.'); }
    finally { lock.current = false; }
  };
  return <View style={{ gap: 8 }}>
    <ActionButton label={playing ? '재생 일시정지' : '녹음 듣기'} icon={playing ? 'pause' : 'play'} variant="secondary" onPress={() => void toggle()} testID="audio-playback" disabled={!active || asset.state === 'missing'} />
    <View style={{ height: 3, backgroundColor: colors.line }}><View style={{ height: 3, backgroundColor: colors.primary, width: `${Math.min(100, duration ? time / duration * 100 : 0)}%` }} /></View>
    <Text style={ui.muted}>{audioTime(time)} / {audioTime(duration)}{asset.state === 'missing' ? ' · 녹음 파일을 찾을 수 없어요' : ''}</Text>
  </View>;
}
