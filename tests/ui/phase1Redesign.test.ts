import fs from 'node:fs';
import path from 'node:path';
import { colors, iconSpec, layout } from '../../src/theme/tokens';
import { resolveAccountAllowanceState } from '../../src/features/profile/useAiCoachingAllowance';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTs(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Phase 1 UI/UX redesign static & contract verification', () => {
  test('design tokens define exact palette, icon spec, and stable recordingZoneMinHeight', () => {
    expect(colors.bgCanvas).toBe('#FAF6EE');
    expect(colors.bgSurface).toBe('#FFFFFF');
    expect(colors.brandPrimary).toBe('#2F6652');
    expect(colors.recordingCoral).toBe('#C95149');
    expect(colors.border).toBe('#E6E0D4');
    expect(colors.divider).toBe('#EDE8DD');
    expect(iconSpec.strokeWidth).toBe(1.75);
    expect(iconSpec.size.tab).toBe(22);
    expect(layout.recordingZoneMinHeight).toBe(168);
  });

  test('resolveAccountAllowanceState suppresses stale numbers while hydrating/loading', () => {
    const baseState = {
      allowance: { plan: 'free' as const, total: 8, remaining: 8, exhausted: false, renewsAtMs: 1 },
      busy: false,
      error: false,
      message: null,
      billing: null,
      aiReady: true,
      billingReady: false,
      purchaseReady: false,
      seller: null,
      connectionOnly: false,
      service: null,
    };

    for (const patch of [
      { phase: 'idle', operation: null },
      { phase: 'connecting', operation: null },
      { phase: 'ready', operation: 'connect' },
      { phase: 'ready', operation: 'refresh' },
      { phase: 'ready', operation: 'resume' },
    ]) {
      const resolved = resolveAccountAllowanceState(
        { controller: {} as any, state: { ...baseState, ...patch } as any },
        true,
      );
      expect(resolved.loading).toBe(true);
      expect(resolved.isHydrating).toBe(true);
      expect(resolved.remaining).toBeNull();
      expect(resolved.allowance).toBeNull();
    }

    const ready = resolveAccountAllowanceState(
      { controller: {} as any, state: { ...baseState, phase: 'ready', operation: null } as any },
      true,
    );
    expect(ready.loading).toBe(false);
    expect(ready.remaining).toBe(3 + 5);
  });

  test('AppMain defines 5 tabs with Lucide strokeWidth 1.75 and limits AI coaching badge to speaking and profile', () => {
    const appMain = read('AppMain.tsx');
    expect(appMain).toContain("id: 'speaking', label: '말하기', IconComponent: Mic");
    expect(appMain).toContain("id: 'notes', label: '답변노트', IconComponent: BookOpen");
    expect(appMain).toContain("id: 'cram', label: '벼락치기', IconComponent: Zap");
    expect(appMain).toContain("id: 'vocabulary', label: '단어장', IconComponent: Bookmark");
    expect(appMain).toContain("id: 'profile', label: '내 정보', IconComponent: User");
    expect(appMain).toContain('showAllowanceBadge={tab===\'speaking\'||tab===\'profile\'}');
    expect(appMain).toContain('!settingsOpen&&!surveyOpen');
    expect(appMain).not.toContain('cachedAllowance');
    expect(appMain).toContain('strokeWidth={iconSpec.strokeWidth}');
    expect(appMain).toContain('size={iconSpec.size.tab}');
  });

  test('NotesListScreen opens directly to my answers without nested cram toggle', () => {
    const notesList = read('src/features/notes/NotesListScreen.tsx');
    expect(notesList).not.toContain('notes-section-cram');
    expect(notesList).not.toContain('notes-section-answers');
    expect(notesList).not.toContain('CramBoostGuideScreen');
  });

  test('DailyRetentionStrip removes card border, emoji, cram shortcut, and duplicate cancel button', () => {
    const strip = read('src/features/home/DailyRetentionStrip.tsx');
    expect(strip).not.toContain('home-open-cram-guide');
    expect(strip).not.toContain('dday-cancel-btn');
    expect(strip).toContain('dday-close-btn');
    expect(strip).toContain('dday-save-btn');
    expect(strip).toContain('variant="primary"');
    expect(strip).toContain('backgroundColor: \'transparent\'');
    expect(strip).toContain('borderWidth: 0');
  });

  test('RecorderPanel keeps fixed minHeight and uses primary CTA for both start and stop with ghost cancel', () => {
    const recorder = read('src/ui/RecorderPanel.tsx');
    expect(recorder).toContain('minHeight: layout.recordingZoneMinHeight');
    expect(recorder).toContain('testID="record-cancel"');
    expect(recorder).toContain('variant="ghost"');
    expect(recorder).toContain('testID="record-start"');
    expect(recorder).toContain('testID="record-stop"');
    expect(recorder).not.toContain('variant="accent"');

    const feedback = read('src/ui/RecordingFeedbackBar.tsx');
    // Coral is strictly limited to recordingDot and waveform meter bars (never pacing toneColor)
    const toneFn = feedback.slice(feedback.indexOf('function toneColor'), feedback.indexOf('export function formatRecordingClock'));
    expect(toneFn).not.toContain('Coral');
    expect(toneFn).not.toContain('C95149');
    expect(feedback).toContain('colors.recordingCoral');
  });

  test('restaurant hint copy uses 작은 식당 and zero 적은 식당 across src/', () => {
    const files = walkTs(path.join(root, 'src'));
    for (const file of files) {
      expect(fs.readFileSync(file, 'utf8')).not.toContain('적은 식당');
    }
    const society = read('src/data/questions/reportedBatchFourSociety.ts');
    expect(society).toContain("'작은 식당'");
  });

  test('Phase 1 UI files contain zero pictographic emoji and zero retired deep navy hex codes', () => {
    const uiDir = path.join(root, 'src/components/ui');
    const componentFiles = fs.readdirSync(uiDir).map(name => path.join('src/components/ui', name));
    const phase1Files = [
      'src/theme/tokens.ts',
      'src/ui/theme.ts',
      ...componentFiles,
      'AppMain.tsx',
      'src/features/profile/AccountStatusHeader.tsx',
      'src/features/profile/useAiCoachingAllowance.ts',
      'src/features/profile/ProfileScreen.tsx',
      'src/features/home/DailyRetentionStrip.tsx',
      'src/features/story/InitialStoryScreen.tsx',
      'src/features/story/AnswerFlowHint.tsx',
      'src/ui/QuestionMetadata.tsx',
      'src/ui/RecorderPanel.tsx',
      'src/ui/RecordingFeedbackBar.tsx',
      'src/ui/SpeechRateControl.tsx',
      'src/ui/AudioPlayback.tsx',
      'src/features/goals/PracticeGoalLabel.tsx',
    ];
    for (const rel of phase1Files) {
      const content = read(rel);
      expect(content).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(content.toUpperCase()).not.toContain('#1F2A44');
      expect(content.toUpperCase()).not.toContain('#141C2E');
    }
  });
});
