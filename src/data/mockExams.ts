import { getVaultLearning } from '../accounts/learningAccess';
import type { IDatabase } from './databaseInterface';
import type {
  MockExamDifficulty,
  MockExamItem,
  MockExamItemStatus,
  MockExamMode,
  MockExamQuestionSeed,
  MockExamSession,
  MockExamSessionSummary,
  MockExamStatus,
} from '../domain/mockExam';
import type { TaskType } from '../domain/types';
import {
  parseMockExamAssessmentSummary,
  parseOpicAssessment,
  type MockExamAssessmentSummary,
  type OpicAssessment,
} from '../domain/opicAssessment';

/** Additive local storage; the existing v8 learning/backup contract stays intact. */
export const MOCK_EXAM_SQL = `
CREATE TABLE IF NOT EXISTS mock_exam_sessions (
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
  completed_at TEXT,
  summary_assessment_json TEXT,
  is_free_trial INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_mock_exam_sessions_user ON mock_exam_sessions(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS mock_exam_items (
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
  assessment_json TEXT,
  replay_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(session_id, order_index)
);`;

type RawSessionRow = {
  id: string;
  user_id: string;
  mode: MockExamMode;
  difficulty: MockExamDifficulty;
  total_questions: number;
  current_index: number;
  remaining_sec: number;
  status: MockExamStatus;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  summary_assessment_json?: string | null;
  is_free_trial?: number | null;
};

type RawItemRow = {
  id: string;
  session_id: string;
  order_index: number;
  family_id: string;
  variant_id: string;
  prompt_en: string;
  meaning_ko: string;
  topic: string;
  task_type: TaskType;
  section_label: string;
  status: MockExamItemStatus;
  note_id: string | null;
  learning_record_id: string | null;
  audio_asset_id: string | null;
  duration_ms: number | null;
  transcript: string | null;
  coaching_summary: string | null;
  assessment_json?: string | null;
  replay_count: number;
  updated_at: string;
};

function mapSession(r: RawSessionRow): MockExamSession {
  return {
    id: r.id,
    userId: r.user_id,
    mode: r.mode,
    difficulty: r.difficulty,
    totalQuestions: r.total_questions,
    currentIndex: r.current_index,
    remainingSec: r.remaining_sec,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at,
    summaryAssessment: parseMockExamAssessmentSummary(r.summary_assessment_json),
    isFreeTrial: Number(r.is_free_trial ?? 0) === 1,
  };
}

function mapItem(r: RawItemRow): MockExamItem {
  return {
    id: r.id,
    sessionId: r.session_id,
    orderIndex: r.order_index,
    familyId: r.family_id,
    variantId: r.variant_id,
    promptEn: r.prompt_en,
    meaningKo: r.meaning_ko,
    topic: r.topic,
    taskType: r.task_type,
    sectionLabel: r.section_label,
    status: r.status,
    noteId: r.note_id,
    learningRecordId: r.learning_record_id,
    audioAssetId: r.audio_asset_id,
    durationMs: r.duration_ms,
    transcript: r.transcript,
    coachingSummary: r.coaching_summary,
    assessment: parseOpicAssessment((() => { try { return r.assessment_json ? JSON.parse(r.assessment_json) : null; } catch { return null; } })()),
    replayCount: r.replay_count,
    updatedAt: r.updated_at,
  };
}

export async function ensureMockExamAssessmentColumns(db: IDatabase): Promise<void> {
  if (typeof (db as any)?.getAllAsync !== 'function') return;
  const sessionsTable = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='mock_exam_sessions'");
  if (sessionsTable) {
    const sessionCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(mock_exam_sessions)');
    if (!sessionCols.some(c => c.name === 'summary_assessment_json')) {
      await db.execAsync('ALTER TABLE mock_exam_sessions ADD COLUMN summary_assessment_json TEXT;');
    }
    if (!sessionCols.some(c => c.name === 'is_free_trial')) {
      await db.execAsync('ALTER TABLE mock_exam_sessions ADD COLUMN is_free_trial INTEGER NOT NULL DEFAULT 0;');
    }
  }
  const itemsTable = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='mock_exam_items'");
  if (itemsTable) {
    const itemCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(mock_exam_items)');
    if (!itemCols.some(c => c.name === 'assessment_json')) {
      await db.execAsync('ALTER TABLE mock_exam_items ADD COLUMN assessment_json TEXT;');
    }
  }
}

async function hasTables(db: IDatabase): Promise<boolean> {
  if (typeof (db as any)?.getFirstAsync !== 'function') return false;
  const row = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='mock_exam_sessions'");
  return !!row;
}

