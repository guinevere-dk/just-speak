import {writeFileSync,readFileSync} from 'fs';
import {vaultFixture,accountA,accountB} from './fixture';
import {FakeAiQualityProvider} from '../../src/ai/adapters/fakeAiQualityProvider';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>{jest.restoreAllMocks();f.close();});
async function setup(id='saved-feedback'){
 const session=await f.claim(),asset=f.recording(id),reservation=await session.learning.beginRecordingDraft(asset.file_uri);
 const bytes=Buffer.from('synthetic-saved-feedback-'+id);asset.file_size_bytes=bytes.length;
 writeFileSync(new URL(asset.file_uri),bytes,{flag:'wx'});
 const recording=await session.learning.finishRecordingDraft(reservation,asset),v=f.f.variant;
 const local=await session.learning.saveLocalSpokenAnswer({familyId:v.family_id,variantId:v.id,promptSnapshot:v.prompt_en,variantVersion:v.variant_version,recording});
 const fake=new FakeAiQualityProvider({simulatedLatencyMs:0,customTranscript:'Synthetic saved story.'});
 const providers={transcriptionProvider:{providerName:'explicit-test',transcribe:jest.fn((r:any)=>fake.transcribe(r))},answerGenerationProvider:{providerName:'explicit-test',generateAnswer:jest.fn((r:any)=>fake.generateAnswer(r))}};
 return {session,asset,local,providers,fake,bytes,job:'learning_'+asset.id};
}
test('explicit saved-recording feedback enriches the same answer once and preserves audio, first story, selected script and practice counts',async()=>{
 const s=await setup(),story=await s.session.learning.getInitialStoryByNote(s.local.note.id),script=await s.session.learning.getNoteCurrentAnswer(s.local.note.id),before=(await s.session.learning.getAnswerItems()).length;
 const fetch=jest.spyOn(global,'fetch').mockRejectedValue(Error('NETWORK_FORBIDDEN'));
 const [a,b]=await Promise.all([s.session.learning.prepareSavedAnswer(s.local.learningRecord.id),s.session.learning.prepareSavedAnswer(s.local.learningRecord.id)]);expect(a).toBe(b);
 const [result,repeated]=await Promise.all([s.session.learning.resumeSubmission(a,s.providers),s.session.learning.resumeSubmission(a,s.providers)]);
 expect(result.learningRecord.id).toBe(s.local.learningRecord.id);expect(repeated.learningRecord.id).toBe(result.learningRecord.id);expect(result.learningRecord.created_at).toBe(s.local.learningRecord.created_at);
 expect(result.learningRecord.transcript_raw).toBe('Synthetic saved story.');expect(result.learningRecord.answer_version_id).toBeTruthy();
 expect((await s.session.learning.getAnswerItems()).length).toBe(before);expect((await s.session.learning.getAnswerItems()).find(r=>r.id===result.learningRecord.id)).toMatchObject({reading_count:0,speaking_count:0});
 expect(await s.session.learning.getInitialStoryByNote(s.local.note.id)).toEqual(story);expect(await s.session.learning.getNoteCurrentAnswer(s.local.note.id)).toEqual(script);
 expect(readFileSync(new URL(s.asset.file_uri))).toEqual(s.bytes);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);expect(fetch).not.toHaveBeenCalled();expect(await s.session.learning.listSubmissions()).toEqual([]);
 await expect(s.session.learning.prepareSavedAnswer(result.learningRecord.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
});
test('local storage failure rolls back enrichment and restart saves durable outputs without another upload or generation',async()=>{
 const s=await setup('saved-disk-failure'),before=await f.snapshot();await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id);
 await f.db.execAsync(`CREATE TRIGGER reject_saved_feedback BEFORE UPDATE ON question_learning_records WHEN NEW.id='${s.local.learningRecord.id}' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_DISK_FULL'); END`);
 await expect(s.session.learning.resumeSubmission(s.job,s.providers)).rejects.toMatchObject({stage:'persistence_error'});
 await f.db.execAsync('DROP TRIGGER reject_saved_feedback');expect(await f.snapshot()).toBe(before);expect((await s.session.learning.listSubmissions())[0].readyToSave).toBe(true);
 await f.reopen();const session=await f.coordinator.login(accountA),forbidden=jest.fn(async():Promise<never>=>{throw Error('REDISPATCH_FORBIDDEN');});
 const result=await session.learning.resumeSubmission(s.job,{transcriptionProvider:{providerName:'stored',transcribe:forbidden},answerGenerationProvider:{providerName:'stored',generateAnswer:forbidden}});
 expect(result.learningRecord.id).toBe(s.local.learningRecord.id);expect(forbidden).not.toHaveBeenCalled();expect(readFileSync(new URL(s.asset.file_uri))).toEqual(s.bytes);expect(await session.learning.listSubmissions()).toEqual([]);
});
test('lost generation response is recovered under the original job and updates the original record after restart',async()=>{
 const s=await setup('saved-response-lost');let output:any;await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id);
 s.providers.answerGenerationProvider.generateAnswer.mockImplementation(async request=>{output=await s.fake.generateAnswer(request);throw new GatewayError('REQUEST_TIMEOUT');});
 await expect(s.session.learning.resumeSubmission(s.job,s.providers)).rejects.toBeDefined();await f.reopen();const session=await f.coordinator.login(accountA);
 const forbidden=jest.fn(async():Promise<never>=>{throw Error('REDISPATCH_FORBIDDEN');}),recover=jest.fn(async(job:string,operation:string)=>{expect(job).toBe(s.job);expect(operation).toBe('answer_generation');return {state:'ready' as const,output};});
 const result=await session.learning.resumeSubmission(s.job,{transcriptionProvider:{providerName:'stored',transcribe:forbidden},answerGenerationProvider:{providerName:'stored',generateAnswer:forbidden},resultProvider:{recover}});
 expect(result.learningRecord.id).toBe(s.local.learningRecord.id);expect(recover).toHaveBeenCalledTimes(1);expect(forbidden).not.toHaveBeenCalled();expect(s.fake.answerGenCalls).toBe(1);
});
test('preparation itself performs no provider work and archived work reopens with the same job',async()=>{
 const s=await setup('saved-prepare');expect(await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id)).toBe(s.job);await s.session.learning.archiveSubmission(s.job);
 expect(await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id)).toBe(s.job);expect((await s.session.learning.listSubmissions())[0]).toMatchObject({jobId:s.job,stage:'prepared',archived:false});
 expect(s.fake.asrCalls).toBe(0);expect(s.fake.answerGenCalls).toBe(0);expect((await s.session.learning.getLearningRecordById(s.local.learningRecord.id)).answer_version_id).toBeNull();
});
test('foreign accounts, stale sessions, existing feedback and nonlocal records cannot prepare saved feedback',async()=>{
 const s=await setup('saved-owner');await expect(s.session.learning.prepareSavedAnswer('baseline')).rejects.toThrow('VAULT_ACCESS_DENIED');
 await f.coordinator.logout();const b=await f.claim(accountB,'separate'),before=await f.snapshot();await expect(b.learning.prepareSavedAnswer(s.local.learningRecord.id)).rejects.toThrow('VAULT_ACCESS_DENIED');await expect(s.session.learning.prepareSavedAnswer(s.local.learningRecord.id)).rejects.toThrow();expect(await f.snapshot()).toBe(before);
 const guest=await f.coordinator.logout();await expect(guest.learning.prepareSavedAnswer(s.local.learningRecord.id)).rejects.toThrow('VAULT_ACCESS_DENIED');expect(readFileSync(new URL(s.asset.file_uri))).toEqual(s.bytes);
});
test('a changed source record is rejected before either provider can run',async()=>{
 const s=await setup('saved-source-changed');await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id);
 // Change to a valid other variant instead of relying on FK behavior.
 const other=await f.db.getFirstAsync<any>('SELECT id FROM question_variants WHERE id<>? LIMIT 1',[f.f.variant.id]);await f.db.runAsync('UPDATE question_learning_records SET question_variant_id=? WHERE id=?',[other.id,s.local.learningRecord.id]);
 await expect(s.session.learning.resumeSubmission(s.job,s.providers)).rejects.toThrow();expect(s.providers.transcriptionProvider.transcribe).not.toHaveBeenCalled();expect(s.providers.answerGenerationProvider.generateAnswer).not.toHaveBeenCalled();
});

test('a crash after local commit but before journal completion reopens the committed result without generating twice',async()=>{
 const {SubmissionJournal}=require('../../src/services/submissionJournal');const s=await setup('saved-commit-gap');await s.session.learning.prepareSavedAnswer(s.local.learningRecord.id);
 jest.spyOn(SubmissionJournal.prototype,'saved').mockRejectedValueOnce(Error('SYNTHETIC_COMMIT_GAP'));
 await expect(s.session.learning.resumeSubmission(s.job,s.providers)).rejects.toThrow('SYNTHETIC_COMMIT_GAP');expect((await s.session.learning.getLearningRecordById(s.local.learningRecord.id)).answer_version_id).toBeTruthy();
 await f.reopen();const session=await f.coordinator.login(accountA),result=await session.learning.resumeSubmission(s.job,s.providers);
 expect(result.learningRecord.id).toBe(s.local.learningRecord.id);expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);expect(await session.learning.listSubmissions()).toEqual([]);
});
