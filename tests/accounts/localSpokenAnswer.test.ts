import {writeFileSync,readFileSync} from 'fs';
import * as repository from '../../src/data/repository';
import {vaultFixture,accountB} from './fixture';
import type {VaultSession} from '../../src/accounts/localVaultCoordinator';
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>{jest.restoreAllMocks();f.close();});
async function recording(session:VaultSession,id:string){
 const asset=f.recording(id),reservation=await session.learning.beginRecordingDraft(asset.file_uri);
 writeFileSync(new URL(asset.file_uri),'synthetic-local-audio-'+id,{flag:'wx'});
 return {asset,handle:await session.learning.finishRecordingDraft(reservation,asset)};
}
const question=(v:any)=>({familyId:v.family_id,variantId:v.id,promptSnapshot:v.prompt_en,variantVersion:v.variant_version});
test('guest saves real owned audio once per draft, preserving the original story and selected script without AI or practice counts',async()=>{
 const session=await f.coordinator.guest(),beforeStory=await session.learning.getInitialStoryByNote(f.f.note.id),beforeScript=await session.learning.getNoteCurrentAnswer(f.f.note.id),hash=f.hash();
 const {asset,handle}=await recording(session,'local-one'),input={...question(f.f.variant),recording:handle};
 const fetch=jest.spyOn(global,'fetch').mockRejectedValue(Error('NETWORK_FORBIDDEN'));
 const [a,b]=await Promise.all([session.learning.saveLocalSpokenAnswer(input),session.learning.saveLocalSpokenAnswer(input)]);
 expect(a.learningRecord.id).toBe(b.learningRecord.id);expect(a.note.id).toBe(f.f.note.id);
 expect(a.learningRecord).toMatchObject({audio_asset_id:asset.id,transcript_raw:'',answer_generation_json:'null',practice_analysis_json:'null',answer_version_id:null,practice_session_id:null,practice_attempt_id:null});
 expect((await session.learning.getAnswerItems()).filter(r=>r.id===a.learningRecord.id)).toHaveLength(1);
 expect((await session.learning.getAnswerItems()).find(r=>r.id===a.learningRecord.id)).toMatchObject({reading_count:0,speaking_count:0});
 expect(await session.learning.getInitialStoryByNote(a.note.id)).toEqual(beforeStory);expect(await session.learning.getNoteCurrentAnswer(a.note.id)).toEqual(beforeScript);expect(f.hash()).toBe(hash);
 expect(await session.learning.getFeedbackRevealState(a.learningRecord.id)).toBeNull();expect(fetch).not.toHaveBeenCalled();
});
test('audio-only notes remain playable after reopen and first guest-to-account connection',async()=>{
 const guest=await f.coordinator.guest(),variant=await f.db.getFirstAsync<any>('SELECT * FROM question_variants WHERE family_id<>? LIMIT 1',[f.f.variant.family_id]);
 const {asset,handle}=await recording(guest,'local-reopen'),bytes=readFileSync(new URL(asset.file_uri));
 const result=await guest.learning.saveLocalSpokenAnswer({...question(variant),recording:handle});
 expect((await guest.learning.getInitialStoryByNote(result.note.id))?.audio_asset_id).toBe(asset.id);
 await f.reopen();const again=await f.coordinator.guest();expect((await again.learning.getAudioAssetById(asset.id)).file_uri).toBe(asset.file_uri);expect(readFileSync(new URL(asset.file_uri))).toEqual(bytes);
 const account=await f.claim();expect((await account.learning.getLearningRecordById(result.learningRecord.id)).audio_asset_id).toBe(asset.id);expect((await account.learning.getAudioAssetById(asset.id)).state).toBe('verified');
 const backup=await account.learning.captureTransfer();expect(backup.data.rows.question_learning_records.find(r=>r.id===result.learningRecord.id)).toMatchObject({answer_generation_json:'null',practice_analysis_json:'null'});
});
test('a second recording for the same task appends an answer and never replaces the first recording or a script',async()=>{
 const guest=await f.coordinator.guest(),one=await recording(guest,'local-a'),two=await recording(guest,'local-b');
 const a=await guest.learning.saveLocalSpokenAnswer({...question(f.f.variant),recording:one.handle});
 const b=await guest.learning.saveLocalSpokenAnswer({...question(f.f.variant),recording:two.handle});
 expect(a.note.id).toBe(b.note.id);expect(a.learningRecord.id).not.toBe(b.learningRecord.id);expect((await guest.learning.getAudioAssetById(one.asset.id)).state).toBe('verified');expect((await guest.learning.getAudioAssetById(two.asset.id)).state).toBe('verified');
});
test('foreign and stale handles cannot write or adopt audio in another account',async()=>{
 const guest=await f.coordinator.guest(),{handle}=await recording(guest,'local-foreign');await f.claim();await f.coordinator.logout();const other=await f.claim(accountB,'separate'),before=await f.snapshot();
 await expect(other.learning.saveLocalSpokenAnswer({...question(f.f.variant),recording:handle})).rejects.toThrow('VAULT_ACCESS_DENIED');
 await expect(guest.learning.saveLocalSpokenAnswer({...question(f.f.variant),recording:handle})).rejects.toThrow();expect(await f.snapshot()).toBe(before);
});
test('changed question snapshots and failed local writes preserve audio and roll back all partial note rows',async()=>{
 const guest=await f.coordinator.guest(),variant=await f.db.getFirstAsync<any>('SELECT * FROM question_variants WHERE family_id<>? LIMIT 1',[f.f.variant.family_id]);
 const {asset,handle}=await recording(guest,'local-rollback'),input={...question(variant),recording:handle},bytes=readFileSync(new URL(asset.file_uri));
 await expect(guest.learning.saveLocalSpokenAnswer({...input,promptSnapshot:'Wrong question'})).rejects.toThrow('LOCAL_QUESTION_CHANGED');
 jest.spyOn(repository,'saveQuestionLearningRecord').mockRejectedValueOnce(Error('EXPECTED_WRITE_FAILURE'));
 await expect(guest.learning.saveLocalSpokenAnswer(input)).rejects.toThrow('EXPECTED_WRITE_FAILURE');
 expect(await f.db.getFirstAsync('SELECT id FROM audio_assets WHERE id=?',[asset.id])).toBeNull();expect(await f.db.getFirstAsync('SELECT id FROM user_question_notes WHERE user_id=? AND family_id=?',[guest.snapshot.profileId,variant.family_id])).toBeNull();expect(readFileSync(new URL(asset.file_uri))).toEqual(bytes);
 const result=await guest.learning.saveLocalSpokenAnswer(input);expect(result.learningRecord.audio_asset_id).toBe(asset.id);
});
