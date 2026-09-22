import originalCatalog from './fixtures/p4OriginalCatalog.json';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/seedData';
import { getActiveCatalogQuestion, validateQuestionCatalog } from '../src/domain/questionCatalog';
import { getNextQuestionId, getSelectedQuestion } from '../src/features/home/homeQuestionFlow';

const copyCatalog = () => ({
  families: QUESTION_CATALOG.families.map(family => ({ ...family })),
  variants: QUESTION_CATALOG.variants.map(variant => ({ ...variant })),
});

test('reviewed active catalog is structurally valid and all original identities remain exact', () => {
  expect(validateQuestionCatalog(QUESTION_CATALOG)).toEqual([]);
  for (const family of originalCatalog.families) expect(QUESTION_CATALOG.families.find(item => item.id === family.id)).toMatchObject(family);
  for (const { review_status, production_eligible, ...identity } of originalCatalog.variants) {
    // Editorial review can mature; original ID, source, parent, wording and version cannot.
    expect(QUESTION_CATALOG.variants.find(item => item.id === identity.id)).toMatchObject(identity);
  }
  expect(ACTIVE_QUESTION_VARIANTS.length).toBeGreaterThanOrEqual(originalCatalog.variants.length);
  expect(ACTIVE_QUESTION_VARIANTS.some(variant => ['var_park_1', 'var_park_2'].includes(variant.id))).toBe(false);
  expect(ACTIVE_QUESTION_FAMILIES.some(family => family.id === 'fam_park_routine')).toBe(false);
  expect(() => getActiveCatalogQuestion(QUESTION_CATALOG, 'var_park_2')).toThrow();
});

test.each<[string, (catalog: ReturnType<typeof copyCatalog>) => void]>([
  ['duplicate active Variant ID', catalog => { catalog.variants.push({ ...catalog.variants[0] }); }],
  ['duplicate Family ID', catalog => { catalog.families.push({ ...catalog.families[0] }); }],
  ['missing Family reference', catalog => { catalog.variants[0].family_id = 'does_not_exist'; }],
  ['empty English prompt', catalog => { catalog.variants[0].prompt_en = ' '; }],
  ['missing Korean meaning', catalog => { catalog.variants[0].meaning_ko = ''; }],
  ['missing reviewed answer task', catalog => { catalog.variants[0].answer_task = ''; }],
  ['missing Family answer intent', catalog => { catalog.families[0].answer_intent = ''; }],
  ['active Variant under retired Family', catalog => { catalog.families[0].selection_status = 'retired'; }],
  ['invalid version', catalog => { catalog.variants[0].variant_version = 0; }],
  ['replacement without retained history', catalog => { catalog.variants[0].replaces_variant_id = 'missing'; }],
  ['duplicate active wording', catalog => { catalog.variants[1].prompt_en = `  ${catalog.variants[0].prompt_en.toUpperCase()}  `; }],
  ['empty active Family', catalog => { catalog.variants = catalog.variants.filter(variant => variant.family_id !== catalog.families[0].id); }],
  ['invalid internal task type', catalog => { (catalog.families[0] as any).task_type = 'invented-official-type'; }],
  ['release without review', catalog => { catalog.variants[0].review_status = 'development_only'; }],
])('catalog rejects %s', (_name, mutate) => {
  const catalog = copyCatalog();
  mutate(catalog);
  expect(validateQuestionCatalog(catalog).length).toBeGreaterThan(0);
});

test.each([1, 3, 1001])('selection cycles over %i data entries without relying on the seed count', count => {
  const family = ACTIVE_QUESTION_FAMILIES[0];
  const variants = Array.from({ length: count }, (_, index) => ({ ...ACTIVE_QUESTION_VARIANTS[0], id: `test_variant_${index}` }));
  let selectedId = variants[0].id;
  const visited = new Set<string>();
  for (let index = 0; index < count; index++) {
    visited.add(selectedId);
    expect(getSelectedQuestion(selectedId, [family], variants).variant.id).toBe(selectedId);
    selectedId = getNextQuestionId(selectedId, variants);
  }
  expect(visited.size).toBe(count);
  expect(selectedId).toBe(variants[0].id);
});
