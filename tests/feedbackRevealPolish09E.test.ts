import { readFileSync } from 'fs';
import { getMeasuredAnchorScrollTarget, getTranscriptScrollTarget, speakingRevealModalLayout } from '../src/features/notes/feedbackRevealLayout';

const modal = readFileSync('src/features/story/SpeakingFeedbackRevealModal.tsx', 'utf8');
const stage = readFileSync('src/features/notes/TranscriptStage.tsx', 'utf8');
const card = readFileSync('src/features/notes/FloatingCoachingCard.tsx', 'utf8').replace(/\r\n/g, '\n');
const noteDetail = readFileSync('src/features/notes/NoteDetailScreen.tsx', 'utf8');

test('mandatory reveal keeps one persistent transcript stage and floats the active coaching card', () => {
  expect(modal).toContain('<TranscriptStage');
  expect(modal).toContain('<FloatingCoachingCard');
  expect(modal.indexOf('<TranscriptStage')).toBeLessThan(modal.indexOf('<FloatingCoachingCard'));
  expect(modal).toContain("position: 'relative'");
  expect(card).toContain("position: 'absolute'");
  expect(card).toContain('feedback-speech-tail');
  expect(card).toContain('elevation: 2');
  expect(modal).not.toContain('<AtomicFeedbackBody');
  expect(modal).toContain('speaking-transcript-popup');
  expect(noteDetail).not.toContain('FeedbackRevealGate');
});

test('matched source stays canonical in transcript while unmatched source has a neutral fallback', () => {
  expect(stage).toContain('transcript-active-highlight');
  expect(card).toContain('!hasMatchedSource && item.sourceQuote');
  expect(card).toContain('atomic-source-fallback');
  expect(card).not.toMatch(/textDecorationLine:\s*'line-through'/);
});

test('next and previous exit the old card before changing highlight and activation', () => {
  const exit = modal.indexOf('await exitCurrentCard()');
  const clear = modal.indexOf('setHighlightVisible(false)', exit);
  const change = modal.indexOf('setIndex(nextIndex)', clear);
  expect(exit).toBeGreaterThan(0);
  expect(clear).toBeGreaterThan(exit);
  expect(change).toBeGreaterThan(clear);
  expect(modal).toContain('onPrevious={() => void moveTo(index - 1)}');
  expect(modal).toContain('onAdvance={() => index < items.length - 1');
});

test('auto-scroll leaves a visible target alone and moves a hidden long-transcript target into the safe area', () => {
  expect(getTranscriptScrollTarget({ matchStart: 100, transcriptLength: 1000, contentHeight: 1600,
    viewportHeight: 600, scrollY: 120, reservedBottom: 240 })).toBeNull();
  const hiddenTarget = getTranscriptScrollTarget({ matchStart: 920, transcriptLength: 1000, contentHeight: 2200,
    viewportHeight: 600, scrollY: 0, reservedBottom: 250 });
  expect(hiddenTarget).not.toBeNull();
  expect(hiddenTarget!).toBeGreaterThan(1000);
  expect(hiddenTarget!).toBeLessThanOrEqual(1600);
});

test('auto-scroll source estimate excludes floating-card padding from transcript geometry', () => {
  const target = getTranscriptScrollTarget({ matchStart: 900, transcriptLength: 1000, contentHeight: 2200,
    textHeight: 1200, viewportHeight: 600, scrollY: 0, reservedBottom: 250 });
  expect(target).not.toBeNull();
  expect(target!).toBeLessThan(1200);
});

test('measured source and card are moved together only when the viewport cannot contain them', () => {
  expect(getMeasuredAnchorScrollTarget({ mode: 'SOURCE_ANCHORED', contentHeight: 1600, viewportHeight: 600,
    scrollY: 200, sourceTop: 280, sourceBottom: 320, cardHeight: 220, gap: 12 })).toBeNull();
  expect(getMeasuredAnchorScrollTarget({ mode: 'SOURCE_ANCHORED', contentHeight: 1600, viewportHeight: 600,
    scrollY: 0, sourceTop: 520, sourceBottom: 560, cardHeight: 220, gap: 12 })).toBe(204);
});

test.each([
  [320, 640, 1],
  [411, 844, 1],
  [840, 900, 1.5],
])('modal layout at %i x %i and font scale %s stays bounded above bottom navigation', (width, height, scale) => {
  const layout = speakingRevealModalLayout(width, height, scale, 24, 24);
  expect(layout.modalWidth).toBeLessThanOrEqual(620);
  expect(layout.modalWidth).toBeLessThanOrEqual(width - layout.horizontalMargin * 2);
  expect(layout.cardMaxHeight).toBeLessThan(layout.modalHeight);
  expect(layout.transcriptBottomPadding).toBeGreaterThan(layout.cardMaxHeight);
  expect(card).not.toContain('bottom: space.sm');
  expect(card).toContain('{ top: anchorTop, maxHeight, opacity: animatedValue');
  expect(card).toContain("overflow: 'visible'");
  expect(card).toContain("position: 'absolute'");
  expect(card).toContain('bodyScroll: {\n    flexGrow: 0');
  expect(card).toContain('maxHeight: Math.max(40, maxHeight - 88)');
  expect(card).not.toMatch(/footer:\s*\{[\s\S]{0,160}position:\s*'absolute'/);
  expect(modal).toContain("position: 'relative'");
});

test('card animation is short, one-shot, reduced-motion safe, silent and has no celebration effects', () => {
  expect(modal).toContain('if (reducedMotion)');
  expect(modal).toContain('duration: 130');
  expect(modal).toContain('duration: 70');
  expect(modal).toContain('duration: 90');
  expect(card).toContain('outputRange: [0.96, 1.02, 1]');
  expect(modal).not.toMatch(/loop|confetti|sound|audio/i);
  expect(card).not.toMatch(/loop|confetti|sound|audio/i);
});

test('mandatory semantics remain sequential and leaving cannot complete the reveal', () => {
  expect(`${modal}\n${card}`).not.toMatch(/건너뛰기|모두 보기|view all/i);
  expect(modal).toContain('saveFeedbackRevealProgress');
  expect(modal).toContain('completeFeedbackReveal');
  expect(card).toContain('탭하면 답변노트로 이동');
  expect(modal).toMatch(/const finish[\s\S]*await completeFeedbackReveal/);
});
