import React from 'react';
import { ExpressionsScreen } from '../src/features/expressions/ExpressionsScreen';
import { VocabularyCard } from '../src/features/expressions/VocabularyCard';
import { getVocabularyProgress, saveVocabularyRating } from '../src/data/vocabularyStudy';

let mockSlots: any[] = [], mockCursor = 0, mockEffects: (() => void)[] = [], mockCleanups: (() => void)[] = [];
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
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', TouchableOpacity: 'Touch', ScrollView: 'ScrollView', FlatList: 'FlatList',
  StyleSheet: { create: (value: any) => value }, useWindowDimensions: () => ({ width: 320 }) }));
jest.mock('../src/ui/primitives', () => ({ Screen: 'Screen', Icon: 'Icon', ActionButton: 'ActionButton', ui: {} }));
jest.mock('../src/features/expressions/VocabularyCard', () => ({ VocabularyCard: 'VocabularyCard', VocabularyCounts: 'Counts' }));
jest.mock('../src/data/answerLearning', () => ({ collectVocabulary: () => [mockItem], getAnswerItems: jest.fn(async () => []), topicLabel: () => '집' }));
jest.mock('../src/data/vocabularyStudy', () => ({ ...jest.requireActual('../src/data/vocabularyStudy'), getVocabularyProgress: jest.fn(async () => ({})), saveVocabularyRating: jest.fn() }));
const nodes = (value: any): any[] => !value || typeof value !== 'object' ? [] : Array.isArray(value) ? value.flatMap(nodes) :
  [value, ...nodes(value.props?.children), ...nodes(value.props?.ListHeaderComponent)];
let props: React.ComponentProps<typeof ExpressionsScreen>, tree: any;
const render = () => { mockCursor = 0; tree = ExpressionsScreen(props); mockEffects.splice(0).forEach(effect => effect()); return tree; };
const find = (id: string) => nodes(tree).find(node => node.props?.testID === id)!;
const card = () => nodes(tree).find(node => node.type === VocabularyCard)!.props;
const list = () => nodes(tree).find(node => node.type === 'FlatList')!.props;
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
beforeEach(() => {
  mockSlots = []; mockCursor = 0; mockEffects = []; mockCleanups = []; jest.clearAllMocks();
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
  expect(list().data).toEqual([]);
  finish({ known: { easy: 1, hard: 0, cycleEasy: 1, mastered: false } });
  await expect(pending).rejects.toThrow('VOCABULARY_SCOPE_CHANGED');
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
