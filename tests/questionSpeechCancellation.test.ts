import { readFileSync } from 'fs';
import { join } from 'path';
import { QuestionSpeechService } from '../src/services/questionSpeechService';
import { NotePlayback, NotePlaybackState } from '../src/services/notePlayback';

// Native bridge timing model: stop completes immediately; speak waits for readiness,
// then resolves after the native enqueue. This is not an Android runtime test.
let mockGeneration = 0;
let mockReady = false;
let mockActive: number | null = null;
let mockPending: (() => void)[] = [];
const mockStarts: string[] = [];
const mockEvents: string[] = [];
const mockStop = jest.fn(async () => { mockGeneration++; mockActive = null; });
const mockSpeak = jest.fn((text: string) => {
  const generation = mockGeneration;
  return new Promise<void>(resolve => {
    const start = () => {
      if (generation === mockGeneration) { mockActive = generation; mockStarts.push(text); }
      resolve();
    };
    if (mockReady) start(); else mockPending.push(start);
  });
});
jest.mock('react-native', () => ({
  NativeModules: { QuestionSpeech: { stop: (...args: unknown[]) => (mockStop as any)(...args), speak: (...args: unknown[]) => (mockSpeak as any)(...args) } },
  NativeEventEmitter: jest.fn(() => ({ addListener: jest.fn(() => ({ remove() {} })) })),
}));
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const ready = () => { mockReady = true; mockPending.splice(0).forEach(fn => fn()); };
beforeEach(() => { mockGeneration = 0; mockReady = false; mockActive = null; mockPending = []; mockStarts.length = 0; mockEvents.length = 0; mockStop.mockReset().mockImplementation(async () => { mockGeneration++; mockActive = null; }); mockSpeak.mockClear(); });

test('shared service cancellation during awaited pre-stop never enqueues deferred speech', async () => {
  let release!: () => void;
  mockStop.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
  const pending = QuestionSpeechService.speakQuestion('old note');
  await QuestionSpeechService.stopQuestionSpeech(); release(); await pending;
  expect(mockSpeak).not.toHaveBeenCalled(); expect(mockStarts).toEqual([]);
});
test.each(['navigation', 'practice'] as const)('%s cancels first TTS waiting for readiness; late completion stays idle', async () => {
  const states: NotePlaybackState[] = [];
  const playback = new NotePlayback({ speak: text => QuestionSpeechService.speakQuestion(text), stopSpeech: () => QuestionSpeechService.stopQuestionSpeech(), stopAudio() {}, play: jest.fn() }, state => states.push(state));
  const pending = playback.toggle('script', 'old note'); await flush();
  expect(mockPending).toHaveLength(1); expect(states.at(-1)?.kind).toBe('script');
  playback.cancel(); await QuestionSpeechService.stopQuestionSpeech();
  // AudioService also awaits this shared stop before it starts recording.
  const recordingStarted = true; ready(); await pending;
  expect(recordingStarted).toBe(true); expect(mockStarts).toEqual([]);
  playback.speechState('error'); expect(states.at(-1)).toEqual({ kind: null, error: null });
});
test('a newer shared caller survives stale completion and old utterance events', async () => {
  const states: NotePlaybackState[] = [];
  const playback = new NotePlayback({ speak: text => QuestionSpeechService.speakQuestion(text), stopSpeech: () => QuestionSpeechService.stopQuestionSpeech(), stopAudio() {}, play: jest.fn() }, state => states.push(state));
  const old = playback.toggle('script', 'old note'); await flush();
  const oldGeneration = mockGeneration;
  playback.cancel(); await flush();
  const newer = QuestionSpeechService.speakQuestion('new Home question'); await flush();
  const stops = mockStop.mock.calls.length;
  ready(); await Promise.all([old, newer]);
  expect(mockStarts).toEqual(['new Home question']); expect(mockStop).toHaveBeenCalledTimes(stops);
  const emit = (generation: number, event: string) => { if (generation === mockActive) mockEvents.push(event); };
  emit(oldGeneration, 'error'); emit(oldGeneration, 'idle'); emit(mockGeneration, 'speaking');
  expect(mockEvents).toEqual(['speaking']);
});
test('native source guards queued starts before engine.speak and filters utterance callbacks on the main queue', () => {
  const source = readFileSync(join(__dirname, '../android/app/src/main/java/com/justspeak/app/QuestionSpeechModule.kt'), 'utf8');
  const speak = source.slice(source.indexOf('fun speak('), source.indexOf('fun stop('));
  expect(speak.indexOf('val generation = speechGeneration')).toBeLessThan(speak.indexOf('withReadyEngine'));
  expect(speak.indexOf('generation != speechGeneration')).toBeLessThan(speak.indexOf('val result = engine.speak'));
  expect(source).toContain('utteranceId != activeUtteranceId');
  expect(source).toContain('override fun onStop(utteranceId: String?, interrupted: Boolean) = emitForUtterance');
  const stop = source.slice(source.indexOf('fun stop('), source.indexOf('// Required by NativeEventEmitter.'));
  expect(stop.indexOf('speechGeneration += 1')).toBeLessThan(stop.indexOf('tts?.stop()'));
  expect(stop).toContain('activeUtteranceId = null');
});