export async function createMockExamSession(
  db: IDatabase,
  userId: string,
  input: {
    id: string;
    mode: MockExamMode;
    difficulty: MockExamDifficulty;
    remainingSec: number;
    questions: readonly MockExamQuestionSeed[];
    isFreeTrial?: boolean;
  },
): Promise<{ session: MockExamSession; items: MockExamItem[] }> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.createMockExamSession(input);
  if (!input.id || !input.questions.length || input.remainingSec <= 0) throw Error('MOCK_EXAM_INVALID');
  const now = new Date().toISOString();
  return db.withExclusiveTransactionAsync(async txn => {
    await txn.execAsync(MOCK_EXAM_SQL);
    await ensureMockExamAssessmentColumns(txn);
    const activeExisting = await txn.getFirstAsync<{ id: string }>(
      "SELECT id FROM mock_exam_sessions WHERE user_id=? AND status='in_progress' LIMIT 1",
      [userId],
    );
    if (activeExisting) throw Error('MOCK_EXAM_ALREADY_IN_PROGRESS');
    if (input.isFreeTrial) {
      const usedTrial = await txn.getFirstAsync<{ id: string }>(
        "SELECT id FROM mock_exam_sessions WHERE user_id=? AND is_free_trial=1 AND status!='canceled' LIMIT 1",
        [userId],
      );
      if (usedTrial) throw Error('MOCK_EXAM_FREE_TRIAL_ALREADY_USED');
    }
    await txn.runAsync(
      `INSERT INTO mock_exam_sessions (id, user_id, mode, difficulty, total_questions, current_index, remaining_sec, status, created_at, updated_at, completed_at, is_free_trial)
       VALUES (?, ?, ?, ?, ?, 0, ?, 'in_progress', ?, ?, NULL, ?)`,
      [input.id, userId, input.mode, input.difficulty, input.questions.length, input.remainingSec, now, now, input.isFreeTrial ? 1 : 0],
    );
    for (const q of input.questions) {
      await txn.runAsync(
        `INSERT INTO mock_exam_items (id, session_id, order_index, family_id, variant_id, prompt_en, meaning_ko, topic, task_type, section_label, status, replay_count, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`,
        [`${input.id}_q${q.orderIndex}`, input.id, q.orderIndex, q.familyId, q.variantId, q.promptEn, q.meaningKo, q.topic, q.taskType, q.sectionLabel, now],
      );
    }
    const sRow = await txn.getFirstAsync<RawSessionRow>('SELECT * FROM mock_exam_sessions WHERE id=?', [input.id]);
    const iRows = await txn.getAllAsync<RawItemRow>('SELECT * FROM mock_exam_items WHERE session_id=? ORDER BY order_index ASC', [input.id]);
    return { session: mapSession(sRow!), items: iRows.map(mapItem) };
  });
}

export async function getActiveMockExamSession(
  db: IDatabase,
  userId: string,
): Promise<{ session: MockExamSession; items: MockExamItem[] } | null> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getActiveMockExamSession();
  if (!await hasTables(db)) return null;
  await ensureMockExamAssessmentColumns(db);
  const row = await db.getFirstAsync<RawSessionRow>(
    "SELECT * FROM mock_exam_sessions WHERE user_id=? AND status='in_progress' ORDER BY updated_at DESC, created_at DESC LIMIT 1",
    [userId],
  );
  if (!row) return null;
  const items = await db.getAllAsync<RawItemRow>(
    'SELECT * FROM mock_exam_items WHERE session_id=? ORDER BY order_index ASC',
    [row.id],
  );
  return { session: mapSession(row), items: items.map(mapItem) };
}

export async function listMockExamSessions(
  db: IDatabase,
  userId: string,
  limit = 20,
): Promise<MockExamSessionSummary[]> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.listMockExamSessions(limit);
  if (!await hasTables(db)) return [];
  await ensureMockExamAssessmentColumns(db);
  const rows = await db.getAllAsync<RawSessionRow & { answered_count: number; analyzed_count: number; skipped_count: number }>(
    `SELECT s.*,
       (SELECT COUNT(*) FROM mock_exam_items i WHERE i.session_id=s.id AND i.status IN ('recorded','analyzing','analyzed','retry_pending')) AS answered_count,
       (SELECT COUNT(*) FROM mock_exam_items i WHERE i.session_id=s.id AND i.status='analyzed') AS analyzed_count,
       (SELECT COUNT(*) FROM mock_exam_items i WHERE i.session_id=s.id AND i.status='skipped') AS skipped_count
     FROM mock_exam_sessions s
     WHERE s.user_id=? AND s.status <> 'canceled'
     ORDER BY s.created_at DESC LIMIT ?`,
    [userId, limit],
  );
  return rows.map(r => ({
    session: mapSession(r),
    answeredCount: Number(r.answered_count ?? 0),
    analyzedCount: Number(r.analyzed_count ?? 0),
    skippedCount: Number(r.skipped_count ?? 0),
    summaryAssessment: parseMockExamAssessmentSummary(r.summary_assessment_json),
    isFreeTrial: Number(r.is_free_trial ?? 0) === 1,
  }));
}

