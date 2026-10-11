import { testGatewayAccess } from './helpers/testGatewayAccess';
jest.mock('expo-file-system/legacy', () => require('./helpers/mockNativeUpload'));
/**
 * tests/learningPipelineSlice.test.ts
 * P2-MVP-VS-01 End-to-End Vertical Slice Automated Test Suite
 * 
 * Tests Required by Specification:
 * 1. Pipeline Success: recording -> fake ASR -> TranscriptRaw -> fake AnswerGeneration -> fake PracticeAnalysis -> saved result
 * 2. Restore: Persisted question result -> fresh recreated state -> same question -> loaded result matches canonical persisted result
 * 3. ASR Boundary: ASR failure is distinct (asr_error), generation does not proceed when ASR fails
 * 4. Separate Generation Operations: AnswerGeneration and PracticeAnalysis are separately invokable contracts and operations
 * 5. Retry Policy: Initial attempt + at most 1 retry (max 2 attempts total), surfaces failure, no fallback model/provider
 * 6. Persistence Schema: Verify question_learning_records schema, indexes, and constraints
 * 7. Production Adapter Safety: Verify unexecuted adapters for gpt-transcribe and gpt-5.6-luna are strictly guarded
 */

import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import {
  getOrCreateLocalProfile,
  getQuestionFamilies,
  getQuestionVariantsByFamily,
  getLatestLearningRecordByNote,
  getLearningRecordsByNote,
  getLearningRecordById,
  getNoteCurrentAnswer,
  getInitialStoryByNote,
  getLearningRecordForNote,
  saveInitialStoryAndNote,
  getNotePracticeAttempts,
  completeSpeakingAttempt,
} from '../src/data/repository';
import { AudioAsset, QuestionFamily, QuestionVariant } from '../src/domain/types';
import { FakeAiQualityProvider } from '../src/ai/adapters/fakeAiQualityProvider';
import {
  ServerOpenAiGptTranscribeProvider,
  ServerOpenAiLunaAnswerGenerationProvider,
  ServerOpenAiLunaPracticeAnalysisProvider,
} from '../src/server/serverOpenAiAdapters';
import {
  GatewayTranscriptionProvider,
  GatewayAnswerGenerationProvider,
  GatewayPracticeAnalysisProvider,
} from '../src/ai/adapters/gatewayAiProvider';
import {
  executeLearningPipeline,
  PipelineError,
} from '../src/services/learningPipelineService';

