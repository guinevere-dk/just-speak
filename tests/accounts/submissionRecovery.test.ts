import {execFile} from 'child_process';
import {promisify} from 'util';
import {join,resolve} from 'path';
import {readFileSync} from 'fs';
import Database from 'better-sqlite3';
import {writeFileSync,existsSync} from 'fs';
import {vaultFixture,accountA,accountB} from './fixture';
import {FakeAiQualityProvider} from '../../src/ai/adapters/fakeAiQualityProvider';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
import {NodeDatabaseAdapter} from '../../src/data/nodeDatabase';
import {NodeVaultMarker} from '../../src/accounts/nodeVaultStorage';
import {LocalVaultRegistry} from '../../src/accounts/localVaultRegistry';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
import type {SubmissionRecovery} from '../../src/services/submissionJournal';

// Explicit synthetic DB/audio/provider fixtures only. No microphone, device or external AI.
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>f.close());
async function setup(id='pending-one'){
 const session=await f.claim(accountA),asset=f.recording(id);asset.category='initial_story';
 const reservation=await session.learning.beginRecordingDraft(asset.file_uri),bytes=Buffer.from('synthetic-pending-recording-'+id);
 writeFileSync(new URL(asset.file_uri),bytes,{flag:'wx'});asset.file_size_bytes=bytes.length;
 const recording=await session.learning.finishRecordingDraft(reservation,asset);
 const family=(await session.learning.getQuestionFamilies()).find(item=>item.id===f.f.variant.family_id)!;
 const fake=new FakeAiQualityProvider({simulatedLatencyMs:0,customTranscript:'Synthetic home story for a recovery test.'});
 const providers={transcriptionProvider:{providerName:'explicit-test',transcribe:jest.fn((r:any)=>fake.transcribe(r))},answerGenerationProvider:{providerName:'explicit-test',generateAnswer:jest.fn((r:any)=>fake.generateAnswer(r))}};
 return {session,asset,recording,family,fake,providers,input:{family,variant:f.f.variant,recording,providers},job:'learning_'+id};
}
const offlineProviders=()=>({transcriptionProvider:{providerName:'stored-only',transcribe:jest.fn(async():Promise<never>=>{throw Error('UNEXPECTED_ASR');})},answerGenerationProvider:{providerName:'stored-only',generateAnswer:jest.fn(async():Promise<never>=>{throw Error('UNEXPECTED_GENERATION');})}});
async function reopened(){await f.reopen();return f.coordinator.login(accountA);}

test('submission identity is durable before provider dispatch and cached results survive a failed SQL save, restart and double retry',async()=>{
 const s=await setup(),before=await f.snapshot(),hash=f.hash();
 const transcribe=s.providers.transcriptionProvider.transcribe.getMockImplementation()!;
 s.providers.transcriptionProvider.transcribe.mockImplementation(async r=>{expect((await s.session.learning.listSubmissions())[0].jobId).toBe(s.job);return transcribe(r);});
 await f.db.execAsync(`CREATE TRIGGER reject_pending_save BEFORE INSERT ON question_learning_records WHEN NEW.id='${s.job}' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_STORAGE_FULL'); END`);
 await expect(s.session.learning.executeNewAnswer(s.input)).rejects.toMatchObject({stage:'persistence_error'});
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);expect((await s.session.learning.listSubmissions())[0]).toMatchObject({jobId:s.job,readyToSave:true});
 expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);await f.db.execAsync('DROP TRIGGER reject_pending_save');
 const a=await reopened(),providers=offlineProviders();const [saved,repeated]=await Promise.all([a.learning.resumeSubmission(s.job,providers),a.learning.resumeSubmission(s.job,providers)]);
 expect(saved.learningRecord.id).toBe(s.job);expect(repeated.learningRecord.id).toBe(s.job);expect(providers.transcriptionProvider.transcribe).not.toHaveBeenCalled();expect(providers.answerGenerationProvider.generateAnswer).not.toHaveBeenCalled();
 expect(await a.learning.listSubmissions()).toEqual([]);expect((await f.db.getAllAsync('SELECT * FROM question_learning_records WHERE id=?',[s.job]))).toHaveLength(1);
 expect((await f.db.getFirstAsync<any>('SELECT * FROM note_current_answers WHERE note_id=?',[f.f.note.id])).answer_version_id).toBe(f.f.answer.id);
 expect(f.hash()).toBe(hash);
});

