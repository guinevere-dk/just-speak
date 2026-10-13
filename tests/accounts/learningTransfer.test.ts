import {writeFileSync,readFileSync} from 'fs';import {join} from 'path';import {pathToFileURL} from 'url';import {randomUUID} from 'crypto';
import {vaultFixture,accountA,accountB} from './fixture';
import {restoreLearningTransfer} from '../../src/accounts/learningTransfer';
let source:Awaited<ReturnType<typeof vaultFixture>>,target:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{source=await vaultFixture();target=await vaultFixture();await source.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[readFileSync(source.original).length]);});
afterEach(()=>{source.close();target.close();});
const digest='a'.repeat(64);
async function prepared(){
  const a=await source.claim(accountA),b=await target.claim(accountA,'separate');
  const snapshot=await a.learning.captureTransfer();const files=snapshot.audio.map(asset=>{
    const file=join(target.recordings,'transfer-'+randomUUID()+'.m4a');writeFileSync(file,readFileSync(source.original));
    return {id:asset.id,fileUri:pathToFileURL(file).href,size:readFileSync(file).length};
  });return {a,b,snapshot,files};
}
test('logical export preserves source bytes, isolates rows, excludes owner paths/consent/authority and imports atomically with fresh identities',async()=>{
  const before=await source.snapshot(),hash=source.hash();const {b,snapshot,files}=await prepared();
  expect(await source.snapshot()).toBe(before);expect(source.hash()).toBe(hash);
  const text=JSON.stringify(snapshot.data);expect(text).not.toContain(source.root);expect(text).not.toContain('beta_evaluation');expect(text).not.toContain('quality_improvement_consents');
  const originalGuest=await target.snapshot();const result=await b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID);
  expect(result.repeated).toBe(false);expect(result.counts.question_learning_records).toBe(1);
  const records=await target.db.getAllAsync<any>('SELECT r.*,n.user_id FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE n.user_id=?',[b.snapshot.profileId]);
  expect(records[0].transcript_raw).toBe(snapshot.data.rows.question_learning_records[0].transcript_raw);
  expect(records[0].id).not.toBe(snapshot.data.rows.question_learning_records[0].id);
  expect(records[0].user_id).toBe(b.snapshot.profileId);
  expect(await source.snapshot()).toBe(before);expect(source.hash()).toBe(hash);
  const committed=await target.snapshot();expect((await b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).repeated).toBe(true);
  expect(await target.snapshot()).toBe(committed);expect(originalGuest).not.toBe(committed);
  await target.coordinator.logout();const other=await target.claim(accountB,'separate');
  await expect(other.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).rejects.toThrow();
});
test('corrupt references/schema/columns and transaction interruption roll back all learning rows and allow retry',async()=>{
  const {b,snapshot,files}=await prepared(),before=await target.snapshot();
  const broken=JSON.parse(JSON.stringify(snapshot.data));broken.rows.question_learning_records[0].note_id='foreign';
  await expect(b.learning.restoreTransfer(broken,digest,files,randomUUID)).rejects.toThrow();expect(await target.snapshot()).toBe(before);
  const unknown=JSON.parse(JSON.stringify(snapshot.data));unknown.rows.user_question_notes[0].credential='forbidden';
  await expect(b.learning.restoreTransfer(unknown,digest,files,randomUUID)).rejects.toThrow();expect(await target.snapshot()).toBe(before);
  await expect(b.learning.restoreTransfer({...snapshot.data,schema:9},digest,files,randomUUID)).rejects.toThrow();
  let n=0;await expect(b.learning.restoreTransfer(snapshot.data,digest,files,()=>{if(++n===3)throw Error('synthetic interruption');return randomUUID();})).rejects.toThrow();expect(await target.snapshot()).toBe(before);
  expect((await b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).repeated).toBe(false);
});
test('nonempty target and catalog mismatch never overwrite existing records',async()=>{
  const a=await source.claim(),t=await target.claim();const snapshot=await a.learning.captureTransfer(),before=await target.snapshot();
  await expect(t.learning.restoreTransfer(snapshot.data,digest,[],randomUUID)).rejects.toThrow();expect(await target.snapshot()).toBe(before);
  const empty=await target.claim(accountB,'separate');const broken=JSON.parse(JSON.stringify(snapshot.data));broken.catalog.question_variants[0].prompt_en='tampered';
  await expect(target.db.withExclusiveTransactionAsync(db=>restoreLearningTransfer(db,empty.snapshot.profileId,broken,digest,[],randomUUID,broken.owner))).rejects.toThrow('TRANSFER_CATALOG_MISMATCH');
});
test('fresh other owner cannot preview or restore even with new unclaimed audio files',async()=>{
  const {snapshot}=await prepared();const other=await target.claim(accountB,'separate'),before=await target.snapshot();
  const files=snapshot.audio.map(a=>{const path=join(target.recordings,randomUUID()+'.m4a');writeFileSync(path,readFileSync(source.original));return {...a,fileUri:pathToFileURL(path).href};});
  await expect(other.learning.previewTransfer(snapshot.data,digest)).rejects.toThrow('TRANSFER_OWNER_MISMATCH');
  await expect(other.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).rejects.toThrow('TRANSFER_OWNER_MISMATCH');
  expect(await target.snapshot()).toBe(before);
});
test('preflight always rolls back, and interruption after actual row writes resumes without duplicates',async()=>{
  const {b,snapshot,files}=await prepared(),before=await target.snapshot();
  expect((await b.learning.previewTransfer(snapshot.data,digest)).repeated).toBe(false);expect(await target.snapshot()).toBe(before);
  const run=target.db.runAsync.bind(target.db);let interrupted=false;
  const spy=jest.spyOn(target.db,'runAsync').mockImplementation(async(sql,params)=>{
    const result=await run(sql,params);if(!interrupted&&sql.startsWith('INSERT INTO answer_versions')){interrupted=true;throw Error('synthetic mid-commit interruption');}return result;
  });
  await expect(b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).rejects.toThrow();spy.mockRestore();
  expect(interrupted).toBe(true);expect(await target.snapshot()).toBe(before);
  await b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID);const committed=await target.snapshot();
  expect((await b.learning.previewTransfer(snapshot.data,digest)).repeated).toBe(true);expect(await target.snapshot()).toBe(committed);
});
test('logout during import invalidates the transaction and leaves all original rows for a fresh-session retry',async()=>{
  const {b,snapshot,files}=await prepared(),before=await target.snapshot();const run=target.db.runAsync.bind(target.db);
  let logout:Promise<unknown>|undefined;
  const spy=jest.spyOn(target.db,'runAsync').mockImplementation(async(sql,params)=>{
    const result=await run(sql,params);if(!logout&&sql.startsWith('INSERT INTO answer_versions'))logout=target.coordinator.logout();return result;
  });
  await expect(b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).rejects.toThrow('VAULT_SESSION_STALE');spy.mockRestore();await logout;
  expect(await target.snapshot()).toBe(before);const resumed=await target.claim(accountA,'separate');
  expect((await resumed.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).repeated).toBe(false);
});

