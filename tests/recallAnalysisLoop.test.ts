import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { executeRecallAnalysisPipeline, getRecallAnalysisContext } from '../src/services/recallAnalysisService';
import { getPracticeAttemptAnalysis, getPracticeAttemptAnalysesForNote, createAnswerVersion, savePracticeAttemptAnalysis } from '../src/data/repository';
import { PracticeAnalysisRequest, validatePracticeAnalysisOutput } from '../src/ai/contracts';
import { MOCK_RECALL_TRANSCRIPT, mockRecallAnalysis } from '../src/server/mockRecallAnalysis';
import { recallFixture, historySnapshot } from './helpers/recallFixture';

describe('P3 recall analysis: durable stages and historical provenance', () => {
  let db: NodeDatabaseAdapter;
  beforeEach(async () => { db = await createNodeTestDatabase() as NodeDatabaseAdapter; });
  afterEach(() => db.db.close());
  const providers = () => ({
    transcriptionProvider: { providerName: 'test', transcribe: jest.fn(async () => ({ schema_version: '1.0' as const, status: 'ready' as const, transcript_raw: MOCK_RECALL_TRANSCRIPT })) },
    practiceAnalysisProvider: { providerName: 'test', analyzePractice: jest.fn(async (request: PracticeAnalysisRequest) => mockRecallAnalysis(request)) },
  });

  test.each([false,true])('happy path persists before analysis; assistance=%s; history remains unchanged', async assisted => {
    const f = await recallFixture(db,true,assisted), p = providers(), before = await historySnapshot(db);
    p.practiceAnalysisProvider.analyzePractice.mockImplementation(async request => {
      const row = await getPracticeAttemptAnalysis(db,f.attempt.id);
      expect(row?.recall_transcript_raw).toBe(MOCK_RECALL_TRANSCRIPT);
      expect(row?.status).toBe('analyzing');
      expect(request.baselineTranscriptText).toBe('My home now near office. Old home far.');
      expect(request.recallContext?.assistance).toBe(assisted ? 'ASSISTED_RECALL' : 'UNAIDED_RECALL');
      return mockRecallAnalysis(request);
    });
    const result = await executeRecallAnalysisPipeline({ db,practiceAttemptId:f.attempt.id,providers:p });
    expect(result.status).toBe('completed');
    expect(result.transcription_schema_version).toBe('1.0');
    expect(result.analysis_schema_version).toBe('1.1');
    expect(JSON.parse(result.practice_analysis_json!).comparison_evidence).toHaveLength(1);
    expect(JSON.parse(result.practice_analysis_json!).used_learned_expressions).toEqual(['close to work']);
    expect(await historySnapshot(db)).toEqual(before);
    expect(p.transcriptionProvider.transcribe).toHaveBeenCalledTimes(1);
    expect(p.practiceAnalysisProvider.analyzePractice).toHaveBeenCalledTimes(1);
  });

  test('ASR failure isolates analysis; retry is explicit, audio unchanged', async () => {
    const f=await recallFixture(db),p=providers(),before=await historySnapshot(db);
    p.transcriptionProvider.transcribe.mockRejectedValueOnce(new Error('network'));
    await expect(executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p})).rejects.toMatchObject({stage:'asr_error'});
    expect(p.transcriptionProvider.transcribe).toHaveBeenCalledTimes(1);
    expect(p.practiceAnalysisProvider.analyzePractice).not.toHaveBeenCalled();
    expect((await getPracticeAttemptAnalysis(db,f.attempt.id))?.error_stage).toBe('transcription');
    expect(await historySnapshot(db)).toEqual(before);
    await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p});
    expect(p.transcriptionProvider.transcribe).toHaveBeenCalledTimes(2);
    expect(p.practiceAnalysisProvider.analyzePractice).toHaveBeenCalledTimes(1);
  });

  test('analysis failure then repository recreation retries analysis only: ASR=1, analysis=2', async () => {
    const f=await recallFixture(db),p=providers();
    p.practiceAnalysisProvider.analyzePractice.mockRejectedValueOnce(new Error('timeout'));
    await expect(executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p})).rejects.toMatchObject({stage:'practice_analysis_error'});
    const failed=await getPracticeAttemptAnalysis(db,f.attempt.id);
    expect(failed?.recall_transcript_raw).toBe(MOCK_RECALL_TRANSCRIPT);
    expect(failed?.error_stage).toBe('analysis');
    const result=await executeRecallAnalysisPipeline({db:new NodeDatabaseAdapter(db.db),practiceAttemptId:f.attempt.id,providers:p});
    expect(result.status).toBe('completed');
    expect(p.transcriptionProvider.transcribe).toHaveBeenCalledTimes(1);
    expect(p.practiceAnalysisProvider.analyzePractice).toHaveBeenCalledTimes(2);
  });

  test('completed reopen and repeated explicit action add zero provider calls', async () => {
    const f=await recallFixture(db),p=providers();
    const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p});
    const fresh=providers();
    const again=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:fresh});
    expect(again).toEqual(result);
    expect(fresh.transcriptionProvider.transcribe).not.toHaveBeenCalled();
    expect(fresh.practiceAnalysisProvider.analyzePractice).not.toHaveBeenCalled();
    await savePracticeAttemptAnalysis(db,{...result,status:'not_started',recall_transcript_raw:null,practice_analysis_json:null});
    expect(await getPracticeAttemptAnalysis(db,f.attempt.id)).toEqual(result);
  });

  test('duplicate concurrent starts across repositories execute only one pipeline', async () => {
    const f=await recallFixture(db),p=providers();
    const results=await Promise.allSettled([
      executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p}),
      executeRecallAnalysisPipeline({db:new NodeDatabaseAdapter(db.db),practiceAttemptId:f.attempt.id,providers:p}),
    ]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(p.transcriptionProvider.transcribe).toHaveBeenCalledTimes(1);
    expect(p.practiceAnalysisProvider.analyzePractice).toHaveBeenCalledTimes(1);
    expect((await db.getAllAsync('SELECT * FROM practice_attempt_analyses')).length).toBe(1);
  });

  test('current v2 does not replace v1 script, expression metadata or historical prompt', async () => {
    const f=await recallFixture(db),p=providers();
    const v2=await createAnswerVersion(db,f.note.id,'Other answer','user_written','rich',true);
    await db.runAsync('UPDATE question_variants SET prompt_en = ? WHERE id = ?;', ['Edited bank question',f.variant.id]);
    await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p});
    const req=p.practiceAnalysisProvider.analyzePractice.mock.calls[0][0];
    expect(req.answerVersionUsed.id).toBe(f.answer.id);
    expect(req.answerVersionUsed.id).not.toBe(v2.id);
    expect(req.answerVersionUsed.answerText).toBe(f.answer.content);
    expect(req.presentedQuestionSnapshot.promptEn).toBe(f.attempt.prompt_snapshot);
    expect(req.presentedQuestionSnapshot.taskType).toBe('comparison');
    expect(req.recommendedExpressions).toEqual(['close to work']);
    expect(mockRecallAnalysis(req).used_learned_expressions).toEqual(['close to work']);
    expect(validatePracticeAnalysisOutput({ ...mockRecallAnalysis(req), used_learned_expressions: ['close to work'] }, req).valid).toBe(true);
    expect(validatePracticeAnalysisOutput({ ...mockRecallAnalysis(req), used_learned_expressions: ['Other answer'] }, req).errors)
      .toContain('Expression is not in the learned expression bank');
    await expect(db.runAsync('UPDATE practice_attempt_analyses SET answer_version_id = ?;', [v2.id])).rejects.toThrow();
  });

  test('missing baseline succeeds without comparisons or using typed story as ASR', async () => {
    const f=await recallFixture(db,false),p=providers();
    const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p});
    expect(p.practiceAnalysisProvider.analyzePractice.mock.calls[0][0].baselineTranscriptText).toBeUndefined();
    const output=JSON.parse(result.practice_analysis_json!);
    expect(output.comparison_mode).toBe('standalone');
    expect(output.improvements_from_baseline).toEqual([]);
    expect(output.comparison_evidence).toEqual([]);
  });

  test.each(['failed','bad_schema','empty'])('invalid ASR %s never persists or runs analysis', async kind => {
    const f=await recallFixture(db),p=providers();
    p.transcriptionProvider.transcribe.mockResolvedValueOnce({schema_version:kind==='bad_schema'?'9.0':'1.0',status:kind==='failed'?'failed':'ready',transcript_raw:kind==='empty'?'':'Rejected text'} as any);
    await expect(executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p})).rejects.toThrow();
    expect((await getPracticeAttemptAnalysis(db,f.attempt.id))?.recall_transcript_raw).toBeNull();
    expect(p.practiceAnalysisProvider.analyzePractice).not.toHaveBeenCalled();
  });

  test.each(['failed','acoustic','comparison','assistance','fabricated_quote'])('invalid analysis %s stays failed with reusable transcript', async kind => {
    const f=await recallFixture(db,false,true),p=providers();
    p.practiceAnalysisProvider.analyzePractice.mockImplementationOnce(async req=>{
      const out=mockRecallAnalysis(req);
      if(kind==='failed')out.status='failed';
      if(kind==='acoustic')out.attempt_summary='Your pronunciation improved.';
      if(kind==='comparison')out.attempt_summary='처음보다 좋아졌어요';
      if(kind==='assistance')out.assistance_note='대본 없이 말했습니다.';
      if(kind==='fabricated_quote')out.evidence_backed_corrections=[{kind:'grammar_error',original_quote:'invented',suggested_correction:'fixed',reason_ko:'교정'}];
      return out;
    });
    await expect(executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:p})).rejects.toThrow();
    const row=await getPracticeAttemptAnalysis(db,f.attempt.id);
    expect(row?.practice_analysis_json).toBeNull();
    expect(row?.recall_transcript_raw).toBe(MOCK_RECALL_TRANSCRIPT);
  });

  test('opening note/history is read-only and never creates analysis state or calls a provider', async () => {
    const f=await recallFixture(db),p=providers();
    expect(await getPracticeAttemptAnalysesForNote(db,f.note.id)).toEqual([]);
    await getRecallAnalysisContext(db,f.attempt.id);
    expect(await getPracticeAttemptAnalysis(db,f.attempt.id)).toBeNull();
    expect(p.transcriptionProvider.transcribe).not.toHaveBeenCalled();
    expect(p.practiceAnalysisProvider.analyzePractice).not.toHaveBeenCalled();
    const source=require('fs').readFileSync(require('path').join(__dirname,'../src/features/notes/NoteDetailScreen.tsx'),'utf8');
    expect(source.slice(source.indexOf('const loadData'),source.indexOf('const handleRequestRecallAnalysis'))).not.toContain('executeRecallAnalysisPipeline');
    expect(source.match(/await executeRecallAnalysisPipeline/g)).toHaveLength(1);
  });
});
