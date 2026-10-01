import { Platform } from 'react-native';
import {
  AudioModule,
  AudioPlayer,
  createAudioPlayer,
  getRecordingPermissionsAsync,
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { AudioAsset } from '../domain/types';
import { FileStorageService } from './fileStorage';
import { QuestionSpeechService } from './questionSpeechService';

export const DOCUMENT_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  directory: 'document',
  isMeteringEnabled: true,
};

/**
 * expo-audio의 native AudioRecorder 생성자는 Platform별 하위 옵션(android, ios)을
 * 자동으로 최상위 필드로 평탄화(flatten)하지 않고 그대로 넘길 경우
 * Kotlin 측에서 outputFormat/audioEncoder가 null로 역직렬화되어
 * MediaRecorder.OutputFormat.DEFAULT (3GP) 및 MediaRecorder.AudioEncoder.DEFAULT (AMR-NB)로
 * 의도치 않게 폴백되는 치명적 버그가 발생합니다.
 *
 * 본 함수는 Platform별 옵션을 최상위 프로퍼티로 병합하여 native MediaRecorder가
 * 의도된 mpeg4 / aac 인코더를 정상 인식하도록 보장합니다.
 */
export function resolvePlatformRecordingOptions(options: RecordingOptions): any {
  const commonOptions = {
    extension: options.extension,
    sampleRate: options.sampleRate,
    numberOfChannels: options.numberOfChannels,
    bitRate: options.bitRate,
    isMeteringEnabled: options.isMeteringEnabled ?? false,
    directory: options.directory,
  };

  if (Platform.OS === 'android') {
    return {
      ...commonOptions,
      ...options.android,
    };
  } else if (Platform.OS === 'ios') {
    return {
      ...commonOptions,
      ...options.ios,
    };
  } else {
    return {
      ...commonOptions,
      ...options.web,
    };
  }
}

export class AudioService {
  private static recorder: any = null;
  private static activePlayer: AudioPlayer | null = null;
  private static recordingStartTime: number = 0;
  private static recordingError = false;
  private static recordingListener: { remove(): void } | null = null;

  static async requestMicPermission(): Promise<boolean> {
    const current = await getRecordingPermissionsAsync();
    if (current.granted) return true;
    const requested = await requestRecordingPermissionsAsync();
    return requested.granted;
  }

  static async hasMicPermission(): Promise<boolean> {
    const current = await getRecordingPermissionsAsync();
    return current.granted;
  }

  static async startRecording(): Promise<void> {
    // Defense in depth: no microphone route may begin while the device narrator is active.
    await QuestionSpeechService.stopQuestionSpeech();
    const hasPerm = await this.hasMicPermission();
    if (!hasPerm) {
      const granted = await this.requestMicPermission();
      if (!granted) {
        throw new Error('PERMISSION_DENIED');
      }
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      allowsBackgroundRecording: false,
    });

    this.stopPlayback();
    if (this.recorder) await this.discardRecording();

