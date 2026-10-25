import React from 'react';
import { HomeScreen } from '../src/features/home/HomeScreen';
import { getNextQuestionId, getSelectedQuestion } from '../src/features/home/homeQuestionFlow';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, SEED_FAMILIES, SEED_VARIANTS } from '../src/data/seedData';
import { IDatabase } from '../src/data/databaseInterface';
import { resolveRecallQuestion } from '../src/features/practice/recallQuestion';
import { InitialStory } from '../src/domain/types';
import { getEligibleQuestionCatalog } from '../src/domain/topicPreferences';
import { QUESTION_CATALOG } from '../src/data/questions';
import { QuestionCatalog } from '../src/domain/questionCatalog';
import { QuestionSpeechController } from '../src/services/questionSpeechService';

jest.mock('react', () => ({ ...jest.requireActual('react'), useState: jest.fn(), useEffect: jest.fn() }));
jest.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  SafeAreaView: 'SafeAreaView', ScrollView: 'ScrollView', Text: 'Text',
  TouchableOpacity: 'TouchableOpacity', View: 'View',
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@expo/vector-icons/Feather', () => 'Feather');

type UiNode = React.ReactElement<{ children?: React.ReactNode; onPress?: () => void | Promise<void>; accessibilityLabel?: string; testID?: string }>;
let meaningVisible = false;
const speech: QuestionSpeechController = {
  isAvailable: jest.fn().mockResolvedValue(true),
  speakQuestion: jest.fn().mockResolvedValue(undefined),
  stopQuestionSpeech: jest.fn().mockResolvedValue(undefined),
  addStateListener: jest.fn(() => ({ remove: jest.fn() })),
};

function renderHome(selectedQuestionId: string, onQuestionChange = jest.fn(), onStartSpeaking = jest.fn(),
  eligible: QuestionCatalog = { families: ACTIVE_QUESTION_FAMILIES, variants: ACTIVE_QUESTION_VARIANTS }) {
  const useStateMock = React.useState as jest.Mock;
  useStateMock.mockReset();
  useStateMock.mockImplementationOnce(() => [meaningVisible, (next: boolean | ((old: boolean) => boolean)) => {
    meaningVisible = typeof next === 'function' ? next(meaningVisible) : next;
  }]);
  useStateMock.mockImplementationOnce(() => [true, jest.fn()]);
  useStateMock.mockImplementationOnce(() => [false, jest.fn()]);
  useStateMock.mockImplementationOnce(() => [null, jest.fn()]);
  useStateMock.mockImplementationOnce(() => [false, jest.fn()]);
  return {
    tree: HomeScreen({ selectedQuestionId, eligibleFamilies: eligible.families,
      eligibleVariants: eligible.variants, onQuestionChange, onStartSpeaking, onSettings: jest.fn(), questionSpeech: speech }) as UiNode,
    onQuestionChange,
    onStartSpeaking,
  };
}

function nodes(root: React.ReactNode): UiNode[] {
  if (!React.isValidElement(root)) return [];
  const node = root as UiNode;
  return [node, ...React.Children.toArray(node.props.children).flatMap(nodes)];
}

function button(tree: UiNode, label: string): UiNode {
  const found = nodes(tree).find((node) => node.props.accessibilityLabel === label && node.props.onPress);
  if (!found) throw new Error(`Missing button ${label}`);
  return found;
}

beforeEach(() => { meaningVisible = false; jest.clearAllMocks(); });

test('Home renders the selected English question and passes its exact family and variant to speaking', async () => {
  const chosen = SEED_VARIANTS.find(variant => variant.id === 'var_travel_unexpected_problem_1')!;
  const { tree, onStartSpeaking } = renderHome(chosen.id);
  expect(nodes(tree).some((node) => node.props.children === chosen.prompt_en)).toBe(true);
  await button(tree, '말하기 시작').props.onPress!();
  expect(onStartSpeaking).toHaveBeenCalledWith(
    SEED_FAMILIES.find((family) => family.id === chosen.family_id), chosen
  );
});

test('Home keeps question, primary action, and compact secondary actions in that order with stable hooks', () => {
  const chosen = SEED_VARIANTS[0];
  const { tree } = renderHome(chosen.id);
  const rendered = nodes(tree);
  const promptIndex = rendered.findIndex(node => node.props.children === chosen.prompt_en);
  const startIndex = rendered.findIndex(node => node.props.testID === 'home-start-speaking');
  const listenIndex = rendered.findIndex(node => node.props.testID === 'home-listen-question');
  const meaningIndex = rendered.findIndex(node => node.props.testID === 'home-toggle-meaning');
  const nextIndex = rendered.findIndex(node => node.props.testID === 'home-next-question');
  expect(promptIndex).toBeGreaterThanOrEqual(0);
  expect(startIndex).toBeGreaterThan(promptIndex);
  expect(listenIndex).toBeGreaterThan(startIndex);
  expect(meaningIndex).toBeGreaterThan(listenIndex);
  expect(nextIndex).toBeGreaterThan(meaningIndex);
});

