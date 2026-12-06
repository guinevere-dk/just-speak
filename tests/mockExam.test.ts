import {
  buildMockExamQuestions,
  mockExamDurationSeconds,
  mockExamQuestionCount,
  summarizeMockExamFlow,
} from '../src/domain/mockExam';
import {
  createMockExamSession,
  getActiveMockExamSession,
  getMockExamSessionDetail,
  listMockExamSessions,
  updateMockExamItem,
  updateMockExamProgress,
} from '../src/data/mockExams';
import { PRACTICE_CATALOG } from '../src/data/practiceCatalog';
import { emptySurveyAnswers } from '../src/domain/opicSurvey';
import { practiceGoal } from '../src/domain/practiceGoal';
import { createVaultDatabase } from '../src/accounts/learningAccess';
import { vaultFixture, accountA, accountB } from './accounts/fixture';

let fixture: Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async () => { fixture = await vaultFixture(); });
afterEach(() => { fixture.close(); });

test('mock exam builder matches question count, difficulty rules, unique families, and survey alignment', () => {
  expect(mockExamQuestionCount('half', 1)).toBe(6);
  expect(mockExamQuestionCount('half', 6)).toBe(6);
  expect(mockExamQuestionCount('full', 1)).toBe(12);
  expect(mockExamQuestionCount('full', 2)).toBe(12);
  expect(mockExamQuestionCount('full', 3)).toBe(15);
  expect(mockExamQuestionCount('full', 6)).toBe(15);
  expect(mockExamDurationSeconds('half')).toBe(900);
  expect(mockExamDurationSeconds('full')).toBe(2400);

  const survey = {
    ...emptySurveyAnswers(),
    work: 'none',
    student: 'no',
    course: 'long_ago',
    home: 'alone',
    leisure: ['movies', 'music', 'cafes', 'park'],
    hobbies: ['cooking', 'reading'],
    exercise: ['walking', 'hiking', 'yoga'],
    vacation: ['domestic', 'beach', 'camping'],
  };

  for (const [mode, diff, expectedCount] of [
    ['half', 3, 6],
    ['full', 2, 12],
    ['full', 5, 15],
  ] as const) {
    const qs = buildMockExamQuestions(mode, diff, survey, PRACTICE_CATALOG, () => 0.25);
    expect(qs).toHaveLength(expectedCount);
    expect(qs[0].sectionLabel).toBe('자기소개');
    expect(new Set(qs.map(q => q.familyId)).size).toBe(expectedCount);
    expect(qs.some(q => q.taskType === 'roleplay')).toBe(true);
  }
});

test('summarizeMockExamFlow evaluates completion, skipped items, pacing, and weakest task type', () => {
  const goal = practiceGoal(2); // 90s, 8 sentences
  const baseSession = {
    id: 'exam_1',
    userId: 'u1',
    mode: 'half' as const,
    difficulty: 3 as const,
    totalQuestions: 3,
    currentIndex: 2,
    remainingSec: 300,
    status: 'completed' as const,
    createdAt: '2026-12-06T00:00:00Z',
    updatedAt: '2026-12-06T00:10:00Z',
    completedAt: '2026-12-06T00:10:00Z',
  };
  const summary = summarizeMockExamFlow(baseSession, [
    {
      id: 'i0', sessionId: 'exam_1', orderIndex: 0, familyId: 'f0', variantId: 'v0',
      promptEn: 'p0', meaningKo: 'm0', topic: 'home', taskType: 'description', sectionLabel: '자기소개',
      status: 'analyzed', noteId: 'n0', learningRecordId: 'r0', audioAssetId: 'a0',
      durationMs: 85_000, transcript: 'I live in Seoul. It is quiet. I like my room. It has a big window. The sun comes in. I feel calm here.',
      coachingSummary: 'ok', replayCount: 1, updatedAt: '2026-12-06T00:05:00Z',
    },
    {
      id: 'i1', sessionId: 'exam_1', orderIndex: 1, familyId: 'f1', variantId: 'v1',
      promptEn: 'p1', meaningKo: 'm1', topic: 'travel', taskType: 'experience', sectionLabel: '서베이 콤보 A',
      status: 'retry_pending', noteId: 'n1', learningRecordId: 'r1', audioAssetId: 'a1',
      durationMs: 25_000, transcript: 'I went to Jeju. It was good.',
      coachingSummary: null, replayCount: 2, updatedAt: '2026-12-06T00:07:00Z',
    },
    {
      id: 'i2', sessionId: 'exam_1', orderIndex: 2, familyId: 'f2', variantId: 'v2',
      promptEn: 'p2', meaningKo: 'm2', topic: 'cafes', taskType: 'roleplay', sectionLabel: '롤플레이 콤보',
      status: 'skipped', noteId: null, learningRecordId: null, audioAssetId: null,
      durationMs: null, transcript: null, coachingSummary: null, replayCount: 0, updatedAt: '2026-12-06T00:08:00Z',
    },
  ], goal);

  expect(summary.answeredCount).toBe(2);
  expect(summary.analyzedCount).toBe(1);
  expect(summary.retryPendingCount).toBe(1);
  expect(summary.skippedCount).toBe(1);
  expect(summary.coachingPoints.some(p => p.includes('건너뛴 문항이 1개'))).toBe(true);
  expect(summary.coachingPoints.some(p => p.includes('과거 경험'))).toBe(true);
});

