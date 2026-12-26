import type {PipelineCheckpoint,SubmissionResultProvider} from './submissionJournal';
import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { estimateSpokenSentences, isPracticeGoal } from '../domain/practiceGoal';
import { getAnswerPracticeGoal, saveGoalSnapshot } from '../data/practiceGoals';
/**
 * learningPipelineService.ts
 * End-to-End Vertical Slice Pipeline Service (v1.0)
 * 
 * Pipeline Flow:
 * recording
 * → ASR (gpt-transcribe)
 * → TranscriptRaw
 * → AnswerGeneration (gpt-5.6-terra, schema 1.1)
 * → UI
 * → local learning record (SQLite persistence)
 * 
 * Frozen Failure & Retry Policy:
 * - ASR failure: retry at most ONCE (max 2 attempts total). Then surface ASR error. Do NOT invoke Luna.
 * - AnswerGeneration failure: retry at most ONCE (max 2 attempts total). Then surface AnswerGeneration error. Do NOT invoke PracticeAnalysis.
 * - PracticeAnalysis is not invoked for a new answer; historical results remain readable.
 * - Schema validation failure / malformed JSON counts as an operation failure and follows the same one-retry policy.
 * - Distinct errors: recording_error, asr_error, answer_generation_error, practice_analysis_error, persistence_error.
 */

import { completeBetaAnswer } from './betaParticipationService';
import { getAppBuildInfo } from '../config/appVersion';
import { topicLabel } from '../data/answerLearning';
import { uploadQualityCaseIfConsented } from './qualitySignalService';
import { IDatabase } from '../data/databaseInterface';
import { GatewayError } from '../ai/contracts/gatewayError';
import { assertVariantFamily } from '../domain/questionCatalog';
import { assertStoredVariantFamily } from '../data/questionProvenance';
import {
  AudioAsset,
  QuestionFamily,
  QuestionVariant,
  UserQuestionNote,
  InitialStory,
  AnswerVersion,
  QuestionLearningRecord,
} from '../domain/types';
import {
  saveQuestionLearningRecord,
} from '../data/repository';
import {
  TranscriptionProvider,
  AnswerGenerationProvider,
  PracticeAnalysisProvider,
} from '../ai/adapters/aiProvider';
import { FakeAiQualityProvider } from '../ai/adapters/fakeAiQualityProvider';
import {
  TranscriptRaw,
  TranscriptionRequest,
  TranscriptionOutput,
  validateTranscriptionOutput,
  AnswerGenerationRequest,
  AnswerGenerationOutput,
  validateAnswerGenerationOutput,
  PracticeAnalysisRequest,
  PracticeAnalysisOutput,
  validatePracticeAnalysisOutput,
  parseOpicAssessment,
  enforceKoreanMixGuardrail,
} from '../ai/contracts';

export type PipelineStage =
  | 'idle'
  | 'transcribing'
  | 'generating_answer'
  | 'analyzing_practice'
  | 'persisting'
  | 'completed'
  | 'failed';

export type PipelineErrorType =
  | 'recording_error'
  | 'asr_error'
  | 'answer_generation_error'
  | 'practice_analysis_error'
  | 'persistence_error';

export class PipelineError extends Error {
  constructor(
    public readonly stage: PipelineErrorType,
    message: string,
    public readonly attemptsMade: number = 1,
    public readonly originalError?: any
  ) {
    super(message);
    this.name = 'PipelineError';
  }
}

