import React from 'react';
import { VocabularyCard, vocabularyFace } from '../src/features/expressions/VocabularyCard';
import { VocabularyItem } from '../src/data/answerLearning';

let mockSlots: any[] = [], mockCursor = 0, mockEffects: (() => void)[] = [], mockCleanups: (() => void)[] = [];
let mockReduced = true, mockHoldAnimation = false, mockAnimations: any[] = [], mockAnimationCallbacks: (() => void)[] = [];
jest.mock('react', () => ({ ...jest.requireActual('react'),
  useState: (initial: any) => { const index = mockCursor++; if (!(index in mockSlots)) mockSlots[index] = typeof initial === 'function' ? initial() : initial;
    return [mockSlots[index], (next: any) => { mockSlots[index] = typeof next === 'function' ? next(mockSlots[index]) : next; }]; },
  useRef: (initial: any) => { const index = mockCursor++; return mockSlots[index] ?? (mockSlots[index] = { current: initial }); },
  useEffect: (effect: () => any, deps: any[]) => { const index = mockCursor++, previous = mockSlots[index];
    if (!previous || deps.some((value, i) => !Object.is(value, previous[i]))) { mockSlots[index] = deps; mockEffects.push(() => { const cleanup = effect(); if (cleanup) mockCleanups.push(cleanup); }); } },
}));
jest.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', TouchableOpacity: 'TouchableOpacity', StyleSheet: { create: (value: any) => value },
  PanResponder: { create: () => ({ panHandlers: {} }) },
  useWindowDimensions: () => ({ width: 360, height: 780, fontScale: 1 }),
  Easing: { cubic: 'cubic', inOut: (value: any) => value },
  AccessibilityInfo: { isReduceMotionEnabled: async () => mockReduced, addEventListener: () => ({ remove: jest.fn() }) },
  Animated: {
    View: 'AnimatedView',
    Value: class { value: number; constructor(value: number) { this.value = value; } setValue(value: number) { this.value = value; }
      interpolate(config: any) { return config; } stopAnimation() {} },
    sequence: () => ({ start: jest.fn(), stop: jest.fn() }),
    timing: (value: any, config: any) => ({ start: (callback?: () => void) => {
      mockAnimations.push(config); value.setValue(config.toValue);
      if (callback) { if (mockHoldAnimation) mockAnimationCallbacks.push(callback); else callback(); }
    }, stop: jest.fn() }),
  },
}));
jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton', Icon: 'Icon' }));
const mockSpeak = jest.fn(async (_text: string) => {});
const mockStopSpeak = jest.fn(async () => {});
jest.mock('../src/services/questionSpeechService', () => ({
  QuestionSpeechService: {
    speakQuestion: (text: string) => mockSpeak(text),
    stopQuestionSpeech: () => mockStopSpeak(),
    addStateListener: () => ({ remove: jest.fn() }),
  },
}));
const nodes = (value: any): any[] => !value || typeof value !== 'object' ? [] : Array.isArray(value) ? value.flatMap(nodes) : [value, ...nodes(value.props?.children)];
const text = (value: any): string => typeof value === 'string' || typeof value === 'number' ? String(value) : Array.isArray(value) ? value.map(text).join(' ') : value?.props ? text(value.props.children) : '';
const item: VocabularyItem = { key: 'close', expression: 'close to work', meaning: '직장에서 가까운', sources: [
  { recordId: 'home', noteId: 'n', topic: 'home', question: 'Home?', date: 'now', example: 'My home is close to work.', exampleKo: '우리 집은 직장에서 가깝다.', mock: false, source_group: 'answer' },
  { recordId: 'travel', noteId: 'n2', topic: 'travel', question: 'Travel?', date: 'now', example: 'The hotel is close to work.', mock: false, source_group: 'answer' },
] };
let props: React.ComponentProps<typeof VocabularyCard>, tree: any;
const render = () => { mockCursor = 0; tree = VocabularyCard(props); mockEffects.splice(0).forEach(effect => effect()); return tree; };
const find = (id: string) => nodes(tree).find(node => node.props?.testID === id)!;
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
beforeEach(() => {
  mockSlots = []; mockCursor = 0; mockEffects = []; mockCleanups = []; mockReduced = true; mockHoldAnimation = false; mockAnimations = []; mockAnimationCallbacks = [];
  mockSpeak.mockClear(); mockStopSpeak.mockClear();
  props = { item, topic: 'home', direction: 'english', exposureId: 'one', progress: { easy: 1, hard: 2, cycleEasy: 1, mastered: false },
    onRate: jest.fn(async () => {}), onNext: jest.fn(), onShowMastered: jest.fn() };
});
afterEach(() => mockCleanups.splice(0).reverse().forEach(cleanup => cleanup()));

