import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { migrateDatabase } from '../src/data/migrations';
import { seedDatabase } from '../src/data/seedData';
import { getPracticeAttemptAnalysis } from '../src/data/repository';
import { executeRecallAnalysisPipeline } from '../src/services/recallAnalysisService';
import { recallFixture, historySnapshot } from './helpers/recallFixture';
import { MOCK_RECALL_TRANSCRIPT, mockRecallAnalysis } from '../src/server/mockRecallAnalysis';

test('installed P3 v2 migrates without data loss; ASR survives failure, close/reopen and retry; completed result restores exactly', async () => {
  const dir=mkdtempSync(join(tmpdir(),'recall-migration-')),path=join(dir,'p3.db');
  let raw=new Database(path),db=new NodeDatabaseAdapter(raw);
  try {
    await db.execAsync(readFileSync(join(__dirname,'fixtures/p3SchemaV2.sql'),'utf8'));
    await seedDatabase(db);
    await db.execAsync('PRAGMA user_version = 2;');
    const f=await recallFixture(db),before=await historySnapshot(db);
    expect((await migrateDatabase(db)).previousVersion).toBe(2);
    expect(await historySnapshot(db)).toEqual(before);
    expect((await migrateDatabase(db)).actionsApplied).toEqual([]);
    const dispatched: string[]=[];
    const transcribe=jest.fn(async()=>{dispatched.push('asr');return {schema_version:'1.0' as const,status:'ready' as const,transcript_raw:MOCK_RECALL_TRANSCRIPT};});
    const analyzePractice=jest.fn(async(req)=>{dispatched.push('practice_analysis');if(dispatched.filter(op=>op==='practice_analysis').length===1)throw new Error('analysis failed');return mockRecallAnalysis(req);});
    const providers={transcriptionProvider:{providerName:'test',transcribe},practiceAnalysisProvider:{providerName:'test',analyzePractice}};
    await expect(executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers})).rejects.toThrow();
    const failed=await getPracticeAttemptAnalysis(db,f.attempt.id);
    expect(failed?.recall_transcript_raw).toBe(MOCK_RECALL_TRANSCRIPT);
    expect(dispatched).toEqual(['asr','practice_analysis']);
    // Represents process death while downstream stage owns the record.
    await db.runAsync("UPDATE practice_attempt_analyses SET status = 'analyzing', run_owner = 'previous_process';");
    raw.close(); raw=new Database(path); raw.pragma('foreign_keys = ON'); db=new NodeDatabaseAdapter(raw);
    await migrateDatabase(db);
    const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers});
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(analyzePractice).toHaveBeenCalledTimes(2);
    // A resumed paid path would reserve only the new analysis attempt.
    expect(dispatched).toEqual(['asr','practice_analysis','practice_analysis']);
    expect(await historySnapshot(db)).toEqual(before);
    raw.close(); raw=new Database(path); raw.pragma('foreign_keys = ON'); db=new NodeDatabaseAdapter(raw);
    await migrateDatabase(db);
    const restored=await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers});
    expect(restored).toEqual(result);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(analyzePractice).toHaveBeenCalledTimes(2);
    expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
    await expect(db.runAsync("UPDATE practice_attempt_analyses SET recall_transcript_raw = 'replacement';")).rejects.toThrow();
    await expect(db.runAsync("UPDATE practice_attempt_analyses SET status = 'failed';")).rejects.toThrow();
  } finally { raw.close(); rmSync(dir,{recursive:true,force:true}); }
});

test('installed draft v3 analysis survives migration and reuses ASR across analysis contract versions', async () => {
  const dir=mkdtempSync(join(tmpdir(),'recall-draft-')),path=join(dir,'draft.db');
  let raw=new Database(path),db=new NodeDatabaseAdapter(raw);
  try {
    await db.execAsync(readFileSync(join(__dirname,'fixtures/p3SchemaV2.sql'),'utf8'));
    await seedDatabase(db);
    const f=await recallFixture(db),before=await historySnapshot(db);
    await db.execAsync(`CREATE TABLE practice_attempt_analyses (
      id TEXT PRIMARY KEY, practice_attempt_id TEXT NOT NULL UNIQUE REFERENCES practice_attempts(id),
      answer_version_id TEXT NOT NULL REFERENCES answer_versions(id),recall_transcript_raw TEXT,
      transcription_schema_version TEXT DEFAULT '1.0',practice_analysis_json TEXT,analysis_schema_version TEXT DEFAULT '1.0',
      status TEXT NOT NULL,error_message TEXT,created_at TEXT NOT NULL,completed_at TEXT);
      PRAGMA user_version = 3;`);
    const legacyJson=JSON.stringify({schema_version:'1.0',status:'ready',question_fit:'well_matched'});
    await db.runAsync(`INSERT INTO practice_attempt_analyses VALUES (?,?,?,?,'1.0',?,'1.0','completed',NULL,?,?);`,
      ['old-analysis',f.attempt.id,f.answer.id,MOCK_RECALL_TRANSCRIPT,legacyJson,'2026-09-20','2026-09-20']);
    const legacy=await db.getFirstAsync('SELECT * FROM practice_attempt_analyses;');
    expect((await migrateDatabase(db)).actionsApplied).toContain('draft_recall_analyses_preserved');
    expect(await getPracticeAttemptAnalysis(db,f.attempt.id,'1.0')).toMatchObject(legacy!);
    expect(await historySnapshot(db)).toEqual(before);
    raw.close();raw=new Database(path);raw.pragma('foreign_keys = ON');db=new NodeDatabaseAdapter(raw);
    expect((await migrateDatabase(db)).actionsApplied).toEqual([]);
    const transcribe=jest.fn(),analyzePractice=jest.fn(async req=>mockRecallAnalysis(req));
    await executeRecallAnalysisPipeline({db,practiceAttemptId:f.attempt.id,providers:{
      transcriptionProvider:{providerName:'test',transcribe},practiceAnalysisProvider:{providerName:'test',analyzePractice}}});
    expect(transcribe).not.toHaveBeenCalled();
    expect(analyzePractice).toHaveBeenCalledTimes(1);
    expect(await getPracticeAttemptAnalysis(db,f.attempt.id,'1.0')).toMatchObject(legacy!);
    expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
  } finally {raw.close();rmSync(dir,{recursive:true,force:true});}
});