export interface ExecuteLearningPipelineParams {
  practiceGoal?: import('../domain/practiceGoal').PracticeGoal | null;
  /** Internal owner-scoped checkpoint; UI facade callers cannot supply this. */
  checkpoint?:PipelineCheckpoint;
  /** Optional server-side submission identifier when a failed job rotates. */
  submissionId?:string;
  /** Existing audio-only record, validated in the owner-scoped repository. */
  sourceRecordId?:string;
  db: IDatabase;
  userId: string;
  family: QuestionFamily;
  variant: QuestionVariant;
  audioAsset: AudioAsset;
  requestedStyle?: 'simple' | 'rich';
  practiceSessionId?: string;
  practiceAttemptId?: string;
  providers?: {
    resultProvider?:SubmissionResultProvider;
    transcriptionProvider?: TranscriptionProvider;
    answerGenerationProvider?: AnswerGenerationProvider;
    practiceAnalysisProvider?: PracticeAnalysisProvider;
  };
  onProgress?: (stage: PipelineStage, message: string) => void;
  /** Diagnostic attribution only; does not affect retries or successful debits. */
  costRetryKind?: 'initial' | 'manual';
  costInvocationId?: string;
  costRetryOfInvocationId?: string;
}

export interface LearningPipelineResult {
  note: UserQuestionNote;
  story?: InitialStory;
  transcriptRaw: TranscriptRaw;
  answerGeneration: AnswerGenerationOutput;
  practiceAnalysis: PracticeAnalysisOutput | null;
  answerVersion: AnswerVersion;
  learningRecord: QuestionLearningRecord;
}

function generateId(prefix: string): string {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
}

/**
 * Executes an operation with at most 1 automatic retry (2 attempts total).
 * If the second attempt fails or is invalid, surfaces the stage-specific PipelineError.
 */
async function executeWithSingleRetry<T>(
  stage: PipelineErrorType,
  operation: (attemptNumber: number) => Promise<T>,
  validator: (result: T) => { valid: boolean; errors?: string[] }
): Promise<T> {
  let lastError: any = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const result = await operation(attempt);
      const validation = validator(result);
      if (!validation.valid) {
        throw new Error(
          `Contract validation failed: ${validation.errors?.join(', ') || 'unknown error'}`
        );
      }
      return result;
    } catch (err: any) {
      lastError = err;
      // Permanent auth/limit/input failures need learner action, not another upload.
      if (err instanceof GatewayError && !err.retryable) throw new PipelineError(stage, err.message, attempt, err);
      if (attempt === 2) {
        throw new PipelineError(
          stage,
          `[${stage}] Operation failed after 2 attempts (initial + 1 retry): ${err?.message || String(err)}`,
          2,
          err
        );
      }
    }
  }

  throw new PipelineError(stage, `[${stage}] Operation failed`, 2, lastError);
}

/**
 * Main End-to-End Vertical Slice Pipeline Orchestrator.
 */
