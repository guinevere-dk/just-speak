import React from 'react';
import { ExpressionsScreen } from '../src/features/expressions/ExpressionsScreen';
import { VocabularyCard } from '../src/features/expressions/VocabularyCard';
import { getVocabularyProgress, saveVocabularyRating } from '../src/data/vocabularyStudy';

let mockSlots: any[] = [], mockCursor = 0, mockEffects: (() => void)[] = [], mockCleanups: (() => void)[] = [];
let mockWindow = { width: 320, height: 640, fontScale: 1 };
const mockItem = { key: 'known', expression: 'known phrase', meaning: '알려진 표현', sources: [
  { recordId: 'answer', topic: 'home', example: 'A known phrase.', question: 'Question', date: 'now', source_group: 'answer', mock: false },
] };
jest.mock('react', () => ({ ...jest.requireActual('react'),
  useState: (initial: any) => { const i = mockCursor++; if (!(i in mockSlots)) mockSlots[i] = initial;
    return [mockSlots[i], (next: any) => { mockSlots[i] = typeof next === 'function' ? next(mockSlots[i]) : next; }]; },
  useRef: (initial: any) => { const i = mockCursor++; return mockSlots[i] ?? (mockSlots[i] = { current: initial }); },
  useEffect: (effect: () => any, deps: any[]) => { const i = mockCursor++, previous = mockSlots[i];
    if (!previous || deps.some((value, index) => !Object.is(value, previous[index]))) { mockSlots[i] = deps; mockEffects.push(() => { previous?.cleanup?.(); const cleanup = effect(); if (cleanup) { mockCleanups.push(cleanup); mockSlots[i].cleanup = cleanup; } }); } },
}));
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', TouchableOpacity: 'Touch', Pressable: 'Pressable', ScrollView: 'ScrollView', FlatList: 'FlatList', Modal: 'Modal',
  Keyboard: { dismiss: jest.fn() }, StyleSheet: { create: (value: any) => value }, useWindowDimensions: () => mockWindow }));
jest.mock('../src/ui/primitives', () => ({ Screen: 'Screen', SafeWindow: 'SafeWindow', Icon: 'Icon', ActionButton: 'ActionButton', ui: {} }));
jest.mock('../src/features/expressions/VocabularyCard', () => ({ VocabularyCard: 'VocabularyCard', VocabularyCounts: 'Counts' }));
jest.mock('../src/data/answerLearning', () => ({ collectVocabulary: () => [mockItem], getAnswerItems: jest.fn(async () => []), topicLabel: () => '집' }));
jest.mock('../src/data/vocabularyStudy', () => ({ ...jest.requireActual('../src/data/vocabularyStudy'), getVocabularyProgress: jest.fn(async () => ({})), saveVocabularyRating: jest.fn() }));
const mockSpeakQuestion = jest.fn(async (_t: string) => {});
const mockStopSpeech = jest.fn(async () => {});
jest.mock('../src/services/questionSpeechService', () => ({
  QuestionSpeechService: {
    speakQuestion: (t: string) => mockSpeakQuestion(t),
    stopQuestionSpeech: () => mockStopSpeech(),
    addStateListener: () => ({ remove: jest.fn() }),
  },
}));
const mockShadow = {
  phase: 'idle' as 'idle' | 'recording' | 'playing' | 'recorded',
  listeners: new Set<() => void>(),
  snapshot() { return { phase: mockShadow.phase, elapsedSec: 0, hasRecording: mockShadow.phase === 'recorded' || mockShadow.phase === 'playing', error: null }; },
  subscribe(fn: () => void) { mockShadow.listeners.add(fn); return () => mockShadow.listeners.delete(fn); },
  startRecording: jest.fn(async () => { mockShadow.phase = 'recording'; mockShadow.listeners.forEach(fn => fn()); }),
  stopRecordingAndPlay: jest.fn(async () => { mockShadow.phase = 'playing'; mockShadow.listeners.forEach(fn => fn()); }),
  togglePlay: jest.fn(async () => { mockShadow.phase = mockShadow.phase === 'playing' ? 'recorded' : 'playing'; mockShadow.listeners.forEach(fn => fn()); }),
  stopPlaybackOnly: jest.fn(() => { if (mockShadow.phase === 'playing') mockShadow.phase = 'recorded'; mockShadow.listeners.forEach(fn => fn()); }),
  cancelRecording: jest.fn(async () => { mockShadow.phase = 'idle'; mockShadow.listeners.forEach(fn => fn()); }),
  clear: jest.fn(async () => { mockShadow.phase = 'idle'; mockShadow.listeners.forEach(fn => fn()); }),
  handleBackground: jest.fn(async () => { mockShadow.phase = 'idle'; mockShadow.listeners.forEach(fn => fn()); }),
  dispose: jest.fn(() => { mockShadow.phase = 'idle'; mockShadow.listeners.clear(); }),
};
jest.mock('../src/services/ephemeralShadowingRecorder', () => ({
  createEphemeralShadowingRecorder: () => mockShadow,
}));
const expandUiNames = new Set(['SegmentedToggle', 'FilterChip', 'UnderlineTabs', 'NavTrigger', 'AppButton', 'SurfaceCard', 'MetaTag', 'MetaDotLine']);
const nodes = (value: any): any[] => {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (typeof value.type === 'function' && expandUiNames.has(value.type.name)) {
    return [value, ...nodes(value.type(value.props))];
  }
  if (value.type && typeof value.type === 'object' && typeof value.type.render === 'function' && expandUiNames.has(value.type.render.name)) {
    return [value, ...nodes(value.type.render(value.props, value.ref))];
  }
  return [value, ...nodes(value.props?.children), ...nodes(value.props?.ListHeaderComponent)];
};
let props: React.ComponentProps<typeof ExpressionsScreen>, tree: any;
const render = () => { mockCursor = 0; tree = ExpressionsScreen(props); mockEffects.splice(0).forEach(effect => effect()); return tree; };
const find = (id: string) => nodes(tree).find(node => node.props?.testID === id)!;
const card = () => nodes(tree).find(node => node.type === VocabularyCard)!.props;
const list = () => nodes(tree).find(node => node.type === 'FlatList')!.props;
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
beforeEach(() => {
  mockSlots = []; mockCursor = 0; mockEffects = []; mockCleanups = []; jest.clearAllMocks();
  mockShadow.phase = 'idle'; mockShadow.listeners.clear();
  mockWindow = { width: 320, height: 640, fontScale: 1 };
  (getVocabularyProgress as jest.Mock).mockResolvedValue({}); props = { db: {} as any, userId: 'owner', active: true, refresh: 0 };
});
afterEach(() => mockCleanups.splice(0).reverse().forEach(cleanup => cleanup()));

