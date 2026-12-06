import { readFileSync } from 'fs';
import { AtomicFeedbackItem } from '../src/features/notes/atomicFeedback';
import {
  feedbackCategoryLabel,
  orderFeedbackForReveal,
  resolveFeedbackAnchor,
} from '../src/features/notes/feedbackRevealAnchors';
import {
  getAnchoredCardTop,
  getMeasuredAnchorScrollTarget,
  getMeasuredSourceBounds,
  speakingRevealModalLayout,
} from '../src/features/notes/feedbackRevealLayout';

const stage = readFileSync('src/features/notes/TranscriptStage.tsx', 'utf8');
const card = readFileSync('src/features/notes/FloatingCoachingCard.tsx', 'utf8');
const modal = readFileSync('src/features/story/SpeakingFeedbackRevealModal.tsx', 'utf8');

function item(overrides: Partial<AtomicFeedbackItem>): AtomicFeedbackItem {
  return {
    key: overrides.key || 'item',
    category: overrides.category || 'SPOKEN_EXPRESSION',
    title: overrides.title || '더 자연스럽게',
    explanation: overrides.explanation || '짧은 설명',
    displayOrder: overrides.displayOrder ?? 0,
    sourceQuote: overrides.sourceQuote,
    improvedExpression: overrides.improvedExpression,
  };
}

test('anchor resolver distinguishes semantic start, exact source, wrap-up and safe fallback', () => {
  expect(resolveFeedbackAnchor(item({ category: 'CORE_ISSUE', sourceQuote: undefined }), null)).toBe('OVERALL_START');
  expect(resolveFeedbackAnchor(item({ sourceQuote: 'source' }), { start: 2, end: 8, matchedBy: 'exact' })).toBe('SOURCE_ANCHORED');
  expect(resolveFeedbackAnchor(item({ category: 'NEXT_PRACTICE', sourceQuote: undefined }), null)).toBe('WRAP_UP_END');
  expect(resolveFeedbackAnchor(item({ sourceQuote: 'not present' }), null)).toBe('SAFE_FLOATING_FALLBACK');
});

test('display adapter keeps one overall first, source-linked items in transcript order, and wrap-up last', () => {
  const transcript = 'First source. Some context. Later source.';
  const ordered = orderFeedbackForReveal([
    item({ key: 'later', sourceQuote: 'Later source', displayOrder: 1 }),
    item({ key: 'wrap', category: 'NEXT_PRACTICE', displayOrder: 2 }),
    item({ key: 'overall', category: 'QUESTION_FIT', displayOrder: 3 }),
    item({ key: 'first', sourceQuote: 'First source', displayOrder: 4 }),
  ], transcript);
  expect(ordered.map(entry => entry.item.key)).toEqual(['overall', 'first', 'later', 'wrap']);
  expect(ordered.map(entry => entry.anchorMode)).toEqual([
    'OVERALL_START', 'SOURCE_ANCHORED', 'SOURCE_ANCHORED', 'WRAP_UP_END',
  ]);
});

test('ambiguous and unmatched source items remain present without a guessed highlight', () => {
  const ordered = orderFeedbackForReveal([
    item({ key: 'ambiguous', sourceQuote: 'again', displayOrder: 0 }),
    item({ key: 'unmatched', sourceQuote: 'missing', displayOrder: 1 }),
  ], 'again and again');
  expect(ordered).toHaveLength(2);
  expect(ordered.every(entry => entry.match === null)).toBe(true);
  expect(ordered.every(entry => entry.anchorMode === 'SAFE_FLOATING_FALLBACK')).toBe(true);
});

test('native text-line geometry anchors card directly beneath every line touched by the source', () => {
  const transcript = 'First line\nsecond long line\nlast line';
  const bounds = getMeasuredSourceBounds(transcript, 11, 27, [
    { text: 'First line', y: 0, height: 24 },
    { text: 'second long line', y: 24, height: 48 },
    { text: 'last line', y: 72, height: 24 },
  ]);
  expect(bounds).toEqual({ top: 24, bottom: 72 });
  const top = getAnchoredCardTop({ mode: 'SOURCE_ANCHORED', panelTop: 80, viewportHeight: 500,
    scrollY: 20, sourceBottom: 120, transcriptBottom: 900, cardHeight: 210, gap: 12 });
  expect(top).toBe(192);
  expect(top).toBeGreaterThan(80 + 120 - 20);
});

