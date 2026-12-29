import fs from 'node:fs';
import path from 'node:path';
import { splitComparisonIntoSentencePairs } from '../../src/features/notes/answerDiffView';
import { colors } from '../../src/theme/tokens';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const PHASE2_FILES = [
  'src/features/notes/NotesListScreen.tsx',
  'src/features/notes/NoteDetailScreen.tsx',
  'src/features/notes/FeedbackContent.tsx',
  'src/features/notes/OpicAssessmentCard.tsx',
  'src/features/notes/answerDiffView.ts',
  'src/features/guide/CramBoostGuideScreen.tsx',
  'src/features/expressions/ExpressionsScreen.tsx',
  'src/features/expressions/VocabularyCard.tsx',
  'AppMain.tsx',
];

describe('Phase 2 UI/UX redesign static & contract verification', () => {
  test('Phase 2 files contain zero pictographic emoji and zero retired deep navy hex codes', () => {
    for (const rel of PHASE2_FILES) {
      const content = read(rel);
      expect(content).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(content.toUpperCase()).not.toContain('#1F2A44');
      expect(content.toUpperCase()).not.toContain('#141C2E');
    }
  });

  test('Phase 2 general section cards contain zero borderWidth: 1 (only allowed inputs/secondary/chips/dividers)', () => {
    const notesList = read('src/features/notes/NotesListScreen.tsx');
    expect(notesList.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(1); // searchBox only
    expect(notesList).toContain('SegmentedToggle');
    expect(notesList).toContain('NavTrigger');
    expect(notesList).toContain('최신순');
    expect(notesList).toContain('noteRowDivider');

    const feedback = read('src/features/notes/FeedbackContent.tsx');
    expect(feedback.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(0);

    const assessment = read('src/features/notes/OpicAssessmentCard.tsx');
    expect(assessment.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(0);

    const cram = read('src/features/guide/CramBoostGuideScreen.tsx');
    expect(cram.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(0);

    const vocabCard = read('src/features/expressions/VocabularyCard.tsx');
    // Only shadowChip (secondary pill) and ratingBtnHard (secondary button)
    expect(vocabCard.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(2);

    const expressions = read('src/features/expressions/ExpressionsScreen.tsx');
    // Only searchBox (input) and rowAudioChip (secondary pill)
    expect(expressions.match(/borderWidth:\s*1\b/g) ?? []).toHaveLength(2);
  });

  test('NoteDetailScreen uses 3 UnderlineTabs, 2-color diff, sentence stack, and sticky bottom bar', () => {
    const detail = read('src/features/notes/NoteDetailScreen.tsx');
    expect(detail).toContain('note-detail-tabs');
    expect(detail).toContain("label: '추천 답변'");
    expect(detail).toContain("label: '비교·코칭'");
    expect(detail).toContain("label: '익힐 표현'");
    expect(detail).toContain('note-sticky-action-bar');
    expect(detail).toContain("testID=\"practice-reading-start\"");
    expect(detail).toContain("variant=\"secondary\"");
    expect(detail).toContain("testID=\"practice-start-btn\"");
    expect(detail).toContain("variant=\"primary\"");
    expect(detail).toContain('paddingBottom: 104 + bottomInset');
    expect(detail).toContain("textDecorationLine: 'line-through'");
    expect(detail).toContain('colors.brandPrimarySoft');
    expect(detail).toContain('colors.disabledText');
    expect(detail).not.toContain('colors.dangerSoft');
    expect(detail).toContain('splitComparisonIntoSentencePairs');

    const feedback = read('src/features/notes/FeedbackContent.tsx');
    expect(feedback).toContain('minHeight: 200');
    expect(feedback).toContain('feedback-page-dots');
  });

  test('splitComparisonIntoSentencePairs splits and pairs sentences cleanly', () => {
    const pairs = splitComparisonIntoSentencePairs(
      'I go cafe yesterday. It is fun.',
      'I went to a cafe yesterday. It was really fun. I will go again.',
    );
    expect(pairs).toEqual([
      { original: 'I go cafe yesterday.', improved: 'I went to a cafe yesterday.' },
      { original: 'It is fun.', improved: 'It was really fun.' },
      { original: '', improved: 'I will go again.' },
    ]);
  });

  test('CramBoostGuideScreen places fullWidth [4단계 공략 | 기출 N문제] SegmentedToggle below FilterChip and hides 1~4 UnderlineTabs in 기출 mode', () => {
    const cram = read('src/features/guide/CramBoostGuideScreen.tsx');
    expect(cram).toContain('cram-header-row');
    expect(cram).toContain('cram-mode-toggle');
    expect(cram).toContain('SegmentedToggle');
    expect(cram).toContain("label: '4단계 공략'");
    expect(cram).toContain('기출 ${allQuestions.length}문제');
    expect(cram).toContain('cram-category-fade');
    expect(cram).toContain('LinearGradient');
    expect(cram).toContain('FilterChip');
    expect(cram).toContain('{!isQuestionsMode ? (');
    expect(cram).toContain('UnderlineTabs');
    // UnderlineTabs only renders selected.steps (1..4), never 기출(77)
    const tabsBlock = cram.slice(cram.indexOf('testID="cram-step-tabs"'), cram.indexOf('/>', cram.indexOf('testID="cram-step-tabs"')));
    expect(tabsBlock).toContain('selected.steps.map');
    expect(tabsBlock).not.toContain('기출');
    // AppMain has no duplicate cramHeaderRow
    const appMain = read('AppMain.tsx');
    expect(appMain).not.toContain('cramHeaderRow');
    expect(appMain).toContain("showAllowanceBadge={tab==='speaking'||tab==='profile'}");
  });

  test('ExpressionsScreen and VocabularyCard flatten header, add 4px progress bar, separate front/back, and use 2-tier SRS buttons', () => {
    const expr = read('src/features/expressions/ExpressionsScreen.tsx');
    expect(expr).toContain('testID="vocabulary-mode-toggle"');
    expect(expr).toContain('testID="vocabulary-direction-toggle"');
    expect(expr).toContain('size="sm"');
    expect(expr).toContain("mode === 'list' ?");
    expect(expr).toContain('FilterChip');

    const card = read('src/features/expressions/VocabularyCard.tsx');
    expect(card).toContain('vocabulary-card-header');
    expect(card).toContain('vocabulary-card-progress-bar');
    expect(card).toContain('height: 4');
    expect(card).toContain("colors.bgTrack");
    expect(card).toContain("colors.brandPrimary");
    expect(card).toContain("isAnswerFace ? '정답' : '문제'");
    expect(card).toContain('pageFront');
    expect(card).toContain('pageBack');
    expect(card).toContain('colors.brandPrimarySoft');
    expect(card).toContain("const hardMain = '헷갈려요'");
    expect(card).toContain("const hardSub = '곧 다시'");
    expect(card).toContain("const easyMain = '외웠어요'");
    expect(card).toContain('`${remaining}회 뒤`');
    expect(card).toContain('actionsFrontLocked');
    expect(card).toContain('opacity: 0.35');
    expect(colors.bgTrack).toBe('#EFEAE0');
    expect(colors.brandPrimary).toBe('#2F6652');
    expect(colors.brandPrimarySoft).toBe('#E7F1EC');
  });
});