test('lost final response is recovered under the same job after restart, never generating or uploading twice',async()=>{
 const s=await setup('lost-final');let output:any,canRecover=false;
 s.providers.answerGenerationProvider.generateAnswer.mockImplementation(async request=>{output=await s.fake.generateAnswer(request);throw new GatewayError('REQUEST_TIMEOUT');});
 const recover=jest.fn(async(_job:string,operation:string):Promise<SubmissionRecovery>=>operation==='answer_generation'?(output?(canRecover?{state:'ready',output}:{state:'pending'}):{state:'not_started'}):{state:'pending'});
 await expect(s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover}}})).rejects.toBeDefined();
 expect((await s.session.learning.listSubmissions())[0].readyToSave).toBe(false);canRecover=true;
 const a=await reopened(),ports=offlineProviders();const result=await a.learning.resumeSubmission(s.job,{...ports,resultProvider:{recover}});
 expect(result.learningRecord.id).toBe(s.job);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();expect(ports.answerGenerationProvider.generateAnswer).not.toHaveBeenCalled();expect(recover.mock.calls.every(call=>call[0]===s.job)).toBe(true);
});

test('ASR checkpoint survives interruption before final dispatch and continues without another audio upload',async()=>{
 const s=await setup('after-asr'),recover=jest.fn(async():Promise<SubmissionRecovery>=>{throw new GatewayError('CONNECTION_ERROR');});
 await expect(s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover}}})).rejects.toBeDefined();
 expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(0);
 const a=await reopened();recover.mockResolvedValue({state:'not_started'});
 const result=await a.learning.resumeSubmission(s.job,{...s.providers,resultProvider:{recover}});
 expect(result.learningRecord.id).toBe(s.job);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);
});

test('uncertain upload and a missing server result cannot authorize another upload; archive and reopen preserve the recording',async()=>{
 const s=await setup('uncertain-asr'),hash=f.hash();s.providers.transcriptionProvider.transcribe.mockRejectedValue(new GatewayError('UPSTREAM_TIMEOUT'));
 const recover=jest.fn(async():Promise<SubmissionRecovery>=>({state:'not_started'}));
 await expect(s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover}}})).rejects.toBeDefined();
 expect(s.providers.transcriptionProvider.transcribe).toHaveBeenCalledTimes(1);const a=await reopened(),ports=offlineProviders();
 await expect(a.learning.resumeSubmission(s.job,{...ports,resultProvider:{recover}})).rejects.toBeDefined();expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();
 await a.learning.archiveSubmission(s.job);expect(await a.learning.listSubmissions()).toEqual([]);expect((await a.learning.listSubmissions(true))[0].archived).toBe(true);
 expect((await a.learning.getSubmissionAudio(s.job)).file_uri).toBe(s.asset.file_uri);await a.learning.reopenSubmission(s.job);expect((await a.learning.listSubmissions())[0].jobId).toBe(s.job);
 expect(existsSync(new URL(s.asset.file_uri))).toBe(true);expect(f.hash()).toBe(hash);
});

test('another account cannot inspect, play, archive or resume a pending job and stale owner callbacks remain invalid',async()=>{
 const s=await setup('owner-A');s.providers.transcriptionProvider.transcribe.mockRejectedValue(new GatewayError('UPSTREAM_TIMEOUT'));
 await expect(s.session.learning.executeNewAnswer(s.input)).rejects.toBeDefined();
 const b=await f.claim(accountB,'separate');expect(await b.learning.listSubmissions(true)).toEqual([]);
 await expect(b.learning.getSubmissionAudio(s.job)).rejects.toThrow('SUBMISSION_NOT_FOUND');await expect(b.learning.archiveSubmission(s.job)).rejects.toThrow('SUBMISSION_NOT_FOUND');await expect(b.learning.resumeSubmission(s.job,offlineProviders())).rejects.toThrow('SUBMISSION_NOT_FOUND');
 await expect(s.session.learning.getSubmissionAudio(s.job)).rejects.toThrow('VAULT_SESSION_STALE');
});

