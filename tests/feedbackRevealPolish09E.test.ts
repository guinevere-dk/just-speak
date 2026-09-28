import { readFileSync } from 'fs';
import { getTranscriptScrollTarget, revealStageLayout } from '../src/features/notes/feedbackRevealLayout';

const gate = readFileSync('src/features/notes/FeedbackRevealGate.tsx', 'utf8');
const stage = readFileSync('src/features/notes/TranscriptStage.tsx', 'utf8');
const card = readFileSync('src/features/notes/FloatingCoachingCard.tsx', 'utf8');
const noteDetail = readFileSync('src/features/notes/NoteDetailScreen.tsx', 'utf8');

test('mandatory reveal keeps one persistent transcript stage and floats the active coaching card', () => {
  expect(gate).toContain('<TranscriptStage');
  expect(gate).toContain('<FloatingCoachingCard');
  expect(gate.indexOf('<TranscriptStage')).toBeLessThan(gate.indexOf('<FloatingCoachingCard'));
  expect(gate).toContain('position: \'relative\'');
  expect(card).toContain("position: 'absolute'");
  expect(card).toContain('elevation: 10');
  expect(gate).not.toContain('<AtomicFeedbackBody');
  expect(gate).toContain('stageFocused.current');
  expect(gate).toContain('onRevealFocus?.(Math.max(0, stageY - space.sm), !reducedMotion)');
  expect(noteDetail).toContain('requestAnimationFrame(() =>');
  expect(noteDetail).toContain("pageScroll.current?.scrollTo({ y: contentOffsetY, animated })");
});

test('matched source stays canonical in transcript while unmatched source has a neutral fallback', () => {
  expect(stage).toContain('transcript-active-highlight');
  expect(card).toContain('showSourceQuote={!hasMatchedSource}');
  expect(card).toContain('strikeSourceQuote={false}');
  expect(card).not.toMatch(/textDecorationLine:\s*'line-through'/);
});

test('next and previous exit the old card before changing highlight and activation', () => {
  const exit = gate.indexOf('await exitCurrentCard()');
  const clear = gate.indexOf('setHighlightVisible(false)', exit);
  const change = gate.indexOf('setIndex(nextIndex)', clear);
  expect(exit).toBeGreaterThan(0);
  expect(clear).toBeGreaterThan(exit);
  expect(change).toBeGreaterThan(clear);
  expect(gate).toContain('onPrevious={() => void moveTo(index - 1, false)}');
  expect(gate).toContain('onNext={() => void moveTo(index + 1, true)}');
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

test.each([
  [640, 1, 420],
  [844, 1, 624],
  [900, 1.5, 620],
])('stage layout at height %i and font scale %s stays bounded above bottom navigation', (height, scale, expectedHeight) => {
  const layout = revealStageLayout(height, scale);
  expect(layout.stageHeight).toBe(expectedHeight);
  expect(layout.cardMaxHeight).toBeLessThan(layout.stageHeight);
  expect(layout.transcriptBottomPadding).toBeGreaterThan(layout.cardMaxHeight);
  expect(card).toContain('bottom: space.sm');
  expect(card).toContain('height: maxHeight');
  expect(card).toContain("overflow: 'hidden'");
  expect(card).toContain("position: 'absolute'");
  expect(card).toContain('bodyScroll: {\n    flex: 1');
  expect(card).not.toMatch(/actions:\s*\{[\s\S]{0,120}position:\s*'absolute'/);
  expect(gate).toContain("position: 'relative'");
});

test('card animation is short, one-shot, reduced-motion safe, silent and has no celebration effects', () => {
  expect(gate).toContain('if (reducedMotion)');
  expect(gate).toContain('duration: 130');
  expect(gate).toContain('duration: 70');
  expect(gate).toContain('duration: 90');
  expect(card).toContain('outputRange: [0.96, 1.02, 1]');
  expect(gate).not.toMatch(/loop|confetti|sound|audio/i);
  expect(card).not.toMatch(/loop|confetti|sound|audio/i);
});

test('mandatory semantics remain sequential and leaving cannot complete the reveal', () => {
  expect(`${gate}\n${card}`).not.toMatch(/건너뛰기|모두 보기|view all/i);
  expect(gate).toContain('saveFeedbackRevealProgress');
  expect(gate).toContain('completeFeedbackReveal');
  expect(card).toContain('연습 대본 보기');
  expect(gate.match(/completeFeedbackReveal/g)).toHaveLength(2);
  expect(gate).toMatch(/const finish[\s\S]*await completeFeedbackReveal/);
});