test('topic chips scroll in one row, and mastery only advances after turning the assessed card', async () => {
  render(); await settle(); render(); expect(find('vocabulary-topic-scroll').props.horizontal).toBe(true);
  expect(find('vocabulary-topic-scroll').props.contentContainerStyle.flexWrap).toBeUndefined();
  find('vocabulary-mode-cards').props.onPress(); render();
  const exposureId = card().exposureId;
  (saveVocabularyRating as jest.Mock).mockResolvedValue({ known: { easy: 3, hard: 2, cycleEasy: 3, mastered: true } });
  await card().onRate('easy'); render();
  expect(card().item.key).toBe('known'); expect(card().exposureId).toBe(exposureId);
  expect(saveVocabularyRating).toHaveBeenCalledWith(props.db, 'owner', 'known', exposureId, 'easy');
  card().onNext(); render(); expect(card().item).toBeNull();
  card().onShowMastered(); render(); expect(list().data).toEqual([mockItem]);
});

test('another exposure gets a new ID even when the wordbook has only one card; direction starts a new question', async () => {
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  const initial = card().exposureId;
  (saveVocabularyRating as jest.Mock).mockResolvedValue({ known: { easy: 1, hard: 0, cycleEasy: 1, mastered: false } });
  await card().onRate('easy'); card().onNext(); render();
  expect(card().item.key).toBe('known'); expect(card().exposureId).not.toBe(initial);
  const second = card().exposureId; find('vocabulary-direction-korean').props.onPress(); render();
  expect(card().direction).toBe('korean'); expect(card().exposureId).not.toBe(second);
});

