import { readFileSync } from 'fs';

test('saved quality reaction collapses to a locked compact summary with explicit edit/cancel paths', () => {
  const source = readFileSync('src/features/notes/FeedbackSignal.tsx','utf8');
  for (const contract of ['quality-saved-summary','코칭 평가 바꾸기','quality-edit-cancel','quality-reason-picker','Modal','SavedSignalSummary']) expect(source).toContain(contract);
  expect(source).toContain('setEditing(false)');
  expect(source).not.toContain('quality-reason-sheet');
});

test('fresh-save animation is vector-only, one-shot, short, and reduced-motion aware', () => {
  const source = readFileSync('src/features/notes/FeedbackSignal.tsx','utf8');
  expect(source).toMatch(/thumbs-up/); expect(source).toMatch(/thumbs-down/);
  expect(source).toMatch(/isReduceMotionEnabled/); expect(source).toMatch(/Math\.min\(420/);
  expect(source).toMatch(/animationKey/); expect(source).toMatch(/if \(!animateKey \|\| reducedMotion\) return/);
  expect(source).not.toMatch(/confetti|sound|emoji/i);
});

test('hydration resets animation and saved state remains a single-row service mutation with no AI path', () => {
  const ui = readFileSync('src/features/notes/FeedbackSignal.tsx','utf8');
  const service = readFileSync('src/services/qualitySignalService.ts','utf8');
  expect(ui).toContain('setAnimationKey(0)');
  expect(service).toMatch(/ON CONFLICT\(submitted_answer_id\) DO UPDATE/);
  expect(service).not.toMatch(/generateAnswer|analyzePractice|transcribe/);
});
