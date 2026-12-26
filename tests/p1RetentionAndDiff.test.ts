import Database from 'better-sqlite3';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { CURRENT_SCHEMA_VERSION, migrateDatabase } from '../src/data/migrations';
import {
  computeDailyStreak,
  computeExamDDay,
  getReadingMilestoneCopy,
  isValidCalendarDateKey,
  toLocalDateKey,
} from '../src/domain/dailyStudy';
import {
  getDailyStudySummary,
  getExamTargetDate,
  setExamTargetDate,
} from '../src/data/dailyStudy';
import { buildAnswerComparison } from '../src/domain/answerDiff';
import { createMockExamSession } from '../src/data/mockExams';
import { CRAM_BOOST_GUIDES } from '../src/data/cramBoostGuide';
import { getGuideQuestionTopics } from '../src/data/cramBoostQuestions';
import { PRACTICE_CATALOG } from '../src/data/practiceCatalog';
import { assertVariantFamily, getActiveCatalogQuestion } from '../src/domain/questionCatalog';

const KST = 540; // UTC+9

describe('P1-1: daily retention, cram jump mapping, and answer diff', () => {
  test('1. D-Day validation and computation (D-14, D-Day, D+3, invalid)', () => {
    expect(isValidCalendarDateKey('2026-12-26')).toBe(true);
    expect(isValidCalendarDateKey('2024-02-29')).toBe(true);
    expect(isValidCalendarDateKey('2026-02-30')).toBe(false);
    expect(isValidCalendarDateKey('2026-13-01')).toBe(false);
    expect(isValidCalendarDateKey('invalid')).toBe(false);

    const now = new Date('2026-12-26T01:00:00Z'); // KST 2026-12-26 10:00
    expect(computeExamDDay('2027-01-09', now, KST)).toEqual({
      examDate: '2027-01-09',
      diffDays: 14,
      label: 'D-14',
      tone: 'upcoming',
    });
    expect(computeExamDDay('2026-12-26', now, KST)).toEqual({
      examDate: '2026-12-26',
      diffDays: 0,
      label: 'D-Day',
      tone: 'today',
    });
    expect(computeExamDDay('2026-12-23', now, KST)).toEqual({
      examDate: '2026-12-23',
      diffDays: -3,
      label: 'D+3',
      tone: 'passed',
    });
    expect(computeExamDDay('2026-02-30', now, KST)).toBeNull();
    expect(computeExamDDay(null, now, KST)).toBeNull();
  });

  test('2. Streak respects KST midnight boundary and preserves yesterday streak', () => {
    // 2026-12-25T16:00:00Z = KST 2026-12-26 01:00
    // 2026-12-26T16:00:00Z = KST 2026-12-27 01:00
    expect(toLocalDateKey('2026-12-25T16:00:00Z', KST)).toBe('2026-12-26');
    expect(toLocalDateKey('2026-12-26T16:00:00Z', KST)).toBe('2026-12-27');

    const now = new Date('2026-12-27T01:00:00Z'); // KST 2026-12-27 10:00
    const twoDay = computeDailyStreak(
      ['2026-12-25T16:00:00Z', '2026-12-26T16:00:00Z'],
      now,
      KST,
    );
    expect(twoDay).toEqual({
      streakDays: 2,
      completedToday: true,
      activeDateKeys: ['2026-12-26', '2026-12-27'],
    });

    // Yesterday active, today not yet completed -> streak kept alive with completedToday=false
    const keptAlive = computeDailyStreak(
      ['2026-12-25T05:00:00Z', '2026-12-26T05:00:00Z'],
      now,
      KST,
    );
    expect(keptAlive.streakDays).toBe(2);
    expect(keptAlive.completedToday).toBe(false);

    // Only 2 days ago -> streak broken
    const broken = computeDailyStreak(['2026-12-25T05:00:00Z'], now, KST);
    expect(broken.streakDays).toBe(0);
    expect(broken.completedToday).toBe(false);
  });

  test('3. SQLite persists D-Day and aggregates learning/reading/mock-exam timestamps under user_version=8', async () => {
    const raw = new Database(':memory:');
    const db = new NodeDatabaseAdapter(raw);
    try {
      await migrateDatabase(db);
      expect(CURRENT_SCHEMA_VERSION).toBe(8);
      expect(raw.pragma('user_version', { simple: true })).toBe(8);

      await db.runAsync(
        'INSERT INTO local_profiles (id, display_name, created_at, last_active_at) VALUES (?, ?, ?, ?)',
        ['u1', 'Learner', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z'],
      );

      expect(await getExamTargetDate(db, 'u1')).toBeNull();
      await expect(setExamTargetDate(db, 'u1', '2026-02-30')).rejects.toThrow('INVALID_EXAM_DATE');
      await setExamTargetDate(db, 'u1', '2027-01-10');
      expect(await getExamTargetDate(db, 'u1')).toBe('2027-01-10');
      expect(raw.pragma('user_version', { simple: true })).toBe(8);

      const family = PRACTICE_CATALOG.families[0];
      const variant = PRACTICE_CATALOG.variants.find(v => v.family_id === family.id)!;

      // Day 1 (KST 2026-12-25): question_learning_records
      await db.runAsync(
        'INSERT INTO user_question_notes (id, user_id, family_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        ['n1', 'u1', family.id, '2026-12-25T01:00:00Z', '2026-12-25T01:00:00Z'],
      );
      await db.runAsync(
        `INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at)
         VALUES (?, ?, ?, 1, 'ai_generated', 'simple', ?)`,
        ['av1', 'n1', 'I really enjoy relaxing at home.', '2026-12-25T01:00:00Z'],
      );
      await db.runAsync(
        `INSERT INTO question_learning_records
         (id, note_id, question_variant_id, audio_asset_id, answer_version_id, practice_session_id, practice_attempt_id, transcript_raw, answer_generation_json, practice_analysis_json, created_at, completed_at)
         VALUES (?, ?, ?, NULL, ?, NULL, NULL, ?, 'null', 'null', ?, ?)`,
        ['r1', 'n1', variant.id, 'av1', 'I like home.', '2026-12-25T01:00:00Z', '2026-12-25T01:00:00Z'],
      );

      // Day 2 (KST 2026-12-26 01:00 = UTC 2026-12-25T16:00:00Z): practice_attempts (reading round)
      await db.runAsync(
        `INSERT INTO practice_sessions (id, note_id, answer_version_id, type, target_count, status, created_at, updated_at)
         VALUES ('ps1', 'n1', 'av1', 'reading', 10, 'in_progress', '2026-12-25T16:00:00Z', '2026-12-25T16:00:00Z')`,
      );
      await db.runAsync(
        `INSERT INTO practice_attempts
         (id, session_id, round_number, completion_id, idempotency_key, question_variant_id, prompt_snapshot, variant_version, answer_version_id, audio_asset_id, help_level, script_opened, self_confirmed, completed_at)
         VALUES ('pa1', 'ps1', 1, 'c1', 'k1', ?, ?, 1, 'av1', NULL, 'full', 1, 1, '2026-12-25T16:00:00Z')`,
        [variant.id, variant.prompt_en],
      );

      const beforeToday = await getDailyStudySummary(db, 'u1', new Date('2026-12-27T01:00:00Z'), KST);
      expect(beforeToday.streakDays).toBe(2);
      expect(beforeToday.completedToday).toBe(false);
      expect(beforeToday.dDay?.label).toBe('D-14');

      // Day 3 (KST 2026-12-27): mock exam created now (simulated via explicit UPDATE after insert)
      await createMockExamSession(db, 'u1', {
        id: 'ex1',
        mode: 'half',
        difficulty: 3,
        remainingSec: 300,
        isFreeTrial: true,
        questions: [
          {
            orderIndex: 0,
            familyId: family.id,
            variantId: variant.id,
            promptEn: variant.prompt_en,
            meaningKo: variant.meaning_ko,
            topic: family.topic,
            taskType: family.task_type,
            sectionLabel: '자기소개',
          },
        ],
      });
      await db.runAsync(
        "UPDATE mock_exam_sessions SET created_at = '2026-12-26T16:05:00Z', updated_at = '2026-12-26T16:05:00Z' WHERE id = 'ex1'",
      );

      const afterToday = await getDailyStudySummary(db, 'u1', new Date('2026-12-27T01:00:00Z'), KST);
      expect(afterToday.streakDays).toBe(3);
      expect(afterToday.completedToday).toBe(true);
      expect(afterToday.activeDateKeys).toEqual(['2026-12-25', '2026-12-26', '2026-12-27']);

      // Clear target date
      await setExamTargetDate(db, 'u1', null);
      expect(await getExamTargetDate(db, 'u1')).toBeNull();
      expect(raw.pragma('user_version', { simple: true })).toBe(8);
    } finally {
      raw.close();
    }
  });

  test('4. Every Cram Boost guide question maps cleanly to an active PRACTICE_CATALOG variant', () => {
    let checked = 0;
    for (const guide of CRAM_BOOST_GUIDES) {
      const topics = getGuideQuestionTopics(guide.taskType);
      for (const topic of topics) {
        for (const q of topic.questions) {
          const resolved = getActiveCatalogQuestion(PRACTICE_CATALOG, q.variantId);
          expect(resolved.family.id).toBe(q.familyId);
          expect(() => assertVariantFamily(q.familyId, resolved.variant)).not.toThrow();
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test('5. buildAnswerComparison supports word LCS diff and auto-falls back to stacked cards', () => {
    const english = buildAnswerComparison(
      'I go to park yesterday with my friend and eat pizza.',
      'I went to the park yesterday with my friend and ate pizza.',
    );
    expect(english?.mode).toBe('word_diff');
    if (english?.mode === 'word_diff') {
      expect(english.segments.some(s => s.kind === 'removed' && s.text.includes('go'))).toBe(true);
      expect(english.segments.some(s => s.kind === 'added' && s.text.includes('went'))).toBe(true);
      expect(english.segments.some(s => s.kind === 'added' && s.text.includes('the'))).toBe(true);
      expect(english.segments.some(s => s.kind === 'equal' && s.text.includes('yesterday'))).toBe(true);
    }

    const koMix = buildAnswerComparison(
      '어제 친구랑 park에 갔어요. It was fun.',
      'Yesterday I went to the park with my friend, and it was really fun.',
    );
    expect(koMix).toMatchObject({ mode: 'stacked', reason: 'korean_mixed' });

    const shortEn = buildAnswerComparison('Yes good.', 'Yes, I really enjoyed spending time there.');
    expect(shortEn).toMatchObject({ mode: 'stacked', reason: 'short_english' });

    const lowSim = buildAnswerComparison(
      'alpha beta gamma delta epsilon zeta eta theta iota',
      'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February',
    );
    expect(lowSim).toMatchObject({ mode: 'stacked', reason: 'low_similarity' });

    expect(buildAnswerComparison('', 'Some improved English sentence.')).toBeNull();
    expect(buildAnswerComparison(null, 'Some improved English sentence.')).toBeNull();
    expect(buildAnswerComparison('Some original English sentence.', '   ')).toBeNull();
  });

  test('6. Reading milestone feedback copy covers every stage', () => {
    expect(getReadingMilestoneCopy(0)).toBe('3회 완료 시 입이 풀려요');
    expect(getReadingMilestoneCopy(1)).toBe('3회까지 2회 남았어요');
    expect(getReadingMilestoneCopy(2)).toBe('3회까지 1회 남았어요');
    expect(getReadingMilestoneCopy(3)).toContain('3회 이상 달성!');
    expect(getReadingMilestoneCopy(6)).toContain('3회 이상 달성!');
    expect(getReadingMilestoneCopy(8)).toBe('거의 다 왔어요! 2회만 더 읽으면 완주예요');
    expect(getReadingMilestoneCopy(10)).toBe('10회 완주! 대본 없이 자연스럽게 말해 보세요');
    expect(getReadingMilestoneCopy(12)).toBe('10회 완주! 대본 없이 자연스럽게 말해 보세요');
  });
});
