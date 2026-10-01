import { AudioService } from '../src/services/audioService';
import { NotePlayback, NotePlaybackState } from '../src/services/notePlayback';
import { createAudioPlayer } from 'expo-audio';
import { FileStorageService } from '../src/services/fileStorage';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('../src/services/fileStorage', () => ({ FileStorageService: { checkFileExists: jest.fn(async () => true) } }));
jest.mock('../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(async () => {}) } }));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}), RecordingPresets: { HIGH_QUALITY: {} } }));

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
afterEach(() => AudioService.stopPlayback());
test('actual service note path subscribes before preparation/play and catches an early one-shot decoder error', async () => {
  const f = nativeFixture(true), states: NotePlaybackState[] = [];
  const playback = new NotePlayback({ speak: jest.fn(), stopSpeech: jest.fn(async () => {}),
    play: (uri, beforeLoad) => AudioService.playAudio(uri, beforeLoad), stopAudio: () => AudioService.stopPlayback() }, state => states.push(state));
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
    play: (uri, beforeLoad) => AudioService.playAudio(uri, beforeLoad), stopAudio: () => AudioService.stopPlayback() }, state => states.push(state));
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
  const pending = AudioService.playAudio('file:///synthetic.m4a', () => !cancelled);
  cancelled = true; release(true);
  await expect(pending).rejects.toThrow('PLAYBACK_CANCELLED');
  expect(f.trace).toEqual(['construct-empty']); expect(f.player.replace).not.toHaveBeenCalled(); expect(f.player.play).not.toHaveBeenCalled();
  expect(f.player.release).toHaveBeenCalledTimes(1);
});
test('existing one-argument shared playback callers retain their source construction and play behavior', async () => {
  const f = nativeFixture(); await AudioService.playAudio('file:///legacy.m4a');
  expect(createAudioPlayer).toHaveBeenCalledWith('file:///legacy.m4a');
  expect(f.trace).toEqual(['construct-with-source', 'prepare', 'play']);
});
