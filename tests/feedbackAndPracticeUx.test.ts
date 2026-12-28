import React from 'react';
import { FeedbackCarousel, CompactExpressionsList } from '../src/features/notes/FeedbackContent';
import { RecorderPanel } from '../src/ui/RecorderPanel';
import { RecordingFeedbackBar } from '../src/ui/RecordingFeedbackBar';
import { AudioPlayback } from '../src/ui/AudioPlayback';
import { AnswerPractice } from '../src/features/practice/AnswerPractice';
import { VocabularyRow, ExpressionsScreen } from '../src/features/expressions/ExpressionsScreen';
import { NoteDetailScreen } from '../src/features/notes/NoteDetailScreen';
import { NotesListScreen } from '../src/features/notes/NotesListScreen';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../src/ai/contracts';
import { RecordingDraft } from '../src/services/recordingDraft';
import { DraftState } from '../src/services/recordingDraft';

let mockHookValues: unknown[] = [];
let mockHookCursor = 0;
let mockPanRelease: ((event: unknown, gesture: { dx: number; dy: number }) => void) | undefined;
let mockPracticeState: DraftState;
let mockPracticeDraft: RecordingDraft;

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
  useCallback: (callback: unknown) => callback,
}));
jest.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Pressable: 'Pressable',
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
  FlatList: 'FlatList',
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
    loop: (item: any) => ({ start: jest.fn(), stop: jest.fn(), item }),
    timing: (_value: any, _config: any) => ({ start: jest.fn(), stop: jest.fn() }),
  },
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
jest.mock('../src/ui/useRecordingDraft', () => ({
  useRecordingDraft: () => ({ draft: mockPracticeDraft, state: mockPracticeState }),
  confirmRecordingLeave: jest.fn(),
}));

type UiNode = React.ReactElement<{
  children?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  label?: string;
  title?: string;
  compactActions?: React.ReactNode;
  leadingCompactAction?: React.ReactNode;
  asset?: unknown;
  scriptVisible?: boolean;
  showReadyMeter?: boolean;
  startLabel?: string;
  statusText?: string;
  style?: unknown;
  ListHeaderComponent?: React.ReactNode;
  data?: unknown[];
  renderItem?: ({ item }: { item: any }) => React.ReactNode;
}>;

