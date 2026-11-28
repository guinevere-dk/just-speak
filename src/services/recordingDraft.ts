import { AudioAsset } from '../domain/types';
import { RECORDING_AUTO_STOP_SECONDS } from '../config/recordingLimits';

export type RecordingPhase = 'ready' | 'starting' | 'recording' | 'paused' | 'stopping' | 'recorded';
export interface RecordingPort {
  getRecordingState?(): {durationMillis:number;metering?:number;isRecording:boolean;canRecord:boolean;hasError:boolean};
  authorizePlayback?(asset:AudioAsset):Promise<AudioAsset>;
  startRecording(): Promise<void>;
  pauseRecording(): Promise<void>;
  resumeRecording(): Promise<void>;
  discardRecording(): Promise<void>;
  stopRecordingAndVerify(category: AudioAsset['category']): Promise<AudioAsset>;
  stopPlayback(): void;
}
export interface DraftState {
  phase: RecordingPhase;
  asset: AudioAsset | null;
  committed: boolean;
  scriptWasVisibleDuringRecording: boolean;
}
export type LeaveGuard = () => Promise<boolean>;
export type RegisterLeaveGuard = (guard: LeaveGuard | null) => void;

/** One microphone owner and one replaceable draft. Saved recordings are never cleanup targets. */
export class RecordingDraft {
  private state: DraftState = { phase: 'ready', asset: null, committed: false, scriptWasVisibleDuringRecording: false };
  private listeners = new Set<() => void>();
  private pending: Promise<unknown> | null = null;
  private confirming = false;
  private generation = 0;
  private ownsRecorder = false;
  private previousVisibility: boolean | null = null;
  constructor(private audio: RecordingPort, private remove: (uri: string) => Promise<void>, private category: AudioAsset['category']) {}
  recordingStatus = () => this.audio.getRecordingState?.();
  authorizePlayback = (asset:AudioAsset) => this.audio.authorizePlayback?.(asset) ?? Promise.resolve(asset);
  snapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<DraftState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach(fn => fn()); }
  private async run(work: () => Promise<void>) {
    if (this.pending) return;
    const promise = work(); this.pending = promise;
    try { await promise; } finally { if (this.pending === promise) this.pending = null; }
  }
  async start(scriptVisible = false, beforeStart?: () => Promise<void>) {
    if (this.pending || !['ready', 'recorded'].includes(this.state.phase)) return;
    await this.run(async () => {
      this.update({ phase: 'starting' });
      this.audio.stopPlayback();
      this.previousVisibility = this.state.scriptWasVisibleDuringRecording;
      try {
        await beforeStart?.();
        this.ownsRecorder = true;
        await this.audio.startRecording();
        this.update({ phase: 'recording', scriptWasVisibleDuringRecording: scriptVisible });
      } catch (e) { this.ownsRecorder = false; this.update({ phase: this.state.asset ? 'recorded' : 'ready' }); this.previousVisibility = null; throw e; }
    });
  }
  showScript(visible: boolean) {
    if (visible && this.state.phase === 'recording') this.update({ scriptWasVisibleDuringRecording: true });
  }
  async pause() {
    if (this.pending || this.state.phase !== 'recording') return;
    await this.run(async () => {
      await this.audio.pauseRecording(); this.update({ phase: 'paused' });
    });
  }
  async resume(scriptVisible = false) {
    if (this.pending || this.state.phase !== 'paused') return;
    await this.run(async () => {
      await this.audio.resumeRecording();
      this.update({ phase: 'recording', scriptWasVisibleDuringRecording: this.state.scriptWasVisibleDuringRecording || scriptVisible });
    });
  }
  async stop() {
    if (this.pending || !['recording', 'paused'].includes(this.state.phase)) return;
    await this.run(async () => {
      this.update({ phase: 'stopping' });
      try {
        const asset = await this.audio.stopRecordingAndVerify(this.category);
        this.ownsRecorder = false; this.previousVisibility = null;
        const old = this.state;
        this.update({ phase: 'recorded', asset, committed: false });
        if (old.asset && !old.committed && old.asset.file_uri !== asset.file_uri) await this.remove(old.asset.file_uri);
      } catch (e) {
        await this.audio.discardRecording();
        this.ownsRecorder = false;
        this.update({ phase: this.state.asset ? 'recorded' : 'ready', scriptWasVisibleDuringRecording: this.previousVisibility ?? false });
        this.previousVisibility = null;
        throw e;
      }
    });
  }
  /** Finalize the recorder's original file at the UI limit; never trim it. */
  async autoStop(durationMillis: number): Promise<boolean> {
    if (!Number.isFinite(durationMillis) || durationMillis < RECORDING_AUTO_STOP_SECONDS * 1000
      || !['recording','paused'].includes(this.state.phase)) return false;
    this.generation++; // An open stop/leave confirmation must not resume this recording.
    if (this.pending) await this.pending.catch(() => {});
    if (!['recording','paused'].includes(this.state.phase)) return false;
    await this.stop();
    return this.snapshot().phase === 'recorded';
  }
  markCommitted() { this.update({ committed: true }); }
  /** Background/lock/permission/focus interruption: pause, never auto-resume on foreground. */
  async interrupt() {
    this.generation++;
    if (this.pending) await this.pending.catch(() => {});
    if (this.state.phase === 'recording') {
      try { await this.pause(); } catch { await this.cancelReplacement(); }
    }
  }
  async cancelReplacement() {
    if (this.pending) await this.pending.catch(() => {});
    if (this.ownsRecorder) await this.audio.discardRecording();
    this.ownsRecorder = false;
    this.update({ phase: this.state.asset ? 'recorded' : 'ready', scriptWasVisibleDuringRecording: this.previousVisibility ?? this.state.scriptWasVisibleDuringRecording });
    this.previousVisibility = null;
  }
  /** expo-audio Android auto-resumes paused recorders on foreground: finalize instead. No auto-count. */
  async background(stillBackground: () => boolean = () => true) {
    this.generation++;
    if (this.pending) await this.pending.catch(() => {});
    // Android's permission dialog briefly backgrounds the activity during initial start.
    if (!stillBackground()) return;
    if (this.ownsRecorder && ['recording','paused'].includes(this.state.phase)) {
      try { await this.stop(); } catch { /* stop preserves an older usable draft. */ }
    }
  }
  async discard() {
    await this.cancelReplacement(); this.audio.stopPlayback();
    const old = this.state;
    this.update({ phase: 'ready', asset: null, committed: false, scriptWasVisibleDuringRecording: false });
    if (old.asset && !old.committed) await this.remove(old.asset.file_uri);
  }
  async requestLeave(confirm: () => Promise<boolean>, scriptVisible = false): Promise<boolean> {
    if (this.confirming) return false;
    this.confirming = true;
    const generation = this.generation;
    try {
      if (this.pending) await this.pending.catch(() => {});
      const wasActive = this.state.phase === 'recording';
      const hasSession = wasActive || this.state.phase === 'paused';
      if (wasActive) {
        try { await this.pause(); } catch { await this.cancelReplacement(); return false; }
      }
      if (hasSession || (this.state.asset && !this.state.committed)) {
        if (!await confirm()) {
          if (wasActive && generation === this.generation) await this.resume(scriptVisible);
          return false;
        }
        await this.discard();
      }
      this.audio.stopPlayback();
      return true;
    } finally { this.confirming = false; }
  }
  async requestStop(confirm: () => Promise<boolean>, scriptVisible: boolean | (() => boolean) = false): Promise<boolean> {
    if (this.confirming) return false;
    this.confirming = true;
    const generation = this.generation;
    try {
      if (this.pending) await this.pending.catch(() => {});
      const wasActive = this.state.phase === 'recording';
      if (!wasActive && this.state.phase !== 'paused') return false;
      if (wasActive) {
        try { await this.pause(); } catch { await this.cancelReplacement(); return false; }
      }
      const shouldFinalize = await confirm();
      if (shouldFinalize) {
        if (generation !== this.generation || this.state.phase !== 'paused') return false;
        await this.stop();
        return this.snapshot().phase === 'recorded';
      } else {
        if (wasActive && generation === this.generation) {
          await this.resume(typeof scriptVisible === 'function' ? scriptVisible() : scriptVisible);
        }
        return false;
      }
    } finally { this.confirming = false; }
  }
}
