import { getVaultLearning } from '../accounts/learningAccess';
import { IDatabase } from '../data/databaseInterface';
import { AudioAsset, AnswerVersion, PracticeAttempt, PracticeAttemptAnalysis, AttemptAnalysisStatus, QuestionLearningRecord } from '../domain/types';
import { getPracticeAttemptAnalysis, savePracticeAttemptAnalysis, updatePracticeAttemptAnalysisStatus } from '../data/repository';
import { TranscriptionProvider, PracticeAnalysisProvider } from '../ai/adapters/aiProvider';
import { PracticeAnalysisRequest, validateTranscriptionOutput, validatePracticeAnalysisOutput } from '../ai/contracts';
import { PipelineError } from './learningPipelineService';
import { getAnswerPracticeGoal } from '../data/practiceGoals';

const id = () => Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
// One app process owns a run. A cold process reclaims an interrupted run;
// repository instances in the same process cannot both claim it.
const processOwner = 'recall_process_' + id();

export interface ExecuteRecallAnalysisParams {
  db: IDatabase;
  practiceAttemptId: string;
  providers: { transcriptionProvider: TranscriptionProvider; practiceAnalysisProvider: PracticeAnalysisProvider };
  onProgress?: (status: AttemptAnalysisStatus, message: string) => void;
}

/** Resolve persisted historical provenance, never caller-supplied/current script context. */
export async function getRecallAnalysisContext(db: IDatabase, attemptId: string) {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getRecallAnalysisContext(attemptId);
  const attempt = await db.getFirstAsync<PracticeAttempt & { note_id: string; family_id: string; task_type: string }>(
    `SELECT a.*, s.note_id, n.family_id, f.task_type FROM practice_attempts a
     JOIN practice_sessions s ON s.id = a.session_id
     JOIN user_question_notes n ON n.id = s.note_id JOIN question_families f ON f.id = n.family_id
     WHERE a.id = ? AND s.type = 'speaking' AND s.status = 'completed';`, [attemptId]);
  if (!attempt?.audio_asset_id) throw new Error('저장된 다시 말하기 녹음이 필요합니다.');
  const answer = await db.getFirstAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE id = ? AND note_id = ?;', [attempt.answer_version_id, attempt.note_id]);
  const audio = await db.getFirstAsync<AudioAsset>('SELECT * FROM audio_assets WHERE id = ?;', [attempt.audio_asset_id]);
  if (!answer || !audio) throw new Error('이 연습의 대본 또는 녹음 정보를 찾을 수 없습니다.');
  // Typed story text is not ASR evidence. Use the earliest initial pipeline row.
  const baseline = await db.getFirstAsync<QuestionLearningRecord>(
    'SELECT * FROM question_learning_records WHERE note_id = ? ORDER BY created_at ASC, id ASC LIMIT 1;', [attempt.note_id]);
  const scaffold = await db.getFirstAsync<QuestionLearningRecord>(
    'SELECT * FROM question_learning_records WHERE note_id = ? AND answer_version_id = ? ORDER BY created_at ASC, id ASC LIMIT 1;', [attempt.note_id, answer.id]);
  let expressions: string[] = [];
  try {
    const parsed = JSON.parse(scaffold?.answer_generation_json || '{}');
    expressions = (parsed.expressions || []).map((e: { english_expression: string }) => e.english_expression).filter((e: unknown) => typeof e === 'string');
  } catch { /* Older records without expression metadata still support coaching. */ }
  return { attempt, answer, audio, baseline: baseline?.transcript_raw?.trim() ? baseline.transcript_raw : undefined, expressions };
}

