import { QuestionSpeechService } from './questionSpeechService';

export const SHADOWING_MAX_SECONDS = 15;

export type ShadowingPhase = 'idle' | 'recording' | 'playing' | 'recorded';
export interface ShadowingState {
  phase: ShadowingPhase;
  elapsedSec: number;
  hasRecording: boolean;
  error: string | null;
}

export interface ShadowingRecorderHandle {
  uri?: string | null;
  prepareToRecordAsync(): Promise<void>;
  record(): void;
  stop(): Promise<void>;
  release?(): void;
}

export interface ShadowingPlayerHandle {
  addListener?(
    event: 'playbackStatusUpdate',
    listener: (status: { didJustFinish?: boolean; playbackState?: string; error?: string | null }) => void,
  ): { remove(): void };
  play(): void;
  pause(): void;
  release(): void;
}

export interface EphemeralShadowingDeps {
  requestMicPermission(): Promise<boolean>;
  setAudioMode(mode: { allowsRecording: boolean; playsInSilentMode: boolean; allowsBackgroundRecording?: boolean }): Promise<void>;
  createRecorder(): ShadowingRecorderHandle;
  createPlayer(uri: string): ShadowingPlayerHandle;
  verifyFile(uri: string): Promise<{ exists: boolean; sizeBytes: number }>;
  deleteFile(uri: string): Promise<void>;
  stopSpeech(): Promise<void>;
  stopGlobalPlayback(): void;
  setScopedBusy(owner: object, busy: boolean): void;
  now?: () => number;
}

function defaultDeps(): EphemeralShadowingDeps {
  const loadExpoAudio = () => require('expo-audio') as typeof import('expo-audio');
  const loadAudioService = () => require('./audioService') as typeof import('./audioService');
  const loadFileStorage = () => require('./fileStorage') as typeof import('./fileStorage');
  return {
    requestMicPermission: () => loadAudioService().AudioService.requestMicPermission(),
    setAudioMode: async mode => {
      await loadExpoAudio().setAudioModeAsync(mode);
    },
    createRecorder: () => {
      const expoAudio = loadExpoAudio();
      const options = loadAudioService().resolvePlatformRecordingOptions({
        ...expoAudio.RecordingPresets.HIGH_QUALITY,
        directory: 'cache',
        isMeteringEnabled: false,
      });
      const nativeRecorder = new expoAudio.AudioModule.AudioRecorder(options);
      return {
        get uri() {
          return nativeRecorder.uri;
        },
        prepareToRecordAsync: () => nativeRecorder.prepareToRecordAsync(options),
        record: () => nativeRecorder.record(),
        stop: () => nativeRecorder.stop(),
        release: () => nativeRecorder.release?.(),
      };
    },
    createPlayer: uri => loadExpoAudio().createAudioPlayer(uri),
    verifyFile: uri => loadFileStorage().FileStorageService.verifyRecordedFile(uri),
    deleteFile: uri => loadFileStorage().FileStorageService.deleteFileSafe(uri),
    stopSpeech: () => QuestionSpeechService.stopQuestionSpeech(),
    stopGlobalPlayback: () => loadAudioService().AudioService.stopPlayback(),
    setScopedBusy: (owner, busy) => loadAudioService().AudioService.setScopedRecordingBusy(owner, busy),
  };
}

export interface EphemeralShadowingController {
  snapshot(): ShadowingState;
  subscribe(listener: () => void): () => void;
  startRecording(): Promise<void>;
  stopRecordingAndPlay(): Promise<void>;
  togglePlay(): Promise<void>;
  stopPlaybackOnly(): void;
  cancelRecording(): Promise<void>;
  clear(): Promise<void>;
  handleBackground(): Promise<void>;
  dispose(): void;
}

/** Local-only temporary shadowing recorder using cache storage.
 * Zero network/AI calls, zero DB writes, strict scoped-busy release in finally. */
