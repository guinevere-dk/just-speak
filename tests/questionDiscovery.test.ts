import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { ALL_TOPIC_PREFERENCES } from '../src/domain/topicPreferences';
import { buildDiscoveryPool, currentDiscoverySelection, DiscoveryState, getReviewFamilyIds, selectDiscoveryQuestion, visitDiscoveryQuestion } from '../src/domain/questionDiscovery';
import { QuestionCatalog } from '../src/domain/questionCatalog';

const empty: DiscoveryState = { schemaVersion: 1, starterConsumed: true, currentVariantId: null, recentVisits: [] };
const pool = () => buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, []);
test('production pool exposes every active reviewed Family and Variant', () => {
  expect(pool()).toHaveLength(ACTIVE_QUESTION_FAMILIES.length);
  expect(pool().flatMap(p => p.variants).map(v => v.id).sort()).toEqual(ACTIVE_QUESTION_VARIANTS.map(v => v.id).sort());
});
test('Family-first sampling does not weight by Variant count and ignores catalogue ordering', () => {
  const source = pool();
  const draws = source.map((_, i) => selectDiscoveryQuestion(source, empty, () => (i + .1) / source.length));
  expect(new Set(draws.map(s => s.kind === 'selected' && s.family.id)).size).toBe(source.length);
  const reversed: QuestionCatalog = { families: [...QUESTION_CATALOG.families].reverse(), variants: [...QUESTION_CATALOG.variants].reverse() };
  expect(selectDiscoveryQuestion(buildDiscoveryPool(reversed, ALL_TOPIC_PREFERENCES, []), empty, () => .3))
    .toEqual(selectDiscoveryQuestion(source, empty, () => .3));
});
test('skip changes Family and Topic with alternatives and records skipped visit', () => {
  const first = currentDiscoverySelection(pool(), 'var_travel_desc_1');
  const state = visitDiscoveryQuestion(empty, first, false);
  const next = selectDiscoveryQuestion(pool(), state, () => 0);
  expect(first.kind).toBe('selected'); expect(next.kind).toBe('selected');
  if (first.kind === 'selected' && next.kind === 'selected') {
    expect(next.family.id).not.toBe(first.family.id); expect(next.family.topic).not.toBe(first.family.topic);
  }
  expect(visitDiscoveryQuestion(state, next, true).recentVisits[0].skipped).toBe(true);
});
test('recent five visits stay excluded while fresh alternatives exist; restore adds no visit', () => {
  let state = empty;
  const seen: string[] = [];
  for (let i = 0; i < 10; i++) {
    const next = selectDiscoveryQuestion(pool(), state, () => 0);
    if (next.kind !== 'selected') throw Error('missing');
    expect(seen.slice(-5)).not.toContain(next.family.id); seen.push(next.family.id);
    state = visitDiscoveryQuestion(state, next, true);
    expect(visitDiscoveryQuestion(state, next, false)).toBe(state);
  }
  expect(state.recentVisits).toHaveLength(5);
});
test('small pools relax oldest cooldown rather than bouncing to most recent skip', () => {
  const small = pool().slice(0, 3);
  let state = empty;
  for (const item of small) state = visitDiscoveryQuestion(state, { kind: 'selected', family: item.family, variant: item.variants[0], hasAlternative: true }, true);
  const next = selectDiscoveryQuestion(small, state, () => .99);
  expect(next.kind === 'selected' && next.family.id).toBe(small[0].family.id);
});
test('one Family retains its current Variant, zero is explicit exhaustion', () => {
  const small = pool().slice(0, 1), current = currentDiscoverySelection(small, small[0].variants[0].id);
  const state = visitDiscoveryQuestion(empty, current, false);
  expect(selectDiscoveryQuestion(small, state, () => { throw Error('must not resample'); })).toEqual({ ...current, hasAlternative: false });
  expect(selectDiscoveryQuestion([], state)).toEqual({ kind: 'exhausted' });
});
test('every answered Family Variant is excluded; all answered never fall back', () => {
  const submitted = pool().map(p => ({ familyId: p.family.id, variantId: p.variants[0].id }));
  expect(buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, submitted)).toEqual([]);
  const partial = buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, submitted.slice(0, 1));
  expect(partial.some(p => p.family.id === submitted[0].familyId)).toBe(false);
});
test('CUSTOM exhausted/unknown topics never broaden implicitly', () => {
  expect(buildDiscoveryPool(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['unknown'] }, [])).toEqual([]);
  const travel = pool().filter(p => p.family.topic === 'travel');
  expect(buildDiscoveryPool(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['travel'] },
    travel.map(p => ({ familyId: p.family.id, variantId: p.variants[0].id })))).toEqual([]);
});
test.each(QUESTION_CATALOG.variants.filter(v => v.selection_status === 'retired'))('retired exact prompt $id holds back only matching successors and keeps original Review ownership', retired => {
  const submitted = [{ familyId: retired.family_id, variantId: retired.id }];
  const before = JSON.stringify(submitted);
  const matching = new Set(QUESTION_CATALOG.variants.filter(v => v.selection_status === 'active' && v.prompt_en === retired.prompt_en).map(v => v.family_id));
  const next = buildDiscoveryPool(QUESTION_CATALOG, ALL_TOPIC_PREFERENCES, submitted);
  expect(next.map(p => p.family.id)).toEqual(pool().filter(p => !matching.has(p.family.id)).map(p => p.family.id));
  expect([...getReviewFamilyIds(submitted)]).toEqual([retired.family_id]); expect(JSON.stringify(submitted)).toBe(before);
});
test('production eligibility is required and retired metadata alone does not hold back', () => {
  const variants = QUESTION_CATALOG.variants.map(v => ({ ...v, production_eligible: 0 as const }));
  expect(buildDiscoveryPool({ ...QUESTION_CATALOG, variants }, ALL_TOPIC_PREFERENCES, [])).toEqual([]);
});
test.each([-1, 1, NaN])('invalid RNG %s fails safely', value => {
  expect(() => selectDiscoveryQuestion(pool(), empty, () => value)).toThrow('INVALID_DISCOVERY_RANDOMNESS');
});