const expandUiNames = new Set(['SegmentedToggle', 'FilterChip', 'UnderlineTabs', 'NavTrigger', 'AppButton', 'SurfaceCard', 'MetaTag', 'MetaDotLine']);
function collectNodes(root: React.ReactNode): UiNode[] {
  if (!React.isValidElement(root)) return [];
  const node = root as UiNode;
  if (typeof node.type === 'function' && expandUiNames.has(node.type.name)) {
    return [node, ...collectNodes((node.type as (p: unknown) => React.ReactNode)(node.props))];
  }
  if (node.type && typeof node.type === 'object' && typeof (node.type as { render?: unknown }).render === 'function') {
    const r = (node.type as { render: (p: unknown, ref: unknown) => React.ReactNode }).render;
    if (expandUiNames.has(r.name)) {
      return [node, ...collectNodes(r(node.props, (node as { ref?: unknown }).ref))];
    }
  }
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
    expect(renderedText(tree)).toContain('예시 코칭이며 실제 음성 분석 결과가 아닙니다.');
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
    expect(allText).toContain('저장된 코칭이 없어요');
  });

  test('new coaching cards are content-driven and suppress historical rubric cards', () => {
    const answer: AnswerGenerationOutput = { schema_version: '1.1', status: 'ready',
      answer: 'We take our dog to a cafe on weekends.', question_alignment: 'needs_redirect',
      feedback_cards: [{ type: 'core_diagnosis', title_ko: '먼저 질문', message_ko: '질문은 집에서 보낸 하루인데 답은 평소 주말이에요.' },
        { type: 'corrections', title_ko: '표현', corrections: [{ original: 'I grew a dog', improved: 'I have a dog', reason_ko: '기르는 의미' }] }],
      expressions: [{ english_expression: 'on weekends', meaning_ko: '주말마다',
        usage_example: 'We take our dog to a cafe on weekends.', source_type: 'ai_suggested_expression' }] };
    const render = () => { mockHookCursor = 0; return FeedbackCarousel({ analysis: sampleAnalysis, answer }) as React.ReactElement; };
    let tree = render();
    expect(renderedText(tree)).toContain('1 / 2');
    expect(renderedText(tree)).toContain('질문은 집에서 보낸 하루');
    expect(renderedText(tree)).not.toContain('질문 적합도');
    expect(renderedText(tree)).not.toContain(answer.answer);
    findByTestId(tree, 'feedback-next-btn')?.props.onPress?.();
    tree = render();
    expect(renderedText(tree)).toContain('I have a dog');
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
    expect(stopBtn?.props.label).toBe('녹음 마치기');

    const feedbackEl = collectNodes(element).find(n => n.type === RecordingFeedbackBar)!;
    expect(feedbackEl).toBeDefined();
    mockHookCursor = 0;
    const feedbackTree = RecordingFeedbackBar({ ...feedbackEl.props, metering: -25 } as any) as React.ReactElement;
    const info = findByTestId(feedbackTree, 'recorder-info-row');
    expect(info).toBeDefined();
    expect(collectNodes(feedbackTree).some(n => n.props.accessibilityLabel === '실제 마이크 입력 크기')).toBe(true);
    expect(collectNodes(info).some(n => n.props.accessibilityLabel === '녹음 시간 00:00')).toBe(true);
    const allText = renderedText(info!);
    expect(allText).toContain('말하기 중');
    expect(allText.match(/말하기 중/g)).toHaveLength(1);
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

    const feedbackEl = collectNodes(element).find(n => n.type === RecordingFeedbackBar)!;
    expect(feedbackEl).toBeDefined();
    mockHookCursor = 0;
    const feedbackTree = RecordingFeedbackBar({ ...feedbackEl.props, metering: -25 } as any) as React.ReactElement;
    expect(collectNodes(feedbackTree).some(n => n.props.accessibilityLabel === '녹음 일시정지')).toBe(true);
    expect(renderedText(feedbackTree)).not.toContain('일시정지됨');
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

    const feedbackEl = collectNodes(element).find(n => n.type === RecordingFeedbackBar)!;
    expect(feedbackEl).toBeDefined();
    mockHookCursor = 0;
    const feedbackTree = RecordingFeedbackBar({ ...feedbackEl.props, metering: -25 } as any) as React.ReactElement;
    expect(renderedText(feedbackTree)).toContain('읽기 중');
  });

  test('completed speaking keeps playback, re-record and submit in one compact action row', async () => {
    const submit = jest.fn(async () => {});
    const draft = { ...mockDraft, start: jest.fn(async () => {}) } as unknown as RecordingDraft;
    const state: DraftState = { phase: 'recorded', asset: {
      id: 'saved', file_uri: 'file:///saved.m4a', relative_path: 'saved.m4a', duration_ms: 2400,
      file_size_bytes: 1024, mime_type: 'audio/m4a', category: 'initial_story', state: 'verified', created_at: '2026-09-26',
    }, committed: false, scriptWasVisibleDuringRecording: false };
    const tree = RecorderPanel({ draft, state, active: true, onSubmit: submit }) as React.ReactElement;
    const playback = collectNodes(tree).find(n => n.type === AudioPlayback);
    expect(playback?.props.compactActions).toBeDefined();
    const actions = collectNodes(playback?.props.compactActions);
    expect(actions.find(n => n.props.testID === 'record-start')?.props.label).toBe('다시 녹음');
    expect(actions.find(n => n.props.testID === 'speaking-submit')?.props.accessibilityLabel).toBe('AI 코칭');
    actions.find(n => n.props.testID === 'speaking-submit')?.props.onPress?.();
    expect(submit).toHaveBeenCalledTimes(1);
    actions.find(n => n.props.testID === 'record-start')?.props.onPress?.();
    await Promise.resolve();
    expect(draft.start).toHaveBeenCalledTimes(1);
    mockHookValues = []; mockHookCursor = 0;
    const audioTree = AudioPlayback({ asset: state.asset!, compactActions: playback?.props.compactActions }) as React.ReactElement;
    expect(findByTestId(audioTree, 'audio-playback')?.props.label).toBe('듣기');
    expect(renderedText(audioTree)).toContain('0:00 / 0:02');
  });
});