/** Only an explicit UI action calls this. Save each successful stage before proceeding. */
export async function executeRecallAnalysisPipeline({ db, practiceAttemptId, providers, onProgress }: ExecuteRecallAnalysisParams): Promise<PracticeAttemptAnalysis> {
  if(getVaultLearning(db))throw Error('VAULT_RECALL_AI_DISABLED');
  let record = await getPracticeAttemptAnalysis(db, practiceAttemptId);
  if (record?.status === 'completed') return record;
  const { attempt, answer, audio, baseline, expressions } = await getRecallAnalysisContext(db, practiceAttemptId);
  const previousTranscript = await db.getFirstAsync<{ recall_transcript_raw: string }>(
    `SELECT recall_transcript_raw FROM practice_attempt_analyses WHERE practice_attempt_id = ?
     AND transcription_schema_version = '1.0' AND length(trim(recall_transcript_raw)) > 0
     ORDER BY created_at ASC LIMIT 1;`, [attempt.id]);
  const now = new Date().toISOString();
  record = await savePracticeAttemptAnalysis(db, {
    id: 'paa_' + id(), practice_attempt_id: attempt.id, answer_version_id: answer.id,
    recall_transcript_raw: previousTranscript?.recall_transcript_raw ?? null, transcription_schema_version: '1.0', practice_analysis_json: null,
    analysis_schema_version: '1.1', status: 'not_started', error_message: null, error_stage: null,
    run_owner: null, created_at: now, updated_at: now, completed_at: null,
  });
  if (record.status === 'completed') return record;
  const claim = await db.runAsync(
    `UPDATE practice_attempt_analyses SET run_owner = ?, updated_at = ?
     WHERE practice_attempt_id = ? AND analysis_schema_version = '1.1' AND status != 'completed'
       AND (run_owner IS NULL OR run_owner != ?);`, [processOwner, now, attempt.id, processOwner]);
  if (!claim.changes) {
    const existing = (await getPracticeAttemptAnalysis(db, attempt.id))!;
    if (existing.status === 'completed') return existing;
    throw new Error('이 녹음의 분석이 이미 진행 중입니다.');
  }
  let stage: 'transcription' | 'analysis' = 'transcription';
  try {
    record = (await getPracticeAttemptAnalysis(db, attempt.id))!;
    let transcript = record.recall_transcript_raw;
    if (!transcript) {
      if (audio.state === 'missing' || audio.file_size_bytes <= 0 || !audio.duration_ms || !audio.file_uri.startsWith('file://')) {
        throw new Error('저장된 녹음 파일을 확인할 수 없습니다.');
      }
      await updatePracticeAttemptAnalysisStatus(db, attempt.id, 'transcribing', { error_message: null, error_stage: null });
      onProgress?.('transcribing', '저장된 녹음을 전사하는 중...');
      const output = await providers.transcriptionProvider.transcribe({ requestId: 'req_asr_recall_' + id(), submissionId:'recall_'+attempt.id,
        audioAsset: { uri: audio.file_uri, duration_ms: audio.duration_ms, file_size_bytes: audio.file_size_bytes, mime_type: audio.mime_type } });
      const validation = validateTranscriptionOutput(output);
      if (!validation.valid || output.status !== 'ready') throw new Error('전사 응답을 확인할 수 없습니다.');
      transcript = output.transcript_raw!;
      await updatePracticeAttemptAnalysisStatus(db, attempt.id, 'transcribed', {
        recall_transcript_raw: transcript, transcription_schema_version: output.schema_version });
      onProgress?.('transcribed', '전사가 저장되었습니다.');
    }
    stage = 'analysis';
    await updatePracticeAttemptAnalysisStatus(db, attempt.id, 'analyzing', { error_message: null, error_stage: null });
    onProgress?.('analyzing', '전사 내용을 바탕으로 피드백을 만드는 중...');
    const request: PracticeAnalysisRequest = {
      practiceGoal: await getAnswerPracticeGoal(db,answer.id),
      requestId: 'req_pa_recall_' + id(), submissionId:'recall_'+attempt.id, isRecallSpeaking: true,
      recallContext: { practiceAttemptId: attempt.id, noteId: attempt.note_id, familyId: attempt.family_id,
        assistance: attempt.script_opened ? 'ASSISTED_RECALL' : 'UNAIDED_RECALL' },
      presentedQuestionSnapshot: { variantId: attempt.question_variant_id, promptEn: attempt.prompt_snapshot, taskType: attempt.task_type },
      transcriptUsed: { type: 'raw', text: transcript }, rawTranscriptText: transcript,
      answerVersionUsed: { id: answer.id, answerText: answer.content, style: answer.style },
      baselineTranscriptText: baseline, recommendedExpressions: expressions,
      helpState: attempt.script_opened ? 'script_peeked' : 'script_hidden',
    };
    const output = await providers.practiceAnalysisProvider.analyzePractice(request);
    const validation = validatePracticeAnalysisOutput(output, request);
    if (!validation.valid || output.status !== 'ready') throw new Error('분석 응답을 확인할 수 없습니다.');
    await updatePracticeAttemptAnalysisStatus(db, attempt.id, 'completed', {
      practice_analysis_json: JSON.stringify(output), completed_at: new Date().toISOString() });
    onProgress?.('completed', '피드백이 저장되었습니다.');
    return (await getPracticeAttemptAnalysis(db, attempt.id))!;
  } catch (error) {
    // Never persist provider payloads or transcript-bearing validation errors.
    const message = stage === 'transcription' ? '전사에 실패했습니다.' : '분석에 실패했습니다. 저장된 전사를 사용해 다시 시도할 수 있습니다.';
    await updatePracticeAttemptAnalysisStatus(db, attempt.id, 'failed', { error_stage: stage, error_message: message });
    throw new PipelineError(stage === 'transcription' ? 'asr_error' : 'practice_analysis_error', message, 1, error);
  } finally {
    await db.runAsync("UPDATE practice_attempt_analyses SET run_owner = NULL WHERE practice_attempt_id = ? AND analysis_schema_version = '1.1' AND run_owner = ?;", [attempt.id, processOwner]);
  }
}
