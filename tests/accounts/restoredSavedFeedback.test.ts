import {writeFileSync,readFileSync} from 'fs';
import {randomUUID} from 'crypto';
import {join} from 'path';
import {pathToFileURL} from 'url';
import {vaultFixture,accountA,accountB} from './fixture';
import {FakeAiQualityProvider} from '../../src/ai/adapters/fakeAiQualityProvider';
let source:Awaited<ReturnType<typeof vaultFixture>>,target:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{source=await vaultFixture();target=await vaultFixture();await source.db.runAsync('UPDATE audio_assets SET file_size_bytes=? WHERE id=?',[readFileSync(source.original).length,source.f.audio.id]);});
afterEach(()=>{jest.restoreAllMocks();source.close();target.close();});
const digest='d'.repeat(64);
async function prepared(){
 const a=await source.claim(),b=await target.claim(accountA,'separate'),asset=source.recording('backup-local-only'),reservation=await a.learning.beginRecordingDraft(asset.file_uri),bytes=Buffer.from('synthetic-backup-local-only');
 writeFileSync(new URL(asset.file_uri),bytes,{flag:'wx'});asset.file_size_bytes=bytes.length;
 const recording=await a.learning.finishRecordingDraft(reservation,asset),v=source.f.variant;
 const local=await a.learning.saveLocalSpokenAnswer({familyId:v.family_id,variantId:v.id,promptSnapshot:v.prompt_en,variantVersion:v.variant_version,recording});
 const snapshot=await a.learning.captureTransfer(),files=snapshot.audio.map(asset=>{const file=join(target.recordings,randomUUID()+'.m4a'),data=readFileSync(new URL(asset.fileUri));writeFileSync(file,data,{flag:'wx'});return {id:asset.id,fileUri:pathToFileURL(file).href,size:data.length};});
 const fake=new FakeAiQualityProvider({simulatedLatencyMs:0,customTranscript:'Synthetic restored recording.'});
 const providers={transcriptionProvider:{providerName:'explicit-test',transcribe:jest.fn((r:any)=>fake.transcribe(r))},answerGenerationProvider:{providerName:'explicit-test',generateAnswer:jest.fn((r:any)=>fake.generateAnswer(r))}};
 return {a,b,asset,bytes,local,snapshot,files,fake,providers};
}
async function restored(){const s=await prepared();await s.b.learning.restoreTransfer(s.snapshot.data,digest,s.files,randomUUID);const row=(await s.b.learning.getAnswerItems()).find(row=>row.answer_version_id===null)!;return {...s,row};}
test('fresh restore preserves canonical local record/audio linkage so feedback remains available without relaxing any runtime checks',async()=>{
 const s=await restored(),beforeSource=await source.snapshot(),sourceHash=source.hash(),story=await s.b.learning.getInitialStoryByNote(s.row.note_id),script=await s.b.learning.getNoteCurrentAnswer(s.row.note_id);
 expect(s.row.id).toBe('local_learning_'+s.row.audio_asset_id);expect(s.row.id).not.toBe(s.local.learningRecord.id);expect(s.row.audio_asset_id).not.toBe(s.asset.id);
 const audio=await s.b.learning.getAudioAssetById(s.row.audio_asset_id!);expect(readFileSync(new URL(audio.file_uri))).toEqual(s.bytes);
 expect(s.fake.asrCalls).toBe(0);expect(s.fake.answerGenCalls).toBe(0);
 const [one,two]=await Promise.all([s.b.learning.prepareSavedAnswer(s.row.id),s.b.learning.prepareSavedAnswer(s.row.id)]);expect(one).toBe(two);expect(one).toBe('learning_'+audio.id);
 const [result,repeated]=await Promise.all([s.b.learning.resumeSubmission(one,s.providers),s.b.learning.resumeSubmission(one,s.providers)]);
 expect(result.learningRecord.id).toBe(s.row.id);expect(repeated.learningRecord.id).toBe(s.row.id);expect(result.learningRecord.created_at).toBe(s.row.created_at);
 expect((await s.b.learning.getAnswerItems()).filter(row=>row.id===s.row.id)).toHaveLength(1);expect(await s.b.learning.getInitialStoryByNote(s.row.note_id)).toEqual(story);expect(await s.b.learning.getNoteCurrentAnswer(s.row.note_id)).toEqual(script);
 expect((await s.b.learning.getAnswerItems()).find(row=>row.id===s.row.id)).toMatchObject({reading_count:0,speaking_count:0});expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);
 expect(readFileSync(new URL(audio.file_uri))).toEqual(s.bytes);expect(await source.snapshot()).toBe(beforeSource);expect(source.hash()).toBe(sourceHash);
});
test('restored feedback can finish from cached results after restart without a second upload or generation',async()=>{
 const s=await restored(),job=await s.b.learning.prepareSavedAnswer(s.row.id),before=await target.snapshot();
 await target.db.execAsync(`CREATE TRIGGER reject_restored_result BEFORE UPDATE ON question_learning_records WHEN NEW.id='${s.row.id}' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_DISK_FULL'); END`);
 await expect(s.b.learning.resumeSubmission(job,s.providers)).rejects.toMatchObject({stage:'persistence_error'});await target.db.execAsync('DROP TRIGGER reject_restored_result');expect(await target.snapshot()).toBe(before);
 await target.reopen();const session=await target.coordinator.login(accountA),forbidden=jest.fn(async():Promise<never>=>{throw Error('REDISPATCH_FORBIDDEN');});
 const result=await session.learning.resumeSubmission(job,{transcriptionProvider:{providerName:'stored',transcribe:forbidden},answerGenerationProvider:{providerName:'stored',generateAnswer:forbidden}});
 expect(result.learningRecord.id).toBe(s.row.id);expect(forbidden).not.toHaveBeenCalled();expect(s.fake.asrCalls).toBe(1);expect(s.fake.answerGenCalls).toBe(1);expect(await session.learning.listSubmissions()).toEqual([]);
});
test('a repeated import does not rewrite a pending job, restore old credits or duplicate source records',async()=>{
 const s=await restored(),job=await s.b.learning.prepareSavedAnswer(s.row.id),before=await target.snapshot();
 expect((await s.b.learning.restoreTransfer(s.snapshot.data,digest,s.files,randomUUID)).repeated).toBe(true);expect(await target.snapshot()).toBe(before);expect((await s.b.learning.listSubmissions())[0].jobId).toBe(job);expect(s.fake.asrCalls).toBe(0);
});
test('another account and stale session cannot adopt, prepare or recover restored audio',async()=>{
 const s=await restored(),job=await s.b.learning.prepareSavedAnswer(s.row.id);await target.coordinator.logout();const other=await target.claim(accountB,'separate'),before=await target.snapshot();
 await expect(other.learning.prepareSavedAnswer(s.row.id)).rejects.toThrow('VAULT_ACCESS_DENIED');await expect(other.learning.resumeSubmission(job,s.providers)).rejects.toThrow('SUBMISSION_NOT_FOUND');await expect(s.b.learning.prepareSavedAnswer(s.row.id)).rejects.toThrow('VAULT_SESSION_STALE');expect(await target.snapshot()).toBe(before);expect(s.fake.asrCalls).toBe(0);expect(s.fake.answerGenCalls).toBe(0);
});
test('swapping a restored source record to another owned recording still fails before any provider call',async()=>{
 const s=await restored(),job=await s.b.learning.prepareSavedAnswer(s.row.id),other=(await s.b.learning.getAnswerItems()).find(row=>row.id!==s.row.id)!;
 await target.db.runAsync('UPDATE question_learning_records SET audio_asset_id=? WHERE id=?',[other.audio_asset_id,s.row.id]);
 await expect(s.b.learning.resumeSubmission(job,s.providers)).rejects.toThrow('VAULT_ACCESS_DENIED');expect(s.fake.asrCalls).toBe(0);expect(s.fake.answerGenCalls).toBe(0);
});
test('opaque IDs from an older restore remain untouched and rejected instead of being silently rebound',async()=>{
 const s=await prepared(),local=s.snapshot.data.rows.question_learning_records.find(row=>row.id===s.local.learningRecord.id)!;local.id='tr_legacy_opaque';
 await s.b.learning.restoreTransfer(s.snapshot.data,digest,s.files,randomUUID);const row=(await s.b.learning.getAnswerItems()).find(row=>row.answer_version_id===null)!,before=await target.snapshot();
 expect(row.id.startsWith('tr_')).toBe(true);await expect(s.b.learning.prepareSavedAnswer(row.id)).rejects.toThrow('VAULT_ACCESS_DENIED');expect(await target.snapshot()).toBe(before);expect(s.fake.asrCalls).toBe(0);
});
test('only genuine pending local-only answers retain canonical IDs; completed feedback keeps fresh independent identities',async()=>{
 const s=await restored(),completed=(await s.b.learning.getAnswerItems()).find(row=>row.answer_version_id!==null)!;
 expect(completed.id.startsWith('tr_')).toBe(true);await expect(s.b.learning.prepareSavedAnswer(completed.id)).rejects.toThrow('VAULT_ACCESS_DENIED');expect(s.fake.asrCalls).toBe(0);
});
test('late restore failure rolls back canonical mappings with all source bytes and target rows preserved',async()=>{
 const s=await prepared(),before=await target.snapshot();await target.db.execAsync(`CREATE TRIGGER reject_restore_feedback BEFORE INSERT ON question_learning_records WHEN NEW.id LIKE 'local_learning_%' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_IMPORT_CUT'); END`);
 await expect(s.b.learning.restoreTransfer(s.snapshot.data,digest,s.files,randomUUID)).rejects.toThrow('SYNTHETIC_IMPORT_CUT');await target.db.execAsync('DROP TRIGGER reject_restore_feedback');expect(await target.snapshot()).toBe(before);expect(readFileSync(new URL(s.asset.file_uri))).toEqual(s.bytes);
 await s.b.learning.restoreTransfer(s.snapshot.data,digest,s.files,randomUUID);expect((await s.b.learning.getAnswerItems()).find(row=>row.answer_version_id===null)!.id.startsWith('local_learning_')).toBe(true);
});

test('a second backup and restore preserves the same strict linkage across another fresh set of identities',async()=>{
 const s=await restored(),again=await s.b.learning.captureTransfer(),third=await vaultFixture();
 try{
  const session=await third.claim(accountA,'separate'),files=again.audio.map(asset=>{const file=join(third.recordings,randomUUID()+'.m4a'),bytes=readFileSync(new URL(asset.fileUri));writeFileSync(file,bytes,{flag:'wx'});return {id:asset.id,fileUri:pathToFileURL(file).href,size:bytes.length};});
  await session.learning.restoreTransfer(again.data,'e'.repeat(64),files,randomUUID);const row=(await session.learning.getAnswerItems()).find(row=>row.answer_version_id===null)!;
  expect(row.id).toBe('local_learning_'+row.audio_asset_id);expect(row.id).not.toBe(s.row.id);expect(row.audio_asset_id).not.toBe(s.row.audio_asset_id);
  const audio=await session.learning.getAudioAssetById(row.audio_asset_id!);expect(readFileSync(new URL(audio.file_uri))).toEqual(s.bytes);expect(await session.learning.prepareSavedAnswer(row.id)).toBe('learning_'+audio.id);expect(s.fake.asrCalls).toBe(0);
 }finally{third.close();}
});
