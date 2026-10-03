import { AudioService } from '../src/services/audioService';
import { NotePlayback, NotePlaybackState } from '../src/services/notePlayback';
import { createAudioPlayer, setAudioModeAsync, AudioModule } from 'expo-audio';
import { FileStorageService } from '../src/services/fileStorage';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('../src/services/fileStorage', () => ({ FileStorageService: { checkFileExists: jest.fn(async () => true) } }));
jest.mock('../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(async () => {}) } }));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}),
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })), requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  AudioModule: { AudioRecorder: jest.fn(() => ({ prepareToRecordAsync: jest.fn(async () => {}), record: jest.fn(), stop: jest.fn(async () => {}), release: jest.fn(), uri: null })) },
  RecordingPresets: { HIGH_QUALITY: {} } }));

function nativeFixture(earlyError = false) {
  const trace: string[] = [];
  let listener: ((status: any) => void) | null = null;
  const player = {
    currentStatus: { playbackState: 'idle', didJustFinish: false, error: null },
    addListener: jest.fn((_event, callback) => { trace.push('subscribe'); listener = callback; return { remove: jest.fn(() => { trace.push('unsubscribe'); listener = null; }) }; }),
    replace: jest.fn((_uri: string) => {
      trace.push('prepare');
      if (earlyError) listener?.({ playbackState: 'idle', didJustFinish: false, error: 'EARLY_NATIVE_DECODER_DETAIL' });
    }),
    play: jest.fn(() => trace.push('play')), pause: jest.fn(), release: jest.fn(),
  };
  (createAudioPlayer as jest.Mock).mockImplementation(source => {
    trace.push(source === null ? 'construct-empty' : 'construct-with-source');
    if (source !== null) player.replace(source); // Installed native constructor calls setMediaSource -> prepare.
    return player;
  });
  return { trace, player };
}
beforeEach(() => { jest.clearAllMocks(); });
afterEach(async () => { AudioService.stopPlayback(); await AudioService.discardRecording(); });
test('actual service note path subscribes before preparation/play and catches an early one-shot decoder error', async () => {
  const f = nativeFixture(true), states: NotePlaybackState[] = [];
  const playback = new NotePlayback({ speak: jest.fn(), stopSpeech: jest.fn(async () => {}),
    play: (uri, beforeLoad, canStart) => AudioService.playAudio(uri, beforeLoad, canStart), stopAudio: player => AudioService.stopPlayback(player) }, state => states.push(state));
  await playback.toggle('original', 'file:///synthetic-invalid.m4a');
  expect(f.trace).toEqual(['construct-empty', 'subscribe', 'prepare', 'unsubscribe']);
  expect(f.player.play).not.toHaveBeenCalled(); expect(f.player.release).toHaveBeenCalledTimes(1);
  expect(f.player.currentStatus.error).toBeNull(); // No snapshot can recover this event.
  playback.poll(); expect(states.at(-1)?.error).toContain('다시 눌러');
  expect(JSON.stringify(states)).not.toContain('EARLY_NATIVE_DECODER_DETAIL');
});
test('healthy note startup retains Stop while unready; next press stops without another player', async () => {
  const f = nativeFixture(), states: NotePlaybackState[] = [];
  const playback = new NotePlayback({ speak: jest.fn(), stopSpeech: jest.fn(async () => {}),
    play: (uri, beforeLoad, canStart) => AudioService.playAudio(uri, beforeLoad, canStart), stopAudio: player => AudioService.stopPlayback(player) }, state => states.push(state));
  await playback.toggle('original', 'file:///synthetic-long.m4a'); playback.poll();
  expect(f.trace).toEqual(['construct-empty', 'subscribe', 'prepare', 'play']);
  expect(states.at(-1)?.kind).toBe('original');
  await playback.toggle('original', 'file:///synthetic-long.m4a');
  expect(createAudioPlayer).toHaveBeenCalledTimes(1); expect(f.player.release).toHaveBeenCalledTimes(1);
  expect(states.at(-1)).toEqual({ kind: null, error: null });
});
test('cancel during awaited file check rejects setup before any source prepares or plays', async () => {
  const f = nativeFixture(); let release!: (exists: boolean) => void;
  (FileStorageService.checkFileExists as jest.Mock).mockImplementationOnce(() => new Promise<boolean>(resolve => { release = resolve; }));
  let cancelled = false;
  const pending = AudioService.playAudio('file:///synthetic.m4a', () => !cancelled, () => !cancelled);
  cancelled = true; release(true);
  await expect(pending).rejects.toThrow('PLAYBACK_CANCELLED');
  expect(f.trace).toEqual([]); expect(f.player.replace).not.toHaveBeenCalled(); expect(f.player.play).not.toHaveBeenCalled();
  expect(f.player.release).not.toHaveBeenCalled();
});
test('existing one-argument shared playback callers retain their source construction and play behavior', async () => {
  const f = nativeFixture(); await AudioService.playAudio('file:///legacy.m4a');
  expect(createAudioPlayer).toHaveBeenCalledWith('file:///legacy.m4a');
  expect(f.trace).toEqual(['construct-with-source', 'prepare', 'play']);
});

