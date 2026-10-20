import { readFileSync } from 'fs';
import {
  FeedbackRevealState,
  resolveFeedbackRevealPhase,
} from '../src/services/feedbackRevealService';
import { speakingRevealModalLayout } from '../src/features/notes/feedbackRevealLayout';

const modal = readFileSync('src/features/story/SpeakingFeedbackRevealModal.tsx', 'utf8');
const transcriptStage = readFileSync('src/features/notes/TranscriptStage.tsx', 'utf8');
const app = readFileSync('AppMain.tsx', 'utf8');

function state(started: string | null, completed: string | null): FeedbackRevealState {
  return {
    submitted_answer_id: 'record-preview',
    progress_index: 0,
    feedback_reveal_started_at: started,
    feedback_reveal_completed_at: completed,
    created_at: '2026-09-30T00:00:00Z',
    updated_at: '2026-09-30T00:00:00Z',
  };
}

test('existing schema-8 timestamps deterministically represent PREVIEW, COACHING, COMPLETE', () => {
  expect(resolveFeedbackRevealPhase(state(null, null))).toBe('PREVIEW');
  expect(resolveFeedbackRevealPhase(state('2026-09-30T00:01:00Z', null))).toBe('COACHING');
  expect(resolveFeedbackRevealPhase(state('2026-09-30T00:01:00Z', '2026-09-30T00:02:00Z'))).toBe('COMPLETE');
});

test('saved results enter coaching directly with one transcript and no extra start CTA',()=>{
 expect(modal).not.toContain('feedback-preview-start');expect(modal).not.toContain('피드백 시작');
 expect(modal).toContain("await startFeedbackReveal(db, record.recordId)");expect(modal).toContain("setPhase('coaching')");
 expect(modal.indexOf('<TranscriptStage')).toBeLessThan(modal.indexOf('<FloatingCoachingCard'));
 expect(modal.indexOf('feedback-result-footer')).toBeGreaterThan(modal.indexOf('<FloatingCoachingCard'));
 expect(modal).toContain('plain footerInset={footerHeight}');
});

test('restart restores preview or current coaching index without inference or AI dispatch', () => {
  expect(modal).toContain('resolveFeedbackRevealPhase(reveal)');
  expect(modal).toContain("if(restoredPhase!=='COACHING')await startFeedbackReveal");
  expect(modal).toContain('reveal.progress_index');
  expect(modal).not.toMatch(/executeLearningPipeline|createGatewayAiProviders|fetch\(/);
  expect(app).toContain('getPendingFeedbackRevealAnswer(database, user.id)');
  expect(app).toMatch(/!reveal\.feedback_reveal_completed_at[\s\S]*setTab\('speaking'\)[\s\S]*setPendingFeedbackReveal/);
});

test.each([
  [320, 700, 1],
  [360, 780, 1],
  [411, 860, 1],
  [840, 900, 1],
  [320, 700, 1.5],
])('preview CTA reserves readable transcript space at %ipx', (width, height, fontScale) => {
  const layout = speakingRevealModalLayout(width, height, fontScale, 24, 24);
  expect(layout.modalWidth).toBeLessThanOrEqual(620);
  expect(layout.previewBottomPadding).toBeGreaterThan(layout.previewFooterHeight);
  expect(layout.modalHeight).toBeGreaterThan(layout.previewBottomPadding + 200);
});
