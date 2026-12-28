import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppUpdateService } from '../src/services/appUpdateService';
import {
  DEFAULT_SPEECH_RATE,
  formatSpeechRate,
  getSpeechRate,
  hydrateSpeechRate,
  nextSpeechRate,
  normalizeSpeechRate,
  resetSpeechRateForTest,
  setSpeechRate,
  SPEECH_RATE_STORAGE_KEY,
  toNativeTtsSpeechRate,
} from '../src/services/speechRatePreference';
import {
  computeWaveformBarScales,
  evaluateRecordingPacing,
  normalizeMeterLevel,
} from '../src/domain/recordingFeedback';
import {
  createEphemeralShadowingRecorder,
  SHADOWING_MAX_SECONDS,
} from '../src/services/ephemeralShadowingRecorder';

let mockAnimatedTimingConfigs: any[] = [];
let mockLoopCalls = 0;
let mockSpeakWithRate = jest.fn(async (_t: string, _l: string, _r: number) => {});
let mockSpeak = jest.fn(async (_t: string, _l: string) => {});
let mockStop = jest.fn(async () => {});
let mockHasSpeakWithRate = true;

let mockSlots: any[] = [];
let mockCursor = 0;
let mockEffects: (() => void)[] = [];
let mockCleanups: (() => void)[] = [];

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: any) => {
    const i = mockCursor++;
    if (!(i in mockSlots)) mockSlots[i] = typeof initial === 'function' ? initial() : initial;
    return [mockSlots[i], (next: any) => { mockSlots[i] = typeof next === 'function' ? next(mockSlots[i]) : next; }];
  },
  useRef: (initial: any) => {
    const i = mockCursor++;
    return mockSlots[i] ?? (mockSlots[i] = { current: initial });
  },
  useEffect: (fn: () => any, deps?: any[]) => {
    const i = mockCursor++;
    const prev = mockSlots[i];
    if (!prev || !deps || deps.some((v, idx) => !Object.is(v, prev[idx]))) {
      mockSlots[i] = deps ?? [];
      mockEffects.push(() => {
        const cleanup = fn();
        if (cleanup) mockCleanups.push(cleanup);
      });
    }
  },
}));

jest.mock('react-native', () => {
  const questionSpeech: any = {
    isAvailable: jest.fn(async () => true),
    speak: (t: string, l: string) => mockSpeak(t, l),
    stop: () => mockStop(),
  };
  Object.defineProperty(questionSpeech, 'speakWithRate', {
    enumerable: true,
    configurable: true,
    get: () => (mockHasSpeakWithRate ? (t: string, l: string, r: number) => mockSpeakWithRate(t, l, r) : undefined),
  });
  return {
    View: 'View',
    Text: 'Text',
    ScrollView: 'ScrollView',
    Pressable: 'Pressable',
    TouchableOpacity: 'TouchableOpacity',
    StyleSheet: { create: (v: any) => v },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    useWindowDimensions: () => ({ width: 360, height: 780, fontScale: 1 }),
    Easing: { cubic: 'cubic', inOut: (v: any) => v },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => false,
      addEventListener: () => ({ remove: jest.fn() }),
    },
    NativeModules: {
      QuestionSpeech: questionSpeech,
    },
    NativeEventEmitter: jest.fn(() => ({ addListener: () => ({ remove: jest.fn() }) })),
    Animated: {
      View: 'AnimatedView',
      Value: class {
        value: number;
        constructor(v: number) { this.value = v; }
        setValue(v: number) { this.value = v; }
        interpolate(cfg: any) { return cfg; }
        stopAnimation() {}
      },
      sequence: (items: any[]) => ({ start: jest.fn(), stop: jest.fn(), items }),
      loop: (item: any) => {
        mockLoopCalls++;
        return { start: jest.fn(), stop: jest.fn(), item };
      },
      timing: (_value: any, config: any) => {
        mockAnimatedTimingConfigs.push(config);
        return { start: (cb?: () => void) => cb?.(), stop: jest.fn() };
      },
    },
  };
});

jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton', Icon: 'Icon' }));
jest.mock('../src/services/audioService', () => ({
  AudioService: {
    setScopedRecordingBusy: jest.fn(),
    stopPlayback: jest.fn(),
    requestMicPermission: jest.fn(async () => true),
  },
  resolvePlatformRecordingOptions: (o: any) => o,
}));
jest.mock('../src/services/fileStorage', () => ({
  FileStorageService: {
    verifyRecordedFile: jest.fn(async () => ({ exists: true, sizeBytes: 1024 })),
    deleteFileSafe: jest.fn(async () => {}),
  },
}));

const nodes = (v: any): any[] =>
  !v || typeof v !== 'object' ? [] : Array.isArray(v) ? v.flatMap(nodes) : [v, ...nodes(v.props?.children)];
const find = (tree: any, testID: string) => nodes(tree).find(n => n.props?.testID === testID);
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  mockSlots = [];
  mockCursor = 0;
  mockEffects = [];
  mockCleanups = [];
  mockAnimatedTimingConfigs = [];
  mockLoopCalls = 0;
  mockHasSpeakWithRate = true;
  resetSpeechRateForTest();
  jest.clearAllMocks();
});

afterEach(() => {
  mockCleanups.splice(0).reverse().forEach(fn => fn());
  jest.useRealTimers();
});

describe('Stage 0 AppUpdateService fast path', () => {
  test('skips policy fetch when Play reports no candidate update', async () => {
    const policy = jest.fn(async () => ({ version: 1 as const, importantVersionCode: 0, notifyAll: false }));
    const port = {
      check: jest.fn(async () => ({ available: false, versionCode: 121, priority: 0, inProgress: false, downloaded: false, immediateAllowed: false })),
      start: jest.fn(async () => 'accepted'),
      complete: jest.fn(async () => {}),
      openStore: jest.fn(async () => {}),
    };
    const svc = new AppUpdateService(port, 121, policy);
    await svc.check();
    expect(port.check).toHaveBeenCalledTimes(1);
    expect(policy).not.toHaveBeenCalled();
    expect(svc.snapshot().phase).toBe('ready');
  });

  test('fetches policy when a newer version is available and enforces importantVersionCode', async () => {
    const policy = jest.fn(async () => ({ version: 1 as const, importantVersionCode: 122, notifyAll: true }));
    const port = {
      check: jest.fn(async () => ({ available: true, versionCode: 122, priority: 0, inProgress: false, downloaded: false, immediateAllowed: true })),
      start: jest.fn(async () => 'accepted'),
      complete: jest.fn(async () => {}),
      openStore: jest.fn(async () => {}),
    };
    const svc = new AppUpdateService(port, 121, policy);
    await svc.check();
    expect(policy).toHaveBeenCalledTimes(1);
    expect(svc.snapshot()).toMatchObject({ important: true, notify: true, presentation: 'required' });
  });
});