test('filtered Home cycles only selected Topics and passes exact Variant and Family to speaking', async () => {
  const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['home', 'music'] });
  const chosen = eligible.variants.find(variant => variant.id === 'var_home_current_description_2')!;
  const onQuestionChange = jest.fn();
  const onStartSpeaking = jest.fn();
  const { tree } = renderHome(chosen.id, onQuestionChange, onStartSpeaking, eligible);
  expect(nodes(tree).some(node => node.props.children === chosen.prompt_en)).toBe(true);
  await button(tree, '말하기 시작').props.onPress!();
  expect(onStartSpeaking).toHaveBeenCalledWith(eligible.families.find(family => family.id === chosen.family_id), chosen);
  await button(tree, '다른 질문 보기').props.onPress!();
  const nextId = onQuestionChange.mock.calls[0][0];
  expect(nextId).not.toBe(chosen.id);
  expect(eligible.variants.some(variant => variant.id === nextId)).toBe(true);
});

test('changing question chooses a different valid variant and meaning never changes identity', async () => {
  const chosen = SEED_VARIANTS[0];
  const onQuestionChange = jest.fn();
  const onStartSpeaking = jest.fn();
  let { tree } = renderHome(chosen.id, onQuestionChange, onStartSpeaking);
  button(tree, '뜻 보기').props.onPress!();
  tree = renderHome(chosen.id, onQuestionChange, onStartSpeaking).tree;
  expect(nodes(tree).some((node) => node.props.children === chosen.meaning_ko)).toBe(true);
  await button(tree, '말하기 시작').props.onPress!();
  expect(onStartSpeaking.mock.calls[0][1].id).toBe(chosen.id);
  await button(tree, '다른 질문 보기').props.onPress!();
  const nextId = onQuestionChange.mock.calls[0][0];
  expect(SEED_VARIANTS.some((variant) => variant.id === nextId)).toBe(true);
  expect(nextId).not.toBe(chosen.id);
  expect(meaningVisible).toBe(false);
  expect(getNextQuestionId(chosen.id, ACTIVE_QUESTION_VARIANTS, ACTIVE_QUESTION_FAMILIES)).toBe(nextId);
});

test('controlled selection survives Home remount after visiting Notes', () => {
  const selectedId = SEED_VARIANTS[5].id;
  renderHome(selectedId);
  const { tree } = renderHome(selectedId);
  expect(nodes(tree).some((node) => node.props.children === SEED_VARIANTS[5].prompt_en)).toBe(true);
  expect(getSelectedQuestion(selectedId, SEED_FAMILIES, SEED_VARIANTS).variant.id).toBe(selectedId);
});

test('secondary actions and speaking entry perform no write or provider call', async () => {
  const fetchSpy = jest.spyOn(global, 'fetch');
  const getFirstAsync = jest.fn().mockResolvedValue(null);
  const runAsync = jest.fn();
  const db = { getFirstAsync, runAsync } as unknown as IDatabase;
  const chosen = SEED_VARIANTS[0];
  const { tree } = renderHome(chosen.id);
  button(tree, '뜻 보기').props.onPress!();
  await button(tree, '다른 질문 보기').props.onPress!();
  const entry = await resolveSpeakingEntry(db, 'user', SEED_FAMILIES[0], chosen);
  expect(entry).toEqual({ kind: 'new_answer', family: SEED_FAMILIES[0], variant: chosen });
  expect(runAsync).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

test('existing family note and answer still open a new answer with selected question identity', async () => {
  const fetchSpy = jest.spyOn(global, 'fetch');
  const note = { id: 'note_existing', family_id: SEED_FAMILIES[0].id, user_id: 'user' };
  const answer = { id: 'answer_existing', note_id: note.id };
  const getFirstAsync = jest.fn().mockResolvedValueOnce(note).mockResolvedValueOnce(answer);
  const runAsync = jest.fn();
  const db = { getFirstAsync, runAsync } as unknown as IDatabase;
  const chosen = SEED_VARIANTS[1];
  const entry = await resolveSpeakingEntry(db, 'user', SEED_FAMILIES[0], chosen);
  expect(entry).toEqual({ kind: 'new_answer', family: SEED_FAMILIES[0], variant: chosen });
  expect(getFirstAsync).not.toHaveBeenCalled();
  expect(runAsync).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

test('speaking attempt uses the exact Home variant even when the note began with another variant', () => {
  const originalStory = {
    question_variant_id: SEED_VARIANTS[0].id,
    prompt_snapshot: SEED_VARIANTS[0].prompt_en,
    variant_version: 1,
  } as InitialStory;
  const selected = SEED_VARIANTS[1];
  expect(resolveRecallQuestion(selected, originalStory)).toEqual({
    questionVariantId: selected.id,
    promptSnapshot: selected.prompt_en,
    variantVersion: selected.variant_version,
  });
  expect(resolveRecallQuestion(undefined, originalStory).questionVariantId).toBe(originalStory.question_variant_id);
});

test('existing note without a script also opens a new answer', async () => {
  const getFirstAsync = jest.fn().mockResolvedValueOnce({ id: 'note_existing', family_id: SEED_FAMILIES[0].id, user_id: 'user' }).mockResolvedValueOnce(null);
  const runAsync = jest.fn();
  const entry = await resolveSpeakingEntry({ getFirstAsync, runAsync } as unknown as IDatabase, 'user', SEED_FAMILIES[0], SEED_VARIANTS[0]);
  expect(entry.kind).toBe('new_answer');
  expect(getFirstAsync).not.toHaveBeenCalled();
  expect(runAsync).not.toHaveBeenCalled();
});