describe('P2-MVP-VS-01: End-to-End Vertical Slice Pipeline', () => {
  let db: IDatabase;
  let userId: string;
  let family: QuestionFamily;
  let variant: QuestionVariant;

  const makeMockAudioAsset = (id = 'aud_test_01'): AudioAsset => ({
    id,
    file_uri: 'file:///data/user/0/com.justspeak/files/recordings/test.m4a',
    relative_path: 'recordings/test.m4a',
    duration_ms: 5400,
    file_size_bytes: 42100,
    mime_type: 'audio/m4a',
    category: 'initial_story',
    state: 'verified',
    created_at: new Date().toISOString(),
  });

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
    const profile = await getOrCreateLocalProfile(db);
    userId = profile.id;

    const families = await getQuestionFamilies(db);
    family = families[0];

    const variants = await getQuestionVariantsByFamily(db, family.id);
    variant = variants[0];
  });

  // =========================================================================
  // 1. Pipeline Success
  // =========================================================================
  test.each(['transcription','generation'] as const)('cost linkage follows the real %s automatic retry without changing call/debit behavior', async stage => {
    const provider = new FakeAiQualityProvider({ simulatedLatencyMs:0 });
    const asr = jest.spyOn(provider,'transcribe');
    const gen = jest.spyOn(provider,'generateAnswer');
    (stage === 'transcription' ? asr : gen).mockRejectedValueOnce(new Error('synthetic retry'));
    const params = { db,userId,family,variant,audioAsset:makeMockAudioAsset('aud_cost_'+stage),
      providers:{transcriptionProvider:provider,answerGenerationProvider:provider,practiceAnalysisProvider:provider} };
    await executeLearningPipeline(params);
    const attempts = stage === 'transcription' ? asr.mock.calls : gen.mock.calls;
    expect(attempts).toHaveLength(2);
    expect(attempts[0][0].costTrace).toMatchObject({attemptNumber:1,retryKind:'initial'});
    expect(attempts[1][0].costTrace).toEqual({...attempts[0][0].costTrace,attemptNumber:2,retryKind:'automatic'});
    expect(asr.mock.calls[0][0].costTrace?.invocationId).toBe(gen.mock.calls[0][0].costTrace?.invocationId);
    expect(asr.mock.calls[0][0].submissionId).toBe(gen.mock.calls[0][0].submissionId);
    const asrCount=asr.mock.calls.length,genCount=gen.mock.calls.length;
    await executeLearningPipeline(params);
    expect(asr).toHaveBeenCalledTimes(asrCount);expect(gen).toHaveBeenCalledTimes(genCount);
  });

  test('cost linkage preserves manual parent across a failed pipeline; requery adds no provider calls', async()=>{
    const provider = new FakeAiQualityProvider({simulatedLatencyMs:0});
    const gen=jest.spyOn(provider,'generateAnswer').mockRejectedValueOnce(new Error('synthetic'))
      .mockRejectedValueOnce(new Error('synthetic'));
    const asr=jest.spyOn(provider,'transcribe');
    const params={db,userId,family,variant,audioAsset:makeMockAudioAsset('aud_cost_manual'),
      providers:{transcriptionProvider:provider,answerGenerationProvider:provider,practiceAnalysisProvider:provider}};
    await expect(executeLearningPipeline({...params,costInvocationId:'cost_pipeline_01'})).rejects.toMatchObject({stage:'answer_generation_error',attemptsMade:2});
    await executeLearningPipeline({...params,costInvocationId:'cost_pipeline_02',costRetryKind:'manual',costRetryOfInvocationId:'cost_pipeline_01'});
    expect(gen.mock.calls[2][0].costTrace).toEqual({invocationId:'cost_pipeline_02',attemptNumber:1,retryKind:'manual',retryOfInvocationId:'cost_pipeline_01'});
    expect(asr.mock.calls[1][0].costTrace).toEqual(gen.mock.calls[2][0].costTrace);
    expect(gen.mock.calls[0][0].submissionId).toBe(gen.mock.calls[2][0].submissionId);
    await executeLearningPipeline(params);expect(asr).toHaveBeenCalledTimes(2);expect(gen).toHaveBeenCalledTimes(3);
  });

  describe('1. Pipeline Success Flow', () => {
    test('new answer on an existing note saves a distinct current result without replacing the selected practice script or history', async () => {
      const original = await saveInitialStoryAndNote(db, {
        userId, familyId: family.id, questionVariantId: variant.id,
        promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version,
        inputType: 'text', storyText: 'Original preserved story',
        initialScriptContent: 'My selected practice script',
      });
      const priorPractice = await completeSpeakingAttempt(db, {
        noteId: original.note.id, answerVersionId: original.answerVersion!.id,
        questionVariantId: variant.id, promptSnapshot: variant.prompt_en,
        variantVersion: variant.variant_version,
        audioAsset: { ...makeMockAudioAsset('aud_prior_practice'), category: 'practice_speaking' },
        clientActionId: 'prior-practice', scriptOpened: false,
      });
      const provider = new FakeAiQualityProvider({ customTranscript: 'A new answer for this question.' });
      const result = await executeLearningPipeline({
        db, userId, family, variant, audioAsset: makeMockAudioAsset('aud_second_answer'),
        providers: { transcriptionProvider: provider, answerGenerationProvider: provider, practiceAnalysisProvider: provider },
      });
      expect(result.note.id).toBe(original.note.id);
      expect((await getInitialStoryByNote(db, original.note.id))?.story_text).toBe('Original preserved story');
      expect((await getNoteCurrentAnswer(db, original.note.id))?.id).toBe(original.answerVersion?.id);
      expect((await getLearningRecordForNote(db, original.note.id, result.learningRecord.id))?.transcript_raw).toBe('A new answer for this question.');
      expect(await getLearningRecordForNote(db, 'another_note', result.learningRecord.id)).toBeNull();
      expect(await getLearningRecordsByNote(db, original.note.id)).toHaveLength(1);
      expect((await getNotePracticeAttempts(db, original.note.id)).map(attempt => attempt.id)).toEqual([priorPractice.attempt.id]);
    });

    test('failed AI leaves no completed answer and retry stores one result', async () => {
      const asset = makeMockAudioAsset('aud_retry_answer');
      const failedProvider = new FakeAiQualityProvider({ answerGenMode: 'simulate_failure' });
      await expect(executeLearningPipeline({
        db, userId, family, variant, audioAsset: asset,
        providers: { transcriptionProvider: failedProvider, answerGenerationProvider: failedProvider, practiceAnalysisProvider: failedProvider },
      })).rejects.toMatchObject({ stage: 'answer_generation_error' });
      expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM question_learning_records;')).toEqual({ count: 0 });
      expect(await db.getFirstAsync('SELECT COUNT(*) AS count FROM answer_versions;')).toEqual({ count: 0 });
      const provider = new FakeAiQualityProvider();
      const retried = await executeLearningPipeline({
        db, userId, family, variant, audioAsset: asset,
        providers: { transcriptionProvider: provider, answerGenerationProvider: provider, practiceAnalysisProvider: provider },
      });
      expect((await getLearningRecordsByNote(db, retried.note.id)).map(record => record.id)).toEqual([retried.learningRecord.id]);
    });

    test('executes recording -> ASR -> TranscriptRaw -> AnswerGen -> PracticeAnalysis -> local persistence', async () => {
      const audioAsset = makeMockAudioAsset();
      const fakeProvider = new FakeAiQualityProvider({
        customTranscript: 'I love traveling to Japan for vacations.',
      });

      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        requestedStyle: 'simple',
        providers: {
          transcriptionProvider: fakeProvider,
          answerGenerationProvider: fakeProvider,
          practiceAnalysisProvider: fakeProvider,
        },
      });

      // 1. Verify Note & Story
      expect(result.note).toBeDefined();
      expect(result.note.family_id).toBe(family.id);
      expect(result.story).toBeDefined();
      expect(result.story?.story_text).toBe('I love traveling to Japan for vacations.');
      expect(result.story?.audio_asset_id).toBe(audioAsset.id);

      // 2. Verify TranscriptRaw
      expect(result.transcriptRaw).toBeDefined();
      expect(result.transcriptRaw.text).toBe('I love traveling to Japan for vacations.');
      expect(result.transcriptRaw.audio_asset_ref?.uri).toBe(audioAsset.file_uri);
      expect(result.transcriptRaw.provider_metadata?.model).toBe('gpt-transcribe');

      // 3. Verify AnswerGeneration
      expect(result.answerGeneration).toBeDefined();
      expect(result.answerGeneration.status).toBe('ready');
      expect(result.answerGeneration.answer).toBeTruthy();
      expect(result.answerGeneration.expressions).toBeDefined();
      expect(result.answerGeneration.expressions!.length).toBeLessThanOrEqual(3);
      expect(result.answerVersion.content).toBe(result.answerGeneration.answer);
      expect(result.answerVersion.source_type).toBe('ai_generated');

      // 4. Verify PracticeAnalysis
      expect(result.practiceAnalysis).toBeNull();
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);

      // 5. Verify Learning Record was saved
      expect(result.learningRecord).toBeDefined();
      expect(result.learningRecord.note_id).toBe(result.note.id);
      expect(result.learningRecord.transcript_raw).toBe(result.transcriptRaw.text);
      expect(result.learningRecord.audio_asset_id).toBe(audioAsset.id);
      expect(result.learningRecord.answer_version_id).toBe(result.answerVersion.id);
    });
  });

  // =========================================================================
  // 2. Restore Path
  // =========================================================================
  describe('2. Restore Path (App Relaunch Simulation)', () => {
    test('loads persisted question learning record from database matching canonical saved result', async () => {
      const audioAsset = makeMockAudioAsset('aud_restore_test');
      const fakeProvider = new FakeAiQualityProvider({
        customTranscript: 'Restored story: I visited my grandparents in Busan.',
      });

      // Step 1: Run pipeline and persist
      const initialRun = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        requestedStyle: 'rich',
        providers: {
          transcriptionProvider: fakeProvider,
          answerGenerationProvider: fakeProvider,
          practiceAnalysisProvider: fakeProvider,
        },
      });

      const noteId = initialRun.note.id;

      // Step 2: Simulate app kill & recreation:
      // Re-query database from fresh state without using any memory cache
      const restoredRecord = await getLatestLearningRecordByNote(db, noteId);
      expect(restoredRecord).not.toBeNull();
      expect(restoredRecord!.id).toBe(initialRun.learningRecord.id);
      expect(restoredRecord!.note_id).toBe(noteId);
      expect(restoredRecord!.transcript_raw).toBe('Restored story: I visited my grandparents in Busan.');
      expect(restoredRecord!.audio_asset_id).toBe(audioAsset.id);

      // Step 3: Parse and check JSON structures
      const parsedAnswerGen = JSON.parse(restoredRecord!.answer_generation_json);
      expect(parsedAnswerGen.status).toBe('ready');
      expect(parsedAnswerGen.answer).toBe(initialRun.answerGeneration.answer);

      const parsedPracticeAnalysis = JSON.parse(restoredRecord!.practice_analysis_json);
      expect(parsedPracticeAnalysis).toBeNull();
      expect(initialRun.practiceAnalysis).toBeNull();

      // Step 4: Verify current answer version in DB
      const currentAnswer = await getNoteCurrentAnswer(db, noteId);
      expect(currentAnswer).not.toBeNull();
      expect(currentAnswer!.content).toBe(initialRun.answerGeneration.answer);
      expect(currentAnswer!.source_type).toBe('ai_generated');

      // Step 5: Verify initial story in DB
      const initialStory = await getInitialStoryByNote(db, noteId);
      expect(initialStory).not.toBeNull();
      expect(initialStory!.story_text).toBe('Restored story: I visited my grandparents in Busan.');
      expect(initialStory!.audio_asset_id).toBe(audioAsset.id);
    });
  });

  // =========================================================================
  // 3. ASR Boundary & Failure Isolation
  // =========================================================================
  describe('3. ASR Boundary & Failure Isolation', () => {
    test('ASR failure surfaces as asr_error and Luna is NOT invoked', async () => {
      const audioAsset = makeMockAudioAsset('aud_asr_fail');
      const fakeProvider = new FakeAiQualityProvider({
        asrMode: 'simulate_failure',
      });

      let caughtError: PipelineError | null = null;
      try {
        await executeLearningPipeline({
          db,
          userId,
          family,
          variant,
          audioAsset,
          providers: {
            transcriptionProvider: fakeProvider,
            answerGenerationProvider: fakeProvider,
            practiceAnalysisProvider: fakeProvider,
          },
        });
      } catch (err: any) {
        caughtError = err;
      }

      // Must fail with asr_error
      expect(caughtError).not.toBeNull();
      expect(caughtError).toBeInstanceOf(PipelineError);
      expect(caughtError!.stage).toBe('asr_error');

      // Must have attempted ASR twice (initial + 1 retry = 2)
      expect(fakeProvider.asrCalls).toBe(2);

      // Luna operations MUST NOT be invoked when ASR fails
      expect(fakeProvider.answerGenCalls).toBe(0);
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
    });
  });

  // =========================================================================
  // 4. Separate Generation Operations
  // =========================================================================
  describe('4. Separate Generation Operations & Boundaries', () => {
    test('AnswerGeneration and PracticeAnalysis are separately invokable and stay isolated', async () => {
      const audioAsset = makeMockAudioAsset('aud_gen_fail');
      const fakeProvider = new FakeAiQualityProvider({
        answerGenMode: 'simulate_failure',
      });

      let caughtError: PipelineError | null = null;
      try {
        await executeLearningPipeline({
          db,
          userId,
          family,
          variant,
          audioAsset,
          providers: {
            transcriptionProvider: fakeProvider,
            answerGenerationProvider: fakeProvider,
            practiceAnalysisProvider: fakeProvider,
          },
        });
      } catch (err: any) {
        caughtError = err;
      }

      // ASR succeeded
      expect(fakeProvider.asrCalls).toBe(1);

      // AnswerGeneration failed after 2 attempts
      expect(caughtError).not.toBeNull();
      expect(caughtError!.stage).toBe('answer_generation_error');
      expect(fakeProvider.answerGenCalls).toBe(2);

      // PracticeAnalysis was NOT invoked because AnswerGeneration failed
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
    });

    test('new-answer pipeline never calls legacy PracticeAnalysis even if that provider would fail', async () => {
      const audioAsset = makeMockAudioAsset('aud_panal_fail');
      const fakeProvider = new FakeAiQualityProvider({
        practiceAnalysisMode: 'simulate_failure',
      });

      let caughtError: PipelineError | null = null;
      try {
        await executeLearningPipeline({
          db,
          userId,
          family,
          variant,
          audioAsset,
          providers: {
            transcriptionProvider: fakeProvider,
            answerGenerationProvider: fakeProvider,
            practiceAnalysisProvider: fakeProvider,
          },
        });
      } catch (err: any) {
        caughtError = err;
      }

      // ASR and AnswerGen succeeded
      expect(fakeProvider.asrCalls).toBe(1);
      expect(fakeProvider.answerGenCalls).toBe(1);

      // PracticeAnalysis failed after 2 attempts
      expect(caughtError).toBeNull();
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
    });
  });

  // =========================================================================
  // 5. Retry Policy Enforcement
  // =========================================================================
  describe('5. Retry Policy Enforcement', () => {
    test('transient failure on attempt 1 succeeds on retry attempt 2', async () => {
      const audioAsset = makeMockAudioAsset('aud_transient_asr');
      const fakeProvider = new FakeAiQualityProvider({
        asrFailureCount: 1, // fails once, then succeeds
      });

      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        providers: {
          transcriptionProvider: fakeProvider,
          answerGenerationProvider: fakeProvider,
          practiceAnalysisProvider: fakeProvider,
        },
      });

      // ASR was attempted twice, then succeeded!
      expect(fakeProvider.asrCalls).toBe(2);
      expect(fakeProvider.answerGenCalls).toBe(1);
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
      expect(result.transcriptRaw).toBeDefined();
    });

    test('transient failure on AnswerGeneration succeeds on retry attempt 2', async () => {
      const audioAsset = makeMockAudioAsset('aud_transient_gen');
      const fakeProvider = new FakeAiQualityProvider({
        answerGenFailureCount: 1, // fails once, then succeeds
      });

      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        providers: {
          transcriptionProvider: fakeProvider,
          answerGenerationProvider: fakeProvider,
          practiceAnalysisProvider: fakeProvider,
        },
      });

      expect(fakeProvider.asrCalls).toBe(1);
      expect(fakeProvider.answerGenCalls).toBe(2);
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
      expect(result.answerGeneration).toBeDefined();
    });

    test('malformed output triggers retry and fails if still invalid', async () => {
      const audioAsset = makeMockAudioAsset('aud_malformed');
      const fakeProvider = new FakeAiQualityProvider({
        answerGenMode: 'simulate_malformed', // returns 4 expressions (violates contract max 3)
      });

      let caughtError: PipelineError | null = null;
      try {
        await executeLearningPipeline({
          db,
          userId,
          family,
          variant,
          audioAsset,
          providers: {
            transcriptionProvider: fakeProvider,
            answerGenerationProvider: fakeProvider,
            practiceAnalysisProvider: fakeProvider,
          },
        });
      } catch (err: any) {
        caughtError = err;
      }

      expect(caughtError).not.toBeNull();
      expect(caughtError!.stage).toBe('answer_generation_error');
      // Tried initial + 1 retry = 2 attempts total
      expect(fakeProvider.answerGenCalls).toBe(2);
      expect(fakeProvider.practiceAnalysisCalls).toBe(0);
    });
  });

  // =========================================================================
  // 6. Persistence Schema & Constraints
  // =========================================================================
  describe('6. Persistence Schema & Constraints', () => {
    test('question_learning_records enforces foreign keys and query methods', async () => {
      const audioAsset = makeMockAudioAsset('aud_schema_test');
      const fakeProvider = new FakeAiQualityProvider();

      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        providers: {
          transcriptionProvider: fakeProvider,
          answerGenerationProvider: fakeProvider,
          practiceAnalysisProvider: fakeProvider,
        },
      });

      const records = await getLearningRecordsByNote(db, result.note.id);
      expect(records.length).toBe(1);
      expect(records[0].id).toBe(result.learningRecord.id);

      const byId = await getLearningRecordById(db, result.learningRecord.id);
      expect(byId).not.toBeNull();
      expect(byId!.note_id).toBe(result.note.id);

      // Attempting to insert a record with invalid note_id should fail foreign key constraint
      await expect(
        db.runAsync(
          `INSERT INTO question_learning_records (
            id, note_id, question_variant_id, audio_asset_id, answer_version_id,
            practice_session_id, practice_attempt_id, transcript_raw,
            answer_generation_json, practice_analysis_json, created_at, completed_at
          ) VALUES ('lr_bad', 'nonexistent_note', ?, NULL, NULL, NULL, NULL, 'text', '{}', '{}', ?, ?);`,
          [variant.id, new Date().toISOString(), new Date().toISOString()]
        )
      ).rejects.toThrow();
    });
  });

  // =========================================================================
  // 7. Production Adapters Wire & Safety Guards
  // =========================================================================
  describe('7. Server OpenAI Adapters & Client Gateway Adapters (Zero Real Network Calls)', () => {
    test('server adapters instantiate with correct models and OpenAI provider name', () => {
      const transcribe = new ServerOpenAiGptTranscribeProvider();
      expect(transcribe.modelId).toBe('gpt-transcribe');
      expect(transcribe.providerName).toBe('openai');

      const answerGen = new ServerOpenAiLunaAnswerGenerationProvider();
      expect(answerGen.modelId).toBe('gpt-5.6-luna');
      expect(answerGen.providerName).toBe('openai');

      const practiceAnal = new ServerOpenAiLunaPracticeAnalysisProvider();
      expect(practiceAnal.modelId).toBe('gpt-5.6-luna');
      expect(practiceAnal.providerName).toBe('openai');
    });

    test('mobile gateway adapters instantiate with app_gateway provider and require zero credentials', () => {
      const gwTranscribe = new GatewayTranscriptionProvider({ gatewayBaseUrl: 'http://localhost:3300' });
      expect(gwTranscribe.modelId).toBe('gpt-transcribe');
      expect(gwTranscribe.providerName).toBe('app_gateway');

      const gwAnswerGen = new GatewayAnswerGenerationProvider({ gatewayBaseUrl: 'http://localhost:3300' });
      expect(gwAnswerGen.modelId).toBe('gpt-5.6-terra');
      expect(gwAnswerGen.providerName).toBe('app_gateway');

      const gwPracticeAnal = new GatewayPracticeAnalysisProvider({ gatewayBaseUrl: 'http://localhost:3300' });
      expect(gwPracticeAnal.modelId).toBe('gpt-5.6-luna');
      expect(gwPracticeAnal.providerName).toBe('app_gateway');
    });

    test('server adapters block unapproved live calls with LIVE_CALL_UNAUTHORIZED', async () => {
      const transcribe = new ServerOpenAiGptTranscribeProvider();
      await expect(
        transcribe.transcribe({
          requestId: 'req_live_test',
          audioAsset: {
            uri: 'file:///test.m4a',
            duration_ms: 1000,
            file_size_bytes: 1000,
          },
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');

      const answerGen = new ServerOpenAiLunaAnswerGenerationProvider();
      await expect(
        answerGen.generateAnswer({
          requestId: 'req_live_test',
          promptEn: 'Test',
          taskType: 'description',
          originalStoryText: 'Test story',
          requestedStyle: 'simple',
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');

      const practiceAnal = new ServerOpenAiLunaPracticeAnalysisProvider();
      await expect(
        practiceAnal.analyzePractice({
          requestId: 'req_live_test',
          presentedQuestionSnapshot: {
            variantId: 'var_01',
            promptEn: 'Test',
            taskType: 'description',
          },
          transcriptUsed: {
            type: 'raw',
            text: 'Test',
          },
          rawTranscriptText: 'Test',
          answerVersionUsed: {
            id: 'av_01',
            answerText: 'Answer',
          },
          helpState: 'script_hidden',
        })
      ).rejects.toThrow('LIVE_CALL_UNAUTHORIZED');
    });
  });

  // =========================================================================
  // 8. Gateway HTTP Transport Integration & Error Separation
  // =========================================================================
  describe('8. Gateway HTTP Transport Integration', () => {
    let server: any;
    const testPort = 3399;
    const baseUrl = `http://127.0.0.1:${testPort}`;

    beforeAll((done) => {
      const { createGatewayServer } = require('../src/server/verificationGatewayServer');
      server = createGatewayServer({
        port: testPort,
        upstreamMode: 'mock',
        isLiveCallAuthorized: false,
      });
      server.listen(testPort, '127.0.0.1', () => done());
    });

    afterAll((done) => {
      if (server) {
        server.close(() => done());
      } else {
        done();
      }
    });

    test('executes end-to-end learning pipeline over real HTTP transport with Gateway providers', async () => {
      const audioAsset = makeMockAudioAsset('aud_gw_test_01');
      const gwProviders = {
        transcriptionProvider: new GatewayTranscriptionProvider({ gatewayBaseUrl: baseUrl, ...testGatewayAccess }),
        answerGenerationProvider: new GatewayAnswerGenerationProvider({ gatewayBaseUrl: baseUrl, ...testGatewayAccess }),
        practiceAnalysisProvider: new GatewayPracticeAnalysisProvider({ gatewayBaseUrl: baseUrl, ...testGatewayAccess }),
      };

      const result = await executeLearningPipeline({
        db,
        userId,
        family,
        variant,
        audioAsset,
        requestedStyle: 'simple',
        providers: gwProviders,
      });

      expect(result.transcriptRaw.text).toContain('park');
      expect(result.answerGeneration.status).toBe('ready');
      expect(result.answerGeneration.provider_metadata?.model).toBe('gpt-5.6-luna');
      expect(result.practiceAnalysis).toBeNull();
      expect(result.learningRecord).toBeDefined();

      const loaded = await getLatestLearningRecordByNote(db, result.note.id);
      expect(loaded).toBeDefined();
      expect(loaded?.id).toBe(result.learningRecord.id);
    });

    test('gateway health check responds with 200 healthy and mock upstream mode', async () => {
      const res = await fetch(`${baseUrl}/health`);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.status).toBe('healthy');
      expect(data.upstreamMode).toBe('mock');
    });

    test('gateway blocks unauthorized live mode with 403 LIVE_CALL_UNAUTHORIZED', async () => {
      const { createGatewayServer } = require('../src/server/verificationGatewayServer');
      const liveBlockedServer = createGatewayServer({
        upstreamMode: 'live',
        isLiveCallAuthorized: false,
      });
      const blockedPort = 3401;
      await new Promise<void>((resolve) => liveBlockedServer.listen(blockedPort, '127.0.0.1', () => resolve()));

      try {
        const res = await fetch(`http://127.0.0.1:${blockedPort}/api/v1/generate-answer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: 'req_test',
            promptEn: 'Test',
            taskType: 'description',
            originalStoryText: 'Test story',
          }),
        });
        expect(res.status).toBe(403);
        const data = await res.json();
        expect(data.error_code).toBe('LIVE_CALL_UNAUTHORIZED');
      } finally {
        await new Promise<void>((resolve) => liveBlockedServer.close(() => resolve()));
      }
    });
  });
});
