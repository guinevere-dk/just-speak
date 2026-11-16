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
  private static scopedRecorders = new Set<object>();
  static setScopedRecordingBusy(owner:object,busy:boolean) {if(busy)this.scopedRecorders.add(owner);else this.scopedRecorders.delete(owner);}
  private static recorder: any = null;
  private static activePlayer: AudioPlayer | null = null;
  private static recordingStartTime: number = 0;
  private static recordingError = false;
  private static recordingListener: { remove(): void } | null = null;

  private static playbackGeneration = 0;
  private static recordingStarting = false;
  private static audioModeTail: Promise<void> = Promise.resolve();

  private static configureAudioMode(mode: Parameters<typeof setAudioModeAsync>[0], eligible?: () => boolean): Promise<void> {
    const operation = this.audioModeTail.then(async () => {
      if (eligible && !eligible()) throw new Error('PLAYBACK_CANCELLED');
      await setAudioModeAsync(mode);
    });
    this.audioModeTail = operation.catch(() => {});
    return operation;
  }

  private static releasePlayer(player: Pick<AudioPlayer, 'pause' | 'release'>) {
    if (this.activePlayer === player) this.activePlayer = null;
    try { player.pause(); } catch { /* best-effort cleanup of this owner only */ }
    try { player.release(); } catch { /* best-effort cleanup of this owner only */ }
  }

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
    if (this.recordingStarting) throw new Error('RECORDING_IN_PROGRESS');
    this.recordingStarting = true;
    this.playbackGeneration++;
    try {
      // Defense in depth: no microphone route may begin while the device narrator is active.
      await QuestionSpeechService.stopQuestionSpeech();
      const hasPerm = await this.hasMicPermission();
      if (!hasPerm) {
        const granted = await this.requestMicPermission();
        if (!granted) {
          throw new Error('PERMISSION_DENIED');
        }
      }

      await this.configureAudioMode({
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
    } finally { this.recordingStarting = false; }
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

  static async playAudio(fileUri: string, beforeLoad?: (player: AudioPlayer) => boolean,
    canStart: () => boolean = () => true): Promise<AudioPlayer> {
    if (this.recorder || this.recordingStarting || this.scopedRecorders.size) throw new Error('RECORDING_IN_PROGRESS');
    if (!canStart()) throw new Error('PLAYBACK_CANCELLED');
    const generation = ++this.playbackGeneration;
    const eligible = () => generation === this.playbackGeneration && canStart() && !this.recorder && !this.recordingStarting && !this.scopedRecorders.size;
    const assertEligible = () => { if (!eligible()) throw new Error('PLAYBACK_CANCELLED'); };

    const exists = await FileStorageService.checkFileExists(fileUri);
    assertEligible();
    if (!exists) throw new Error('FILE_MISSING_ON_DISK');
    // Do not touch a newer owner after any awaited check or queued mode operation.
    if (this.activePlayer) this.releasePlayer(this.activePlayer);
    await this.configureAudioMode({ allowsRecording: false, playsInSilentMode: true }, eligible);
    assertEligible();

    // A supplied source prepares in the native constructor. The note path subscribes first.
    const player = createAudioPlayer(beforeLoad ? null : fileUri);
    let assigned = false;
    try {
      assertEligible();
      this.activePlayer = player; assigned = true;
      if (beforeLoad) {
        if (!beforeLoad(player)) throw new Error('PLAYBACK_CANCELLED');
        assertEligible();
        player.replace(fileUri);
      }
      assertEligible();
      if (this.activePlayer !== player) throw new Error('PLAYBACK_CANCELLED');
      player.play();
      assertEligible();
      return player;
    } catch (error) {
      if (!assigned || this.activePlayer === player) this.releasePlayer(player);
      throw error;
    }
  }

  static stopPlayback(expectedPlayer?: Pick<AudioPlayer, 'pause' | 'release'>): void {
    // Scoped note cleanup must not invalidate a newer request or stop a different player.
    if (expectedPlayer) {
      if (this.activePlayer === expectedPlayer) this.releasePlayer(expectedPlayer);
      return;
    }
    this.playbackGeneration++;
    if (this.activePlayer) this.releasePlayer(this.activePlayer);
  }
}
