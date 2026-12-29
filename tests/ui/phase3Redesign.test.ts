import fs from 'node:fs';
import path from 'node:path';
import { resolveAccountAllowanceState } from '../../src/features/profile/useAiCoachingAllowance';
import { colors } from '../../src/theme/tokens';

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

const prodUiFiles = walkTs(path.join(root, 'src')).filter(
  f => !/[\\/](server|commerce|dev)[\\/]/.test(f),
);

describe('Phase 3 UI/UX redesign — static & contract verification', () => {
  test('global production UI audit: zero emojis, zero deep navy, zero direct ActivityIndicator outside BrandLoader, zero section card borderWidth: 1', () => {
    for (const file of prodUiFiles) {
      const rel = path.relative(root, file).replace(/\\/g, '/');
      const src = fs.readFileSync(file, 'utf8');
      expect({ rel, hasEmoji: /\p{Extended_Pictographic}/u.test(src) }).toEqual({
        rel,
        hasEmoji: false,
      });
      expect({ rel, hasDeepNavy: /#1F2A44|#141C2E/i.test(src) }).toEqual({
        rel,
        hasDeepNavy: false,
      });
      if (rel !== 'src/components/ui/BrandLoader.tsx') {
        expect({ rel, hasDirectSpinner: /\bActivityIndicator\b/.test(src) }).toEqual({
          rel,
          hasDirectSpinner: false,
        });
      }
    }

    const allowedBorderFiles = new Set([
      'src/components/ui/AppButton.tsx', // secondary button
      'src/components/ui/FilterChip.tsx', // 1st-level filter chip
      'src/features/exam/MockExamScreen.tsx', // modeOption, diffPill, replayBtn
      'src/features/expressions/ExpressionsScreen.tsx', // searchBox, rowAudioChip
      'src/features/expressions/VocabularyCard.tsx', // shadowChip, ratingBtnHard
      'src/features/goals/PracticeClassPicker.tsx', // chip trigger
      'src/features/home/DailyRetentionStrip.tsx', // allowed controls
      'src/features/notes/NotesListScreen.tsx', // searchBox
      'src/features/profile/AgeEligibility.tsx', // selectable option
      'src/features/profile/EmailLoginDialog.tsx', // text input
      'src/features/profile/LoginProviderDialog.tsx', // social icon button
      'src/features/profile/ProfileAccountSection.tsx', // google circle button
      'src/features/profile/ProfileMembershipSection.tsx', // selectedCard radio state
      'src/features/settings/AccountSection.tsx', // text input
      'src/features/settings/AdminMonitorSection.tsx', // budgetInputStyle
      'src/features/settings/BetaAccessSection.tsx', // text input
      'src/features/settings/LearningTransferSection.tsx', // password input
      'src/features/settings/TransferWorkspace.tsx', // text input
      'src/features/survey/SurveyScreen.tsx', // radio, 2-col chip, search input
      'src/ui/ChoiceRow.tsx', // selectable radio row
      'src/ui/SpeechRateControl.tsx', // secondary pill control
    ]);

    for (const file of prodUiFiles) {
      const rel = path.relative(root, file).replace(/\\/g, '/');
      const src = fs.readFileSync(file, 'utf8');
      const borderHits = src.match(/borderWidth\s*:\s*(?:1|1\.5|2)\b/g) ?? [];
      if (borderHits.length > 0) {
        expect({ rel, allowed: allowedBorderFiles.has(rel) }).toEqual({
          rel,
          allowed: true,
        });
      }
    }
  });

  test('Profile screen integrates AI 코칭 구매하기 inside AI 코칭 SurfaceCard as sole primary CTA and shows navigation chevrons', () => {
    const credit = read('src/features/profile/CreditPackMembershipSection.tsx');
    expect(credit).toContain('resolveAccountAllowanceState');
    expect(credit).toContain('<SurfaceCard testID="profile-ai-coaching-card"');
    const cardStart = credit.indexOf('<SurfaceCard testID="profile-ai-coaching-card"');
    const cardEnd = credit.indexOf('</SurfaceCard>', cardStart);
    const cardBlock = credit.slice(cardStart, cardEnd);
    expect(cardBlock).toContain('testID="profile-credit-packs"');
    expect(cardBlock).toContain('label="AI 코칭 구매하기"');
    expect(cardBlock).toContain('variant="primary"');
    expect(cardBlock).toContain('<BrandLoader');

    const profileAccount = read('src/features/profile/ProfileAccountSection.tsx');
    expect(profileAccount).toContain('testID="profile-login-open"');
    expect(profileAccount).toMatch(/testID="profile-login-open"[^>]*variant="secondary"/);

    const picker = read('src/features/goals/PracticeClassPicker.tsx');
    expect(picker).toContain('ChevronRight');
    expect(picker).toContain('testID="practice-class-current"');
    expect(picker).not.toContain('miniCard');

    const surveyEntry = read('src/features/survey/SurveyEntry.tsx');
    expect(surveyEntry).toContain('<SurfaceCard testID="survey-entry"');
    expect(surveyEntry).toContain('<NavTrigger');
    expect(surveyEntry).toContain('kind="push"');

    const profile = read('src/features/profile/ProfileScreen.tsx');
    expect(profile).toContain('label="계정 관리"');
    expect(profile).toContain('testID="profile-open-account-management"');
    expect(profile).toContain('kind="push"');
  });

  test('resolveAccountAllowanceState hides stale balance during hydration so header and Profile card never disagree', () => {
    const hydrating = resolveAccountAllowanceState(
      {
        controller: {} as any,
        state: {
          phase: 'ready',
          busy: true,
          operation: 'refresh',
          allowance: { model: 'credit-packs', remaining: 8, freeRemaining: 3, purchasedRemaining: 5, renewsAtMs: 0, reserved: 0 } as any,
        } as any,
      },
      true,
    );
    expect(hydrating.isHydrating).toBe(true);
    expect(hydrating.allowance).toBeNull();
    expect(hydrating.remaining).toBeNull();

    const ready = resolveAccountAllowanceState(
      {
        controller: {} as any,
        state: {
          phase: 'ready',
          busy: false,
          allowance: { model: 'credit-packs', remaining: 3, freeRemaining: 3, purchasedRemaining: 0, renewsAtMs: 0, reserved: 0 } as any,
        } as any,
      },
      true,
    );
    expect(ready.isHydrating).toBe(false);
    expect(ready.remaining).toBe(3);
  });

  test('Account Management renames 계정·백업 to 계정 관리, removes chevron from 로그아웃, and separates 계정 삭제 요청 dangerText', () => {
    const settings = read('src/features/settings/SettingsScreen.tsx');
    expect(settings).toContain("account:'계정 관리'");
    expect(settings).not.toMatch(/계정[·\s]백업/);
    expect(settings).toContain('initialDetail');

    const profileAccount = read('src/features/profile/ProfileAccountSection.tsx');
    const settingsBranch = profileAccount.slice(
      profileAccount.indexOf("if(mode==='settings')"),
      profileAccount.indexOf('const content='),
    );
    expect(settingsBranch).toContain('testID="profile-logout"');
    expect(settingsBranch).toContain('variant="ghost"');
    expect(settingsBranch).not.toContain('SettingsMenuRow');
    expect(settingsBranch).not.toContain('ChevronRight');

    const deletion = read('src/features/settings/AccountDeletionSection.tsx');
    expect(deletion).toContain('testID="account-deletion-danger-zone"');
    expect(deletion).toContain('testID="account-deletion-open"');
    expect(deletion).toContain('variant="dangerText"');
    expect(deletion).not.toContain('SettingsMenuRow');
    expect(colors.danger).toBe('#C95149');

    const settingsMenu = read('src/features/settings/SettingsMenu.tsx');
    expect(settingsMenu).toContain('BrandLoader');
    expect(settingsMenu).not.toContain('ActivityIndicator');
    expect(settingsMenu).toContain('borderWidth:0');
  });

  test('Opic Survey uses 4px progress bar, removes N/M+ chips, consolidates guidance, uses 2-col uniform grid, and hides AI badge', () => {
    const survey = read('src/features/survey/SurveyScreen.tsx');
    expect(survey).not.toMatch(/\$\{[^}]+\}\/\$\{[^}]+\}\+/);
    expect(survey).toContain('testID="survey-progress-bar"');
    expect(survey).toContain('height: 4');
    expect(survey).toContain('designColors.bgTrack');
    expect(survey).toContain('designColors.brandPrimary');
    expect(survey).toContain('testID="survey-step-caption"');
    expect(survey).toContain('최소 ${group!.minimum}개 선택 (현재 ${answers[group!.id].length}개)');
    expect(survey).toContain('testID="survey-summary-caption"');
    expect(survey).not.toContain('작성은 선택 사항이에요');
    expect(survey).not.toContain('4개 분야(여가 2+');
    expect(survey).toContain('Math.floor((contentWidth - spacing.sm) / 2)');
    expect(survey).toContain('minHeight: 48');
    expect(survey).toContain('designColors.brandPrimarySoft');
    expect(survey).toContain("label={step === 5 ? '이 서베이 적용하기' : '다음'}");
    expect(survey).toContain('variant="primary"');

    const appMain = read('AppMain.tsx');
    expect(appMain).toContain('!settingsOpen&&!surveyOpen');
  });
});