test('practice enters an idle blurred ready state and reveal before Record changes the pending classification', () => {
  mockPracticeState = { phase: 'ready', asset: null, committed: false, scriptWasVisibleDuringRecording: false };
  mockPracticeDraft = { showScript: jest.fn(), start: jest.fn(async () => {}), snapshot: () => mockPracticeState } as unknown as RecordingDraft;
  const props = { db: {} as any, recordId: 'answer', script: { id: 'recommended', content: 'Recommended script.' } as any,
    active: true, registerLeaveGuard: jest.fn(), onSaved: jest.fn(async () => {}) };
  const render = () => { mockHookCursor = 0; return AnswerPractice(props) as React.ReactElement; };
  let tree = render();
  expect(findByTestId(tree, 'practice-script-card')).toBeDefined();
  expect(findByTestId(tree, 'practice-exit')).toBeUndefined();
  expect(renderedText(tree)).not.toContain('연습 닫기');
  const script = collectNodes(tree).find(n => n.props.children === 'Recommended script.');
  expect(script?.props.style).toBeDefined();
  let panel = collectNodes(tree).find(n => n.type === RecorderPanel)!;
  expect(panel.props).toMatchObject({ showReadyMeter: true, startLabel: '녹음', scriptVisible: false, statusText: '말하기 준비', inline: true });
  mockHookValues = []; mockHookCursor = 0;
  let controls = RecorderPanel(panel.props as any) as React.ReactElement;
  expect(findByTestId(controls, 'record-start')?.props.label).toBe('녹음');
  expect(findByTestId(controls, 'record-stop')).toBeUndefined();
  expect(collectNodes(controls).some(n => n.props.accessibilityLabel === '마이크 입력 대기 중')).toBe(true);
  expect(findByTestId(controls, 'recorder-info-row')).toBeDefined();
  expect(mockPracticeDraft.start).not.toHaveBeenCalled();

  mockHookValues = []; mockHookCursor = 0;
  tree = render();
  findByTestId(tree, 'practice-toggle-script')?.props.onPress?.();
  tree = render();
  panel = collectNodes(tree).find(n => n.type === RecorderPanel)!;
  expect(panel.props).toMatchObject({ scriptVisible: true, statusText: '읽기 준비' });
  expect(mockPracticeDraft.start).not.toHaveBeenCalled();
});