describe('speechRatePreference & QuestionSpeechService', () => {
  test('maps presets cleanly, cycles, persists, and guards late hydrate', async () => {
    expect(getSpeechRate()).toBe(DEFAULT_SPEECH_RATE);
    expect(toNativeTtsSpeechRate(0.8)).toBe(0.7);
    expect(toNativeTtsSpeechRate(1.0)).toBe(0.86);
    expect(toNativeTtsSpeechRate(1.2)).toBe(1.05);
    expect(formatSpeechRate(0.8)).toBe('0.8x');
    expect(nextSpeechRate(1.0)).toBe(1.2);
    expect(nextSpeechRate(1.2)).toBe(0.8);
    expect(nextSpeechRate(0.8)).toBe(1.0);
    expect(normalizeSpeechRate('invalid')).toBe(1.0);
    expect(normalizeSpeechRate('0.8')).toBe(0.8);

    const store = new Map<string, string>();
    const adapter = {
      getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
      setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    };
    setSpeechRate(1.2, adapter);
    await flush();
    expect(store.get(SPEECH_RATE_STORAGE_KEY)).toBe('1.2');

    resetSpeechRateForTest();
    expect(await hydrateSpeechRate(adapter)).toBe(1.2);

    // Late hydrate must not overwrite a newer user selection
    let releaseHydrate!: (v: string | null) => void;
    const slowAdapter = {
      getItemAsync: () => new Promise<string | null>(resolve => { releaseHydrate = resolve; }),
      setItemAsync: jest.fn(async () => {}),
    };
    const pendingHydrate = hydrateSpeechRate(slowAdapter);
    setSpeechRate(0.8, slowAdapter);
    releaseHydrate('1.2');
    await pendingHydrate;
    expect(getSpeechRate()).toBe(0.8);
  });

  test('invokes speakWithRate with mapped rate, supports explicit override, and falls back to speak', async () => {
    const { QuestionSpeechService } = require('../src/services/questionSpeechService');
    setSpeechRate(1.2, null);
    await QuestionSpeechService.speakQuestion('Hello');
    expect(mockSpeakWithRate).toHaveBeenCalledWith('Hello', 'en-US', 1.05);

    await QuestionSpeechService.speakQuestion('Exam prompt', { rate: 1.0 });
    expect(mockSpeakWithRate).toHaveBeenLastCalledWith('Exam prompt', 'en-US', 0.86);

    mockHasSpeakWithRate = false;
    await QuestionSpeechService.speakQuestion('Legacy fallback');
    expect(mockSpeak).toHaveBeenCalledWith('Legacy fallback', 'en-US');
  });
});

describe('recordingFeedback & RecordingFeedbackBar', () => {
  test('normalizes dB metering, bounds waveform scales, and evaluates all 5 pacing zones', () => {
    expect(normalizeMeterLevel(undefined)).toBeNull();
    expect(normalizeMeterLevel(Number.NaN)).toBeNull();
    expect(normalizeMeterLevel(-55)).toBe(0);
    expect(normalizeMeterLevel(-5)).toBe(1);
    expect(normalizeMeterLevel(-30)).toBeCloseTo(0.5, 5);

    const bars = computeWaveformBarScales(0.8, 16, [0, 0.5, 1]);
    expect(bars).toHaveLength(16);
    expect(bars.every(v => v >= 0.18 && v <= 1)).toBe(true);

    expect(evaluateRecordingPacing(0).zone).toBe('warming');
    expect(evaluateRecordingPacing(30).zone).toBe('building');
    expect(evaluateRecordingPacing(60).zone).toBe('recommended');
    expect(evaluateRecordingPacing(90).zone).toBe('recommended');
    expect(evaluateRecordingPacing(105).zone).toBe('wrapping');
    expect(evaluateRecordingPacing(130).zone).toBe('long');
  });

  test('fallback pulse animates only native-driver-safe opacity/scaleY without height', async () => {
    const { RecordingFeedbackBar } = require('../src/ui/RecordingFeedbackBar');
    const render = () => {
      mockCursor = 0;
      const tree = RecordingFeedbackBar({
        seconds: 65,
        metering: undefined,
        recording: true,
        testIDPrefix: 'test-fb',
      });
      mockEffects.splice(0).forEach(fn => fn());
      return tree;
    };
    const tree = render();
    await flush();
    expect(find(tree, 'test-fb-pulse')).toBeDefined();
    expect(mockLoopCalls).toBe(1);
    expect(mockAnimatedTimingConfigs.length).toBeGreaterThan(0);
    expect(mockAnimatedTimingConfigs.every(cfg => cfg.useNativeDriver === true)).toBe(true);
    const barNodes = nodes(find(tree, 'test-fb-pulse')).filter(n => n.type === 'AnimatedView');
    expect(barNodes.length).toBe(16);
    const barStyle = Object.assign({}, ...barNodes[0].props.style);
    expect(barStyle.opacity).toBeDefined();
    expect(barStyle.transform[0].scaleY).toBeDefined();
    expect(typeof barStyle.height).toBe('number');
  });
});