export function createEphemeralShadowingRecorder(
  overrides?: Partial<EphemeralShadowingDeps>,
): EphemeralShadowingController {
  const deps: EphemeralShadowingDeps = { ...defaultDeps(), ...overrides };
  const now = deps.now ?? Date.now;
  const owner = {};
  const listeners = new Set<() => void>();
  const trackedUris = new Set<string>();

  let state: ShadowingState = { phase: 'idle', elapsedSec: 0, hasRecording: false, error: null };
  let disposed = false;
  let recordGeneration = 0;
  let playGeneration = 0;
  let activeBusyToken: number | null = null;
  let activeRecorder: ShadowingRecorderHandle | null = null;
  let activePlayer: ShadowingPlayerHandle | null = null;
  let playerSub: { remove(): void } | null = null;
  let currentUri: string | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let startedAtMs = 0;
  let starting = false;
  let stopping = false;

  const emit = (patch: Partial<ShadowingState>) => {
    if (disposed) return;
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  };

  const stopTimer = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const acquireBusy = (token: number) => {
    activeBusyToken = token;
    deps.setScopedBusy(owner, true);
  };

  const releaseBusy = (token?: number) => {
    if (activeBusyToken === null) return;
    if (token !== undefined && activeBusyToken !== token) return;
    activeBusyToken = null;
    try {
      deps.setScopedBusy(owner, false);
    } catch {
      // Never block cleanup on scoped-busy release.
    }
  };

  const deleteTrackedUri = async (uri: string | null | undefined) => {
    if (!uri) return;
    trackedUris.delete(uri);
    try {
      await deps.deleteFile(uri);
    } catch {
      // Best-effort temp cache cleanup.
    }
  };

  const deleteAllTrackedUris = async () => {
    const uris = [...trackedUris];
    trackedUris.clear();
    if (currentUri && !uris.includes(currentUri)) uris.push(currentUri);
    currentUri = null;
    await Promise.all(uris.map(uri => deps.deleteFile(uri).catch(() => {})));
  };

  const releasePlayer = () => {
    const sub = playerSub;
    const player = activePlayer;
    playerSub = null;
    activePlayer = null;
    try { sub?.remove(); } catch { /* best-effort */ }
    if (player) {
      try { player.pause(); } catch { /* best-effort */ }
      try { player.release(); } catch { /* best-effort */ }
    }
  };

  const releaseRecorder = async (recorder: ShadowingRecorderHandle | null, shouldDeleteUri: boolean) => {
    if (!recorder) return;
    try {
      await recorder.stop();
    } catch {
      // A recorder that failed to start may throw on stop; still release.
    }
    const uri = recorder.uri;
    if (uri) trackedUris.add(uri);
    try {
      recorder.release?.();
    } catch {
      // Best-effort native release.
    }
    if (shouldDeleteUri && uri) {
      await deleteTrackedUri(uri);
    }
  };

  const stopPlaybackOnly = () => {
    playGeneration++;
    releasePlayer();
    if (!disposed && state.phase === 'playing') {
      emit({ phase: currentUri ? 'recorded' : 'idle', hasRecording: Boolean(currentUri) });
    }
  };

  const playCurrent = async () => {
    const uri = currentUri;
    if (disposed || !uri || activeRecorder) return;
    stopPlaybackOnly();
    const myPlayGen = ++playGeneration;
    try {
      await deps.stopSpeech();
      deps.stopGlobalPlayback();
      if (disposed || myPlayGen !== playGeneration || currentUri !== uri) return;
      await deps.setAudioMode({ allowsRecording: false, playsInSilentMode: true });
      if (disposed || myPlayGen !== playGeneration || currentUri !== uri) return;
      const player = deps.createPlayer(uri);
      activePlayer = player;
      playerSub = player.addListener?.('playbackStatusUpdate', status => {
        if (disposed || myPlayGen !== playGeneration || activePlayer !== player) return;
        const failed = typeof status.error === 'string';
        if (failed || status.didJustFinish || status.playbackState === 'ended') {
          releasePlayer();
          emit({
            phase: currentUri ? 'recorded' : 'idle',
            hasRecording: Boolean(currentUri),
            error: failed ? '녹음을 재생하지 못했어요.' : null,
          });
        }
      }) ?? null;
      emit({ phase: 'playing', hasRecording: true, error: null });
      player.play();
    } catch {
      if (myPlayGen === playGeneration) {
        releasePlayer();
        emit({
          phase: currentUri ? 'recorded' : 'idle',
          hasRecording: Boolean(currentUri),
          error: '녹음을 재생하지 못했어요.',
        });
      }
    }
  };

  const stopRecordingAndPlay = async () => {
    if (stopping || !activeRecorder) return;
    stopping = true;
    const myGen = recordGeneration;
    const busyToken = activeBusyToken ?? undefined;
    const recorder = activeRecorder;
    activeRecorder = null;
    stopTimer();
    let verifiedUri: string | null = null;
    try {
      await recorder.stop();
      const uri = recorder.uri ?? null;
      if (uri) trackedUris.add(uri);
      try { recorder.release?.(); } catch { /* best-effort */ }
      releaseBusy(busyToken);

      if (disposed || myGen !== recordGeneration) {
        await deleteTrackedUri(uri);
        return;
      }
      if (!uri) {
        emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: '녹음된 소리가 없어요. 다시 말해 보세요.' });
        return;
      }
      const checked = await deps.verifyFile(uri);
      if (disposed || myGen !== recordGeneration) {
        await deleteTrackedUri(uri);
        return;
      }
      if (!checked.exists || checked.sizeBytes <= 0) {
        await deleteTrackedUri(uri);
        emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: '녹음된 소리가 없어요. 다시 말해 보세요.' });
        return;
      }
      verifiedUri = uri;
      currentUri = uri;
      emit({ phase: 'recorded', hasRecording: true, error: null });
    } catch {
      const uri = recorder.uri;
      if (uri) trackedUris.add(uri);
      try { recorder.release?.(); } catch { /* best-effort */ }
      await deleteTrackedUri(uri);
      emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: '녹음을 마치지 못했어요. 다시 시도해 주세요.' });
    } finally {
      releaseBusy(busyToken);
      stopping = false;
    }

    if (verifiedUri && !disposed && myGen === recordGeneration) {
      await playCurrent();
    }
  };

  const startRecording = async () => {
    if (disposed || starting || stopping || activeRecorder) return;
    starting = true;
    const myGen = ++recordGeneration;
    let localRecorder: ShadowingRecorderHandle | null = null;
    let startedSuccessfully = false;
    try {
      stopPlaybackOnly();
      if (currentUri) {
        const previous = currentUri;
        currentUri = null;
        await deleteTrackedUri(previous);
      }
      await deps.stopSpeech();
      deps.stopGlobalPlayback();
      if (disposed || myGen !== recordGeneration) return;

      const granted = await deps.requestMicPermission();
      if (disposed || myGen !== recordGeneration) return;
      if (!granted) {
        emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: '마이크 권한을 허용해 주세요.' });
        return;
      }

      acquireBusy(myGen);
      await deps.setAudioMode({
        allowsRecording: true,
        playsInSilentMode: true,
        allowsBackgroundRecording: false,
      });
      if (disposed || myGen !== recordGeneration) return;

      localRecorder = deps.createRecorder();
      activeRecorder = localRecorder;
      await localRecorder.prepareToRecordAsync();
      if (disposed || myGen !== recordGeneration) {
        activeRecorder = null;
        await releaseRecorder(localRecorder, true);
        localRecorder = null;
        return;
      }

      startedAtMs = now();
      localRecorder.record();
      if (localRecorder.uri) trackedUris.add(localRecorder.uri);
      startedSuccessfully = true;
      emit({ phase: 'recording', elapsedSec: 0, hasRecording: false, error: null });

      stopTimer();
      timer = setInterval(() => {
        if (disposed || myGen !== recordGeneration || !activeRecorder) {
          stopTimer();
          return;
        }
        const elapsedSec = Math.max(0, Math.floor((now() - startedAtMs) / 1000));
        emit({ elapsedSec: Math.min(elapsedSec, SHADOWING_MAX_SECONDS) });
        if (elapsedSec >= SHADOWING_MAX_SECONDS) {
          void stopRecordingAndPlay();
        }
      }, 200);
    } catch {
      if (activeRecorder === localRecorder) activeRecorder = null;
      await releaseRecorder(localRecorder, true);
      if (myGen === recordGeneration) {
        emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: '녹음을 시작하지 못했어요. 다시 시도해 주세요.' });
      }
    } finally {
      if (!startedSuccessfully) {
        if (activeRecorder === localRecorder && localRecorder) {
          activeRecorder = null;
          await releaseRecorder(localRecorder, true).catch(() => {});
        }
        releaseBusy(myGen);
      }
      starting = false;
    }
  };

  const cancelRecording = async () => {
    recordGeneration++;
    stopTimer();
    const recorder = activeRecorder;
    activeRecorder = null;
    try {
      await releaseRecorder(recorder, true);
    } finally {
      releaseBusy();
      emit({ phase: currentUri ? 'recorded' : 'idle', elapsedSec: 0, hasRecording: Boolean(currentUri) });
    }
  };

  const clear = async () => {
    recordGeneration++;
    playGeneration++;
    stopTimer();
    releasePlayer();
    const recorder = activeRecorder;
    activeRecorder = null;
    try {
      await releaseRecorder(recorder, true);
    } finally {
      releaseBusy();
      await deleteAllTrackedUris();
      emit({ phase: 'idle', elapsedSec: 0, hasRecording: false, error: null });
    }
  };

  const togglePlay = async () => {
    if (state.phase === 'playing') {
      stopPlaybackOnly();
      return;
    }
    if (currentUri && !activeRecorder) {
      await playCurrent();
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    recordGeneration++;
    playGeneration++;
    stopTimer();
    releasePlayer();
    const recorder = activeRecorder;
    activeRecorder = null;
    releaseBusy();
    if (recorder) {
      void releaseRecorder(recorder, true).finally(() => {
        void deleteAllTrackedUris();
      });
    } else {
      void deleteAllTrackedUris();
    }
    listeners.clear();
  };

  return {
    snapshot: () => state,
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    startRecording,
    stopRecordingAndPlay,
    togglePlay,
    stopPlaybackOnly,
    cancelRecording,
    clear,
    handleBackground: clear,
    dispose,
  };
}