test('saved practice offers a fresh ready attempt while keeping the same script layout and saved audio', async () => {
  const savedAsset = { id: 'saved-practice', file_uri: 'file:///saved-practice.m4a', relative_path: 'saved-practice.m4a',
    duration_ms: 2400, file_size_bytes: 1024, mime_type: 'audio/m4a', category: 'practice_speaking',
    state: 'verified', created_at: '2026-09-26' };
  mockPracticeState = { phase: 'recorded', asset: savedAsset, committed: true, scriptWasVisibleDuringRecording: false } as DraftState;
  const discard = jest.fn(async () => { mockPracticeState = { phase: 'ready', asset: null, committed: false, scriptWasVisibleDuringRecording: false }; });
  mockPracticeDraft = { showScript: jest.fn(), discard, start: jest.fn(), snapshot: () => mockPracticeState } as unknown as RecordingDraft;
  const props = { db: {} as any, recordId: 'answer-1', script: { id: 'script-1', content: 'The same actual script stays mounted.' } as any,
    active: true, registerLeaveGuard: jest.fn(), onSaved: jest.fn(async () => {}) };
  const render = () => { mockHookCursor = 0; return AnswerPractice(props) as React.ReactElement; };
  let tree = render();
  const hiddenScript = findByTestId(tree, 'practice-script-text');
  expect(hiddenScript?.props.children).toBe(props.script.content);
  expect(findByTestId(tree, 'practice-script-overlay')).toBeUndefined();
  expect(findByTestId(tree, 'practice-completed-counts')).toBeDefined();
  let playback = collectNodes(tree).find(n => n.type === AudioPlayback)!;
  expect(playback.props.asset).toBe(savedAsset);
  expect(findByTestId(playback.props.compactActions as React.ReactElement, 'practice-repeat')?.props.label).toBe('한 번 더');
  expect(findByTestId(playback.props.leadingCompactAction as React.ReactElement, 'practice-completed-script')?.props.label).toBe('대본');
  mockHookCursor = 0;
  const row = AudioPlayback(playback.props as any) as React.ReactElement;
  expect(['대본', '듣기', '한 번 더'].every(label => collectNodes(row).some(n => n.props.label === label))).toBe(true);
  findByTestId(playback.props.leadingCompactAction as React.ReactElement, 'practice-completed-script')?.props.onPress?.();
  tree = render();
  expect(findByTestId(tree, 'practice-script-text')?.props.children).toBe(hiddenScript?.props.children);
  expect(findByTestId(tree, 'practice-script-overlay')).toBeUndefined();
  playback = collectNodes(tree).find(n => n.type === AudioPlayback)!;
  findByTestId(playback.props.compactActions as React.ReactElement, 'practice-repeat')?.props.onPress?.();
  await Promise.resolve();
  expect(discard).toHaveBeenCalledTimes(1);
  tree = render();
  expect(findByTestId(tree, 'practice-script-overlay')).toBeDefined();
  const panel = collectNodes(tree).find(n => n.type === RecorderPanel)!;
  expect(panel.props).toMatchObject({ scriptVisible: false, statusText: '말하기 준비' });
  expect(mockPracticeDraft.start).not.toHaveBeenCalled();
});

test('answer notes browse Korean topic then family before opening exact answer context', () => {
  const items = [
    { id: 'a1', note_id: 'n1', family_id: 'home-comparison', title_ko: '집의 과거와 현재 비교', topic: 'home', prompt_en: 'Question one', transcript_raw: 'Answer one',
      created_at: '2026-09-27', reading_count: 2, speaking_count: 1, answer_generation_json: '{}' },
    { id: 'a2', note_id: 'n1', family_id: 'home-comparison', title_ko: '집의 과거와 현재 비교', topic: 'home', prompt_en: 'Question two', transcript_raw: 'Answer two',
      created_at: '2026-09-26', reading_count: 1, speaking_count: 3, answer_generation_json: '{}' },
    { id: 'a3', note_id: 'n2', family_id: 'travel-memory', title_ko: '기억에 남는 여행', topic: 'travel', prompt_en: 'Travel question', transcript_raw: 'Travel answer',
      created_at: '2026-09-25', reading_count: 0, speaking_count: 1, answer_generation_json: '{}' },
  ];
  mockHookValues = [items, false, false, '', false]; mockHookCursor = 0;
  const onSelectNote = jest.fn();
  const render = () => { mockHookCursor = 0; return NotesListScreen({ db: {} as any, userId: 'u1', active: true, refresh: 0,
    onSelectNote, onGoHome: jest.fn() }) as React.ReactElement; };
  let list = collectNodes(render()).find(n => n.type === 'FlatList')!;
  expect(list.props.data?.map((family:any)=>family.familyId)).toEqual(['home-comparison','travel-memory']);
  let header = list.props.ListHeaderComponent as React.ReactElement;
  findByTestId(header,'notes-mode-topic')?.props.onPress?.();
  list=collectNodes(render()).find(n=>n.type==='FlatList')!;
  expect(list.props.data).toEqual([]);
  header=list.props.ListHeaderComponent as React.ReactElement;
  expect(renderedText(header)).toContain('집');
  expect(renderedText(header)).toContain('답변 2');
  expect(renderedText(header)).not.toContain('Question one');
  findByTestId(header, 'notes-topic-home')?.props.onPress?.();
  expect(onSelectNote).not.toHaveBeenCalled();
  list = collectNodes(render()).find(n => n.type === 'FlatList')!;
  expect(list.props.data).toHaveLength(1);
  const familyCard = list.props.renderItem?.({ item: list.props.data?.[0] }) as React.ReactElement;
  expect(renderedText(familyCard)).toContain('집의 과거와 현재 비교');
  expect(renderedText(familyCard)).not.toContain('Question one');
  findByTestId(familyCard, 'notes-family-home-comparison')?.props.onPress?.();
  expect(onSelectNote).toHaveBeenCalledWith('n1', 'a1', ['a1', 'a2']);
  header = list.props.ListHeaderComponent as React.ReactElement;
  findByTestId(header, 'notes-mode-recent')?.props.onPress?.();
  list = collectNodes(render()).find(n => n.type === 'FlatList')!;
  expect(list.props.data).toHaveLength(2);
  expect(list.props.data?.map((family: any) => family.titleKo)).toEqual(['집의 과거와 현재 비교', '기억에 남는 여행']);
});