const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const deferred = <T>() => { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function controller(states: NotePlaybackState[] = []) {
  return new NotePlayback({ speak: jest.fn(), stopSpeech: jest.fn(async () => {}),
    play: (uri, beforeLoad, canStart) => AudioService.playAudio(uri, beforeLoad, canStart),
    stopAudio: player => AudioService.stopPlayback(player) }, state => states.push(state));
}
test.each(['resolve', 'reject'] as const)('cancelled deferred file check (%s) cannot stop a newer player or change its mode', async outcome => {
  const hold = deferred<boolean>(); (FileStorageService.checkFileExists as jest.Mock).mockReturnValueOnce(hold.promise);
  const note = controller(), old = note.toggle('original', 'file:///old.m4a'); await flush(); note.cancel();
  const newer = nativeFixture(); await AudioService.playAudio('file:///new.m4a');
  const modeCalls = (setAudioModeAsync as jest.Mock).mock.calls.length;
  if (outcome === 'resolve') hold.resolve(true); else hold.reject(new Error('OLD_FILE_CHECK_ERROR'));
  await old;
  expect(createAudioPlayer).toHaveBeenCalledTimes(1); expect(newer.player.play).toHaveBeenCalledTimes(1);
  expect(newer.player.pause).not.toHaveBeenCalled(); expect(newer.player.release).not.toHaveBeenCalled();
  expect(setAudioModeAsync).toHaveBeenCalledTimes(modeCalls);
});
test('a newer ordinary request owns playback even if an older uncancelled file check resolves last', async () => {
  const hold = deferred<boolean>(); (FileStorageService.checkFileExists as jest.Mock).mockReturnValueOnce(hold.promise);
  const older = AudioService.playAudio('file:///old.m4a'); const rejected = expect(older).rejects.toThrow('PLAYBACK_CANCELLED');
  const newer = nativeFixture(); await AudioService.playAudio('file:///new.m4a'); hold.resolve(true); await rejected;
  expect(createAudioPlayer).toHaveBeenCalledTimes(1); expect(newer.player.release).not.toHaveBeenCalled();
});
test('cancelled deferred file check cannot change mode or create playback after practice starts', async () => {
  const hold = deferred<boolean>(); (FileStorageService.checkFileExists as jest.Mock).mockReturnValueOnce(hold.promise);
  nativeFixture(); const note = controller(), old = note.toggle('original', 'file:///old.m4a'); await flush(); note.cancel();
  await AudioService.startRecording(); const recorder = (AudioModule.AudioRecorder as jest.Mock).mock.results.at(-1)?.value;
  const calls = (setAudioModeAsync as jest.Mock).mock.calls.length;
  hold.resolve(true); await old;
  expect(setAudioModeAsync).toHaveBeenCalledTimes(calls); expect(createAudioPlayer).not.toHaveBeenCalled();
  expect(recorder.record).toHaveBeenCalledTimes(1); expect(recorder.stop).not.toHaveBeenCalled();
});
test('cancelled mode await cannot create/assign a player ahead of a newer queued playback', async () => {
  const mode = deferred<void>(); (setAudioModeAsync as jest.Mock).mockReturnValueOnce(mode.promise);
  const note = controller(), old = note.toggle('original', 'file:///old.m4a'); await flush(); note.cancel();
  const newer = nativeFixture(); const next = AudioService.playAudio('file:///new.m4a'); await flush();
  expect(createAudioPlayer).not.toHaveBeenCalled(); mode.resolve(); await Promise.all([old, next]);
  expect(createAudioPlayer).toHaveBeenCalledTimes(1); expect(createAudioPlayer).toHaveBeenCalledWith('file:///new.m4a');
  expect(newer.player.release).not.toHaveBeenCalled(); expect(newer.player.play).toHaveBeenCalledTimes(1);
});
test('practice mode waits behind an already-issued playback mode; stale playback cannot override it or create a player', async () => {
  const mode = deferred<void>(), applied: boolean[] = [];
  (setAudioModeAsync as jest.Mock).mockImplementationOnce(async options => { await mode.promise; applied.push(options.allowsRecording); });
  (setAudioModeAsync as jest.Mock).mockImplementationOnce(async options => { applied.push(options.allowsRecording); });
  nativeFixture(); const note = controller(), old = note.toggle('original', 'file:///old.m4a'); await flush(); note.cancel();
  const practice = AudioService.startRecording(); await flush();
  expect(AudioModule.AudioRecorder).not.toHaveBeenCalled();
  await expect(AudioService.playAudio('file:///competing.m4a')).rejects.toThrow('RECORDING_IN_PROGRESS');
  mode.resolve(); await Promise.all([old, practice]);
  expect(applied).toEqual([false, true]); expect(createAudioPlayer).not.toHaveBeenCalled();
  const recorder = (AudioModule.AudioRecorder as jest.Mock).mock.results.at(-1)?.value;
  expect(recorder.record).toHaveBeenCalledTimes(1);
});
test('old note cleanup and late status callback do not stop or release a newer owner', async () => {
  const states: NotePlaybackState[] = [], oldPlayer = nativeFixture(); const note = controller(states);
  await note.toggle('original', 'file:///old.m4a'); const callback = oldPlayer.player.addListener.mock.calls[0][1];
  const newer = nativeFixture(); await AudioService.playAudio('file:///new.m4a');
  callback({ playbackState: 'ended', didJustFinish: true, error: null }); note.cancel();
  AudioService.stopPlayback(oldPlayer.player as any);
  expect(newer.player.pause).not.toHaveBeenCalled(); expect(newer.player.release).not.toHaveBeenCalled();
  expect(oldPlayer.player.release).toHaveBeenCalledTimes(1);
});
test('scoped completion cleanup does not invalidate a newer request still in its file check', async () => {
  const older = nativeFixture(); await AudioService.playAudio('file:///old.m4a');
  const hold = deferred<boolean>(); (FileStorageService.checkFileExists as jest.Mock).mockReturnValueOnce(hold.promise);
  const newer = nativeFixture(), next = AudioService.playAudio('file:///new.m4a');
  AudioService.stopPlayback(older.player as any); hold.resolve(true); await next;
  expect(newer.player.play).toHaveBeenCalledTimes(1); expect(newer.player.release).not.toHaveBeenCalled();
});
test('cancellation at construction and after setup releases only its own player and never loads/plays', async () => {
  const f = nativeFixture(); let eligible = true;
  (createAudioPlayer as jest.Mock).mockImplementationOnce(() => { eligible = false; return f.player; });
  await expect(AudioService.playAudio('file:///old.m4a', () => true, () => eligible)).rejects.toThrow('PLAYBACK_CANCELLED');
  expect(f.player.release).toHaveBeenCalledTimes(1); expect(f.player.replace).not.toHaveBeenCalled();
  const second = nativeFixture(); eligible = true;
  await expect(AudioService.playAudio('file:///other.m4a', () => { eligible = false; return true; }, () => eligible)).rejects.toThrow('PLAYBACK_CANCELLED');
  expect(second.player.release).toHaveBeenCalledTimes(1); expect(second.player.replace).not.toHaveBeenCalled(); expect(second.player.play).not.toHaveBeenCalled();
});
test('mode rejection does not poison the queue and cleanup still releases if pause throws', async () => {
  (setAudioModeAsync as jest.Mock).mockRejectedValueOnce(new Error('MODE_FAILED'));
  await expect(AudioService.playAudio('file:///old.m4a')).rejects.toThrow('MODE_FAILED');
  const newer = nativeFixture(); await AudioService.playAudio('file:///new.m4a');
  newer.player.pause.mockImplementation(() => { throw new Error('PAUSE_FAILED'); });
  expect(() => AudioService.stopPlayback(newer.player as any)).not.toThrow();
  expect(newer.player.release).toHaveBeenCalledTimes(1);
});
