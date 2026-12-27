import { readFileSync } from 'fs';
import { join } from 'path';
import {
  allGuideExpressions,
  CRAM_BOOST_GUIDES,
  CRAM_BOOST_PRICE_KRW,
  CRAM_BOOST_PRODUCT_ID,
  findGuideExpression,
  guideExpressionToVocabularyItem,
} from '../src/data/cramBoostGuide';
import { getGuideQuestionTopics } from '../src/data/cramBoostQuestions';
import {
  getSavedGuideExpressionIds,
  getSavedGuideVocabularyItems,
  toggleSavedGuideExpression,
} from '../src/data/guideVocabulary';
import { newVocabularyExposureId, saveVocabularyRating } from '../src/data/vocabularyStudy';
import {
  getCachedCramUnlocked,
  hydrateCachedCramUnlocked,
  resetCramEntitlementCacheForTest,
  setCachedCramUnlocked,
} from '../src/services/cramEntitlementCache';
import {
  getCachedAccountStatus,
  hydrateCachedAccountStatus,
  resetAccountStatusCacheForTest,
  setCachedAccountAllowance,
  setCachedAccountEntitlements,
} from '../src/services/accountStatusCache';
import { createVaultDatabase } from '../src/accounts/learningAccess';
import type { TaskType } from '../src/domain/types';
import { vaultFixture, accountA, accountB } from './accounts/fixture';

const ALL_TASK_TYPES: TaskType[] = [
  'description',
  'routine',
  'experience',
  'comparison',
  'problem_solution',
  'change_over_time',
  'preference_reason',
  'roleplay',
  'opinion',
];

let fixture: Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async () => { fixture = await vaultFixture(); });
afterEach(() => { fixture.close(); });

test('cram boost catalog covers all 9 task types, gives exactly 2 free previews, and has unique expression ids', () => {
  expect(CRAM_BOOST_PRODUCT_ID).toBe('verory_cram_boost_pack');
  expect(CRAM_BOOST_PRICE_KRW).toBe(3900);
  expect(CRAM_BOOST_GUIDES.map(g => g.taskType).sort()).toEqual([...ALL_TASK_TYPES].sort());
  expect(CRAM_BOOST_GUIDES.filter(g => g.freePreview).map(g => g.taskType).sort()).toEqual(['description', 'experience']);

  const ids = new Set<string>();
  for (const guide of CRAM_BOOST_GUIDES) {
    expect(guide.steps.length).toBe(4);
    expect(guide.cautionTip.trim().length).toBeGreaterThan(0);
    for (const step of guide.steps) {
      expect(step.expressions.length).toBeGreaterThanOrEqual(2);
    }
    const exprs = allGuideExpressions(guide);
    expect(exprs.length).toBeGreaterThanOrEqual(8);
    for (const expr of exprs) {
      expect(ids.has(expr.id)).toBe(false);
      ids.add(expr.id);
      expect(findGuideExpression(expr.id)?.expr.id).toBe(expr.id);
    }
  }
  const expGuide = CRAM_BOOST_GUIDES.find(g => g.taskType === 'experience')!;
  expect(expGuide.steps[2].expressions.length).toBeGreaterThanOrEqual(4);
});

test('guide expressions can be toggled into saved vocabulary, rated for mastery, scoped per account, and leave user_version=8', async () => {
  const a = await fixture.claim(accountA);
  const portA = createVaultDatabase(a);

  expect(await getSavedGuideExpressionIds(portA, a.snapshot.profileId)).toEqual([]);
  const firstExpr = CRAM_BOOST_GUIDES[0].steps[0].expressions[0];
  await toggleSavedGuideExpression(portA, a.snapshot.profileId, firstExpr.id);
  expect(await getSavedGuideExpressionIds(portA, a.snapshot.profileId)).toEqual([firstExpr.id]);

  const savedItems = await getSavedGuideVocabularyItems(portA, a.snapshot.profileId);
  expect(savedItems).toHaveLength(1);
  const expected = guideExpressionToVocabularyItem(CRAM_BOOST_GUIDES[0], firstExpr);
  expect(savedItems[0].key).toBe(expected.key);
  expect(savedItems[0].sources[0].recordId).toBe(`guide:${firstExpr.id}`);

  const progress = await saveVocabularyRating(portA, a.snapshot.profileId, savedItems[0].key, newVocabularyExposureId(), 'easy');
  expect(progress[savedItems[0].key].easy).toBe(1);

  await expect(toggleSavedGuideExpression(portA, a.snapshot.profileId, 'missing_expr_id')).rejects.toThrow('GUIDE_EXPRESSION_INVALID');

  await fixture.coordinator.logout();
  const b = await fixture.claim(accountB, 'separate');
  const portB = createVaultDatabase(b);
  expect(await getSavedGuideExpressionIds(portB, b.snapshot.profileId)).toEqual([]);
  await expect(getSavedGuideExpressionIds(portB, a.snapshot.profileId)).rejects.toThrow('VAULT_ACCESS_DENIED');

  expect(await fixture.db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 8 });
});