test('feedback and vocabulary survive while source and reintroduced receipt fields never become authority',async()=>{
  const sourceRow=(await source.db.getFirstAsync<any>("SELECT answer_generation_json FROM question_learning_records WHERE id='baseline'"))!;
  const content={...JSON.parse(sourceRow.answer_generation_json),expressions:[{expression:'synthetic useful phrase',meaning_ko:'합성 뜻'}],feedback_cards:[{title:'Synthetic feedback',body:'Keep this meaning',subscription:{token:'must-not-transfer'}}]};
  await source.db.runAsync("UPDATE question_learning_records SET answer_generation_json=? WHERE id='baseline'",[JSON.stringify(content)]);
  const {b,snapshot,files}=await prepared();const exported=JSON.parse(String(snapshot.data.rows.question_learning_records[0].answer_generation_json));
  expect(exported.expressions).toEqual(content.expressions);expect(exported.feedback_cards[0].body).toBe('Keep this meaning');
  expect(exported.beta_evaluation).toBeUndefined();expect(exported.feedback_cards[0].subscription).toBeUndefined();
  exported.account_evaluation={receipt:'fabricated-client-only'};
  snapshot.data.rows.question_learning_records[0].answer_generation_json=JSON.stringify(exported);
  await b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID);
  const result=(await target.db.getFirstAsync<any>('SELECT r.answer_generation_json FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE n.user_id=?',[b.snapshot.profileId]))!;
  const restored=JSON.parse(result.answer_generation_json);expect(restored.expressions).toEqual(content.expressions);
  expect(restored.account_evaluation).toBeUndefined();expect(restored.feedback_cards[0].body).toBe('Keep this meaning');
});

test('durable owner reservations survive reopening after rollback, and the successful receipt survives another restart',async()=>{
  const {snapshot,files,b}=await prepared(),before=await target.snapshot();const run=target.db.runAsync.bind(target.db);
  const spy=jest.spyOn(target.db,'runAsync').mockImplementation(async(sql,params)=>{const result=await run(sql,params);if(sql.startsWith('INSERT INTO answer_versions'))throw Error('synthetic interruption');return result;});
  await expect(b.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).rejects.toThrow();spy.mockRestore();expect(await target.snapshot()).toBe(before);
  await target.reopen();const resumed=await target.claim(accountA,'separate');
  expect((await resumed.learning.restoreTransfer(snapshot.data,digest,files,randomUUID)).repeated).toBe(false);const committed=await target.snapshot();
  await target.reopen();const again=await target.claim(accountA,'separate');
  expect((await again.learning.previewTransfer(snapshot.data,digest)).repeated).toBe(true);expect(await target.snapshot()).toBe(committed);
});
