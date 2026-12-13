import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { IDatabase } from './databaseInterface';
import { AnswerVersion, AudioAsset, PracticeAttempt, QuestionLearningRecord } from '../domain/types';
import { createAnswerVersion, createAudioAsset } from './repository';
import { TOPIC_DISPLAY } from './topics';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../ai/contracts';
import { getAnswerPracticeGoal, saveGoalSnapshot } from './practiceGoals';

export const topicLabel = (topic: string) => TOPIC_DISPLAY.find(t => t.id === topic)?.labelKo || (topic === 'guide' ? '벼락치기' : '기타 주제');

export interface AnswerItem extends QuestionLearningRecord {
  family_id: string; topic: string; title_ko: string; prompt_en: string; meaning_ko: string; variant_version: number;
  reading_count: number; speaking_count: number;
}
export type AnswerSort = 'recent' | 'least' | 'most';
export async function getAnswerItems(db: IDatabase, userId: string): Promise<AnswerItem[]> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getAnswerItems();

  return db.getAllAsync<AnswerItem>(`SELECT r.*, f.id family_id,f.topic,f.title_ko,v.prompt_en,v.meaning_ko,v.variant_version,
    (SELECT COUNT(*) FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id
      JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=r.id AND s.type='reading') reading_count,
    (SELECT COUNT(*) FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id
      JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=r.id AND s.type='speaking') speaking_count
    FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id
    JOIN question_families f ON f.id=n.family_id JOIN question_variants v ON v.id=r.question_variant_id
    WHERE n.user_id=? ORDER BY r.created_at DESC,r.id DESC`, [userId]);
}
export function filterAnswers(items: AnswerItem[], search: string, topic: string | null, sort: AnswerSort): AnswerItem[] {
  const query = search.trim().toLocaleLowerCase();
  return items.filter(item => (!topic || item.topic === topic) && (!query ||
    [item.title_ko, item.topic, topicLabel(item.topic), item.prompt_en, item.transcript_raw, ...structuredExpressions(item).flatMap(e => [e.expression, e.meaning])]
      .some(text => text.toLocaleLowerCase().includes(query)))).sort((a, b) => {
        const count = a.reading_count + a.speaking_count - b.reading_count - b.speaking_count;
        return (sort === 'least' ? count : sort === 'most' ? -count : 0) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
      });
}
export async function registerAnswerScript(db: IDatabase, record: QuestionLearningRecord):Promise<void> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.registerAnswerScript(record.id);

  if (record.answer_version_id) await db.runAsync(`INSERT OR IGNORE INTO submitted_answer_scripts
    (answer_version_id,learning_record_id,note_id) VALUES (?,?,?)`, [record.answer_version_id, record.id, record.note_id]);
}
export async function getSelectedAnswerScript(db: IDatabase, recordId: string): Promise<AnswerVersion | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getSelectedAnswerScript(recordId);

  const selected = await db.getFirstAsync<AnswerVersion>(`SELECT v.* FROM submitted_answer_selections s JOIN answer_versions v ON v.id=s.answer_version_id
    WHERE s.learning_record_id=?`, [recordId]);
  return selected ? {...selected,practice_goal:await getAnswerPracticeGoal(db,selected.id)} : null;
}
/** The recommendation is the canonical practice script; legacy selections remain stored for history and fallback. */
export async function getDefaultPracticeScript(db: IDatabase, record: QuestionLearningRecord): Promise<AnswerVersion | null> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getDefaultPracticeScript(record.id);

  if (record.answer_version_id) {
    const recommended = await db.getFirstAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE id=? AND note_id=?',
      [record.answer_version_id, record.note_id]);
    if (recommended) return {...recommended,practice_goal:await getAnswerPracticeGoal(db,recommended.id)};
  }
  return getSelectedAnswerScript(db, record.id);
}
export async function selectAnswerScript(db: IDatabase, recordId: string, versionId: string):Promise<void> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.selectAnswerScript(recordId,versionId);

  await db.runAsync(`INSERT INTO submitted_answer_selections VALUES (?,?,?) ON CONFLICT(learning_record_id)
    DO UPDATE SET answer_version_id=excluded.answer_version_id,updated_at=excluded.updated_at`, [recordId, versionId, new Date().toISOString()]);
}
export async function addAnswerScript(db: IDatabase, record: QuestionLearningRecord, content: string):Promise<AnswerVersion> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.addAnswerScript(record.id,content);

  // createAnswerVersion owns its own transaction. An unselected version left after an error is harmless.
  const version = await createAnswerVersion(db, record.note_id, content, 'user_written', 'simple', false);
  const goal=record.answer_version_id?await getAnswerPracticeGoal(db,record.answer_version_id):null;
  await saveGoalSnapshot(db,'version',version.id,goal);
  await db.runAsync('INSERT INTO submitted_answer_scripts VALUES (?,?,?)', [version.id, record.id, record.note_id]);
  return {...version,practice_goal:goal};
}
export interface AnswerAttempt extends PracticeAttempt { type: 'reading' | 'speaking' }
export async function getAnswerAttempts(db: IDatabase, recordId: string): Promise<AnswerAttempt[]> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getAnswerAttempts(recordId);

  return db.getAllAsync<AnswerAttempt>(`SELECT a.*,s.type FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id
    JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=? ORDER BY a.completed_at DESC,a.id DESC`, [recordId]);
}
/** No AI dependency. One verified completed recording, one atomic ledger entry, one classification. */
export async function saveAnswerPractice(db: IDatabase, recordId: string, versionId: string, audio: AudioAsset, scriptWasVisible: boolean): Promise<PracticeAttempt> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.saveAnswerPractice(recordId,versionId,getScopedRecording(db,audio),scriptWasVisible);

  if (audio.state !== 'verified' || !audio.duration_ms || audio.duration_ms <= 0 || audio.file_size_bytes <= 0 || audio.category !== 'practice_speaking') throw new Error('INVALID_PRACTICE_AUDIO');
  const key = 'practice:' + audio.id;
  return db.withExclusiveTransactionAsync(async txn => {
    const existing = await txn.getFirstAsync<PracticeAttempt & { learning_record_id: string }>(`SELECT a.*,o.learning_record_id FROM practice_attempts a
      JOIN answer_practice_attempts o ON o.attempt_id=a.id WHERE a.idempotency_key=?`, [key]);
    if (existing) {
      if (existing.learning_record_id !== recordId || existing.answer_version_id !== versionId || existing.audio_asset_id !== audio.id) throw new Error('PRACTICE_OWNER_MISMATCH');
      return existing;
    }
    const record = await txn.getFirstAsync<QuestionLearningRecord & { prompt_en: string; variant_version: number }>(`SELECT r.*,v.prompt_en,v.variant_version
      FROM question_learning_records r JOIN question_variants v ON v.id=r.question_variant_id
      JOIN user_question_notes n ON n.id=r.note_id AND n.family_id=v.family_id
      JOIN answer_versions script ON script.id=? AND script.note_id=r.note_id
      LEFT JOIN submitted_answer_selections c ON c.learning_record_id=r.id
      WHERE r.id=? AND (r.answer_version_id=script.id OR c.answer_version_id=script.id)`, [versionId, recordId]);
    if (!record) throw new Error('PRACTICE_OWNER_MISMATCH');
    const type = scriptWasVisible ? 'reading' : 'speaking', now = new Date().toISOString();
    let session = type === 'reading' ? await txn.getFirstAsync<{ id: string }>(`SELECT s.id FROM practice_sessions s JOIN answer_practice_sessions o ON o.session_id=s.id
      WHERE o.learning_record_id=? AND s.answer_version_id=? AND s.type='reading' AND s.status IN ('in_progress','paused')`, [recordId, versionId]) : null;
    if (!session) {
      session = { id: 'session_' + audio.id };
      await txn.runAsync('INSERT INTO practice_sessions VALUES (?,?,?,?,?,?,?,?)', [session.id, record.note_id, versionId, type, type === 'reading' ? 10 : 1, 'in_progress', now, now]);
      await txn.runAsync('INSERT INTO answer_practice_sessions VALUES (?,?,?)', [session.id, recordId, versionId]);
    }
    const rounds = await txn.getFirstAsync<{ n: number }>('SELECT COALESCE(MAX(round_number),0) n FROM practice_attempts WHERE session_id=?', [session.id]);
    const round = (rounds?.n || 0) + 1;
    if (round > (type === 'reading' ? 10 : 1)) throw new Error('SESSION_ALREADY_COMPLETED');
    await createAudioAsset(txn, audio);
    await saveGoalSnapshot(txn,'audio',audio.id,await getAnswerPracticeGoal(txn,versionId));
    const attempt: PracticeAttempt = { id: 'attempt_' + audio.id, session_id: session.id, round_number: round,
      completion_id: 'completion_' + audio.id, idempotency_key: key, question_variant_id: record.question_variant_id,
      prompt_snapshot: record.prompt_en, variant_version: record.variant_version, answer_version_id: versionId,
      audio_asset_id: audio.id, help_level: scriptWasVisible ? 'full' : 'hidden', script_opened: scriptWasVisible ? 1 : 0, self_confirmed: 1, completed_at: now };
    await txn.runAsync(`INSERT INTO practice_attempts (id,session_id,round_number,completion_id,idempotency_key,question_variant_id,prompt_snapshot,
      variant_version,answer_version_id,audio_asset_id,help_level,script_opened,self_confirmed,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [attempt.id,session.id,round,attempt.completion_id,key,record.question_variant_id,record.prompt_en,record.variant_version,versionId,audio.id,attempt.help_level,attempt.script_opened,1,now]);
    await txn.runAsync('INSERT INTO answer_practice_attempts VALUES (?,?,?)', [attempt.id,session.id,recordId]);
    await txn.runAsync('UPDATE practice_sessions SET status=?,updated_at=? WHERE id=?', [round === (type === 'reading' ? 10 : 1) ? 'completed' : 'in_progress', now, session.id]);
    return attempt;
  });
}
export interface LearningExpression {
  english_expression: string; meaning_ko: string; usage_example?: string; usage_example_ko?: string;
  source_type?: string; source_group: 'answer' | 'analysis'; mock: boolean;
}
export function getLearningExpressions(item: AnswerItem): LearningExpression[] {
  let answer: AnswerGenerationOutput | null = null, analysis: PracticeAnalysisOutput | null = null;
  try { answer = JSON.parse(item.answer_generation_json); } catch { /* No saved answer output. */ }
  try { analysis = item.practice_analysis_json ? JSON.parse(item.practice_analysis_json) : null; } catch { /* No valid analysis output. */ }
  const seen = new Set<string>();
  const result: LearningExpression[] = [];
  const add = (entries: AnswerGenerationOutput['expressions'], source_group: 'answer' | 'analysis', mock: boolean) => {
    if (!Array.isArray(entries)) return;
    for (const exp of entries) {
      if (typeof exp?.english_expression !== 'string' || !exp.english_expression.trim() ||
          typeof exp.meaning_ko !== 'string' || !exp.meaning_ko.trim()) continue;
      const key = `${exp.english_expression.trim().toLowerCase()}::${exp.meaning_ko.trim()}::${exp.source_type}::${source_group}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ ...exp, source_group, mock });
    }
  };
  if (answer && ['1.0', '1.1'].includes(answer.schema_version) && answer.status === 'ready')
    add(answer.expressions, 'answer', answer.provider_metadata?.provider === 'gateway_mock');
  // Historical 1.0 detail cards also show PracticeAnalysis suggestions. 1.1 intentionally does not.
  if (answer?.schema_version !== '1.1' && analysis && ['1.0', '1.1'].includes(analysis.schema_version) && analysis.status === 'ready')
    add(analysis.better_expressions, 'analysis', analysis.provider_metadata?.provider === 'gateway_mock');
  return result;
}
export interface VocabularySource { recordId: string; noteId: string; topic: string; question: string; date: string; example: string; exampleKo?: string; mock: boolean; source_group: 'answer' | 'analysis' }
export interface VocabularyItem { key: string; expression: string; meaning: string; sources: VocabularySource[] }
export function structuredExpressions(item: AnswerItem): VocabularyItem[] {
  return getLearningExpressions(item)
    .map(e => ({ key: JSON.stringify([e.english_expression.trim().toLocaleLowerCase(), e.meaning_ko.trim()]),
      expression: e.english_expression.trim(), meaning: e.meaning_ko.trim(), sources: [{ recordId: item.id, noteId: item.note_id,
      topic: item.topic, question: item.prompt_en, date: item.created_at, example: typeof e.usage_example === 'string' ? e.usage_example : '',
        ...(typeof e.usage_example_ko === 'string' && e.usage_example_ko.trim() ? { exampleKo: e.usage_example_ko.trim() } : {}),
        mock: e.mock, source_group: e.source_group }] }));
}
export function collectVocabulary(items: AnswerItem[]): VocabularyItem[] {
  const entries = new Map<string, VocabularyItem>();
  for (const item of items) for (const entry of structuredExpressions(item)) {
    const previous = entries.get(entry.key);
    if (previous) {
      for (const source of entry.sources) if (!previous.sources.some(s => s.recordId === source.recordId && s.example === source.example && s.source_group === source.source_group)) previous.sources.push(source);
    } else entries.set(entry.key, entry);
  }
  return [...entries.values()];
}