test('cram boost question examples group active families by topic without duplicating similar variants', () => {
  for (const guide of CRAM_BOOST_GUIDES) {
    const groups = getGuideQuestionTopics(guide.taskType);
    expect(groups.length).toBeGreaterThan(0);
    const seenFamilies = new Set<string>();
    for (const group of groups) {
      expect(group.topicLabelKo.trim().length).toBeGreaterThan(0);
      expect(group.questions.length).toBeGreaterThan(0);
      for (const q of group.questions) {
        expect(q.promptEn.trim().length).toBeGreaterThan(0);
        expect(q.meaningKo.trim().length).toBeGreaterThan(0);
        expect(seenFamilies.has(q.familyId)).toBe(false);
        seenFamilies.add(q.familyId);
      }
    }
  }
});

test('cram boost steps have concise shortLabels and screen prevents horizontal chipBar vertical clipping', () => {
  for (const guide of CRAM_BOOST_GUIDES) {
    for (const step of guide.steps) {
      expect(step.shortLabel.trim().length).toBeGreaterThan(0);
      expect(step.shortLabel.trim().length).toBeLessThanOrEqual(5);
    }
  }
  const screenSrc = readFileSync(join(__dirname, '../src/features/guide/CramBoostGuideScreen.tsx'), 'utf8');
  expect(screenSrc).toContain('flexGrow: 0, flexShrink: 0, minHeight: 48');
  expect(screenSrc).toContain('bodyScroll: { flex: 1, minHeight: 0 }');
  expect(screenSrc).toContain('step.shortLabel');
});

test('cramEntitlementCache persists per account, isolates cross-account and guest scopes, and overwrites on server sync', async () => {
  resetCramEntitlementCacheForTest();
  const backing = new Map<string, string>();
  const storage = {
    getItemAsync: async (k: string) => backing.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { backing.set(k, v); },
  };

  setCachedCramUnlocked('account:user-a', true, storage);
  expect(getCachedCramUnlocked('account:user-a')).toBe(true);
  expect(getCachedCramUnlocked('account:user-b')).toBeUndefined();
  expect(getCachedCramUnlocked('guest')).toBeUndefined();

  setCachedCramUnlocked('guest', true, storage);
  expect(getCachedCramUnlocked('guest')).toBeUndefined();

  resetCramEntitlementCacheForTest();
  expect(await hydrateCachedCramUnlocked('account:user-a', storage)).toBe(true);
  expect(await hydrateCachedCramUnlocked('account:user-b', storage)).toBeUndefined();

  setCachedCramUnlocked('account:user-a', false, storage);
  expect(getCachedCramUnlocked('account:user-a')).toBe(false);
  resetCramEntitlementCacheForTest();
  expect(await hydrateCachedCramUnlocked('account:user-a', storage)).toBe(false);
});

test('CramBoostGuideScreen and AppMain trigger loadEntitlements and render unlocked badge before freePreview', () => {
  const screenSrc = readFileSync(join(__dirname, '../src/features/guide/CramBoostGuideScreen.tsx'), 'utf8');
  const appMainSrc = readFileSync(join(__dirname, '../AppMain.tsx'), 'utf8');

  expect(screenSrc).toContain("effectiveUnlocked ? '전체 이용' : isCheckingEntitlement ? '이용권 확인 중...' : selected.freePreview ? '무료 맛보기' : '부스트팩'");
  expect(screenSrc).toContain('resolveCramAccountScopeKey(accountExperience, accountOwnerKey)');
  expect(screenSrc).toContain('if (isLocked && !isCheckingEntitlement) setBuyOpen(true);');
  expect(screenSrc).toContain('accountExperience.controller.loadEntitlements()');
  expect(appMainSrc).toContain('ctrl.loadEntitlements()');
  expect(appMainSrc).toContain('ctrl.warmBillingCatalog()');
  expect(appMainSrc).toContain('hydrateCachedCramUnlocked(accountScopeKey)');
  expect(appMainSrc).toContain('hydrateCachedAccountStatus(accountScopeKey)');
});

test('accountStatusCache persists allowance and entitlements per account and isolates cross-account and guest scopes', async () => {
  resetAccountStatusCacheForTest();
  resetCramEntitlementCacheForTest();
  const backing = new Map<string, string>();
  const storage = {
    getItemAsync: async (k: string) => backing.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => { backing.set(k, v); },
  };

  setCachedAccountAllowance('account:user-a', {
    model: 'credit-packs',
    plan: 'paid',
    total: 10,
    remaining: 8,
    freeRemaining: 3,
    purchasedRemaining: 5,
    reserved: 0,
    available: 8,
    refundDebt: 0,
    exhausted: false,
    renewsAtMs: Date.now() + 86400000,
  }, storage);
  setCachedAccountEntitlements('account:user-a', {
    cramBoostUnlocked: true,
    halfExamCredits: 2,
    fullExamCredits: 1,
  }, storage);

  expect(getCachedAccountStatus('account:user-a')?.allowance?.remaining).toBe(8);
  expect(getCachedAccountStatus('account:user-a')?.entitlements?.cramBoostUnlocked).toBe(true);
  expect(getCachedCramUnlocked('account:user-a')).toBe(true);
  expect(getCachedAccountStatus('account:user-b')).toBeNull();
  expect(getCachedAccountStatus('guest')).toBeNull();

  resetAccountStatusCacheForTest();
  resetCramEntitlementCacheForTest();
  const hydrated = await hydrateCachedAccountStatus('account:user-a', storage);
  expect(hydrated?.allowance?.remaining).toBe(8);
  expect(hydrated?.entitlements).toEqual({ cramBoostUnlocked: true, halfExamCredits: 2, fullExamCredits: 1 });
  expect(getCachedCramUnlocked('account:user-a')).toBe(true);
});