test('question hides the translation and keeps rating actions disabled at 0.35 opacity; answer enables both choices after the turn', async () => {
  render(); await settle(); render();
  expect(text(tree)).toContain('My home is close to work.'); expect(text(tree)).not.toContain('직장에서 가까운');
  expect(find('vocabulary-rating-actions')).toBeDefined();
  expect(find('vocabulary-rating-actions').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ opacity: 0.35 })]));
  expect(find('vocabulary-rate-hard').props.disabled).toBe(true);
  expect(find('vocabulary-rate-easy').props.disabled).toBe(true);
  expect(text(tree)).not.toContain('눌러서 정답');
  find('vocabulary-card-flip').props.onPress(); render();
  expect(text(tree)).toContain('우리 집은 직장에서 가깝다.'); expect(text(tree)).not.toContain('My home is close to work.');
  expect(find('vocabulary-rate-hard').props.disabled).toBe(false);
  expect(find('vocabulary-rate-easy').props.disabled).toBe(false);
  expect(text(find('vocabulary-rate-hard'))).toContain('헷갈려요');
  expect(text(find('vocabulary-rate-hard'))).toContain('곧 다시');
  expect(text(find('vocabulary-rate-easy'))).toContain('외웠어요');
  expect(text(find('vocabulary-rate-easy'))).toContain('2회 뒤');
});

test('reverse direction uses the selected topic source and never leaks an untranslated English example onto the Korean face', () => {
  expect(vocabularyFace(item, 'home', 'korean', false)).toMatchObject({ title: item.meaning, example: '우리 집은 직장에서 가깝다.' });
  expect(vocabularyFace(item, 'travel', 'korean', false).example).toBeUndefined();
  expect(vocabularyFace(item, 'travel', 'korean', true).example).toBe('The hotel is close to work.');
});

test('one answer has one vote while saving, and a successful assessment advances to a fresh question', async () => {
  let finish!: () => void; props.onRate = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(); await settle(); render(); find('vocabulary-card-flip').props.onPress(); render();
  const click = find('vocabulary-rate-easy').props.onPress; click(); click(); render();
  expect(props.onRate).toHaveBeenCalledTimes(1); expect(find('vocabulary-rate-easy').props.disabled).toBe(true);
  expect(props.onNext).not.toHaveBeenCalled(); finish(); await settle(); render();
  expect(props.onNext).toHaveBeenCalledTimes(1); expect(find('vocabulary-rate-easy').props.disabled).toBe(true);
});

test('failed save keeps the same answer and only permits retrying the original assessment', async () => {
  props.onRate = jest.fn().mockRejectedValueOnce(Error('disk')).mockResolvedValue(undefined);
  render(); await settle(); render(); find('vocabulary-card-flip').props.onPress(); render();
  find('vocabulary-rate-hard').props.onPress(); await settle(); render();
  expect(props.onNext).not.toHaveBeenCalled(); expect(text(tree)).toContain('다시 시도');
  expect(find('vocabulary-rate-easy').props.disabled).toBe(true);
  find('vocabulary-rate-hard').props.onPress(); await settle(); render();
  expect(props.onRate).toHaveBeenNthCalledWith(1, 'hard'); expect(props.onRate).toHaveBeenNthCalledWith(2, 'hard');
  expect(props.onNext).toHaveBeenCalledTimes(1);
});

test('both transitions lift independent cards upwards inside a clipped viewport without an anchored pivot or shadow', async () => {
  mockReduced = false; render(); await settle(); render(); mockHoldAnimation = true;
  find('vocabulary-card-flip').props.onPress(); render();
  const leaf = find('vocabulary-turning-card');
  expect(leaf.props.style[1].transformOrigin).toBeUndefined();
  expect(leaf.props.style[1].transform[1].translateY.outputRange[1]).toBeLessThan(0);
  expect(leaf.props.style[0].elevation).toBeUndefined();
  expect(find('vocabulary-card-viewport').props.style.overflow).toBe('hidden');
  mockAnimationCallbacks.splice(0).forEach(callback => callback()); render();
  find('vocabulary-rate-easy').props.onPress(); await settle(); render();
  expect(mockAnimations.filter(config => config.duration === 280)).toHaveLength(2);
  expect(mockAnimations.every(config => config.useNativeDriver)).toBe(true);
});

