import {
  CRAM_BOOST_GUIDES,
  CRAM_BOOST_PRICE_KRW,
  CRAM_BOOST_PRODUCT_ID,
  findGuideExpression,
  guideExpressionToVocabularyItem,
} from '../src/data/cramBoostGuide';
import {
  getSavedGuideExpressionIds,
  getSavedGuideVocabularyItems,
  toggleSavedGuideExpression,
} from '../src/data/guideVocabulary';
import { newVocabularyExposureId, saveVocabularyRating } from '../src/data/vocabularyStudy';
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
    expect(guide.commonExpressions.length).toBeGreaterThanOrEqual(4);
    expect(guide.topicExpressions.length).toBeGreaterThanOrEqual(3);
    for (const expr of [...guide.commonExpressions, ...guide.topicExpressions]) {
      expect(ids.has(expr.id)).toBe(false);
      ids.add(expr.id);
      expect(findGuideExpression(expr.id)?.expr.id).toBe(expr.id);
    }
  }
});

test('guide expressions can be toggled into saved vocabulary, rated for mastery, scoped per account, and leave user_version=8', async () => {
  const a = await fixture.claim(accountA);
  const portA = createVaultDatabase(a);

  expect(await getSavedGuideExpressionIds(portA, a.snapshot.profileId)).toEqual([]);
  const firstId = CRAM_BOOST_GUIDES[0].commonExpressions[0].id;
  await toggleSavedGuideExpression(portA, a.snapshot.profileId, firstId);
  expect(await getSavedGuideExpressionIds(portA, a.snapshot.profileId)).toEqual([firstId]);

  const savedItems = await getSavedGuideVocabularyItems(portA, a.snapshot.profileId);
  expect(savedItems).toHaveLength(1);
  const expected = guideExpressionToVocabularyItem(CRAM_BOOST_GUIDES[0], CRAM_BOOST_GUIDES[0].commonExpressions[0]);
  expect(savedItems[0].key).toBe(expected.key);
  expect(savedItems[0].sources[0].recordId).toBe(`guide:${firstId}`);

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
