import React from 'react';
import { AnswerFlowHint } from '../src/features/story/AnswerFlowHint';
import { InitialStoryScreen } from '../src/features/story/InitialStoryScreen';
import { QUESTION_CATALOG } from '../src/data/questions';
import { useRecordingDraft } from '../src/ui/useRecordingDraft';
import { executeLearningPipeline } from '../src/services/learningPipelineService';
import { createGatewayAiProviders } from '../src/ai/adapters/gatewayAiProvider';

let mockSlots: any[] = [], mockCursor = 0, mockDeps: any[][] = [], mockEffectCursor = 0;
let mockEffects: (() => void)[] = [], mockCleanup: ((() => void) | undefined)[] = [];
let mockBackground: (value: string) => void;
jest.mock('react', () => ({ ...jest.requireActual('react'),
  useState: (value: any) => {
    const index = mockCursor++;
    if (!(index in mockSlots)) mockSlots[index] = value;
    return [mockSlots[index], (next: any) => { mockSlots[index] = typeof next === 'function' ? next(mockSlots[index]) : next; }];
  },
  useRef: (value: any) => { const index = mockCursor++; return mockSlots[index] ?? (mockSlots[index] = { current: value }); },
  useEffect: (effect: () => any, deps: any[]) => {
    const index = mockEffectCursor++, old = mockDeps[index];
    if (!old || deps.some((value, i) => !Object.is(value, old[i]))) {
      mockDeps[index] = deps;
      mockEffects.push(() => { mockCleanup[index]?.(); mockCleanup[index] = effect(); });
    }
  },
}));
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: (styles: any) => styles, hairlineWidth: 1 },
  useWindowDimensions: () => ({ width: 320, height: 640, fontScale: 1.8 }),
  AppState: { addEventListener: (_: string, listener: any) => { mockBackground = listener; return { remove: jest.fn() }; } },
  findNodeHandle: () => null, AccessibilityInfo: { setAccessibilityFocus: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));
jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton', Icon: 'Icon', PageScroll: 'PageScroll', Screen: 'Screen', ui: {} }));
jest.mock('../src/ui/RecorderPanel', () => ({ RecorderPanel: 'RecorderPanel' }));
jest.mock('../src/ui/useRecordingDraft', () => ({ useRecordingDraft: jest.fn() }));
jest.mock('../src/features/profile/AccountStatusHeader', () => ({ AccountStatusHeader: 'AccountStatusHeader' }));
jest.mock('../src/features/settings/AiDataDisclosure', () => ({ useAiDisclosure: () => ({ notice: null }) }));
jest.mock('../src/services/learningPipelineService', () => ({ executeLearningPipeline: jest.fn(), PipelineError: class extends Error {} }));
jest.mock('../src/ai/adapters/gatewayAiProvider', () => ({ createGatewayAiProviders: jest.fn() }));
jest.mock('../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(), addStateListener: () => ({ remove() {} }) } }));
jest.mock('../src/services/betaParticipationService', () => ({ onBetaChange: () => () => {}, notifyBetaChange: jest.fn(), syncBetaCompletions: jest.fn() }));
jest.mock('../src/services/speakingAllowanceService', () => ({ getSpeakingAllowance: async () => ({ remaining: null, account: null }), ensureSpeakingAllowance: jest.fn() }));

const nodes = (value: any): any[] => !value || typeof value !== 'object' ? [] : Array.isArray(value) ? value.flatMap(nodes) : [value, ...nodes(value.props?.children)];
let tree: any;
function draw(component: any, props: any) {
  mockCursor = 0; mockEffectCursor = 0;
  tree = component(props);
  mockEffects.splice(0).forEach(effect => effect());
  return tree;
}
const id = (value: string) => nodes(tree).find(node => node.props?.testID === value);
const question = (id = 'var_cafes_memorable_visit_1') => {
  const variant = QUESTION_CATALOG.variants.find(item => item.id === id)!;
  return { family: QUESTION_CATALOG.families.find(item => item.id === variant.family_id)!, variant };
};
beforeEach(() => {
  mockSlots = []; mockDeps = []; mockEffects = []; mockCleanup = [];
  jest.clearAllMocks();
});
afterEach(() => mockCleanup.forEach(cleanup => cleanup?.()));

test('hint is opt-in; button and Android Back close it without dispatching feedback or changing a recording', () => {
  const props = { ...question(), available: true };
  draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  id('answer-flow-hint-open').props.onPress(); draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(true);
  expect(id('answer-flow-hint-open').props.accessibilityState.expanded).toBe(true);
  id('answer-flow-hint-close').props.onPress(); draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  id('answer-flow-hint-open').props.onPress(); draw(AnswerFlowHint, props);
  id('answer-flow-hint-modal').props.onRequestClose(); draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  expect(executeLearningPipeline).not.toHaveBeenCalled();
  expect(createGatewayAiProviders).not.toHaveBeenCalled();
});

test('recording or processing hides an open hint immediately and re-enabling does not reopen it', () => {
  const props = { ...question(), available: true };
  draw(AnswerFlowHint, props); id('answer-flow-hint-open').props.onPress(); draw(AnswerFlowHint, props);
  draw(AnswerFlowHint, { ...props, available: false });
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  expect(id('answer-flow-hint-open').props.disabled).toBe(true);
  id('answer-flow-hint-open').props.onPress();
  draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
});

test('question changes and background close the old hint; returning never revives it', () => {
  const props = { ...question(), available: true };
  draw(AnswerFlowHint, props); id('answer-flow-hint-open').props.onPress(); draw(AnswerFlowHint, props);
  const next = { ...question('var_cafes_familiar_place_1'), available: true };
  draw(AnswerFlowHint, next);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  id('answer-flow-hint-open').props.onPress(); draw(AnswerFlowHint, next);
  expect(id('answer-flow-hint-focus').props.children).toContain('공간과 분위기');
  mockBackground('background'); draw(AnswerFlowHint, next);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
  draw(AnswerFlowHint, props);
  expect(id('answer-flow-hint-modal').props.visible).toBe(false);
});

test('large text has scrollable content, a fixed close button, and bounded safe-area height', () => {
  draw(AnswerFlowHint, { ...question(), available: true });
  const all = nodes(tree);
  expect(all.some(node => node.type === 'ScrollView')).toBe(true);
  const sheet = all.find(node => node.props?.accessibilityViewIsModal);
  expect(sheet.props.style[1].maxHeight).toBeLessThanOrEqual(640 - 24 - 24);
  const scroll = all.find(node => node.type === 'ScrollView');
  expect(nodes(scroll).some(node => node.props?.testID === 'answer-flow-hint-close')).toBe(false);
  expect(id('answer-flow-hint-close')).toBeDefined();
});

test.each([
  ['ready', true, false, true], ['paused', true, false, true], ['recording', true, false, false],
  ['starting', true, false, false], ['stopping', true, false, false], ['recorded', true, false, false],
  ['ready', false, false, false], ['ready', true, true, false],
])('speaking gate: phase=%s active=%s discoveryBusy=%s permits hints=%s', (phase, active, discoveryBusy, available) => {
  const draft = { snapshot: () => ({ phase }), start: jest.fn(), pause: jest.fn(), resume: jest.fn(), showScript: jest.fn(), markCommitted: jest.fn() };
  (useRecordingDraft as jest.Mock).mockReturnValue({ draft, state: { phase, asset: null, committed: false, scriptWasVisibleDuringRecording: false } });
  const props = { ...question(), db: {} as any, userId: 'synthetic-user', active, discoveryBusy, registerLeaveGuard: jest.fn(), onNextQuestion: jest.fn(), onStorySaved: jest.fn() };
  draw(InitialStoryScreen, props);
  const hint = nodes(tree).find(node => node.type === AnswerFlowHint);
  expect(hint.props.available).toBe(available);
  const recorder = nodes(tree).find(node => node.type === 'RecorderPanel');
  expect(recorder.props.readyPrompt).toBe('한국어를 섞어도 괜찮아요.\n내 이야기로 편하게 말해보세요.');
  expect(draft.start).not.toHaveBeenCalled(); expect(draft.pause).not.toHaveBeenCalled();
  expect(draft.resume).not.toHaveBeenCalled(); expect(draft.showScript).not.toHaveBeenCalled();
  expect(draft.markCommitted).not.toHaveBeenCalled(); expect(props.onStorySaved).not.toHaveBeenCalled();
});