describe('ephemeralShadowingRecorder (cache-only, zero deadlock, 5-way cleanup)', () => {
  test('uses cache directory, calls zero network, auto-plays on stop, and cleans temp files', async () => {
    const src = readFileSync(join(__dirname, '../src/services/ephemeralShadowingRecorder.ts'), 'utf8');
    expect(src).toContain("directory: 'cache'");
    const fetchSpy = jest.spyOn(global, 'fetch');

    let seq = 0;
    const deleted: string[] = [];
    const busyCalls: boolean[] = [];
    let statusCb: ((s: any) => void) | undefined;
    const player = {
      addListener: jest.fn((_e: string, cb: (s: any) => void) => {
        statusCb = cb;
        return { remove: jest.fn() };
      }),
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
    };
    const createRecorder = () => {
      const uri = `file:///cache/shadow-${++seq}.m4a`;
      return {
        uri,
        prepareToRecordAsync: jest.fn(async () => {}),
        record: jest.fn(),
        stop: jest.fn(async () => {}),
        release: jest.fn(),
      };
    };

    const ctrl = createEphemeralShadowingRecorder({
      requestMicPermission: async () => true,
      setAudioMode: async () => {},
      createRecorder,
      createPlayer: () => player,
      verifyFile: async () => ({ exists: true, sizeBytes: 2048 }),
      deleteFile: async uri => { deleted.push(uri); },
      stopSpeech: async () => {},
      stopGlobalPlayback: () => {},
      setScopedBusy: (_owner, busy) => { busyCalls.push(busy); },
    });

    await ctrl.startRecording();
    expect(ctrl.snapshot().phase).toBe('recording');
    expect(busyCalls).toEqual([true]);

    await ctrl.stopRecordingAndPlay();
    expect(busyCalls).toEqual([true, false]);
    expect(ctrl.snapshot().phase).toBe('playing');
    expect(player.play).toHaveBeenCalledTimes(1);

    statusCb?.({ didJustFinish: true });
    expect(ctrl.snapshot().phase).toBe('recorded');
    expect(ctrl.snapshot().hasRecording).toBe(true);

    // Re-recording deletes previous temp file
    await ctrl.startRecording();
    expect(deleted).toContain('file:///cache/shadow-1.m4a');
    await ctrl.stopRecordingAndPlay();

    // clear() deletes active temp file and resets state
    await ctrl.clear();
    expect(deleted).toContain('file:///cache/shadow-2.m4a');
    expect(ctrl.snapshot()).toMatchObject({ phase: 'idle', hasRecording: false });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    ctrl.dispose();
  });

  test('always releases scoped busy lock on permission denied and prepare failure', async () => {
    const busyCalls: boolean[] = [];
    const denied = createEphemeralShadowingRecorder({
      requestMicPermission: async () => false,
      setAudioMode: async () => {},
      createRecorder: () => { throw Error('should not construct'); },
      createPlayer: () => { throw Error('should not construct'); },
      verifyFile: async () => ({ exists: false, sizeBytes: 0 }),
      deleteFile: async () => {},
      stopSpeech: async () => {},
      stopGlobalPlayback: () => {},
      setScopedBusy: (_o, b) => { busyCalls.push(b); },
    });
    await denied.startRecording();
    expect(denied.snapshot().error).toBe('마이크 권한을 허용해 주세요.');
    expect(busyCalls).toEqual([]);

    const deleted: string[] = [];
    const failing = createEphemeralShadowingRecorder({
      requestMicPermission: async () => true,
      setAudioMode: async () => {},
      createRecorder: () => ({
        uri: 'file:///cache/fail.m4a',
        prepareToRecordAsync: async () => { throw Error('PREPARE_FAILED'); },
        record: () => {},
        stop: async () => {},
        release: () => {},
      }),
      createPlayer: () => { throw Error('unused'); },
      verifyFile: async () => ({ exists: false, sizeBytes: 0 }),
      deleteFile: async u => { deleted.push(u); },
      stopSpeech: async () => {},
      stopGlobalPlayback: () => {},
      setScopedBusy: (_o, b) => { busyCalls.push(b); },
    });
    await failing.startRecording();
    expect(busyCalls).toEqual([true, false]);
    expect(deleted).toContain('file:///cache/fail.m4a');
    expect(failing.snapshot().phase).toBe('idle');
    denied.dispose();
    failing.dispose();
  });

  test('auto-stops recording at SHADOWING_MAX_SECONDS and cleans up on background', async () => {
    jest.useFakeTimers();
    let elapsed = 0;
    const deleted: string[] = [];
    const ctrl = createEphemeralShadowingRecorder({
      now: () => elapsed,
      requestMicPermission: async () => true,
      setAudioMode: async () => {},
      createRecorder: () => ({
        uri: 'file:///cache/max.m4a',
        prepareToRecordAsync: async () => {},
        record: () => {},
        stop: async () => {},
        release: () => {},
      }),
      createPlayer: () => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }),
      verifyFile: async () => ({ exists: true, sizeBytes: 4096 }),
      deleteFile: async u => { deleted.push(u); },
      stopSpeech: async () => {},
      stopGlobalPlayback: () => {},
      setScopedBusy: () => {},
    });
    await ctrl.startRecording();
    elapsed = SHADOWING_MAX_SECONDS * 1000;
    jest.advanceTimersByTime(250);
    await flush();
    expect(ctrl.snapshot().phase).toBe('playing');
    await ctrl.handleBackground();
    expect(deleted).toContain('file:///cache/max.m4a');
    expect(ctrl.snapshot().phase).toBe('idle');
    ctrl.dispose();
  });
});

