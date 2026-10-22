jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
import React from 'react';
jest.mock('../src/features/goals/PracticeGoalContext',()=>({usePracticeGoal:()=>({goal:null,ready:true,error:false,available:false})}));
import { InitialStoryScreen } from '../src/features/story/InitialStoryScreen';
import { QUESTION_CATALOG } from '../src/data/questions';
import { QuestionSpeechService } from '../src/services/questionSpeechService';
import { useRecordingDraft } from '../src/ui/useRecordingDraft';
jest.mock('react', () => ({ ...jest.requireActual('react'), useState: (initial: unknown) => [initial, jest.fn()], useRef: (initial: unknown) => ({ current: initial }), useEffect: jest.fn() }));
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: (s: unknown) => s }, useWindowDimensions: () => ({ width: 390 }), AppState: { addEventListener: () => ({ remove() {} }) } }));
jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton', PageScroll: 'PageScroll', Screen: 'Screen', ui: {} }));
jest.mock('../src/ui/RecorderPanel', () => ({ RecorderPanel: 'RecorderPanel' }));
jest.mock('../src/ui/useRecordingDraft', () => ({ useRecordingDraft: jest.fn() }));
jest.mock('../src/features/settings/AiDataDisclosure', () => ({ useAiDisclosure: () => ({ notice: null }) }));
jest.mock('../src/services/learningPipelineService', () => ({ executeLearningPipeline: jest.fn(), PipelineError: class extends Error {} }));
jest.mock('../src/ai/adapters/gatewayAiProvider', () => ({ createGatewayAiProviders: jest.fn() }));
jest.mock('../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(), addStateListener: jest.fn() } }));
jest.mock('../src/services/betaParticipationService', () => ({ getBetaParticipation: jest.fn(), onBetaChange: jest.fn(), ensureBetaParticipation: jest.fn(), syncBetaCompletions: jest.fn() }));
function nodes(root: React.ReactNode): React.ReactElement<any>[] {
  if (!React.isValidElement(root)) return [];
  const element = root as React.ReactElement<any>;
  return [element, ...React.Children.toArray(element.props.children).flatMap(nodes)];
}
function render(discoveryBusy = false, hasAlternative = true) {
  const variant = QUESTION_CATALOG.variants.find(v => v.id === 'var_travel_desc_1')!;
  const props = { db: {} as any, userId: 'user', family: QUESTION_CATALOG.families.find(f => f.id === variant.family_id)!, variant,
    active: true, registerLeaveGuard: jest.fn(), onNextQuestion: jest.fn(async () => undefined), onStorySaved: jest.fn(), beforeRecord: jest.fn(async () => undefined), discoveryBusy, hasAlternative };
  const tree = InitialStoryScreen(props);
  return { props, all: nodes(tree as React.ReactNode) };
}
beforeEach(() => {
  (useRecordingDraft as jest.Mock).mockReturnValue({ draft: { snapshot: () => ({ phase: 'ready' }) }, state: { phase: 'ready' } });
  (QuestionSpeechService.stopQuestionSpeech as jest.Mock).mockReset();
});
test('actual next button ignores rapid taps and guards recorder while stopping speech', async () => {
  let release!: () => void;
  (QuestionSpeechService.stopQuestionSpeech as jest.Mock).mockImplementation(() => new Promise<void>(done => { release = done; }));
  const { props, all } = render();
  const button = all.find(n => n.props.testID === 'discovery-next')!;
  button.props.onPress(); button.props.onPress();
  expect(QuestionSpeechService.stopQuestionSpeech).toHaveBeenCalledTimes(1);
  const recorder = all.find(n => n.type === 'RecorderPanel')!;
  await expect(recorder.props.beforeStart()).rejects.toThrow('QUESTION_SELECTION_IN_PROGRESS');
  expect(props.beforeRecord).not.toHaveBeenCalled();
  release(); await new Promise(done => setImmediate(done));
  expect(props.onNextQuestion).toHaveBeenCalledTimes(1);
});
test.each([[true, true], [false, false]])('actual next button disables while busy=%s or without alternative=%s', (busy, alternative) => {
  const { props, all } = render(busy, alternative);
  const button = all.find(n => n.props.testID === 'discovery-next')!;
  expect(button.props.disabled).toBe(true); button.props.onPress();
  expect(props.onNextQuestion).not.toHaveBeenCalled();
  expect(QuestionSpeechService.stopQuestionSpeech).not.toHaveBeenCalled();
});
