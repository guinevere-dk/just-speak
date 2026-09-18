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

export const DOCUMENT_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  directory: 'document',
};

export class AudioService {
  private static recorder: any = null;
  private static activePlayer: AudioPlayer | null = null;
  private static recordingStartTime: number = 0;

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
    });

    if (this.recorder) {
      try {
        await this.recorder.stop();
      } catch {
        // ignore
      }
    }

    this.recorder = new AudioModule.AudioRecorder(DOCUMENT_RECORDING_OPTIONS);
    await this.recorder.prepareToRecordAsync();
    this.recordingStartTime = Date.now();
    this.recorder.record();
  }

  static async stopRecordingAndVerify(category: 'initial_story' | 'practice_speaking'): Promise<AudioAsset> {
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

  static async playAudio(fileUri: string): Promise<AudioPlayer> {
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

    const player = createAudioPlayer(fileUri);
    player.play();
    this.activePlayer = player;
    return player;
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