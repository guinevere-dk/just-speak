import type { AudioStatus } from 'expo-audio';

export type NoteAudioStatus = Pick<AudioStatus, 'playbackState' | 'didJustFinish' | 'error'>;
export interface NoteAudioPlayer {
  readonly currentStatus: NoteAudioStatus;
  addListener(event: 'playbackStatusUpdate', listener: (status: NoteAudioStatus) => void): { remove(): void };
  pause(): void;
  release(): void;
}

/** Owns note playback only; retries happen exclusively on another user press. */
export type NotePlaybackState = { kind: 'script' | 'original' | null; error: string | null };
export interface NotePlaybackDependencies {
  speak(text: string): Promise<void>;
  stopSpeech(): Promise<void>;
  play(uri: string, beforeLoad: (player: NoteAudioPlayer) => boolean, canStart: () => boolean): Promise<NoteAudioPlayer>;
  stopAudio(player: NoteAudioPlayer): void;
}
export class NotePlayback {
  private generation = 0;
  private busy = false;
  private kind: NotePlaybackState['kind'] = null;
  private player: Awaited<ReturnType<NotePlaybackDependencies['play']>> | null = null;
  private statusSubscription: { remove(): void } | null = null;
  constructor(private deps: NotePlaybackDependencies, private publish: (state: NotePlaybackState) => void) {}
  private detachPlayer() {
    const subscription = this.statusSubscription;
    this.statusSubscription = null; this.player = null;
    try { subscription?.remove(); } catch { /* best-effort listener cleanup */ }
  }
  cancel() {
    const player = this.player;
    this.generation++; this.kind = null; this.detachPlayer();
    if (player) this.deps.stopAudio(player); void this.deps.stopSpeech();
    this.publish({ kind: null, error: null });
  }
  speechState(state: 'idle' | 'speaking' | 'error') {
    if (this.kind !== 'script') return;
    if (state === 'error') { this.kind = null; this.publish({ kind: null, error: '대본을 읽지 못했어요. 대본 듣기를 다시 눌러 주세요.' }); }
    else if (state === 'idle' && !this.busy) { this.kind = null; this.publish({ kind: null, error: null }); }
  }
  private audioStatus(player: NoteAudioPlayer, generation: number, status: NoteAudioStatus) {
    if (generation !== this.generation || player !== this.player || this.kind !== 'original') return;
    const failed = typeof status.error === 'string';
    if (!failed && !status.didJustFinish && status.playbackState !== 'ended') return;
    // playing=false also describes preparation, buffering and pause, never completion by itself.
    this.detachPlayer(); this.kind = null; this.deps.stopAudio(player);
    this.publish({ kind: null, error: failed ? '녹음을 재생하지 못했어요. 내 녹음 듣기를 다시 눌러 주세요.' : null });
  }
  poll() {
    const player = this.player, generation = this.generation;
    if (this.kind !== 'original' || !player) return;
    try { this.audioStatus(player, generation, player.currentStatus); }
    catch {
      this.audioStatus(player, generation, { playbackState: 'unknown', didJustFinish: false, error: 'STATUS_UNAVAILABLE' });
    }
  }
  async toggle(kind: 'script' | 'original', value: string) {
    if (this.kind === kind) { this.cancel(); return; }
    if (this.busy) return;
    this.cancel(); const generation = this.generation; this.busy = true;
    try {
      await this.deps.stopSpeech();
      if (generation !== this.generation) return;
      this.kind = kind; this.publish({ kind, error: null });
      if (kind === 'script') {
        await this.deps.speak(value);
        // Shared speech cancellation invalidates native queued starts. Do not stop a newer caller here.
        if (generation !== this.generation) return;
      }
      else {
        const player = await this.deps.play(value, player => {
          if (generation !== this.generation || this.kind !== 'original') return false;
          this.player = player;
          const subscription = player.addListener('playbackStatusUpdate', status => this.audioStatus(player, generation, status));
          if (generation !== this.generation || player !== this.player || this.kind !== 'original') {
            try { subscription.remove(); } catch { /* best-effort listener cleanup */ }
            return false;
          }
          this.statusSubscription = subscription;
          return true;
        }, () => generation === this.generation && this.kind === 'original');
        if (generation !== this.generation) {
          try { player.pause(); player.release(); } catch { /* best-effort stale player cleanup */ }
          return;
        }
        // Terminal events during preparation have already detached the player; never reattach it.
        this.poll();
      }
    } catch (error) {
      if (generation !== this.generation) return;
      const player = this.player;
      this.kind = null; this.detachPlayer();
      if (kind === 'original' && player) this.deps.stopAudio(player);
      this.publish({ kind: null, error: kind === 'script'
        ? '대본을 읽지 못했어요. 대본 듣기를 다시 눌러 주세요.'
        : error instanceof Error && error.message === 'FILE_MISSING_ON_DISK'
          ? '녹음 파일을 기기에서 찾을 수 없어요.'
          : '녹음을 재생하지 못했어요. 내 녹음 듣기를 다시 눌러 주세요.' });
    } finally { this.busy = false; }
  }
}