test('mock exam sessions persist, support pause/resume/cancel, isolate owners, and leave user_version=8', async () => {
  const a = await fixture.claim(accountA);
  const portA = createVaultDatabase(a);
  const qs = buildMockExamQuestions('half', 3, null, PRACTICE_CATALOG, () => 0.1);
  const created = await createMockExamSession(portA, a.snapshot.profileId, {
    id: 'exam_vault_1',
    mode: 'half',
    difficulty: 3,
    remainingSec: 900,
    questions: qs,
  });
  expect(created.items).toHaveLength(6);

  const active1 = await getActiveMockExamSession(portA, a.snapshot.profileId);
  expect(active1?.session.id).toBe('exam_vault_1');

  // Guard: cannot start a second exam while in_progress exists
  await expect(createMockExamSession(portA, a.snapshot.profileId, {
    id: 'exam_vault_duplicate',
    mode: 'half',
    difficulty: 3,
    remainingSec: 900,
    questions: qs,
  })).rejects.toThrow('MOCK_EXAM_ALREADY_IN_PROGRESS');

  await updateMockExamItem(portA, a.snapshot.profileId, 'exam_vault_1', 0, {
    status: 'recorded',
    noteId: 'note_x',
    learningRecordId: 'rec_x',
    durationMs: 62_000,
    replayCount: 2,
  });
  await updateMockExamProgress(portA, a.snapshot.profileId, 'exam_vault_1', {
    currentIndex: 1,
    remainingSec: 810,
    difficulty: 4,
  });

  const detail = await getMockExamSessionDetail(portA, a.snapshot.profileId, 'exam_vault_1');
  expect(detail?.session.currentIndex).toBe(1);
  expect(detail?.session.remainingSec).toBe(810);
  expect(detail?.session.difficulty).toBe(4);
  expect(detail?.items[0].status).toBe('recorded');
  expect(detail?.items[0].replayCount).toBe(2);

  await updateMockExamProgress(portA, a.snapshot.profileId, 'exam_vault_1', { status: 'completed' });
  expect(await getActiveMockExamSession(portA, a.snapshot.profileId)).toBeNull();
  expect((await listMockExamSessions(portA, a.snapshot.profileId)).length).toBe(1);

  await fixture.coordinator.logout();
  const b = await fixture.claim(accountB, 'separate');
  const portB = createVaultDatabase(b);
  expect(await listMockExamSessions(portB, b.snapshot.profileId)).toEqual([]);
  await expect(listMockExamSessions(portB, a.snapshot.profileId)).rejects.toThrow('VAULT_ACCESS_DENIED');

  expect(await fixture.db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 8 });
});
