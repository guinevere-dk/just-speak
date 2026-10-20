import {writeFileSync,readFileSync} from 'fs';
import {join} from 'path';
import {pathToFileURL} from 'url';
import {randomUUID} from 'crypto';
import {loadTransferReviewNote} from '../../src/accounts/transferLearningReview';
import {vaultFixture,accountA,accountB} from './fixture';
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});
afterEach(()=>f.close());
test('same-owner saved answer, script and audio reopen without changing learning rows or original bytes',async()=>{
 await f.db.runAsync('UPDATE question_learning_records SET audio_asset_id=? WHERE id=?',[f.f.audio.id,'baseline']);
 const session=await f.claim(accountA);const before=await f.snapshot(),hash=f.hash();
 const noteId=f.f.note.id;const data=await loadTransferReviewNote(session,noteId,'baseline');
 expect(data.answer?.id).toBe('baseline');expect(data.script).not.toBeNull();expect(data.audio?.file_uri).toBe(f.f.audio.file_uri);
 await session.learning.getPracticeHistory(noteId,'baseline',false);
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test('foreign account, mismatched note/record, and revoked session never disclose original audio',async()=>{
 const a=await f.claim(accountA);await expect(loadTransferReviewNote(a,'foreign-note','baseline')).rejects.toThrow('DENIED');
 await expect(loadTransferReviewNote(a,f.f.note.id,'foreign-record')).rejects.toThrow('DENIED');
 const b=await f.claim(accountB,'separate');await expect(loadTransferReviewNote(a,f.f.note.id,'baseline')).rejects.toThrow('STALE');
 await expect(loadTransferReviewNote(b,f.f.note.id,'baseline')).rejects.toThrow('DENIED');
 await expect(loadTransferReviewNote(b,f.f.note.id,null)).rejects.toThrow('DENIED');
});

test('actual synthetic transfer and registry reopen expose restored IDs and local audio without another restore',async()=>{
 const target=await vaultFixture();
 try{
   await f.db.runAsync('UPDATE question_learning_records SET audio_asset_id=? WHERE id=?',[f.f.audio.id,'baseline']);
   await f.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[readFileSync(f.original).length]);
   const source=await f.claim(accountA),destination=await target.claim(accountA,'separate');
   const captured=await source.learning.captureTransfer();
   const files=captured.audio.map(asset=>{
     const file=join(target.recordings,'transfer-'+randomUUID()+'.m4a');const bytes=readFileSync(f.original);writeFileSync(file,bytes);
     return {id:asset.id,fileUri:pathToFileURL(file).href,size:bytes.length};
   });
   await destination.learning.restoreTransfer(captured.data,'a'.repeat(64),files,randomUUID);
   const reopened=await target.reopen();const session=await reopened.login(accountA);const before=await target.snapshot();
   const rows=await session.learning.getAnswerItems();expect(rows).toHaveLength(1);expect(rows[0].id).not.toBe('baseline');
   const loaded=await loadTransferReviewNote(session,rows[0].note_id,rows[0].id);expect(loaded.audio?.file_uri).toBe(files[0].fileUri);
   await session.learning.getPracticeHistory(rows[0].note_id,rows[0].id,false);
   expect(await target.snapshot()).toBe(before);expect(target.hash()).toBe(f.hash());
 }finally{target.close();}
});