test('auto-scroll keeps active source plus card visible and supports moving upward for Previous', () => {
  const downward = getMeasuredAnchorScrollTarget({ mode: 'SOURCE_ANCHORED', contentHeight: 1800,
    viewportHeight: 620, scrollY: 0, sourceTop: 700, sourceBottom: 748, cardHeight: 230, gap: 12 });
  expect(downward).toBe(382);
  const upward = getMeasuredAnchorScrollTarget({ mode: 'SOURCE_ANCHORED', contentHeight: 1800,
    viewportHeight: 620, scrollY: 700, sourceTop: 180, sourceBottom: 228, cardHeight: 230, gap: 12 });
  expect(upward).toBe(168);
});

test('overall starts near the transcript header and wrap-up scrolls to the end without a fake highlight', () => {
  expect(getAnchoredCardTop({ mode: 'OVERALL_START', panelTop: 70, viewportHeight: 500, scrollY: 300,
    transcriptBottom: 1000, cardHeight: 200, gap: 12 })).toBe(82);
  expect(getMeasuredAnchorScrollTarget({ mode: 'WRAP_UP_END', contentHeight: 1500, viewportHeight: 600,
    scrollY: 0, cardHeight: 200, gap: 12 })).toBe(900);
  expect(modal).toContain("currentReveal.anchorMode === 'SOURCE_ANCHORED'");
});

test.each([
  [320, 640, 1],
  [411, 844, 1],
  [840, 900, 1.5],
])('anchored reveal remains bounded at %ipx x %ipx and font scale %s', (width, height, scale) => {
  const layout = speakingRevealModalLayout(width, height, scale, 24, 24);
  expect(layout.modalWidth).toBeLessThanOrEqual(width - layout.horizontalMargin * 2);
  expect(layout.cardMaxHeight).toBeLessThan(layout.modalHeight);
  expect(layout.transcriptBottomPadding).toBeGreaterThan(layout.cardMaxHeight);
  expect(stage).toContain('onTextLayout');
  expect(stage).toContain('getMeasuredAnchorScrollTarget');
  expect(card).toContain('maxHeight: Math.max(40');
});

test('card uses neutral user-facing categories, recommendation hierarchy and compact tap progress', () => {
  expect(feedbackCategoryLabel(item({ category: 'CORE_ISSUE' }))).toBe('핵심 코칭');
  expect(feedbackCategoryLabel(item({ category: 'MEANING_CLARITY' }))).toBe('의미를 분명하게');
  expect(feedbackCategoryLabel(item({ category: 'SPOKEN_EXPRESSION', sourceQuote: 'went trip', improvedExpression: 'went on a trip' }))).toBe('더 자연스럽게');
  expect(feedbackCategoryLabel(item({ category: 'SPOKEN_EXPRESSION', sourceQuote: '강아지랑 같이 갔어요', improvedExpression: 'I went there with my dog' }))).toBe('영어 문장 구성');
  expect(feedbackCategoryLabel(item({ category: 'NEXT_PRACTICE' }))).toBe('다음 연습');
  expect(card).toContain('styles.recommendation');
  expect(card).toContain('styles.explanation');
  expect(card).toContain('탭해서 다음');
  expect(card).toContain('탭하면 답변노트로 이동');
  expect(card.indexOf('testID="feedback-reveal-progress"')).toBeGreaterThan(card.indexOf('</ScrollView>'));
  expect(card).not.toMatch(/gradient|confetti|line-through/i);
});

test('card tap remains primary navigation and accessibility names both next and final actions', () => {
  expect(card).toContain('onPress={onAdvance}');
  expect(card).toContain('다음 코칭 보기');
  expect(card).toContain('답변노트로 이동');
  expect(modal).toContain('onPrevious={() => void moveTo(index - 1)}');
});