test('consecutive picks avoid repeating any topic from the last 5 visits even across answered removals', () => {
  const fullPool = pool();
  const topicByFamily = new Map(QUESTION_CATALOG.families.map(f => [f.id, f.topic]));
  let state = visitDiscoveryQuestion(empty, currentDiscoverySelection(fullPool, 'var_travel_desc_1'), false);
  // Simulate submitting the starter travel family (so it leaves the pool) while keeping it in recentVisits
  let remainingPool = fullPool.filter(p => p.family.id !== 'fam_travel_desc');
  const pickedTopics = ['travel'];
  for (let i = 0; i < 6; i++) {
    const next = selectDiscoveryQuestion(remainingPool, state, () => 0, pickedTopics[pickedTopics.length - 1], topicByFamily);
    if (next.kind !== 'selected') throw Error('expected selection');
    expect(pickedTopics.slice(-5)).not.toContain(next.family.topic);
    pickedTopics.push(next.family.topic);
    state = visitDiscoveryQuestion(state, next, true);
    remainingPool = remainingPool.filter(p => p.family.id !== next.family.id);
  }
  // When fewer than 6 topics remain, oldest topics relax gracefully
  const twoTopics = fullPool.filter(p => p.family.topic === 'travel' || p.family.topic === 'music');
  const firstSmallTopic = twoTopics[0].family.topic;
  const otherSmallTopic = firstSmallTopic === 'music' ? 'travel' : 'music';
  const smallState = visitDiscoveryQuestion(empty, currentDiscoverySelection(twoTopics, twoTopics[0].variants[0].id), false);
  const nextSmall = selectDiscoveryQuestion(twoTopics, smallState, () => 0, firstSmallTopic, topicByFamily);
  expect(nextSmall.kind === 'selected' && nextSmall.family.topic).toBe(otherSmallTopic);
});