test('answer detail keeps practice in its script section without replacing the page header', () => {
  const record = { id: 'a1', note_id: 'n1', family_id: 'home-comparison', title_ko: '집의 과거와 현재 비교', topic: 'home', prompt_en: 'Describe your home.', created_at: '2026-09-26T00:00:00Z',
    reading_count: 0, speaking_count: 0, answer_generation_json: '{}', practice_analysis_json: '{}', answer_version_id: 'recommended' };
  const script = { id: 'recommended', content: 'I live in a quiet neighborhood.' };
  mockHookValues = [[record], false, false, script, null, 0, true, false, false, false]; mockHookCursor = 0;
  const tree = NoteDetailScreen({ db: {} as any, userId: 'u1', noteId: 'n1', learningRecordId: 'a1', contextIds: ['a1'],
    active: true, registerLeaveGuard: jest.fn(), onBack: jest.fn(), onAnswerChange: jest.fn(), onDataChange: jest.fn() }) as React.ReactElement;
  const section = findByTestId(tree, 'practice-script-section');
  expect(section).toBeDefined();
  expect(collectNodes(section).some(n => n.type === AnswerPractice)).toBe(true);
  expect(renderedText(tree)).toContain('Describe your home.');
  expect(renderedText(tree)).toContain('연습 대본');
  expect(collectNodes(tree).some(n => n.type === FeedbackCarousel)).toBe(false);
  expect(collectNodes(tree).some(n => n.type === CompactExpressionsList)).toBe(false);
  expect(renderedText(tree)).not.toContain('연습 닫기');
  findByTestId(tree, 'note-tab-compare')?.props.onPress?.();
  mockHookCursor = 0;
  const compareTree = NoteDetailScreen({ db: {} as any, userId: 'u1', noteId: 'n1', learningRecordId: 'a1', contextIds: ['a1'],
    active: true, registerLeaveGuard: jest.fn(), onBack: jest.fn(), onAnswerChange: jest.fn(), onDataChange: jest.fn() }) as React.ReactElement;
  expect(collectNodes(compareTree).some(n => n.type === FeedbackCarousel)).toBe(true);
});

test('family detail keeps original variant questions separate while paging its answers', async () => {
  const base = { note_id: 'n1', family_id: 'home-comparison', title_ko: '집의 과거와 현재 비교', topic: 'home',
    reading_count: 0, speaking_count: 0, answer_generation_json: '{}', practice_analysis_json: '{}' };
  const first = { ...base, id: 'a1', prompt_en: 'How is your current home different?', created_at: '2026-09-27' };
  const second = { ...base, id: 'a2', prompt_en: 'Compare your childhood home.', created_at: '2026-09-26' };
  mockHookValues = [[first, second], false, false, null, null, 0, false, false, false, false]; mockHookCursor = 0;
  const onAnswerChange = jest.fn();
  const tree = NoteDetailScreen({ db: {} as any, userId: 'u1', noteId: 'n1', learningRecordId: 'a1',
    contextIds: ['a1', 'a2'], active: true, registerLeaveGuard: jest.fn(), onBack: jest.fn(),
    onAnswerChange, onDataChange: jest.fn() }) as React.ReactElement;
  expect(collectNodes(tree).some(node => node.props.title === '집의 과거와 현재 비교')).toBe(true);
  expect(renderedText(tree)).toContain('How is your current home different?');
  expect(renderedText(tree)).not.toContain('Compare your childhood home.');
  expect(React.Children.toArray(findByTestId(tree, 'answer-position-text')?.props.children).join('')).toBe('답변 1 / 2');
  findByTestId(tree, 'answer-next')?.props.onPress?.();
  await Promise.resolve();
  await Promise.resolve();
  expect(onAnswerChange).toHaveBeenCalledWith('n1', 'a2');
});

