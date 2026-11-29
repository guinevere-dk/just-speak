import fs from 'fs';
import path from 'path';
import {
  getLearningProgressCopy,
  getPipelineErrorCopy,
  getQuestionFitCopy,
  getRecallHelpCopy,
  getRecallProgressCopy,
  LEARNER_TERMS,
} from '../src/features/ux/learnerCopy';

const uiFiles = [
  'App.tsx',
  'src/features/home/HomeScreen.tsx',
  'src/features/story/InitialStoryScreen.tsx',
  'src/features/notes/NotesListScreen.tsx',
  'src/features/notes/NoteDetailScreen.tsx',
  'src/features/practice/TenReadScreen.tsx',
  'src/features/practice/RecallSpeakingScreen.tsx',
  'src/features/settings/SettingsScreen.tsx',
  'src/features/survey/SurveyScreen.tsx',
  'src/features/survey/SurveyEntry.tsx',
  'src/features/expressions/ExpressionsScreen.tsx',
] as const;

const source = (file: typeof uiFiles[number]) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const productUiSource = uiFiles.map(source).join('\n');

test('production learner UI contains no known developer-facing phrases', () => {
  const bannedVisiblePhrases = [
    'P2 Vertical Slice',
    'TranscriptRaw)',
    '(PracticeAnalysis)',
    'IMMUTABLE',
    'Document 내부 보존',
    'DEV: P1B',
    '로컬 복원된 AI',
    '최대 1회 자동 재시도 정책',
    '파일 크기:',
    'P0 로컬 검증판',
    'V1 후속 마일스톤',
  ];
  for (const phrase of bannedVisiblePhrases) expect(productUiSource).not.toContain(phrase);
  expect(source('App.tsx')).not.toContain('표현장 탭');
  expect(source('App.tsx')).not.toContain('dev_audio_capture');
});

test('canonical learner vocabulary is fixed and recall naming does not drift', () => {
  expect(LEARNER_TERMS).toMatchObject({
    recommendedAnswer: '추천 답변',
    practiceScript: '연습 대본',
    tenReads: '10번 읽기',
    recallSpeaking: '대본 없이 다시 말하기',
    aiFeedback: 'AI 코칭',
  });
  expect(productUiSource).not.toContain('대본 숨기고 다시 말하기');
});

test('AI progress and error copy hides backend stage and provider terminology', () => {
  const progress = [
    getLearningProgressCopy('transcribing'),
    getLearningProgressCopy('generating_answer'),
    getLearningProgressCopy('analyzing_practice'),
    getLearningProgressCopy('persisting'),
    getRecallProgressCopy('transcribing'),
    getRecallProgressCopy('analyzing'),
  ].join(' ');
  const errors = [
    getPipelineErrorCopy('asr_error'),
    getPipelineErrorCopy('answer_generation_error'),
    getPipelineErrorCopy('practice_analysis_error'),
    getPipelineErrorCopy('persistence_error'),
  ].map(item => `${item.title} ${item.message}`).join(' ');
  expect(`${progress} ${errors}`).not.toMatch(/ASR|Luna|JSON|SQLite|schema|gateway|persistence/i);
});

test('recording controls name their actions clearly on speaking and recall screens', () => {
  for (const file of ['src/features/story/InitialStoryScreen.tsx', 'src/features/practice/RecallSpeakingScreen.tsx'] as const) {
    const text = source(file) + (file === 'src/features/story/InitialStoryScreen.tsx'
      ? fs.readFileSync(path.resolve(__dirname, '../src/ui/primitives.tsx'), 'utf8') : '');
    expect(text).toContain('녹음 시작');
    expect(text).toContain('녹음 마치기');
    expect(text).toContain('녹음 완료');
    expect(text).toContain('다시 녹음');
    expect(text).not.toContain('녹음 완료 ⏹️');
    expect(text).not.toContain('실시간 녹음 진행 중');
  }
});

test('10-read completion leads directly to recall and key flow controls have stable hooks', () => {
  const reading = source('src/features/practice/TenReadScreen.tsx');
  expect(reading).toContain('대본 없이 다시 말하기');
  expect(reading).toContain('testID="reading-complete-round"');
  expect(reading).toContain('testID="reading-start-recall"');

  expect(source('src/features/home/HomeScreen.tsx')).toContain('testID="home-start-speaking"');
  expect(source('src/features/home/HomeScreen.tsx')).toContain('testID="home-listen-question"');
  expect(source('src/features/practice/RecallSpeakingScreen.tsx')).toContain('testID="recall-save-attempt"');
  expect(source('src/features/survey/SurveyScreen.tsx')).toContain('accessibilityState={{ checked: selected, disabled: busy }}');
});

test('recall feedback distinguishes assisted and unaided practice without a score', () => {
  expect(getRecallHelpCopy(true)).toBe('대본을 참고한 연습');
  expect(getRecallHelpCopy(false)).toBe('대본 없이 말한 연습');
  expect(getQuestionFitCopy('well_matched')).toBe('질문에 잘 맞아요');
  expect(productUiSource).not.toMatch(/점수|score/i);
});