export async function executeLearningPipeline(
  params: ExecuteLearningPipelineParams
): Promise<LearningPipelineResult> {
  const {
    db,
    userId,
    family,
    variant,
    audioAsset,
    requestedStyle = 'simple',
    practiceGoal = null,
    practiceSessionId,
    practiceAttemptId,
    providers,
    onProgress,
  } = params;

  const scoped=getVaultLearning(db,userId);
  if(scoped){if(params.checkpoint)throw Error('VAULT_ACCESS_DENIED');const {db:_db,userId:_user,audioAsset:_audio,checkpoint:_checkpoint,...input}=params;return scoped.executeNewAnswer({...input,recording:getScopedRecording(db,audioAsset)});}
  // Reject incompatible question/answer intent before any provider is invoked.
  assertVariantFamily(family.id, variant);
  if(practiceGoal!==null&&!isPracticeGoal(practiceGoal))throw Error('PRACTICE_GOAL_INVALID');
  await assertStoredVariantFamily(db, family.id, variant.id);

  // Validate input recording asset
  if (!audioAsset || !audioAsset.file_uri || audioAsset.file_size_bytes <= 0) {
    throw new PipelineError(
      'recording_error',
      '유효한 로컬 녹음 파일이 제공되지 않았습니다. 녹음을 확인해주세요.',
      1
    );
  }

  const recordId=params.sourceRecordId??'learning_'+audioAsset.id;
  const serverSubmission=params.submissionId??('learning_'+audioAsset.id);
  const existing = await db.getFirstAsync<QuestionLearningRecord>('SELECT * FROM question_learning_records WHERE id=?',[recordId]);
  if(params.sourceRecordId){
    if(!existing||recordId!=='local_learning_'+audioAsset.id||existing.audio_asset_id!==audioAsset.id||existing.question_variant_id!==variant.id||existing.practice_session_id||existing.practice_attempt_id)throw new PipelineError('persistence_error','SAVED_RECORDING_MISMATCH');
    const owner=await db.getFirstAsync('SELECT id FROM user_question_notes WHERE id=? AND user_id=? AND family_id=?',[existing.note_id,userId,family.id]);
    if(!owner||!existing.answer_version_id&&(existing.transcript_raw||existing.answer_generation_json!=='null'||existing.practice_analysis_json!=='null'))throw new PipelineError('persistence_error','SAVED_RECORDING_MISMATCH');
  }
  if (existing&&(!params.sourceRecordId||existing.answer_version_id)) {
    const note = await db.getFirstAsync<UserQuestionNote>('SELECT * FROM user_question_notes WHERE id=? AND user_id=? AND family_id=?',[existing.note_id,userId,family.id]);
    if(!note || existing.question_variant_id!==variant.id) throw new PipelineError('persistence_error','SUBMISSION_OWNER_MISMATCH');
    const answerVersion = await db.getFirstAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE id=?',[existing.answer_version_id]);
    if(answerVersion)answerVersion.practice_goal=await getAnswerPracticeGoal(db,answerVersion.id);
    const answerGeneration:AnswerGenerationOutput = JSON.parse(existing.answer_generation_json);
    await completeBetaAnswer(db,existing.id,answerGeneration);
    void uploadQualityCaseIfConsented(db,userId,existing.id);
    return {note,answerVersion:answerVersion!,learningRecord:existing,answerGeneration,practiceAnalysis:null,
      transcriptRaw:{id:'tr_'+audioAsset.id,text:existing.transcript_raw,audio_asset_ref:{uri:audioAsset.file_uri,duration_ms:audioAsset.duration_ms||0,file_size_bytes:audioAsset.file_size_bytes,mime_type:audioAsset.mime_type},created_at:existing.created_at}};
  }

  const defaultFakeProvider = new FakeAiQualityProvider();
  const asrProvider = providers?.transcriptionProvider ?? defaultFakeProvider;
  const answerGenProvider = providers?.answerGenerationProvider ?? defaultFakeProvider;
  const costInvocationId = params.costInvocationId ?? generateId('cost');
  const costTrace = (attempt: number) => ({ invocationId: costInvocationId, attemptNumber: attempt as 1 | 2,
    retryKind: attempt === 2 ? 'automatic' as const : params.costRetryKind ?? 'initial' as const,
    retryOfInvocationId: params.costRetryOfInvocationId });


  // =========================================================================
  // Stage 1: ASR Transcription (gpt-transcribe)
  // =========================================================================
  onProgress?.('transcribing', '음성 인식(ASR) 진행 중 (gpt-transcribe)...');

  const asrRequest: TranscriptionRequest = {
    requestId: 'asr_' + audioAsset.id,
    submissionId: serverSubmission,
    audioAsset: {
      uri: audioAsset.file_uri,
      duration_ms: audioAsset.duration_ms || 0,
      file_size_bytes: audioAsset.file_size_bytes,
      mime_type: audioAsset.mime_type,
    },
  };

  let asrAttempts=0;
  const asrStarted=Date.now();
  const asrOutput = await executeWithSingleRetry<TranscriptionOutput>(
    'asr_error',
    async (attempt) => {
      const invoke=async()=>{
        asrAttempts=attempt;
        const output=await asrProvider.transcribe({...asrRequest,costTrace:costTrace(attempt)});
        if(output.status!=='ready')throw new Error(output.error_message||`ASR status is ${output.status}`);
        return output;
      };
      return params.checkpoint?params.checkpoint.run('transcription',invoke,value=>value.status==='ready'&&validateTranscriptionOutput(value).valid):invoke();
    },
    (output) => validateTranscriptionOutput(output)
  );
  const asrLatencyMs=Date.now()-asrStarted;

  // Form invariant TranscriptRaw
  const transcriptRaw: TranscriptRaw = {
    id: generateId('tr'),
    text: asrOutput.transcript_raw!.trim(),
    audio_asset_ref: {
      uri: audioAsset.file_uri,
      duration_ms: audioAsset.duration_ms || 0,
      file_size_bytes: audioAsset.file_size_bytes,
      mime_type: audioAsset.mime_type,
    },
    created_at: new Date().toISOString(),
    provider_metadata: asrOutput.provider_metadata,
  };

  // =========================================================================
  // Stage 2: AnswerGeneration (gpt-5.6-terra)
  // =========================================================================
  onProgress?.('generating_answer', '추천 답변 대본 생성 중 (gpt-5.6-terra)...');

  const answerGenRequest: AnswerGenerationRequest = {
    practiceGoal,
    durationMs: typeof audioAsset.duration_ms === 'number' && Number.isFinite(audioAsset.duration_ms) && audioAsset.duration_ms > 0 ? Math.round(audioAsset.duration_ms) : null,
    spokenSentenceCount: estimateSpokenSentences(transcriptRaw.text),
    includeAssessment: true,
    requestId: 'gen_' + audioAsset.id,
    submissionId: serverSubmission,
    topicId: family.topic,
    questionFamilyId: family.id,
    variantId: variant.id,
    promptEn: variant.prompt_en,
    promptKo: variant.meaning_ko,
    taskType: family.task_type,
    originalStoryText: transcriptRaw.text,
    requestedStyle,
  };

  let answerAttempts=0;
  const generationStarted=Date.now();
  const answerGenOutput = await executeWithSingleRetry<AnswerGenerationOutput>(
    'answer_generation_error',
    async (attempt) => {
      const invoke=async()=>{
        answerAttempts=attempt;
        const output=await answerGenProvider.generateAnswer({...answerGenRequest,costTrace:costTrace(attempt)});
        if(output.status!=='ready')throw new Error(output.error_message||`AnswerGeneration status is ${output.status}`);
        return output;
      };
      return params.checkpoint?params.checkpoint.run('answer_generation',invoke,value=>value.status==='ready'&&validateAnswerGenerationOutput(value,answerGenRequest).valid):invoke();
    },
    (output) => validateAnswerGenerationOutput(output, answerGenRequest)
  );
  const generationLatencyMs=Date.now()-generationStarted;

  if (answerGenOutput.assessment !== undefined) {
    const parsedAssessment = parseOpicAssessment(answerGenOutput.assessment);
    if (parsedAssessment) {
      answerGenOutput.assessment = enforceKoreanMixGuardrail(parsedAssessment, transcriptRaw.text);
    } else {
      delete answerGenOutput.assessment;
    }
  }

  // schema 1.1 already supplies coaching. No PracticeAnalysis call for a new answer.
  const practiceAnalysisOutput = null;

  // =========================================================================
  // Stage 4: Per-Question Local Persistence (SQLite)
  // =========================================================================
  onProgress?.('persisting', '학습 결과 로컬 저장 중 (SQLite)...');

  try {
    const result = await db.withExclusiveTransactionAsync(async (txn) => {
      const now = new Date().toISOString();

      // 1. Ensure AudioAsset is in database
      const existingAsset = await txn.getFirstAsync<AudioAsset>(
        'SELECT * FROM audio_assets WHERE id = ?;',
        [audioAsset.id]
      );
      if (!existingAsset) {
        await txn.runAsync(
          `INSERT INTO audio_assets (
            id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            audioAsset.id,
            audioAsset.file_uri,
            audioAsset.relative_path,
            audioAsset.duration_ms || null,
            audioAsset.file_size_bytes,
            audioAsset.mime_type,
            audioAsset.category,
            audioAsset.state,
            audioAsset.created_at,
          ]
        );
      }

      // 2. Ensure UserQuestionNote exists
      let note = await txn.getFirstAsync<UserQuestionNote>(
        'SELECT * FROM user_question_notes WHERE user_id = ? AND family_id = ?;',
        [userId, family.id]
      );
      if (!note) {
        const noteId = generateId('note');
        await txn.runAsync(
          'INSERT INTO user_question_notes (id, user_id, family_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?);',
          [noteId, userId, family.id, now, now]
        );
        note = { id: noteId, user_id: userId, family_id: family.id, created_at: now, updated_at: now };
      } else {
        await txn.runAsync('UPDATE user_question_notes SET updated_at = ? WHERE id = ?;', [now, note.id]);
      }

      // 3. Check / create InitialStory (strictly 1 per note)
      let story = await txn.getFirstAsync<InitialStory>(
        'SELECT * FROM initial_stories WHERE note_id = ?;',
        [note.id]
      );
      if (!story) {
        const storyId = generateId('story');
        await txn.runAsync(
          `INSERT INTO initial_stories (
            id, note_id, question_variant_id, prompt_snapshot, variant_version,
            input_type, story_text, audio_asset_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            storyId,
            note.id,
            variant.id,
            variant.prompt_en,
            variant.variant_version,
            'audio',
            transcriptRaw.text,
            audioAsset.id,
            now,
          ]
        );
        story = {
          id: storyId,
          note_id: note.id,
          question_variant_id: variant.id,
          prompt_snapshot: variant.prompt_en,
          variant_version: variant.variant_version,
          input_type: 'audio',
          story_text: transcriptRaw.text,
          audio_asset_id: audioAsset.id,
          created_at: now,
        };
      }

      // 4. Create AnswerVersion for the generated answer and set as current
      const maxRow = await txn.getFirstAsync<{ max_ver: number }>(
        'SELECT COALESCE(MAX(version_number), 0) as max_ver FROM answer_versions WHERE note_id = ?;',
        [note.id]
      );
      const nextVersion = (maxRow?.max_ver || 0) + 1;
      const avId = generateId('av');
      await txn.runAsync(
        `INSERT INTO answer_versions (id, note_id, content, version_number, source_type, style, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [avId, note.id, answerGenOutput.answer!.trim(), nextVersion, 'ai_generated', requestedStyle, now]
      );
      // Preserve an explicitly selected practice answer on an existing note.
      await txn.runAsync(
        `INSERT OR IGNORE INTO note_current_answers (note_id, answer_version_id, updated_at)
         VALUES (?, ?, ?);`,
        [note.id, avId, now]
      );

      const answerVersion: AnswerVersion = {
        practice_goal: practiceGoal,
        id: avId,
        note_id: note.id,
        content: answerGenOutput.answer!.trim(),
        version_number: nextVersion,
        source_type: 'ai_generated',
        style: requestedStyle,
        created_at: now,
      };

      // 5. Persist QuestionLearningRecord
      await saveGoalSnapshot(txn,'audio',audioAsset.id,practiceGoal);
      await saveGoalSnapshot(txn,'version',avId,practiceGoal);
      const learningRecordId = recordId;
      if(params.sourceRecordId){
        const source=await txn.getFirstAsync<QuestionLearningRecord>('SELECT * FROM question_learning_records WHERE id=?',[recordId]);
        if(!source||source.note_id!==note.id||source.audio_asset_id!==audioAsset.id||source.question_variant_id!==variant.id||source.answer_version_id||source.practice_session_id||source.practice_attempt_id||source.transcript_raw||source.answer_generation_json!=='null'||source.practice_analysis_json!=='null')throw Error('SAVED_RECORDING_CHANGED');
      }
      const learningRecord: QuestionLearningRecord = {
        id: learningRecordId,
        note_id: note.id,
        question_variant_id: variant.id,
        audio_asset_id: audioAsset.id,
        answer_version_id: answerVersion.id,
        practice_session_id: practiceSessionId || null,
        practice_attempt_id: practiceAttemptId || null,
        transcript_raw: transcriptRaw.text,
        answer_generation_json: JSON.stringify(answerGenOutput),
        practice_analysis_json: JSON.stringify(practiceAnalysisOutput),
        created_at: params.sourceRecordId?existing!.created_at:now,
        completed_at: now,
      };

      if(params.sourceRecordId){
        const changed=await txn.runAsync(`UPDATE question_learning_records SET answer_version_id=?,transcript_raw=?,answer_generation_json=?,practice_analysis_json=?,completed_at=? WHERE id=? AND answer_version_id IS NULL AND audio_asset_id=?`,[answerVersion.id,transcriptRaw.text,learningRecord.answer_generation_json,learningRecord.practice_analysis_json,now,recordId,audioAsset.id]);
        if(changed.changes!==1)throw Error('SAVED_RECORDING_CHANGED');
      }else await saveQuestionLearningRecord(txn, learningRecord);
      await txn.runAsync(`INSERT INTO feedback_reveal_state
        (submitted_answer_id,progress_index,feedback_reveal_started_at,feedback_reveal_completed_at,created_at,updated_at)
        VALUES (?,0,NULL,NULL,?,?)`, [learningRecord.id, now, now]);
      await txn.runAsync('INSERT INTO submitted_answer_scripts (answer_version_id,learning_record_id,note_id) VALUES (?,?,?)',
        [answerVersion.id, learningRecord.id, note.id]);
      const qm=answerGenOutput.beta_evaluation?.quality_metadata;
      const build=getAppBuildInfo();
      await txn.runAsync(`INSERT INTO quality_case_metadata (
        submitted_answer_id,topic_id,topic_display_name,question_family_id,question_family_display_name,
        question_variant_id,question_snapshot,question_variant_version,asr_provider,asr_model,answer_provider,answer_model,
        prompt_hash,prompt_version,feedback_schema_version,app_version,app_version_code,asr_latency_ms,generation_latency_ms,
        input_tokens,output_tokens,asr_retry_count,generation_retry_count,success_state,created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,[
        learningRecord.id,family.topic,topicLabel(family.topic),family.id,family.title_ko,variant.id,variant.prompt_en,variant.variant_version,
        transcriptRaw.provider_metadata?.provider??asrProvider.providerName,transcriptRaw.provider_metadata?.model??null,
        answerGenOutput.provider_metadata?.provider??answerGenProvider.providerName,answerGenOutput.provider_metadata?.model??null,
        qm?.prompt_hash??null,qm?.prompt_version??null,answerGenOutput.schema_version,build.version,build.buildNumber,
        asrLatencyMs,qm?.generation_latency_ms??generationLatencyMs,qm?.input_tokens??null,qm?.output_tokens??null,
        Math.max(0,asrAttempts-1),Math.max(0,answerAttempts-1),'success',now,
      ]);

      return {
        note,
        story,
        transcriptRaw,
        answerGeneration: answerGenOutput,
        practiceAnalysis: practiceAnalysisOutput,
        answerVersion,
        learningRecord,
      };
    });

    await completeBetaAnswer(db,result.learningRecord.id,answerGenOutput);
    void uploadQualityCaseIfConsented(db,userId,result.learningRecord.id).catch(()=>{});
    onProgress?.('completed', '학습 결과가 성공적으로 저장되었습니다.');
    return result;
  } catch (err: any) {
    throw new PipelineError('persistence_error', `로컬 DB 저장 실패: ${err.message}`, 1, err);
  }
}