    const platformOptions = resolvePlatformRecordingOptions(DOCUMENT_RECORDING_OPTIONS);
    this.recorder = new AudioModule.AudioRecorder(platformOptions);
    this.recordingError = false;
    this.recordingListener = this.recorder.addListener?.('recordingStatusUpdate', (event: { hasError: boolean }) => {
      if (event.hasError) this.recordingError = true;
    }) ?? null;
    try {
      await this.recorder.prepareToRecordAsync(platformOptions);
      this.recordingStartTime = Date.now();
      this.recorder.record();
    } catch (error) { await this.discardRecording(); throw error; }
  }

  static getRecordingState(): { durationMillis: number; metering?: number; isRecording: boolean; canRecord: boolean; hasError: boolean } {
    const state = this.recorder?.getStatus?.();
    return { durationMillis: state?.durationMillis ?? 0, metering: state?.metering,
      isRecording: state?.isRecording ?? false, canRecord: state?.canRecord ?? false, hasError: this.recordingError };
  }
  static async pauseRecording(): Promise<void> {
    if (!this.recorder || this.recordingError) throw new Error('NO_ACTIVE_RECORDER');
    this.recorder.pause();
  }
  static async resumeRecording(): Promise<void> {
    if (!this.recorder || this.recordingError || !await this.hasMicPermission()) throw new Error('PERMISSION_DENIED');
    this.recorder.record();
  }
  static async discardRecording(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder) return;
    this.recorder = null;
    this.recordingListener?.remove(); this.recordingListener = null;
    try { await recorder.stop(); } catch { /* A failed native recorder can still be released. */ }
    const uri = recorder.uri;
    recorder.release?.(); this.recordingStartTime = 0;
    if (uri) await FileStorageService.deleteFileSafe(uri);
  }

  static async stopRecordingAndVerify(category: 'initial_story' | 'practice_speaking'): Promise<AudioAsset> {
    if (!this.recorder) {
      throw new Error('NO_ACTIVE_RECORDER');
    }

    const status = typeof this.recorder.getStatus === 'function' ? this.recorder.getStatus() : null;
    const statusMs = status?.durationMillis;
    const currentTimeMs = typeof this.recorder.currentTime === 'number' ? Math.round(this.recorder.currentTime * 1000) : 0;
    const duration_ms = statusMs ?? currentTimeMs;
    if (this.recordingError || duration_ms <= 0) throw new Error('RECORDING_FILE_INVALID_OR_EMPTY');

    await this.recorder.stop();
    const uri = this.recorder.uri;
    this.recordingListener?.remove(); this.recordingListener = null;
    this.recorder.release?.();
    this.recorder = null;
    this.recordingStartTime = 0;

    if (!uri) {
      throw new Error('RECORDING_URI_MISSING');
    }

    const verification = await FileStorageService.verifyRecordedFile(uri);
    if (!verification.exists || verification.sizeBytes <= 0) {
      await FileStorageService.deleteFileSafe(uri);
      throw new Error('RECORDING_FILE_INVALID_OR_EMPTY');
    }

    const id = 'aud_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
    const now = new Date().toISOString();

    const asset: AudioAsset = {
      id,
      file_uri: uri,
      relative_path: uri.split('/').pop() || uri,
      duration_ms,
      file_size_bytes: verification.sizeBytes,
      mime_type: 'audio/m4a',
      category,
      state: 'verified',
      created_at: now,
    };

    return asset;
  }

  static async stopBenchmarkRecordingAndVerify(fixtureId: string): Promise<{
    file_uri: string;
    relative_path: string;
    duration_ms: number;
    file_size_bytes: number;
  }> {
    if (!this.recorder) {
      throw new Error('NO_ACTIVE_RECORDER');
    }

    const status = typeof this.recorder.getStatus === 'function' ? this.recorder.getStatus() : null;
    const statusMs = status?.durationMillis;
    const currentTimeMs = typeof this.recorder.currentTime === 'number' ? Math.round(this.recorder.currentTime * 1000) : 0;
    const wallClockMs = this.recordingStartTime > 0 ? Date.now() - this.recordingStartTime : 0;
    const calculatedDuration = Math.max(statusMs || 0, currentTimeMs || 0, wallClockMs || 0);
    const duration_ms = Math.max(calculatedDuration, 100);

    await this.recorder.stop();
    const uri = this.recorder.uri;
    this.recorder = null;
    this.recordingStartTime = 0;

    if (!uri) {
      throw new Error('RECORDING_URI_MISSING');
    }

    const verification = await FileStorageService.verifyRecordedFile(uri);
    if (!verification.exists || verification.sizeBytes <= 0) {
      throw new Error('RECORDING_FILE_INVALID_OR_EMPTY');
    }

    return {
      file_uri: uri,
      relative_path: uri.split('/').pop() || uri,
      duration_ms,
      file_size_bytes: verification.sizeBytes,
    };
  }

  static async playAudio(fileUri: string, beforeLoad?: (player: AudioPlayer) => boolean): Promise<AudioPlayer> {
    if (this.recorder) throw new Error('RECORDING_IN_PROGRESS');
    const exists = await FileStorageService.checkFileExists(fileUri);
    if (!exists) {
      throw new Error('FILE_MISSING_ON_DISK');
    }

    if (this.activePlayer) {
      try {
        this.activePlayer.pause();
        this.activePlayer.release();
      } catch {
        // ignore
      }
    }

    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });

    // A supplied source prepares in the native constructor. The note path subscribes first.
    const player = createAudioPlayer(beforeLoad ? null : fileUri);
    this.activePlayer = player;
    try {
      if (beforeLoad) {
        if (!beforeLoad(player)) throw new Error('PLAYBACK_CANCELLED');
        player.replace(fileUri);
      }
      // A synchronous preparation error may have stopped/released this player via its listener.
      if (this.activePlayer !== player) throw new Error('PLAYBACK_CANCELLED');
      player.play();
      return player;
    } catch (error) {
      if (this.activePlayer === player) this.stopPlayback();
      throw error;
    }
  }

  static stopPlayback(): void {
    if (this.activePlayer) {
      try {
        this.activePlayer.pause();
        this.activePlayer.release();
      } catch {
        // ignore
      }
      this.activePlayer = null;
    }
  }
}