test('a changed recording identity cannot be used by restored pending work',async()=>{
 const s=await setup('tampered');s.providers.transcriptionProvider.transcribe.mockRejectedValue(new GatewayError('UPSTREAM_TIMEOUT'));await expect(s.session.learning.executeNewAnswer(s.input)).rejects.toBeDefined();
 const metadata=new Database(f.storage.registryPath);
 try{metadata.prepare('UPDATE vault_submissions SET file_identity=? WHERE job_id=?').run('inode:0:0',s.job);}finally{metadata.close();}
 const a=await reopened(),ports=offlineProviders();await expect(a.learning.resumeSubmission(s.job,ports)).rejects.toThrow('VAULT_ACCESS_DENIED');
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();expect(ports.answerGenerationProvider.generateAnswer).not.toHaveBeenCalled();
});

test.each([false,true])('metadata v1 upgrade preserves DB8 and owners, with atomic rollback on interrupted upgrade=%s',async interrupt=>{
 await f.coordinator.guest();const before=await f.snapshot(),hash=f.hash(),native=new Database(f.storage.registryPath),adapter=new NodeDatabaseAdapter(native);
 native.exec('DROP TABLE vault_backups; DROP TABLE vault_submissions; PRAGMA user_version=1;');const original=adapter.execAsync.bind(adapter);
 const spy=jest.spyOn(adapter,'execAsync').mockImplementation(async sql=>{if(interrupt&&sql==='PRAGMA user_version=3;')throw Error('SYNTHETIC_MIGRATION_CUT');await original(sql);});
 try{
  const open=()=>LocalVaultRegistry.open(adapter,f.db,new NodeVaultMarker(f.storage.markerPath),()=> 'synthetic-new-profile');
  if(interrupt){await expect(open()).rejects.toThrow('SYNTHETIC_MIGRATION_CUT');expect(native.pragma('user_version',{simple:true})).toBe(1);expect(native.prepare("SELECT 1 FROM sqlite_master WHERE name='vault_submissions'").get()).toBeUndefined();spy.mockRestore();}
  const registry=await open();expect(native.pragma('user_version',{simple:true})).toBe(3);expect(await registry.guestRecordCount()).toBe(1);
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);expect((await f.db.getFirstAsync<any>('PRAGMA user_version')).user_version).toBe(8);
 }finally{spy.mockRestore();native.close();}
});


test('preflight preparation survives restart before the first network call and resumes the same job',async()=>{
 const s=await setup('before-network');expect(await s.session.learning.prepareNewAnswer({family:s.family,variant:f.f.variant,recording:s.recording})).toBe(s.job);
 expect(s.fake.asrCalls).toBe(0);expect(s.fake.answerGenCalls).toBe(0);
 const a=await reopened(),result=await a.learning.resumeSubmission(s.job,s.providers);
 expect(result.learningRecord.id).toBe(s.job);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);expect(await a.learning.listSubmissions()).toEqual([]);
});


test('forced process exit rolls back learning writes while durable AI outputs reopen and save once without redispatch',async()=>{
 const s=await setup('process-cut');await s.session.learning.prepareNewAnswer({family:s.family,variant:f.f.variant,recording:s.recording});
 const marker=join(f.root,'process-cut.json'),before=await f.snapshot(),hash=f.hash();let exit:number|undefined;
 try{await promisify(execFile)(process.execPath,[resolve(__dirname,'submissionCrashWorker.cjs'),f.root,s.job,marker],{cwd:resolve(__dirname,'../..'),timeout:30000});}
 catch(error:any){exit=error.code;if(exit!==93)throw error;}
 expect(exit).toBe(93);expect(JSON.parse(readFileSync(marker,'utf8'))).toEqual({stage:'after-checkpoints-before-learning-commit',asrCalls:1,generationCalls:1});
 expect(await f.snapshot()).toBe(before);const a=await reopened(),ports=offlineProviders();expect((await a.learning.listSubmissions())[0].readyToSave).toBe(true);
 const result=await a.learning.resumeSubmission(s.job,ports);expect(result.learningRecord.id).toBe(s.job);expect(await a.learning.listSubmissions()).toEqual([]);
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();expect(ports.answerGenerationProvider.generateAnswer).not.toHaveBeenCalled();expect(f.hash()).toBe(hash);
});