test('expanded vocabulary row offers its exact stored source and full example', () => {
  const item = { key: 'plan', expression: 'plan to go', meaning: '~하려고 계획하다', sources: [
    { recordId: 'a1', noteId: 'n1', topic: 'home', question: 'Original question', date: '2026-09-26', example: 'We planned to go to Italy.', mock: true, source_group: 'answer' as const },
  ] };
  const onOpenSource = jest.fn();
  const tree = VocabularyRow({ item, topic: 'all', expanded: true, onOpenSource }) as React.ReactElement;
  expect(renderedText(tree)).toContain('plan to go');
  expect(renderedText(tree)).toContain('~하려고 계획하다');
  expect(renderedText(tree)).toContain('We planned to go to Italy.');
  expect(collectNodes(tree).some(n => n.props.accessibilityLabel === '출처 답변 보기')).toBe(true);
  findByTestId(tree, 'vocabulary-source-0')?.props.onPress?.();
  expect(onOpenSource).toHaveBeenCalledWith(item.sources[0]);
  expect(item.sources[0].recordId).toBe('a1');
});

test('answer detail exposes the recommended script and practice action without selection or editing steps', () => {
  const record = { id: 'a1', note_id: 'n1', topic: 'home', prompt_en: 'Describe your home.', created_at: '2026-09-26T00:00:00Z',
    reading_count: 0, speaking_count: 0, answer_generation_json: '{}', practice_analysis_json: '{}', answer_version_id: 'recommended' };
  const script = { id: 'recommended', content: 'I live in a quiet neighborhood.' };
  mockHookValues = [[record], false, false, script, null, 0, false, false, false, false]; mockHookCursor = 0;
  const tree = NoteDetailScreen({ db: {} as any, userId: 'u1', noteId: 'n1', learningRecordId: 'a1', contextIds: ['a1'],
    active: true, registerLeaveGuard: jest.fn(), onBack: jest.fn(), onAnswerChange: jest.fn(), onDataChange: jest.fn() }) as React.ReactElement;
  expect(renderedText(tree)).toContain('I live in a quiet neighborhood.');
  expect(findByTestId(tree, 'practice-start-btn')).toBeDefined();
  expect(collectNodes(tree).some(n => n.props.label === '추천 답변으로 연습' || n.props.label === '새 대본 직접 추가')).toBe(false);
});

test('expanded vocabulary preserves multiple exact sources and never invents a missing example', () => {
  const source = { recordId: 'old', noteId: 'n1', topic: 'home', question: 'Exact old question', date: '2026-09-26', example: '', mock: false, source_group: 'analysis' as const };
  const second = { ...source, recordId: 'new', noteId: 'n2', question: 'Exact second question', example: 'A stored example', mock: true };
  const item = { key: 'k', expression: 'stored', meaning: 'A full stored meaning', sources: [source, second] };
  const open = jest.fn(), toggle = jest.fn();
  const tree = VocabularyRow({ item, topic: 'all', expanded: true, onOpenSource: open, onToggle: toggle });
  expect(renderedText(tree)).toContain('저장된 예문이 없어요.');
  expect(renderedText(tree)).toContain('Exact old question');
  expect(renderedText(tree)).toContain('Exact second question');
  findByTestId(tree, 'vocabulary-source-0')?.props.onPress?.();
  findByTestId(tree, 'vocabulary-source-1')?.props.onPress?.();
  expect(open.mock.calls).toEqual([[source], [second]]);
  findByTestId(tree, 'vocabulary-expand')?.props.onPress?.(); expect(toggle).toHaveBeenCalledTimes(1);
});

