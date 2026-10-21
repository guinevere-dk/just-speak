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
  View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: (value: any) => value },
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
jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton' }));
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
  props = { item, topic: 'home', direction: 'english', exposureId: 'one', progress: { easy: 1, hard: 2, cycleEasy: 1, mastered: false },
    onRate: jest.fn(async () => {}), onNext: jest.fn(), onShowMastered: jest.fn() };
});
afterEach(() => mockCleanups.splice(0).reverse().forEach(cleanup => cleanup()));

test('question hides the translation and assessment actions; answer exposes both choices only after the turn', async () => {
  render(); await settle(); render();
  expect(text(tree)).toContain('My home is close to work.'); expect(text(tree)).not.toContain('직장에서 가까운');
  expect(find('vocabulary-rating-actions')).toBeUndefined(); expect(text(tree)).not.toContain('눌러서 정답');
  find('vocabulary-card-flip').props.onPress(); render();
  expect(text(tree)).toContain('우리 집은 직장에서 가깝다.'); expect(text(tree)).not.toContain('My home is close to work.');
  expect(find('vocabulary-rate-hard').props.label).toBe('아직 못 외웠다');
  expect(find('vocabulary-rate-easy').props.label).toBe('이제 쉽다');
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
  expect(props.onNext).toHaveBeenCalledTimes(1); expect(find('vocabulary-rating-actions')).toBeUndefined();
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

test('both answer reveal and next-card transition turn upwards about the top edge using the native driver', async () => {
  mockReduced = false; render(); await settle(); render(); mockHoldAnimation = true;
  find('vocabulary-card-flip').props.onPress(); render();
  const leaf = nodes(tree).find(node => node.type === 'AnimatedView' && node.props.style.some((style: any) => style.transformOrigin));
  expect(leaf.props.style[2].transformOrigin).toBe('center top');
  expect(leaf.props.style[2].transform[1].rotateX.outputRange).toEqual(['0deg', '170deg']);
  mockAnimationCallbacks.splice(0).forEach(callback => callback()); render();
  find('vocabulary-rate-easy').props.onPress(); await settle(); render();
  expect(mockAnimations.filter(config => config.duration === 320)).toHaveLength(2);
  expect(mockAnimations.every(config => config.useNativeDriver)).toBe(true);
});

test('unmounting during a save prevents the old card from advancing another screen', async () => {
  let finish!: () => void; props.onRate = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(); await settle(); render(); find('vocabulary-card-flip').props.onPress(); render();
  find('vocabulary-rate-easy').props.onPress(); mockCleanups.splice(0).forEach(cleanup => cleanup()); finish(); await settle();
  expect(props.onNext).not.toHaveBeenCalled();
});