export async function getMockExamSessionDetail(
  db: IDatabase,
  userId: string,
  sessionId: string,
): Promise<{ session: MockExamSession; items: MockExamItem[] } | null> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.getMockExamSessionDetail(sessionId);
  if (!await hasTables(db)) return null;
  await ensureMockExamAssessmentColumns(db);
  const row = await db.getFirstAsync<RawSessionRow>(
    'SELECT * FROM mock_exam_sessions WHERE id=? AND user_id=?',
    [sessionId, userId],
  );
  if (!row) return null;
  const items = await db.getAllAsync<RawItemRow>(
    'SELECT * FROM mock_exam_items WHERE session_id=? ORDER BY order_index ASC',
    [sessionId],
  );
  return { session: mapSession(row), items: items.map(mapItem) };
}

export async function updateMockExamProgress(
  db: IDatabase,
  userId: string,
  sessionId: string,
  patch: { currentIndex?: number; remainingSec?: number; status?: MockExamStatus; difficulty?: MockExamDifficulty; summaryAssessment?: MockExamAssessmentSummary | null },
): Promise<MockExamSession> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.updateMockExamProgress(sessionId, patch);
  await ensureMockExamAssessmentColumns(db);
  const now = new Date().toISOString();
  return db.withExclusiveTransactionAsync(async txn => {
    const existing = await txn.getFirstAsync<RawSessionRow>(
      'SELECT * FROM mock_exam_sessions WHERE id=? AND user_id=?',
      [sessionId, userId],
    );
    if (!existing) throw Error('MOCK_EXAM_NOT_FOUND');
    const nextDifficulty = patch.difficulty ?? existing.difficulty;
    const nextIndex = patch.currentIndex ?? existing.current_index;
    const nextRem = patch.remainingSec !== undefined ? Math.max(0, Math.floor(patch.remainingSec)) : existing.remaining_sec;
    const nextStatus = patch.status ?? existing.status;
    const completedAt = nextStatus === 'completed' ? (existing.completed_at ?? now) : existing.completed_at;
    const nextSummaryAssessment = patch.summaryAssessment !== undefined
      ? (patch.summaryAssessment ? JSON.stringify(patch.summaryAssessment) : null)
      : (existing.summary_assessment_json ?? null);
    await txn.runAsync(
      'UPDATE mock_exam_sessions SET difficulty=?, current_index=?, remaining_sec=?, status=?, updated_at=?, completed_at=?, summary_assessment_json=? WHERE id=? AND user_id=?',
      [nextDifficulty, nextIndex, nextRem, nextStatus, now, completedAt, nextSummaryAssessment, sessionId, userId],
    );
    const updated = await txn.getFirstAsync<RawSessionRow>('SELECT * FROM mock_exam_sessions WHERE id=?', [sessionId]);
    return mapSession(updated!);
  });
}

export async function updateMockExamItem(
  db: IDatabase,
  userId: string,
  sessionId: string,
  orderIndex: number,
  patch: {
    status?: MockExamItemStatus;
    noteId?: string | null;
    learningRecordId?: string | null;
    audioAssetId?: string | null;
    durationMs?: number | null;
    transcript?: string | null;
    coachingSummary?: string | null;
    assessment?: OpicAssessment | null;
    replayCount?: number;
  },
): Promise<MockExamItem> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.updateMockExamItem(sessionId, orderIndex, patch);
  await ensureMockExamAssessmentColumns(db);
  const now = new Date().toISOString();
  return db.withExclusiveTransactionAsync(async txn => {
    const session = await txn.getFirstAsync<RawSessionRow>(
      'SELECT id FROM mock_exam_sessions WHERE id=? AND user_id=?',
      [sessionId, userId],
    );
    if (!session) throw Error('MOCK_EXAM_NOT_FOUND');
    const existing = await txn.getFirstAsync<RawItemRow>(
      'SELECT * FROM mock_exam_items WHERE session_id=? AND order_index=?',
      [sessionId, orderIndex],
    );
    if (!existing) throw Error('MOCK_EXAM_ITEM_NOT_FOUND');
    const nextAssessmentJson = patch.assessment !== undefined
      ? (patch.assessment ? JSON.stringify(patch.assessment) : null)
      : (existing.assessment_json ?? null);
    await txn.runAsync(
      `UPDATE mock_exam_items
       SET status=?, note_id=?, learning_record_id=?, audio_asset_id=?, duration_ms=?, transcript=?, coaching_summary=?, assessment_json=?, replay_count=?, updated_at=?
       WHERE id=?`,
      [
        patch.status ?? existing.status,
        patch.noteId !== undefined ? patch.noteId : existing.note_id,
        patch.learningRecordId !== undefined ? patch.learningRecordId : existing.learning_record_id,
        patch.audioAssetId !== undefined ? patch.audioAssetId : existing.audio_asset_id,
        patch.durationMs !== undefined ? patch.durationMs : existing.duration_ms,
        patch.transcript !== undefined ? patch.transcript : existing.transcript,
        patch.coachingSummary !== undefined ? patch.coachingSummary : existing.coaching_summary,
        nextAssessmentJson,
        patch.replayCount !== undefined ? patch.replayCount : existing.replay_count,
        now,
        existing.id,
      ],
    );
    const updated = await txn.getFirstAsync<RawItemRow>('SELECT * FROM mock_exam_items WHERE id=?', [existing.id]);
    return mapItem(updated!);
  });
}