test('an old account save cannot populate the new account screen', async () => {
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  let finish!: (value: any) => void;
  (saveVocabularyRating as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = card().onRate('easy'); props = { ...props, db: {} as any, userId: 'other' }; render();
  expect(nodes(tree).find(node => node.type === VocabularyCard)).toBeUndefined();
  finish({ known: { easy: 1, hard: 0, cycleEasy: 1, mastered: false } });
  await expect(pending).rejects.toThrow('VOCABULARY_SCOPE_CHANGED');
});

test('card mode has a fixed viewport, collapsible search, and centers a selected topic', async () => {
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  expect(nodes(tree).find(node => node.type === 'FlatList')).toBeUndefined();
  expect(nodes(tree).find(node => node.type === 'TextInput')).toBeUndefined();
  find('vocabulary-search-toggle').props.onPress(); render();
  expect(nodes(tree).find(node => node.type === 'TextInput')).toBeDefined();
  const topics = find('vocabulary-topic-scroll'); const scrollTo = jest.fn(); topics.props.ref.current = { scrollTo };
  topics.props.onLayout({ nativeEvent: { layout: { width: 300 } } });
  const home = nodes(tree).find(node => node.props?.accessibilityLabel === '집');
  home.props.onLayout({ nativeEvent: { layout: { x: 350, width: 80 } } }); home.props.onPress();
  expect(scrollTo).toHaveBeenCalledWith({ x: 240, animated: true });
});

test('a mastery save completed while the tab is hidden does not pin an already mastered card on return', async () => {
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  let finish!: (value: any) => void;
  (saveVocabularyRating as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = card().onRate('easy'); props = { ...props, active: false }; render();
  const mastered = { known: { easy: 3, hard: 1, cycleEasy: 3, mastered: true } };
  finish(mastered); await pending; render();
  (getVocabularyProgress as jest.Mock).mockResolvedValue(mastered);
  props = { ...props, active: true }; render(); await settle(); render();
  expect(card().item).toBeNull();
});

test('measured height below a wrapped shared header collapses card controls without changing the exposure', async () => {
  mockWindow.fontScale = 1.5;
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  const exposureId = card().exposureId;
  nodes(tree).find(node => node.type === 'Screen').props.onLayout({ nativeEvent: { layout: { height: 340 } } }); render();
  expect(find('vocabulary-compact-header')).toBeDefined(); expect(card().compact).toBe(true);
  expect(card().exposureId).toBe(exposureId);
  expect(find('vocabulary-topic-scroll')).toBeUndefined(); expect(find('vocabulary-direction-korean')).toBeUndefined();
  find('vocabulary-options-toggle').props.onPress(); render();
  expect(find('vocabulary-options')).toBeDefined(); expect(find('vocabulary-topic-scroll').props.horizontal).toBe(true);
  find('vocabulary-direction-korean').props.onPress(); render();
  expect(card().direction).toBe('korean'); expect(saveVocabularyRating).not.toHaveBeenCalled();
  find('vocabulary-options-done').props.onPress(); render();
  expect(find('vocabulary-options')).toBeUndefined();
  nodes(tree).find(node => node.type === 'Screen').props.onLayout({ nativeEvent: { layout: { height: 520 } } }); render();
  expect(find('vocabulary-compact-header')).toBeUndefined(); expect(card().compact).toBe(false);
});

test('compact settings preserve search and close on Android back or account changes', async () => {
  mockWindow.fontScale = 1.5;
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  nodes(tree).find(node => node.type === 'Screen').props.onLayout({ nativeEvent: { layout: { height: 340 } } }); render();
  find('vocabulary-filter-toggle').props.onPress(); render();
  nodes(tree).find(node => node.type === 'TextInput').props.onChangeText('known'); render();
  nodes(tree).find(node => node.type === 'Modal').props.onRequestClose(); render();
  expect(find('vocabulary-options')).toBeUndefined(); expect(card().item.key).toBe('known');
  find('vocabulary-options-toggle').props.onPress(); render();
  expect(nodes(tree).find(node => node.type === 'TextInput').props.value).toBe('known');
  props = { ...props, db: {} as any, userId: 'other' }; render(); render();
  expect(find('vocabulary-options')).toBeUndefined();
});

test('opening the keyboard while searching does not replace the focused search field with compact controls', async () => {
  render(); await settle(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  find('vocabulary-search-toggle').props.onPress(); render();
  nodes(tree).find(node => node.type === 'Screen').props.onLayout({ nativeEvent: { layout: { height: 200 } } }); render();
  expect(nodes(tree).find(node => node.type === 'TextInput')).toBeDefined();
  expect(find('vocabulary-compact-header')).toBeUndefined();
  find('vocabulary-mode-list').props.onPress(); render(); find('vocabulary-mode-cards').props.onPress(); render();
  expect(find('vocabulary-compact-header')).toBeDefined();
});

test('list view renders speak before shadow outside expand pressable with bidirectional mutual exclusion and cleanup', async () => {
  render(); await settle(); render();
  const renderRow = () => {
    const rowEl = list().renderItem({ item: mockItem });
    return rowEl.type(rowEl.props);
  };
  const rowTree = renderRow();
  const rowNodes = nodes(rowTree);
  const expand = rowNodes.find(n => n.props?.testID === 'vocabulary-expand')!;
  const expandIds = nodes(expand).map(n => n.props?.testID).filter(Boolean);
  expect(expandIds).not.toContain('vocabulary-row-speak-known');
  expect(expandIds).not.toContain('vocabulary-row-shadow-known');

  const ids = rowNodes.map(n => n.props?.testID).filter(Boolean);
  expect(ids.indexOf('vocabulary-row-speak-known')).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf('vocabulary-row-shadow-known')).toBeGreaterThan(ids.indexOf('vocabulary-row-speak-known'));

  // Shadow stops TTS immediately
  rowNodes.find(n => n.props?.testID === 'vocabulary-row-speak-known')!.props.onPress();
  expect(mockSpeakQuestion).toHaveBeenCalledWith('known phrase');
  render();
  nodes(renderRow()).find(n => n.props?.testID === 'vocabulary-row-shadow-known')!.props.onPress();
  await settle();
  expect(mockStopSpeech).toHaveBeenCalled();
  expect(mockShadow.startRecording).toHaveBeenCalledTimes(1);

  // Speak stops active shadowing recording immediately
  render();
  nodes(renderRow()).find(n => n.props?.testID === 'vocabulary-row-speak-known')!.props.onPress();
  expect(mockShadow.cancelRecording).toHaveBeenCalledTimes(1);

  // Switching to card mode clears list shadowing
  mockShadow.clear.mockClear();
  find('vocabulary-mode-cards').props.onPress(); render();
  expect(mockShadow.clear).toHaveBeenCalled();
});