export type ReadingProgress={sessionId:string|null;completed:number;target:10;finished:boolean};
export async function getReadingProgress(db:IDatabase,recordId:string,versionId:string):Promise<ReadingProgress>{
 const scoped=getVaultLearning(db);if(scoped)return scoped.getReadingProgress(recordId,versionId);
 const row=await db.getFirstAsync<{id:string;completed:number;status:string}>(`SELECT s.id,s.status,COUNT(a.id) completed FROM practice_sessions s
 JOIN answer_practice_sessions o ON o.session_id=s.id LEFT JOIN practice_attempts a ON a.session_id=s.id
 WHERE o.learning_record_id=? AND s.answer_version_id=? AND s.type='reading'
 GROUP BY s.id ORDER BY CASE WHEN s.status IN('in_progress','paused') THEN 0 ELSE 1 END,s.updated_at DESC,s.id DESC LIMIT 1`,[recordId,versionId]);
 if(row&&(!Number.isInteger(row.completed)||row.completed<0||row.completed>10))throw Error('PRACTICE_PROGRESS_INVALID');
 return {sessionId:row?.id??null,completed:row?.completed??0,target:10,finished:row?.status==='completed'&&row.completed===10};
}
/** Explicit answer task selection; never makes an already answered family discoverable automatically. */
export async function getAnswerTaskContext(db:IDatabase,userId:string,recordId:string):Promise<{family:import('../domain/types').QuestionFamily;variant:import('../domain/types').QuestionVariant;noteId:string;recordId:string}>{
 const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getAnswerTaskContext(recordId);
 return db.withExclusiveTransactionAsync(async txn=>{
  const row=await txn.getFirstAsync<{note_id:string;family_id:string;question_variant_id:string}>(`SELECT r.note_id,n.family_id,r.question_variant_id FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE r.id=? AND n.user_id=?`,[recordId,userId]);
  if(!row)throw Error('ANSWER_TASK_NOT_FOUND');
  const family=await txn.getFirstAsync<import('../domain/types').QuestionFamily>('SELECT * FROM question_families WHERE id=?',[row.family_id]);
  const variant=await txn.getFirstAsync<import('../domain/types').QuestionVariant>('SELECT * FROM question_variants WHERE id=? AND family_id=?',[row.question_variant_id,row.family_id]);
  if(!family||!variant)throw Error('ANSWER_TASK_NOT_FOUND');return {family,variant,noteId:row.note_id,recordId};
 });
}

