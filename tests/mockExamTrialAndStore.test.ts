import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import {
  ALL_STORE_PRODUCTS,
  buildStoreCatalogPresentation,
} from '../src/commerce/billing/creditPacks';
import {
  buildFreeTrialMockExamQuestions,
  FREE_TRIAL_DURATION_SECONDS,
  FREE_TRIAL_QUESTION_COUNT,
  isMockExamSilentAsrFailure,
  MOCK_EXAM_SILENT_ASR_REASON,
  mockExamSessionLabel,
  shouldUsePaidMockExamTicket,
} from '../src/domain/mockExam';
import { GatewayError } from '../src/ai/contracts/gatewayError';
import { PRACTICE_CATALOG } from '../src/data/practiceCatalog';
import { emptySurveyAnswers } from '../src/domain/opicSurvey';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { CURRENT_SCHEMA_VERSION, migrateDatabase } from '../src/data/migrations';
import {
  createMockExamSession,
  getMockExamSessionDetail,
  listMockExamSessions,
} from '../src/data/mockExams';

describe('P0-2: free 2-question mock exam trial, store simplification, and admin guards', () => {
  test('1. buildFreeTrialMockExamQuestions creates 2 unique-family questions with or without survey', () => {
    expect(FREE_TRIAL_QUESTION_COUNT).toBe(2);
    expect(FREE_TRIAL_DURATION_SECONDS).toBe(300);

    const noSurvey = buildFreeTrialMockExamQuestions(null, PRACTICE_CATALOG, () => 0.1);
    expect(noSurvey).toHaveLength(2);
    expect(noSurvey[0].sectionLabel).toBe('자기소개');
    expect(noSurvey[1].sectionLabel).toBe('기본 체험');
    expect(new Set(noSurvey.map(q => q.familyId)).size).toBe(2);

    const survey = {
      ...emptySurveyAnswers(),
      work: 'none',
      student: 'no',
      course: 'long_ago',
      home: 'alone',
      leisure: ['movies', 'music', 'cafes'],
      hobbies: ['cooking'],
      exercise: ['walking'],
      vacation: ['domestic'],
    };
    const withSurvey = buildFreeTrialMockExamQuestions(survey, PRACTICE_CATALOG, () => 0.25);
    expect(withSurvey).toHaveLength(2);
    expect(withSurvey[0].sectionLabel).toBe('자기소개');
    expect(withSurvey[1].sectionLabel).toBe('서베이 체험');
    expect(new Set(withSurvey.map(q => q.familyId)).size).toBe(2);
  });

  test('2. free trial never uses paid mock exam tickets and displays unified label', () => {
    expect(shouldUsePaidMockExamTicket({ isFreeTrial: true, isAdmin: false, hasTicketForSession: true })).toBe(false);
    expect(shouldUsePaidMockExamTicket({ isFreeTrial: true, isAdmin: true, hasTicketForSession: false })).toBe(false);
    expect(shouldUsePaidMockExamTicket({ isFreeTrial: false, isAdmin: false, hasTicketForSession: false })).toBe(true);
    expect(shouldUsePaidMockExamTicket({ isFreeTrial: false, isAdmin: true, hasTicketForSession: false })).toBe(false);
    expect(shouldUsePaidMockExamTicket({ isFreeTrial: false, isAdmin: true, hasTicketForSession: true })).toBe(true);

    expect(mockExamSessionLabel({ mode: 'half', isFreeTrial: true })).toBe('무료 2문항 체험');
    expect(mockExamSessionLabel({ mode: 'half', isFreeTrial: false })).toBe('하프 모의시험');
    expect(mockExamSessionLabel({ mode: 'full', isFreeTrial: false })).toBe('실전 모의시험');
  });

  test('3. SQLite migrates legacy mock_exam_sessions to include is_free_trial while keeping user_version=8 and blocks duplicate free trial', async () => {
    const rawDb = new Database(':memory:');
    const db = new NodeDatabaseAdapter(rawDb);
    try {
      await migrateDatabase(db);
      await db.execAsync(`
        CREATE TABLE mock_exam_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
          mode TEXT NOT NULL CHECK (mode IN ('half', 'full')),
          difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 6),
          total_questions INTEGER NOT NULL CHECK (total_questions BETWEEN 1 AND 20),
          current_index INTEGER NOT NULL DEFAULT 0,
          remaining_sec INTEGER NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'canceled')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          completed_at TEXT
        );
        CREATE TABLE mock_exam_items (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES mock_exam_sessions(id) ON DELETE CASCADE,
          order_index INTEGER NOT NULL,
          family_id TEXT NOT NULL,
          variant_id TEXT NOT NULL,
          prompt_en TEXT NOT NULL,
          meaning_ko TEXT NOT NULL,
          topic TEXT NOT NULL,
          task_type TEXT NOT NULL,
          section_label TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'recorded', 'analyzing', 'analyzed', 'retry_pending', 'skipped')),
          note_id TEXT,
          learning_record_id TEXT,
          audio_asset_id TEXT,
          duration_ms INTEGER,
          transcript TEXT,
          coaching_summary TEXT,
          replay_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          UNIQUE(session_id, order_index)
        );
      `);
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT INTO local_profiles (id, display_name, created_at, last_active_at) VALUES ('u_trial', 'Tester', ?, ?)`,
        [now, now],
      );
      await db.runAsync(
        `INSERT INTO mock_exam_sessions (id, user_id, mode, difficulty, total_questions, current_index, remaining_sec, status, created_at, updated_at, completed_at)
         VALUES ('exam_old', 'u_trial', 'half', 3, 6, 6, 120, 'completed', ?, ?, ?)`,
        [now, now, now],
      );

      await migrateDatabase(db);
      expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;'))?.user_version).toBe(CURRENT_SCHEMA_VERSION);
      expect(CURRENT_SCHEMA_VERSION).toBe(8);

      const oldDetail = await getMockExamSessionDetail(db, 'u_trial', 'exam_old');
      expect(oldDetail?.session.isFreeTrial).toBe(false);

      const qs = buildFreeTrialMockExamQuestions(null, PRACTICE_CATALOG, () => 0.1);
      const trial = await createMockExamSession(db, 'u_trial', {
        id: 'exam_trial_1',
        mode: 'half',
        difficulty: 3,
        remainingSec: FREE_TRIAL_DURATION_SECONDS,
        questions: qs,
        isFreeTrial: true,
      });
      expect(trial.session.isFreeTrial).toBe(true);
      expect(trial.items).toHaveLength(2);

      // Mark first free trial completed and confirm second free trial is rejected
      await db.runAsync("UPDATE mock_exam_sessions SET status='completed', completed_at=? WHERE id='exam_trial_1'", [now]);
      await expect(
        createMockExamSession(db, 'u_trial', {
          id: 'exam_trial_2',
          mode: 'half',
          difficulty: 3,
          remainingSec: FREE_TRIAL_DURATION_SECONDS,
          questions: qs,
          isFreeTrial: true,
        }),
      ).rejects.toThrow('MOCK_EXAM_FREE_TRIAL_ALREADY_USED');

      const listed = await listMockExamSessions(db, 'u_trial', 10);
      expect(listed.find(s => s.session.id === 'exam_trial_1')?.isFreeTrial).toBe(true);
      expect(listed.find(s => s.session.id === 'exam_old')?.isFreeTrial).toBe(false);
    } finally {
      rawDb.close();
    }
  });

  test('4. buildStoreCatalogPresentation preserves all 13 SKUs, swaps cram-boost tiers when owned, and groups accordion', () => {
    const allIds = ALL_STORE_PRODUCTS.map(p => p.productId).sort();
    expect(allIds).toHaveLength(13);

    for (const cramBoostUnlocked of [false, true]) {
      const layout = buildStoreCatalogPresentation(cramBoostUnlocked);
      expect(layout.recommended).toHaveLength(3);
      expect(layout.accordionGroups.map(g => g.title)).toEqual([
        '모의시험 단품',
        'AI 코칭 충전',
        '가이드 · 보조 팩',
      ]);

      const flattenedIds = [
        ...layout.recommended.map(r => r.productId),
        ...layout.accordionGroups.flatMap(g => g.items.map(i => i.productId)),
      ];
      expect(flattenedIds).toHaveLength(13);
      expect([...flattenedIds].sort()).toEqual(allIds);

      if (cramBoostUnlocked) {
        expect(layout.recommended.map(r => r.productId)).toEqual([
          'verory_coaching_5',
          'verory_exam_half_pack',
          'verory_exam_master_pack',
        ]);
      } else {
        expect(layout.recommended.map(r => r.productId)).toEqual([
          'verory_coaching_5',
          'verory_beginner_focus',
          'verory_exam_all_in_one',
        ]);
      }
    }
  });

  test('5. MockExamScreen & AppMain enforce admin guard, >=2 credit requirement, half-mode copy, and trial ticket isolation', () => {
    const mockExamSrc = readFileSync('src/features/exam/MockExamScreen.tsx', 'utf8');
    const appMainSrc = readFileSync('AppMain.tsx', 'utf8');

    expect(mockExamSrc).toContain('hasServerBilling && isAdmin');
    expect(mockExamSrc).toContain('aiRemaining < FREE_TRIAL_QUESTION_COUNT');
    expect(mockExamSrc).toContain('하프 모의시험 구성 (난이도 무관 6문항 · 15분 고정)');
    expect(mockExamSrc).toContain('!session.isFreeTrial && accountExperience');
    expect(mockExamSrc).toContain('!briefingFreeTrial && accountExperience');
    expect(mockExamSrc).toContain('모의시험권 무료 · AI 코칭 2회 사용');
    expect(mockExamSrc).toContain("setRunnerStage('submitting')");
    expect(mockExamSrc).toContain('loadEntitlements');
    const membershipSrc = readFileSync('src/features/profile/CreditPackMembershipSection.tsx', 'utf8');
    expect(membershipSrc).toContain('hasCramBoostGuide');
    expect(membershipSrc).toContain('isCramBoostBundle');
    expect(appMainSrc).toContain('vault?.snapshot.ownerKey');
  });

  test('6. isMockExamSilentAsrFailure matches only empty/invalid ASR stage errors, never LLM failures', () => {
    expect(MOCK_EXAM_SILENT_ASR_REASON).toContain('감지되지 않았어요');
    expect(isMockExamSilentAsrFailure({ stage: 'asr_error', originalError: new GatewayError('INVALID_UPSTREAM_OUTPUT') })).toBe(true);
    expect(isMockExamSilentAsrFailure({ stage: 'asr_error', message: 'transcript_raw must be a non-empty string' })).toBe(true);
    expect(isMockExamSilentAsrFailure({ stage: 'answer_generation_error', originalError: new GatewayError('INVALID_UPSTREAM_OUTPUT') })).toBe(false);
    expect(isMockExamSilentAsrFailure({ stage: 'asr_error', originalError: new GatewayError('UPSTREAM_TIMEOUT') })).toBe(false);
    expect(isMockExamSilentAsrFailure(new GatewayError('INVALID_UPSTREAM_OUTPUT'))).toBe(false);
  });
});