test('a lost final response is recovered before showing failure without a second upload or generation',async()=>{
 const s=await setup('immediate-lost-response');let output:any;
 s.providers.answerGenerationProvider.generateAnswer.mockImplementation(async request=>{output=await s.fake.generateAnswer(request);throw new GatewayError('REQUEST_TIMEOUT');});
 const recover=jest.fn(async(_job:string,operation:string):Promise<SubmissionRecovery>=>operation==='answer_generation'&&output?{state:'ready',output}:{state:'not_started'});
 const result=await s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover}}});
 expect(result.learningRecord.id).toBe(s.job);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);expect(await s.session.learning.listSubmissions()).toEqual([]);
 expect((await f.db.getAllAsync('SELECT * FROM question_learning_records WHERE id=?',[s.job]))).toHaveLength(1);
 expect(recover.mock.calls.every(call=>call[0]===s.job)).toBe(true);
});

test('manual retry succeeds when server confirms not_started and never duplicates active or ready jobs',async()=>{
 const s=await setup('manual-retry');
 s.providers.transcriptionProvider.transcribe.mockRejectedValueOnce(new GatewayError('UPSTREAM_TIMEOUT'));
 const recover=jest.fn(async():Promise<SubmissionRecovery>=>({state:'not_started'}));
 await expect(s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover}}})).rejects.toBeDefined();
 await s.session.learning.archiveSubmission(s.job);

 // Refuses to duplicate while server job is still pending or expired
 const pendingRecover=jest.fn(async():Promise<SubmissionRecovery>=>({state:'pending'}));
 await expect(s.session.learning.retrySubmission(s.job,{...s.providers,resultProvider:{recover:pendingRecover}})).rejects.toMatchObject({code:'ACCOUNT_RESULT_PENDING'});
 const expiredRecover=jest.fn(async():Promise<SubmissionRecovery>=>({state:'expired'}));
 await expect(s.session.learning.retrySubmission(s.job,{...s.providers,resultProvider:{recover:expiredRecover}})).rejects.toMatchObject({code:'ACCOUNT_RESULT_EXPIRED'});

 // When server confirms not_started, manual retry resets dispatch flag and succeeds
 const result=await s.session.learning.retrySubmission(s.job,{...s.providers,resultProvider:{recover}});
 expect(result.learningRecord.id).toBe(s.job);
 expect(s.fake.asrCalls).toBe(1);
 expect(s.fake.answerGenCalls).toBe(1);
 expect(await s.session.learning.listSubmissions(true)).toEqual([]);
});