describe('VocabularyCard shadowing button event isolation', () => {
  test('tapping shadow record button stops propagation, stops TTS, and does not flip card', async () => {
    const { VocabularyCard } = require('../src/features/expressions/VocabularyCard');
    const onFlipped = jest.fn();
    const stopPropagation = jest.fn();
    const item = {
      key: 'k1',
      expression: 'take a walk',
      meaning: '산책하다',
      sources: [{ recordId: 'r1', noteId: 'n1', topic: 'park', question: 'Q', date: '2026-12-26', example: 'I take a walk.', exampleKo: '나는 산책한다.', mock: false, source_group: 'answer' as const }],
    };
    const render = () => {
      mockCursor = 0;
      const tree = VocabularyCard({
        item,
        topic: 'all',
        direction: 'english',
        active: true,
        exposureId: 'exp-1',
        onFlipped,
        onRate: async () => {},
        onNext: () => {},
        onShowMastered: () => {},
      });
      mockEffects.splice(0).forEach(fn => fn());
      return tree;
    };
    const tree = render();
    await flush();
    const shadowBtn = find(tree, 'vocabulary-card-shadow');
    expect(shadowBtn).toBeDefined();
    shadowBtn.props.onPress({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalled();
    expect(onFlipped).not.toHaveBeenCalled();
  });
});

describe('Phase 1 IA: cram promoted to dedicated tab and clean utility bar', () => {
  test('removes cram chip and flame emoji from DailyRetentionStrip, uses single save CTA, and promotes cram tab in AppMain', () => {
    const stripSrc = readFileSync(join(__dirname, '../src/features/home/DailyRetentionStrip.tsx'), 'utf8');
    const appMainSrc = readFileSync(join(__dirname, '../AppMain.tsx'), 'utf8');
    const cramSrc = readFileSync(join(__dirname, '../src/features/guide/CramBoostGuideScreen.tsx'), 'utf8');

    expect(stripSrc).not.toContain('home-open-cram-guide');
    expect(stripSrc).not.toContain('🔥');
    expect(stripSrc).not.toContain('dday-cancel-btn');
    expect(stripSrc).toContain('dday-close-btn');
    expect(stripSrc).toContain('dday-save-btn');
    expect(appMainSrc).toContain("id: 'cram', label: '벼락치기'");

    expect(cramSrc).toContain('testID="cram-step-tabs"');
    expect(cramSrc).toContain('lastCramViewState');
    expect(cramSrc).not.toContain('sectionOffsets');
    expect(cramSrc).toContain('bodyScrollRef.current?.scrollTo({ y: 0, animated: false })');
  });
});
