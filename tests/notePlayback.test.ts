import { NotePlayback, NotePlaybackState } from '../src/services/notePlayback';
const deferred = <T>() => { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function fixture() {
  const states: NotePlaybackState[] = [];
  const player = { playing: true, pause: jest.fn(), release: jest.fn() };
  const deps = { speak: jest.fn(async (_: string) => {}), stopSpeech: jest.fn(async () => {}), play: jest.fn(async (_: string) => player), stopAudio: jest.fn() };
  return { states, player, deps, playback: new NotePlayback(deps, s => states.push(s)) };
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
  const f = fixture(), hold = deferred<typeof f.player>(); f.deps.play.mockReturnValue(hold.promise);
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
  await f.playback.toggle('original', 'saved'); f.player.playing = false; f.playback.poll();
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
  else f.deps.play.mockReturnValue(audio.promise);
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
