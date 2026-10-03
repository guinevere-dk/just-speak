import { NotePlayback, NotePlaybackState, NoteAudioStatus, NoteAudioPlayer } from '../src/services/notePlayback';
const deferred = <T>() => { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function fixture() {
  const states: NotePlaybackState[] = [];
  const listeners = new Set<(status: NoteAudioStatus) => void>();
  const player = {
    playing: true,
    currentStatus: { playbackState: 'ready', didJustFinish: false, error: null as string | null },
    pause: jest.fn(), release: jest.fn(),
    addListener: jest.fn((_event: 'playbackStatusUpdate', listener: (status: NoteAudioStatus) => void) => {
      listeners.add(listener); return { remove: jest.fn(() => listeners.delete(listener)) };
    }),
  };
  const emit = (status: NoteAudioStatus) => { player.currentStatus = status; [...listeners].forEach(listener => listener(status)); };
  const deps = { speak: jest.fn(async (_: string) => {}), stopSpeech: jest.fn(async () => {}), play: jest.fn(async (_: string, beforeLoad: (player: NoteAudioPlayer) => boolean) => { beforeLoad(player); return player; }), stopAudio: jest.fn() };
  return { states, player, deps, emit, listeners, playback: new NotePlayback(deps, s => states.push(s)) };
}
test('known missing file differs from unknown failure; only another press retries', async () => {
  const f = fixture(); f.deps.play.mockRejectedValueOnce(new Error('FILE_MISSING_ON_DISK'));
  await f.playback.toggle('original', 'saved'); expect(f.states.at(-1)?.error).toBe('녹음 파일을 기기에서 찾을 수 없어요.');
  f.playback.poll(); expect(f.deps.play).toHaveBeenCalledTimes(1);
  f.deps.play.mockRejectedValueOnce(new Error('PRIVATE_ERROR'));
  await f.playback.toggle('original', 'saved'); expect(f.states.at(-1)?.error).toContain('다시 눌러');
  expect(JSON.stringify(f.states)).not.toContain('PRIVATE_ERROR');
  await f.playback.toggle('original', 'saved'); expect(f.deps.play).toHaveBeenCalledTimes(3);
});
test('rapid presses start once; cancellation disposes late player without reviving UI', async () => {
  const f = fixture(), hold = deferred<typeof f.player>(); f.deps.play.mockImplementation((_uri, beforeLoad) => hold.promise.then(player => { beforeLoad(player); return player; }));
  const pending = f.playback.toggle('original', 'saved'); await Promise.resolve();
  await f.playback.toggle('original', 'saved'); f.playback.cancel();
  hold.resolve(f.player); await pending;
  expect(f.deps.play).toHaveBeenCalledTimes(1); expect(f.player.pause).toHaveBeenCalled(); expect(f.player.release).toHaveBeenCalled();
  expect(f.states.at(-1)).toEqual({ kind: null, error: null });
});
test('late rejection and speech event after record/navigation cancellation are ignored', async () => {
  const f = fixture(), hold = deferred<void>(); f.deps.speak.mockReturnValue(hold.promise);
  const pending = f.playback.toggle('script', 'exact stored script'); await Promise.resolve();
  f.playback.cancel(); hold.reject(new Error('late')); await pending; f.playback.speechState('error');
  expect(f.states.at(-1)).toEqual({ kind: null, error: null });
});
test('speech error event is visible; stopping and completion never retry', async () => {
  const f = fixture(); await f.playback.toggle('script', 'stored'); f.playback.speechState('error');
  expect(f.states.at(-1)?.error).toContain('대본을 읽지 못'); expect(f.deps.speak).toHaveBeenCalledTimes(1);
  await f.playback.toggle('original', 'saved'); f.player.playing = false; f.player.currentStatus.playbackState = 'ended'; f.playback.poll();
  expect(f.states.at(-1)).toEqual({ kind: null, error: null }); expect(f.deps.play).toHaveBeenCalledTimes(1);
});

test('native stop idle while starting speech does not swallow the new speech state', async () => {
  const f = fixture(), hold = deferred<void>(); f.deps.speak.mockReturnValue(hold.promise);
  const pending = f.playback.toggle('script', 'stored'); await Promise.resolve();
  f.playback.speechState('idle'); f.playback.speechState('speaking');
  expect(f.states.at(-1)?.kind).toBe('script');
  hold.resolve(); await pending; f.playback.speechState('idle');
  expect(f.states.at(-1)?.kind).toBeNull();
});

test.each(['script', 'original'] as const)('second %s toggle cancels the advertised Stop while native start is pending', async kind => {
  const f = fixture(), speech = deferred<void>(), audio = deferred<typeof f.player>();
  if (kind === 'script') f.deps.speak.mockReturnValue(speech.promise);
  else f.deps.play.mockImplementation((_uri, beforeLoad) => audio.promise.then(player => { beforeLoad(player); return player; }));
  const pending = f.playback.toggle(kind, 'stored'); await Promise.resolve();
  expect(f.states.at(-1)?.kind).toBe(kind);
  const stopsBefore = f.deps.stopSpeech.mock.calls.length;
  await f.playback.toggle(kind, 'stored');
  expect(f.deps.stopSpeech).toHaveBeenCalledTimes(stopsBefore + 1);
  expect(f.states.at(-1)).toEqual({ kind: null, error: null });
  if (kind === 'script') speech.resolve(); else audio.resolve(f.player);
  await pending;
  expect(f.states.at(-1)).toEqual({ kind: null, error: null });
  if (kind === 'original') expect(f.player.release).toHaveBeenCalledTimes(1);
});

test('slow first-load polling retains Stop through idle/loading until playing and second tap stops instead of restarting', async () => {
  const f = fixture(), hold = deferred<typeof f.player>();
  f.player.playing = false; f.player.currentStatus.playbackState = 'idle';
  f.deps.play.mockImplementation((_uri, beforeLoad) => hold.promise.then(player => { beforeLoad(player); return player; }));
  const pending = f.playback.toggle('original', 'synthetic-108.9-seconds'); await Promise.resolve();
  for (let i = 0; i < 8; i++) f.playback.poll();
  expect(f.states.at(-1)?.kind).toBe('original');
  hold.resolve(f.player); await pending;
  for (let i = 0; i < 8; i++) f.playback.poll();
  expect(f.states.at(-1)?.kind).toBe('original'); expect(f.deps.play).toHaveBeenCalledTimes(1);
  f.player.currentStatus.playbackState = 'ready'; f.player.playing = true; f.playback.poll();
  expect(f.states.at(-1)?.kind).toBe('original');
  const stops = f.deps.stopAudio.mock.calls.length;
  await f.playback.toggle('original', 'synthetic-108.9-seconds');
  expect(f.deps.play).toHaveBeenCalledTimes(1); expect(f.deps.stopAudio).toHaveBeenCalledTimes(stops + 1);
  expect(f.states.at(-1)).toEqual({ kind: null, error: null }); expect(f.listeners.size).toBe(0);
});
test('pause and rebuffer after playing keep the same cancellable player; no completion or automatic retry', async () => {
  const f = fixture(); await f.playback.toggle('original', 'stored');
  f.player.playing = false;
  for (const playbackState of ['ready', 'buffering', 'idle', 'ready']) {
    f.emit({ playbackState, didJustFinish: false, error: null }); f.playback.poll();
    expect(f.states.at(-1)?.kind).toBe('original');
  }
  await f.playback.toggle('original', 'stored'); expect(f.deps.play).toHaveBeenCalledTimes(1);
  expect(f.states.at(-1)).toEqual({ kind: null, error: null });
});
test.each(['event-finish', 'polled-ended'] as const)('%s ends and cleans up exactly once', async mode => {
  const f = fixture(); await f.playback.toggle('original', 'stored');
  const stops = f.deps.stopAudio.mock.calls.length;
  if (mode === 'event-finish') f.emit({ playbackState: 'ready', didJustFinish: true, error: null });
  else { f.player.currentStatus.playbackState = 'ended'; f.playback.poll(); }
  f.playback.poll(); expect(f.states.at(-1)).toEqual({ kind: null, error: null });
  expect(f.listeners.size).toBe(0); expect(f.deps.stopAudio).toHaveBeenCalledTimes(stops + 1);
});
test('native error event is shown without leaking details or retry; late old-player events cannot clear a newer player', async () => {
  const f = fixture(); await f.playback.toggle('original', 'old');
  const stale = f.player.addListener.mock.calls[0][1];
  f.emit({ playbackState: 'idle', didJustFinish: false, error: 'PRIVATE_NATIVE_DETAIL' });
  expect(f.states.at(-1)?.error).toContain('다시 눌러');
  expect(JSON.stringify(f.states)).not.toContain('PRIVATE_NATIVE_DETAIL'); expect(f.deps.play).toHaveBeenCalledTimes(1);
  f.player.currentStatus = { playbackState: 'ready', didJustFinish: false, error: null };
  await f.playback.toggle('original', 'new');
  stale({ playbackState: 'ended', didJustFinish: true, error: 'late' }); f.playback.poll();
  expect(f.states.at(-1)).toEqual({ kind: 'original', error: null }); expect(f.listeners.size).toBe(1);
});
test('released or inaccessible status fails safely and offers only a user-driven retry', async () => {
  const f = fixture(); await f.playback.toggle('original', 'stored');
  Object.defineProperty(f.player, 'currentStatus', { get() { throw new Error('RELEASED_NATIVE_DETAIL'); } });
  expect(() => f.playback.poll()).not.toThrow(); f.playback.poll();
  expect(f.states.at(-1)?.error).toContain('다시 눌러'); expect(f.listeners.size).toBe(0);
  expect(f.deps.play).toHaveBeenCalledTimes(1); expect(JSON.stringify(f.states)).not.toContain('RELEASED_NATIVE_DETAIL');
});
test('cancel removes status subscription and ignores a callback already queued before note/record navigation', async () => {
  const f = fixture(); await f.playback.toggle('original', 'stored');
  const stale = f.player.addListener.mock.calls[0][1]; f.playback.cancel();
  stale({ playbackState: 'idle', didJustFinish: false, error: 'late' }); f.playback.poll();
  expect(f.listeners.size).toBe(0); expect(f.states.at(-1)).toEqual({ kind: null, error: null });
});

test('error emitted during preparation before play returns is captured even when later snapshot discards error', async () => {
  const f = fixture();
  f.deps.play.mockImplementation(async (_uri, beforeLoad) => {
    expect(beforeLoad(f.player)).toBe(true);
    f.emit({ playbackState: 'idle', didJustFinish: false, error: 'EARLY_DECODER_ERROR' });
    // Installed native currentStatus returns null for error even after the one-shot error event.
    f.player.currentStatus = { playbackState: 'idle', didJustFinish: false, error: null };
    return f.player;
  });
  await f.playback.toggle('original', 'synthetic-invalid-decoder'); f.playback.poll();
  expect(f.states.at(-1)?.kind).toBeNull(); expect(f.states.at(-1)?.error).toContain('다시 눌러');
  expect(f.listeners.size).toBe(0); expect(f.deps.play).toHaveBeenCalledTimes(1);
});
