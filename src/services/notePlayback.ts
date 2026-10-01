/** Owns note playback only; retries happen exclusively on another user press. */
export type NotePlaybackState = { kind: 'script' | 'original' | null; error: string | null };
export interface NotePlaybackDependencies {
  speak(text: string): Promise<void>;
  stopSpeech(): Promise<void>;
  play(uri: string): Promise<{ playing: boolean; pause(): void; release(): void }>;
  stopAudio(): void;
}
export class NotePlayback {
  private generation = 0;
  private busy = false;
  private kind: NotePlaybackState['kind'] = null;
  private player: Awaited<ReturnType<NotePlaybackDependencies['play']>> | null = null;
  constructor(private deps: NotePlaybackDependencies, private publish: (state: NotePlaybackState) => void) {}
  cancel() {
    this.generation++; this.kind = null; this.player = null;
    this.deps.stopAudio(); void this.deps.stopSpeech();
    this.publish({ kind: null, error: null });
  }
  speechState(state: 'idle' | 'speaking' | 'error') {
    if (this.kind !== 'script') return;
    if (state === 'error') { this.kind = null; this.publish({ kind: null, error: '대본을 읽지 못했어요. 대본 듣기를 다시 눌러 주세요.' }); }
    else if (state === 'idle' && !this.busy) { this.kind = null; this.publish({ kind: null, error: null }); }
  }
  poll() {
    if (this.kind === 'original' && this.player && !this.player.playing) {
      this.player = null; this.kind = null; this.publish({ kind: null, error: null });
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
        const player = await this.deps.play(value);
        if (generation !== this.generation) {
          try { player.pause(); player.release(); } catch { /* best-effort stale player cleanup */ }
          return;
        }
        this.player = player;
      }
    } catch (error) {
      if (generation !== this.generation) return;
      this.kind = null; this.player = null;
      this.publish({ kind: null, error: kind === 'script'
        ? '대본을 읽지 못했어요. 대본 듣기를 다시 눌러 주세요.'
        : error instanceof Error && error.message === 'FILE_MISSING_ON_DISK'
          ? '녹음 파일을 기기에서 찾을 수 없어요.'
          : '녹음을 재생하지 못했어요. 내 녹음 듣기를 다시 눌러 주세요.' });
    } finally { this.busy = false; }
  }
}