test('ordinary cards do not scroll and reserve the rating dock before the answer is shown', async () => {
  render(); await settle(); render();
  const dock = find('vocabulary-action-dock').props.style;
  find('vocabulary-word-area').props.onLayout({ nativeEvent: { layout: { height: 220 } } }); render();
  find('vocabulary-card-title').props.onTextLayout({ nativeEvent: { lines: [{ height: 34 }] } });
  find('vocabulary-card-example').props.onTextLayout({ nativeEvent: { lines: [{ height: 26 }, { height: 26 }] } }); render();
  expect(find('vocabulary-card-content').props.scrollEnabled).toBe(false);
  expect(find('vocabulary-card-title').props.numberOfLines).toBeUndefined();
  find('vocabulary-card-flip').props.onPress(); render();
  expect(find('vocabulary-action-dock').props.style).toEqual(dock);
});

test('text measured before its viewport height still triggers fitting when layout arrives', async () => {
  render(); await settle(); render();
  find('vocabulary-card-title').props.onTextLayout({ nativeEvent: { lines: [{ height: 100 }] } });
  find('vocabulary-card-example').props.onTextLayout({ nativeEvent: { lines: [{ height: 180 }] } }); render();
  find('vocabulary-word-area').props.onLayout({ nativeEvent: { layout: { height: 140 } } }); render(); render();
  expect(find('vocabulary-card-title').props.style[1].fontSize).toBe(19.5);
});

test('exceptionally long content scrolls only at the readable minimum and resets for the next question', async () => {
  render(); await settle(); render();
  const scrollTo = jest.fn(); find('vocabulary-card-content').props.ref.current = { scrollTo };
  find('vocabulary-word-area').props.onLayout({ nativeEvent: { layout: { height: 120 } } }); render(); render();
  for (let step = 0; step < 5; step++) {
    find('vocabulary-card-title').props.onTextLayout({ nativeEvent: { lines: [{ height: 180 }] } });
    find('vocabulary-card-example').props.onTextLayout({ nativeEvent: { lines: [{ height: 320 }] } }); render(); render();
  }
  expect(find('vocabulary-card-content').props.scrollEnabled).toBe(true);
  expect(find('vocabulary-card-title').props.style[1].fontSize).toBe(18);
  expect(find('vocabulary-card-example').props.style[1].fontSize).toBe(14);
  scrollTo.mockClear(); props = { ...props, exposureId: 'next' }; render(); render();
  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
  expect(find('vocabulary-card-content').props.scrollEnabled).toBe(false);
});

test('unmounting during a save prevents the old card from advancing another screen', async () => {
  let finish!: () => void; props.onRate = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(); await settle(); render(); find('vocabulary-card-flip').props.onPress(); render();
  find('vocabulary-rate-easy').props.onPress(); mockCleanups.splice(0).forEach(cleanup => cleanup()); finish(); await settle();
  expect(props.onNext).not.toHaveBeenCalled();
});

test('shows card progress, first-3 flip hint, orders speak left of shadow, and plays pronunciation without flipping', async () => {
  const onFlipped = jest.fn();
  props = { ...props, progressText: '3 / 24', showFlipHint: true, onFlipped };
  render(); await settle(); render();
  expect(text(find('vocabulary-card-progress'))).toContain('3 / 24');
  expect(text(find('vocabulary-flip-hint'))).toContain('눌러서 뒤집기');
  const all = nodes(tree).map(n => n.props?.testID).filter(Boolean);
  expect(all.indexOf('vocabulary-card-speak')).toBeGreaterThanOrEqual(0);
  expect(all.indexOf('vocabulary-card-shadow')).toBeGreaterThan(all.indexOf('vocabulary-card-speak'));
  find('vocabulary-card-speak').props.onPress();
  expect(mockSpeak).toHaveBeenCalledWith('close to work');
  expect(onFlipped).not.toHaveBeenCalled();
  find('vocabulary-card-flip').props.onPress(); render();
  expect(onFlipped).toHaveBeenCalledTimes(1);
  expect(find('vocabulary-flip-hint')).toBeUndefined();
});