/** Delete an uncoached audio-only answer record and prune its empty parent note without touching audio files on disk. */
export async function discardUncoachedAnswerRecord(db: IDatabase, userId: string, recordId: string): Promise<void> {
  const scoped = getVaultLearning(db, userId);
  if (scoped) return scoped.discardUncoachedRecord(recordId);
  await db.withExclusiveTransactionAsync(async txn => {
    const record = await txn.getFirstAsync<{
      id: string; note_id: string; audio_asset_id: string | null;
      answer_version_id: string | null; practice_session_id: string | null; practice_attempt_id: string | null;
    }>(`SELECT r.id, r.note_id, r.audio_asset_id, r.answer_version_id, r.practice_session_id, r.practice_attempt_id
        FROM question_learning_records r JOIN user_question_notes n ON n.id = r.note_id
        WHERE r.id = ? AND n.user_id = ?`, [recordId, userId]);
    if (!record) throw Error('RECORD_NOT_FOUND');
    if (record.answer_version_id || record.practice_session_id || record.practice_attempt_id) {
      throw Error('RECORD_ALREADY_COACHED');
    }
    const optionalTable = async (name: string) =>
      Boolean(await txn.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name=?", [name]));
    if (await optionalTable('note_seen_state')) {
      await txn.runAsync('DELETE FROM note_seen_state WHERE user_id=? AND record_id=?', [userId, recordId]);
    }
    if (await optionalTable('mock_exam_items')) {
      await txn.runAsync('UPDATE mock_exam_items SET learning_record_id=NULL WHERE learning_record_id=?', [recordId]);
    }
    if (await optionalTable('feedback_reveal_state')) {
      await txn.runAsync('DELETE FROM feedback_reveal_state WHERE submitted_answer_id=?', [recordId]);
    }
    if (await optionalTable('quality_signals')) {
      await txn.runAsync('DELETE FROM quality_signals WHERE submitted_answer_id=?', [recordId]);
    }
    if (await optionalTable('quality_case_metadata')) {
      await txn.runAsync('DELETE FROM quality_case_metadata WHERE submitted_answer_id=?', [recordId]);
    }
    await txn.runAsync('DELETE FROM question_learning_records WHERE id=?', [recordId]);

    const remainingRecords = await txn.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM question_learning_records WHERE note_id=?', [record.note_id]);
    const remainingVersions = await txn.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM answer_versions WHERE note_id=?', [record.note_id]);
    const remainingSessions = await txn.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM practice_sessions WHERE note_id=?', [record.note_id]);
    if ((remainingRecords?.n ?? 0) === 0 && (remainingVersions?.n ?? 0) === 0 && (remainingSessions?.n ?? 0) === 0) {
      if (record.audio_asset_id) {
        await txn.runAsync('DELETE FROM initial_stories WHERE note_id=? AND id=?', [record.note_id, 'local_story_' + record.audio_asset_id]);
      }
      const remainingStories = await txn.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM initial_stories WHERE note_id=?', [record.note_id]);
      if ((remainingStories?.n ?? 0) === 0) {
        await txn.runAsync('DELETE FROM user_question_notes WHERE id=?', [record.note_id]);
      }
    }
  });
}
