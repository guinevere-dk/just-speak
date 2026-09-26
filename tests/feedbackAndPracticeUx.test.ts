import React from 'react';
import { FeedbackCarousel, CompactExpressionsList } from '../src/features/notes/FeedbackContent';
import { RecorderPanel } from '../src/ui/RecorderPanel';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../src/ai/contracts';
import { RecordingDraft } from '../src/services/recordingDraft';
import { DraftState } from '../src/services/recordingDraft';

let mockHookValues: unknown[] = [];
let mockHookCursor = 0;
let mockPanRelease: ((event: unknown, gesture: { dx: number; dy: number }) => void) | undefined;

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (value: unknown) => {
    const slot = mockHookCursor++;
    if (!(slot in mockHookValues)) mockHookValues[slot] = value;
    return [mockHookValues[slot], (next: unknown) => {
      mockHookValues[slot] = typeof next === 'function' ? (next as (previous: unknown) => unknown)(mockHookValues[slot]) : next;
    }];
  },
  useEffect: jest.fn(),
  useRef: (value: unknown) => ({ current: value }),
}));
jest.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  TextInput: 'TextInput',
  StyleSheet: { create: (s: unknown) => s },
  PanResponder: {
    create: (config: { onPanResponderRelease: typeof mockPanRelease }) => {
      mockPanRelease = config.onPanResponderRelease;
      return { panHandlers: {} };
    },
  },
  ActivityIndicator: 'ActivityIndicator',
  ScrollView: 'ScrollView',
}));
jest.mock('expo-file-system', () => ({ Paths: {}, File: jest.fn(), Directory: jest.fn() }));
jest.mock('expo-audio', () => ({
  AudioModule: { AudioRecorder: jest.fn(() => ({
    prepareToRecordAsync: jest.fn().mockResolvedValue(undefined), record: jest.fn(), stop: jest.fn(),
  })) },
  getRecordingPermissionsAsync: jest.fn(), requestRecordingPermissionsAsync: jest.fn(),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a', android: { outputFormat: 'mpeg4', audioEncoder: 'aac' } } },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@expo/vector-icons/Feather', () => 'Feather');

type UiNode = React.ReactElement<{
  children?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  label?: string;
}>;

function collectNodes(root: React.ReactNode): UiNode[] {
  if (!React.isValidElement(root)) return [];
  const node = root as UiNode;
  return [node, ...React.Children.toArray(node.props.children).flatMap(collectNodes)];
}

function findByTestId(tree: React.ReactElement, testId: string): UiNode | undefined {
  return collectNodes(tree).find(n => n.props.testID === testId);
}

function renderedText(tree: React.ReactElement): string {
  return collectNodes(tree).map(n => React.Children.toArray(n.props.children).filter(child => typeof child === 'string' || typeof child === 'number').join('')).join(' ');
}

beforeEach(() => { mockHookValues = []; mockHookCursor = 0; mockPanRelease = undefined; });

describe('FeedbackCarousel component', () => {
  const sampleAnswer: AnswerGenerationOutput = {
    schema_version: '1.0',
    status: 'ready',
    answer: 'I love going to cafes.',
    coach_notes: [{
      kind: 'story_flow',
      message_ko: '자연스러운 표현을 사용했어요.',
      evidence_source: 'recommended_answer',
      origin: 'ai_suggestion',
    }],
    expressions: [],
  };

  const sampleAnalysis: PracticeAnalysisOutput = {
    schema_version: '1.0',
    status: 'ready',
    question_fit: 'well_matched',
    attempt_summary: '질문에 잘 어울리는 답변이에요.',
    maintained_strengths: ['억양과 템포가 좋아요.'],
    improvements_from_baseline: ['표현이 더 풍부해졌어요.'],
    evidence_backed_corrections: [
      { kind: 'grammar_error', original_quote: 'I go cafe', suggested_correction: 'I go to a cafe', reason_ko: '전치사와 관사 보완' },
    ],
    used_learned_expressions: [],
  };

  test('renders 1 card at a time with position indicator', () => {
    const element = FeedbackCarousel({
      analysis: sampleAnalysis,
      answer: sampleAnswer,
    }) as React.ReactElement;

    const indicatorNode = findByTestId(element, 'feedback-indicator');
    expect(indicatorNode).toBeDefined();
    expect(renderedText(element)).toContain('질문에 잘 어울리는 답변이에요.');
    expect(renderedText(element)).not.toContain('억양과 템포가 좋아요.');

    const prevBtn = findByTestId(element, 'feedback-prev-btn');
    const nextBtn = findByTestId(element, 'feedback-next-btn');
    expect(prevBtn).toBeDefined();
    expect(nextBtn).toBeDefined();
  });

  test('next button and horizontal swipe change only the displayed feedback item and position', () => {
    const render = () => { mockHookCursor = 0; return FeedbackCarousel({ analysis: sampleAnalysis, answer: sampleAnswer }) as React.ReactElement; };
    let tree = render();
    expect(renderedText(tree)).toContain('1 / 5');
    findByTestId(tree, 'feedback-next-btn')?.props.onPress?.();
    tree = render();
    expect(renderedText(tree)).toContain('2 / 5');
    expect(renderedText(tree)).toContain('억양과 템포가 좋아요.');
    expect(renderedText(tree)).not.toContain('질문에 잘 어울리는 답변이에요.');
    mockPanRelease?.({}, { dx: -60, dy: 0 });
    tree = render();
    expect(renderedText(tree)).toContain('3 / 5');
    expect(renderedText(tree)).toContain('표현이 더 풍부해졌어요.');
    mockPanRelease?.({}, { dx: 60, dy: 0 });
    tree = render();
    expect(renderedText(tree)).toContain('2 / 5');
  });

  test('preserves mock disclosure and includes non-empty structured evidence', () => {
    const analysis: PracticeAnalysisOutput = { ...sampleAnalysis, assistance_note: '대본을 봤어요.',
      used_learned_expressions: ['grab a coffee'], comparison_evidence: [{ before_quote: 'I go cafe', after_quote: 'I go to a cafe' }],
      provider_metadata: { provider: 'gateway_mock' } };
    const tree = FeedbackCarousel({ analysis, answer: sampleAnswer }) as React.ReactElement;
    expect(renderedText(tree)).toContain('예시 피드백이며 실제 음성 분석 결과가 아닙니다.');
    expect(renderedText(tree)).toContain('1 / 8');
  });

  test('shows fallback friendly message when no feedback items are present', () => {
    const emptyAnswer: AnswerGenerationOutput = {
      schema_version: '1.0',
      status: 'ready',
      answer: 'Sample',
      expressions: [],
    };
    const element = FeedbackCarousel({
      analysis: null,
      answer: emptyAnswer,
    }) as React.ReactElement;

    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('저장된 피드백이 없어요');
  });
});

describe('CompactExpressionsList component', () => {
  const expressions = [
    { english_expression: 'grab a coffee', meaning_ko: '커피를 마시다', usage_example: 'I usually grab a coffee on my way to work.' },
    { english_expression: 'spill the tea', meaning_ko: '수다를 떨다', usage_example: 'We met to spill the tea.' },
  ];

  test('renders expressions and their short meanings on one line', () => {
    const element = CompactExpressionsList({ expressions }) as React.ReactElement;
    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('grab a coffee');
    expect(allText).toContain('커피를 마시다');
    expect(allText).toContain('spill the tea');
    expect(allText).toContain('수다를 떨다');
  });

  test('expansion shows only stored example and original source classification', () => {
    const render = () => { mockHookCursor = 0; return CompactExpressionsList({ expressions: [{
      english_expression: 'grab a coffee', meaning_ko: '커피를 마시다', usage_example: 'I grab a coffee.',
      source_type: 'user_actual_expression', source_group: 'answer',
    }] }) as React.ReactElement; };
    let tree = render();
    expect(renderedText(tree)).not.toContain('I grab a coffee.');
    findByTestId(tree, 'expression-row-0')?.props.onPress?.();
    tree = render();
    expect(renderedText(tree)).toContain('I grab a coffee.');
    expect(renderedText(tree)).toContain('출처: 내 표현 · 답변 추천');
  });

  test('renders empty message when no expressions provided', () => {
    const element = CompactExpressionsList({ expressions: [] }) as React.ReactElement;
    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('저장된 표현이 없어요');
  });
});

describe('RecorderPanel simultaneous controls and state flow', () => {
  const mockDraft = {
    start: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    stop: jest.fn(),
    requestStop: jest.fn(),
    showScript: jest.fn(),
    snapshot: () => ({ phase: 'ready', asset: null, committed: false, scriptWasVisibleDuringRecording: false }),
  } as unknown as RecordingDraft;

  test('recording phase displays both Pause and Stop controls simultaneously', () => {
    const state: DraftState = {
      phase: 'recording',
      asset: null,
      committed: false,
      scriptWasVisibleDuringRecording: false,
    };
    const element = RecorderPanel({
      draft: mockDraft,
      state,
      active: true,
      scriptVisible: false,
      statusText: '말하기 중',
    }) as React.ReactElement;

    const pauseResumeBtn = findByTestId(element, 'record-pause-resume');
    const stopBtn = findByTestId(element, 'record-stop');
    expect(pauseResumeBtn).toBeDefined();
    expect(pauseResumeBtn?.props.label).toBe('일시정지');
    expect(stopBtn).toBeDefined();
    expect(stopBtn?.props.label).toBe('정지');

    // Verify speaking status badge
    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('말하기 중');
  });

  test('paused phase displays both Resume and Stop controls simultaneously', () => {
    const state: DraftState = {
      phase: 'paused',
      asset: null,
      committed: false,
      scriptWasVisibleDuringRecording: false,
    };
    const element = RecorderPanel({
      draft: mockDraft,
      state,
      active: true,
      scriptVisible: false,
    }) as React.ReactElement;

    const pauseResumeBtn = findByTestId(element, 'record-pause-resume');
    const stopBtn = findByTestId(element, 'record-stop');
    expect(pauseResumeBtn).toBeDefined();
    expect(pauseResumeBtn?.props.label).toBe('계속하기');
    expect(stopBtn).toBeDefined();

    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('일시정지됨');
  });

  test('script visible during recording displays 읽기 중 status', () => {
    const state: DraftState = {
      phase: 'recording',
      asset: null,
      committed: false,
      scriptWasVisibleDuringRecording: true,
    };
    const element = RecorderPanel({
      draft: mockDraft,
      state,
      active: true,
      scriptVisible: true,
      statusText: '읽기 중',
    }) as React.ReactElement;

    const allText = collectNodes(element).map(n => React.Children.toArray(n.props.children).join('')).join(' ');
    expect(allText).toContain('읽기 중');
  });
});