test('manual retry rotates submissionId when server proves released/failed, skips already-saved ASR, and re-archives on failure',async()=>{
 const s=await setup('manual-retry-failed-asr');
 s.providers.answerGenerationProvider.generateAnswer.mockRejectedValueOnce(new GatewayError('RATE_LIMITED'));
 await expect(s.session.learning.executeNewAnswer(s.input)).rejects.toBeDefined();
 await s.session.learning.archiveSubmission(s.job);

 // Server reports { state: 'failed' } for old job_id (e.g. ASR expired / released credit).
 // Retry must fail back into archive if the new generation attempt also fails.
 const ports=offlineProviders();
 const failedOnOldThenFail=jest.fn(async(jobId:string):Promise<SubmissionRecovery>=>jobId===s.job?{state:'failed'}:{state:'not_started'});
 const failGen=jest.fn(async(_req:any)=>{throw new GatewayError('SERVICE_NOT_READY');});
 await expect(s.session.learning.retrySubmission(s.job,{transcriptionProvider:ports.transcriptionProvider,answerGenerationProvider:{providerName:'fake_gen',generateAnswer:failGen},resultProvider:{recover:failedOnOldThenFail}})).rejects.toBeDefined();
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();
 expect(failGen).toHaveBeenCalledTimes(1);
 expect(failGen.mock.calls[0][0].submissionId).toBe(s.job+'_r1');
 const listed=await s.session.learning.listSubmissions(true);
 expect(listed).toHaveLength(1);
 expect(listed[0].archived).toBe(true);

 // Next manual retry checks `${job}_r1` first; when server proves it failed too, rotates to `${job}_r2` and succeeds without re-running ASR
 const failedOnR1=jest.fn(async(jobId:string):Promise<SubmissionRecovery>=>jobId===s.job+'_r1'?{state:'failed'}:{state:'not_started'});
 const result=await s.session.learning.retrySubmission(s.job,{transcriptionProvider:ports.transcriptionProvider,answerGenerationProvider:s.providers.answerGenerationProvider,resultProvider:{recover:failedOnR1}});
 expect(failedOnR1).toHaveBeenCalledWith(s.job+'_r1','answer_generation');
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();
 expect(s.providers.answerGenerationProvider.generateAnswer.mock.calls.at(-1)![0].submissionId).toBe(s.job+'_r2');
 expect(result.learningRecord.id).toBe(s.job);
 expect(await s.session.learning.listSubmissions(true)).toEqual([]);
});

test('manual retry recovers a server-ready result without invoking ASR or generation again',async()=>{
 const s=await setup('manual-retry-ready');let asrOutput:any;
 s.providers.transcriptionProvider.transcribe.mockImplementationOnce(async req=>{asrOutput=await s.fake.transcribe(req);throw new GatewayError('REQUEST_TIMEOUT');});
 const recoverDuringRun=jest.fn(async():Promise<SubmissionRecovery>=>({state:'pending'}));
 await expect(s.session.learning.executeNewAnswer({...s.input,providers:{...s.providers,resultProvider:{recover:recoverDuringRun}}})).rejects.toBeDefined();
 await s.session.learning.archiveSubmission(s.job);

 const ports=offlineProviders();
 const recoverReady=jest.fn(async(_job:string,op:string):Promise<SubmissionRecovery>=>op==='transcription'?{state:'ready',output:asrOutput}:{state:'not_started'});
 const result=await s.session.learning.retrySubmission(s.job,{transcriptionProvider:ports.transcriptionProvider,answerGenerationProvider:s.providers.answerGenerationProvider,resultProvider:{recover:recoverReady}});
 expect(result.learningRecord.id).toBe(s.job);
 expect(ports.transcriptionProvider.transcribe).not.toHaveBeenCalled();
 expect(s.fake.answerGenCalls).toBe(1);
});

test('discardSubmission removes pending or archived jobs, isolates owners, and refuses saved jobs',async()=>{
 const s=await setup('discard-one');
 s.providers.transcriptionProvider.transcribe.mockRejectedValueOnce(new GatewayError('UNSUPPORTED_MEDIA'));
 await expect(s.session.learning.executeNewAnswer(s.input)).rejects.toBeDefined();
 await s.session.learning.archiveSubmission(s.job);
 expect(await s.session.learning.listSubmissions(true)).toHaveLength(1);

 const b=await f.claim(accountB,'separate');
 await expect(b.learning.discardSubmission(s.job)).rejects.toThrow('SUBMISSION_NOT_FOUND');

 const a=await f.coordinator.login(accountA);
 await a.learning.discardSubmission(s.job);
 expect(await a.learning.listSubmissions(true)).toEqual([]);

 const s2=await setup('discard-saved');
 await s2.session.learning.executeNewAnswer(s2.input);
 await expect(s2.session.learning.discardSubmission(s2.job)).rejects.toThrow('SUBMISSION_ALREADY_SAVED');
});
