/**
 * fixtures.test.ts
 * AI 품질 벤치마크 픽스처 코퍼스 무결성 및 균형 검증 테스트 (v1.0)
 */

import { BENCHMARK_FIXTURES, CrossCuttingTag } from './fixtures/benchmarkCorpus';

describe('Benchmark Corpus Integrity & Balance Verification (P1A Gate)', () => {
  test('Corpus contains at least 30 fixtures (actual 32)', () => {
    expect(BENCHMARK_FIXTURES.length).toBeGreaterThanOrEqual(30);
    expect(BENCHMARK_FIXTURES.length).toBe(32);
  });

  test('Category distribution satisfies minimum thresholds', () => {
    const koreanOnly = BENCHMARK_FIXTURES.filter(f => f.category === 'korean_only');
    const englishOnly = BENCHMARK_FIXTURES.filter(f => f.category === 'english_only');
    const mixed = BENCHMARK_FIXTURES.filter(f => f.category === 'mixed');

    // Korean only: min 5
    expect(koreanOnly.length).toBeGreaterThanOrEqual(5);
    expect(koreanOnly.length).toBe(7);

    // English only: min 5
    expect(englishOnly.length).toBeGreaterThanOrEqual(5);
    expect(englishOnly.length).toBe(7);

    // Mixed Korean + English: min 10
    expect(mixed.length).toBeGreaterThanOrEqual(10);
    expect(mixed.length).toBe(18);

    // Total balance check
    expect(koreanOnly.length + englishOnly.length + mixed.length).toBe(BENCHMARK_FIXTURES.length);
  });

  test('All required cross-cutting tags are represented across the corpus', () => {
    const tagsFound = new Set<CrossCuttingTag>();
    for (const fixture of BENCHMARK_FIXTURES) {
      for (const tag of fixture.cross_cutting_tags) {
        tagsFound.add(tag);
      }
    }

    const requiredTags: CrossCuttingTag[] = [
      'self_correction',
      'negation',
      'number',
      'proper_noun',
      'incomplete_sentence',
    ];

    for (const tag of requiredTags) {
      expect(tagsFound.has(tag)).toBe(true);
    }

    // Check specific counts
    const selfCorrections = BENCHMARK_FIXTURES.filter(f => f.cross_cutting_tags.includes('self_correction'));
    const negations = BENCHMARK_FIXTURES.filter(f => f.cross_cutting_tags.includes('negation'));
    const numbers = BENCHMARK_FIXTURES.filter(f => f.cross_cutting_tags.includes('number'));
    const properNouns = BENCHMARK_FIXTURES.filter(f => f.cross_cutting_tags.includes('proper_noun'));

    expect(selfCorrections.length).toBeGreaterThanOrEqual(5);
    expect(negations.length).toBeGreaterThanOrEqual(5);
    expect(numbers.length).toBeGreaterThanOrEqual(5);
    expect(properNouns.length).toBeGreaterThanOrEqual(5);
  });

  test('Every fixture adheres to strict schema and non-empty field requirements', () => {
    const ids = new Set<string>();

    for (const f of BENCHMARK_FIXTURES) {
      // 1. Unique ID
      expect(f.fixture_id).toBeDefined();
      expect(typeof f.fixture_id).toBe('string');
      expect(f.fixture_id.trim()).not.toBe('');
      expect(ids.has(f.fixture_id)).toBe(false);
      ids.add(f.fixture_id);

      // 2. Question Snapshot
      expect(f.presented_question.promptEn.trim()).not.toBe('');
      expect(f.presented_question.promptKo.trim()).not.toBe('');
      expect(f.question_family.trim()).not.toBe('');

      // 3. Raw Input
      expect(f.raw_input.trim()).not.toBe('');

      // 4. Must-preserve facts
      expect(Array.isArray(f.facts_that_must_be_preserved)).toBe(true);
      expect(f.facts_that_must_be_preserved.length).toBeGreaterThanOrEqual(1);
      for (const fact of f.facts_that_must_be_preserved) {
        expect(fact.trim()).not.toBe('');
      }

      // 5. Forbidden inferences
      expect(Array.isArray(f.forbidden_inferences)).toBe(true);
      expect(f.forbidden_inferences.length).toBeGreaterThanOrEqual(1);
      for (const infer of f.forbidden_inferences) {
        expect(infer.trim()).not.toBe('');
      }

      // 6. Expected behavior and severity
      expect(f.expected_language_behavior.trim()).not.toBe('');
      expect(['CRITICAL', 'MAJOR']).toContain(f.severity_if_violated);

      // 7. Task type validity
      const validTasks = ['description', 'routine', 'past_experience', 'comparison', 'problem_solving'];
      expect(validTasks).toContain(f.task);
    }
  });

  test('Critical negation reversal fixtures specify CRITICAL severity', () => {
    // FIX-MIX-01 ("I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔다")
    const italyFixture = BENCHMARK_FIXTURES.find(f => f.fixture_id === 'FIX-MIX-01');
    expect(italyFixture).toBeDefined();
    expect(italyFixture?.severity_if_violated).toBe('CRITICAL');
    expect(italyFixture?.forbidden_inferences.some(i => i.includes('실제로 이탈리아에 방문'))).toBe(true);
  });
});