test('wordbook keeps search, topic and expansion when hidden and returned; list instance is preserved', () => {
  const source = { recordId: 'a1', noteId: 'n1', topic: 'home', question: 'Question', date: 't', example: 'Stored', mock: false, source_group: 'answer' as const };
  const item = { key: 'k', expression: 'stored', meaning: 'Meaning', sources: [source] };
  mockHookValues = [[item], 'stored', 'home', 'k', false, false];
  const render = (active: boolean) => { mockHookCursor = 0; return ExpressionsScreen({ db: {} as any, userId: 'u', active, refresh: 0, onOpenSource: jest.fn() }); };
  const list = (tree: React.ReactElement) => collectNodes(tree).find(n => n.type === 'FlatList' as any)!;
  const before = list(render(true)); const hidden = list(render(false)); const after = list(render(true));
  expect(after.key).toBe(before.key); expect(hidden.type).toBe(before.type);
  expect(after.props.data).toEqual([item]);
  const wrapper = after.props.renderItem!({ item }) as React.ReactElement<any>;
  const row = collectNodes(wrapper).find(n => n.type === VocabularyRow)! as React.ReactElement<React.ComponentProps<typeof VocabularyRow>>;
  expect(row.props.expanded).toBe(true); expect(row.props.topic).toBe('home');
  expect(mockHookValues[1]).toBe('stored');
  expect(after.props).not.toHaveProperty('initialScrollIndex');
});


test('explicit original comparison follows this submitted answer without writes, and reading/speaking choose clear entry modes',()=>{
 const record={id:'stage4-answer',note_id:'stage4-note',family_id:'home',title_ko:'Synthetic',topic:'home',prompt_en:'Question?',transcript_raw:'The exact original words for this answer.',created_at:'2026-10-17',reading_count:7,speaking_count:1,answer_generation_json:'{}',practice_analysis_json:'{}'};
 const script={id:'stage4-script',note_id:'stage4-note',content:'A separately stored recommended script.',source_type:'ai_generated'};
 mockHookValues=[[record],false,false,script,null,0,false,false,false,false,false,false,'speaking',{sessionId:'s',completed:7,target:10,finished:false}];
 const props:any={db:{},userId:'synthetic',noteId:record.note_id,learningRecordId:record.id,active:true,registerLeaveGuard:jest.fn(),onBack:jest.fn(),onAnswerChange:jest.fn(),onDataChange:jest.fn()};
 const draw=()=>{mockHookCursor=0;return NoteDetailScreen(props);};let tree=draw();expect(findByTestId(tree,'note-original-comparison')).toBeUndefined();
 expect(findByTestId(tree,'practice-reading-start')!.props).toMatchObject({label:'읽기 이어하기',variant:'secondary'});expect(findByTestId(tree,'practice-start-btn')!.props).toMatchObject({variant:'primary'});
 findByTestId(tree,'note-original-toggle')!.props.onPress!();tree=draw();expect(renderedText(tree)).toContain(record.transcript_raw);expect(renderedText(tree)).toContain(script.content);expect((findByTestId(tree,'note-reading-progress')!.props.children as any[]).join('')).toContain('7 / 10');
 findByTestId(tree,'practice-reading-start')!.props.onPress!();tree=draw();const practice=collectNodes(tree).find(n=>n.type===AnswerPractice) as any;expect(practice.props.initialMode).toBe('reading');expect(practice.props.readingProgress.completed).toBe(7);expect(props.onDataChange).not.toHaveBeenCalled();
 mockHookValues[6]=false;tree=draw();findByTestId(tree,'practice-start-btn')!.props.onPress!();tree=draw();expect((collectNodes(tree).find(n=>n.type===AnswerPractice) as any).props.initialMode).toBe('speaking');
 mockHookValues[6]=false;mockHookValues[13]={sessionId:'s',completed:10,target:10,finished:true};tree=draw();expect(findByTestId(tree,'practice-reading-start')!.props).toMatchObject({label:'읽기',variant:'secondary'});expect(findByTestId(tree,'practice-start-btn')!.props).toMatchObject({variant:'primary'});expect(props.onDataChange).not.toHaveBeenCalled();
});
