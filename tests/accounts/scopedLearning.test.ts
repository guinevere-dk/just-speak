import { writeFileSync, linkSync, symlinkSync, unlinkSync } from 'fs';
import Database from 'better-sqlite3';
import { NodeLocalAudioIdentity } from '../../src/accounts/nodeVaultStorage';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { vaultFixture, accountA, accountB } from './fixture';
import { QuestionLearningRecord } from '../../src/domain/types';
import { VaultRecordingDraft } from '../../src/accounts/contracts';

let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>f.close());
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const draftFor=async(session:import('../../src/accounts/localVaultCoordinator').VaultSession,asset:import('../../src/domain/types').AudioAsset)=>{
  const reservation=await session.learning.beginRecordingDraft(asset.file_uri);
  writeFileSync(new URL(asset.file_uri),'synthetic-'+asset.id,{flag:'wx'});
  return session.learning.finishRecordingDraft(reservation,asset);
};
async function otherVault() {
  await f.claim();await f.coordinator.logout();
  const b=await f.claim(accountB,'separate');
  const story=await b.learning.saveInitialStoryAndNote({familyId:f.f.variant.family_id,questionVariantId:f.f.variant.id,
    promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,inputType:'text',storyText:'Synthetic B private story',initialScriptContent:'Synthetic B script'});
  const record:QuestionLearningRecord={id:'synthetic-b-record',note_id:story.note.id,question_variant_id:f.f.variant.id,
    audio_asset_id:null,answer_version_id:story.answerVersion!.id,practice_session_id:null,practice_attempt_id:null,
    transcript_raw:'Synthetic B private transcript',answer_generation_json:'{"schema_version":"1.1","status":"ready","answer":"Synthetic B"}',practice_analysis_json:'',created_at:'2026-10-03T00:00:00Z',completed_at:'2026-10-03T00:00:00Z'};
  await b.learning.saveQuestionLearningRecord(record);await b.learning.registerAnswerScript(record.id);
  const recording=f.recording('synthetic-b-audio'),draft=await draftFor(b,recording);
  const attempt=await b.learning.saveAnswerPractice(record.id,story.answerVersion!.id,draft,false);
  const reading=await b.learning.getOrCreateReadingSession(story.note.id,story.answerVersion!.id);
  const a=await f.coordinator.login(accountA);
  return {a,b,story,record,attempt,reading,recording,draft};
}
test('all sensitive by-ID read/write families reject another vault; failed access leaves rows unchanged',async()=>{
  const {a,story,record,attempt,reading,recording,draft}=await otherVault(),r=a.learning;
  const before=await f.snapshot();
  const denied:(()=>Promise<unknown>)[]=[
    ()=>r.getNoteCurrentAnswer(story.note.id),()=>r.getAnswerVersionsByNote(story.note.id),()=>r.getInitialStoryByNote(story.note.id),
    ()=>r.getPracticeSummaryByNote(story.note.id),()=>r.getNotePracticeAttempts(story.note.id),()=>r.getSessionAttempts(reading.id),
    ()=>r.getLearningRecordById(record.id),()=>r.getLearningRecordForNote(f.f.note.id,record.id),()=>r.getLearningRecordsByNote(story.note.id),
    ()=>r.getLatestLearningRecordByNote(story.note.id),()=>r.getAudioAssetById(recording.id),()=>r.getSelectedAnswerScript(record.id),
    ()=>r.getDefaultPracticeScript(record.id),()=>r.getAnswerAttempts(record.id),()=>r.getPracticeHistory(story.note.id),
    ()=>r.getPracticeHistory(f.f.note.id,record.id),()=>r.getPracticeAttemptAnalysis(attempt.id),()=>r.getPracticeAttemptAnalysesForNote(story.note.id),
    ()=>r.getRecallAnalysisContext(attempt.id),()=>r.getFeedbackRevealState(record.id),()=>r.getFeedbackRevealAnswerData(record.id),
    ()=>r.startFeedbackReveal(record.id),()=>r.saveFeedbackRevealProgress(record.id,1),()=>r.completeFeedbackReveal(record.id,2),
    ()=>r.getQualitySignal(record.id),()=>r.saveQualitySignal(record.id,true,null),()=>r.prepareQualityCase(record.id),()=>r.getPracticeReportingData(record.id),
    ()=>r.createAnswerVersion(story.note.id,'Private overwrite','user_written'),()=>r.switchCurrentAnswerVersion(f.f.note.id,story.answerVersion!.id),
    ()=>r.getOrCreateReadingSession(story.note.id,story.answerVersion!.id),()=>r.getActiveReadingSession(story.note.id,story.answerVersion!.id),
    ()=>r.selectAnswerScript(record.id,story.answerVersion!.id),()=>r.addAnswerScript(record.id,'Private B change'),()=>r.registerAnswerScript(record.id),
    ()=>r.saveQuestionLearningRecord({...record,id:'cross-insert'}),()=>r.updatePracticeAttemptAnalysisStatus(attempt.id,'failed'),
    ()=>r.acknowledgeBetaCompletion(record.id,{id:'other',submission_id:'other'}),
    ()=>r.completeReadingRound({sessionId:reading.id,roundNumber:1,completionId:'cross',questionVariantId:f.f.variant.id,
      promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,answerVersionId:story.answerVersion!.id}),
    // Opaque handles are session-bound even if the foreign file exists.
    async()=>r.saveAnswerPractice('baseline',f.f.answer.id,draft,false),
  ];
  for(const call of denied)await expect(Promise.resolve().then(call)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect(await f.snapshot()).toBe(before);
  expect((await r.getAnswerItems()).map(row=>row.id)).toEqual(['baseline']);
  expect((await r.getPendingBetaCompletions()).map(row=>row.id)).toEqual(['baseline']);
  expect((await r.getSubmittedQuestions()).map(row=>row.familyId)).toEqual([f.f.variant.family_id]);
});
test('account A consent cannot prepare/upload account B case; local signals stay independently scoped and optional',async()=>{
  const {a,record}=await otherVault();
  expect((await a.learning.getQualityConsent()).text_allowed).toBe(0);
  expect(await a.learning.prepareQualityCase('baseline')).toBeNull();
  await a.learning.setQualityConsent(true,false);
  await expect(a.learning.prepareQualityCase(record.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect((await a.learning.prepareQualityCase('baseline'))!.record.id).toBe('baseline');
  expect((await a.learning.saveQualitySignal('baseline',false,'other'))!.reason_code).toBe('other');
  const guest=await f.coordinator.logout();expect((await guest.learning.getQualityConsent()).text_allowed).toBe(0);
});
test('guest practice is local, idempotent and non-AI; new guest data is never imported when A returns',async()=>{
  await f.claim();const guest=await f.coordinator.logout();
  const fetchSpy=jest.spyOn(global,'fetch').mockImplementation(async()=>{throw Error('unexpected network');});
  try {
    const story=await guest.learning.saveInitialStoryAndNote({familyId:f.f.variant.family_id,questionVariantId:f.f.variant.id,
      promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,inputType:'text',storyText:'New guest only',initialScriptContent:'Guest practice script'});
    const session=await guest.learning.getOrCreateReadingSession(story.note.id,story.answerVersion!.id);
    const params={sessionId:session.id,roundNumber:1,completionId:'synthetic-guest-complete',questionVariantId:f.f.variant.id,promptSnapshot:f.f.variant.prompt_en,
      variantVersion:f.f.variant.variant_version,answerVersionId:story.answerVersion!.id};
    const attempt=await guest.learning.completeReadingRound(params);
    expect((await guest.learning.completeReadingRound(params)).id).toBe(attempt.id);
    expect((await guest.learning.getPracticeSummaryByNote(story.note.id)).reading_count).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    const a=await f.coordinator.login(accountA);await expect(a.learning.getInitialStoryByNote(story.note.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
    expect((await (await f.coordinator.logout()).learning.getInitialStoryByNote(story.note.id))!.story_text).toBe('New guest only');
  } finally {fetchSpy.mockRestore();}
});
test('same physical file shared across owners via duplicate IDs, hardlinks or symlinks is quarantined without changing bytes',async()=>{
  const {a,story,recording}=await otherVault();
  const hash=f.hash();
  await f.db.runAsync('UPDATE audio_assets SET file_uri=? WHERE id=?',[f.f.audio.file_uri,recording.id]);
  await expect(a.learning.getAudioAssetById(f.f.audio.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const hard=join(f.recordings,'physical-alias.m4a');linkSync(f.original,hard);
  await f.db.runAsync('UPDATE audio_assets SET file_uri=? WHERE id=?',[pathToFileURL(hard).href,recording.id]);
  await expect(a.learning.getAudioAssetById(f.f.audio.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const symbolic=join(f.recordings,'symbolic-alias.m4a');symlinkSync(f.original,symbolic);
  await f.db.runAsync('UPDATE audio_assets SET file_uri=? WHERE id=?',[pathToFileURL(symbolic).href,recording.id]);
  await expect(a.learning.getPracticeHistory(f.f.note.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect(f.hash()).toBe(hash);expect(story.note.id).toBeDefined();
});
test('proven missing unrelated audio does not block healthy playback or practice; escape paths still reject',async()=>{
  const a=await f.claim();
  await f.db.runAsync('INSERT INTO audio_assets VALUES(?,?,?,?,?,?,?,?,?)',['unrelated-missing',pathToFileURL(join(f.recordings,'missing.m4a')).href,'missing.m4a',100,10,'audio/m4a','initial_story','missing','2026-10-03T00:00:00Z']);
  expect((await a.learning.getAudioAssetById(f.f.audio.id)).file_uri).toBe(f.f.audio.file_uri);
  const outside=join(f.root,'outside.m4a');writeFileSync(outside,'synthetic');
  await expect(draftFor(a,{...f.recording('inside'),file_uri:pathToFileURL(outside).href})).rejects.toThrow();
});
test('A unpublished recording cannot be adopted by B through raw, forged, old draft or re-registration; restart retains reservation',async()=>{
  const a=await f.claim(),asset=f.recording('unpublished-a'),draft=await draftFor(a,asset);
  await f.coordinator.logout();const b=await f.claim(accountB,'separate');
  const input={familyId:f.f.variant.family_id,questionVariantId:f.f.variant.id,promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,inputType:'audio' as const};
  expect(()=>b.learning.saveInitialStoryAndNote({...input,recording:draft})).toThrow('VAULT_ACCESS_DENIED');
  expect(()=>b.learning.saveInitialStoryAndNote({...input,audioAsset:asset} as any)).toThrow('VAULT_ACCESS_DENIED');
  expect(()=>b.learning.saveInitialStoryAndNote({...input,recording:{kind:'vault_recording_draft'} as VaultRecordingDraft})).toThrow('VAULT_ACCESS_DENIED');
  await expect(draftFor(b,asset)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const restarted=await f.reopen(),b2=await restarted.login(accountB);
  await expect(draftFor(b2,asset)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const a2=await restarted.login(accountA);await expect(draftFor(a2,asset)).rejects.toThrow('VAULT_ACCESS_DENIED');
});
test('account requests, uploads and late failures cannot publish after logout',async()=>{
  const a=await f.claim();let release!:(value:string)=>void;
  const pending=new Promise<string>(resolve=>{release=resolve;});let signal!:AbortSignal;
  const cancel=jest.fn(),publish=jest.fn();
  const request=a.request(async(s,track)=>{signal=s;track(cancel);return pending;});
  const rejected=expect(request).rejects.toThrow('VAULT_SESSION_STALE');
  await f.coordinator.logout();expect(signal.aborted).toBe(true);expect(cancel).toHaveBeenCalledTimes(1);
  release('A late private response');await rejected;expect(()=>a.publish(publish)).toThrow('VAULT_SESSION_STALE');expect(publish).not.toHaveBeenCalled();
  let fail!:(error:Error)=>void;const b=await f.claim(accountB,'separate');
  const lateFailure=b.request(()=>new Promise((_resolve,reject)=>{fail=reject;}));const denied=expect(lateFailure).rejects.toThrow('VAULT_SESSION_STALE');
  await f.coordinator.login(accountA);fail(Error('late error containing old data'));await denied;
});
test('logout during post-callback transaction completion suppresses a stale read result',async()=>{
  const a=await f.claim();const original=f.db.withExclusiveTransactionAsync.bind(f.db);
  let completed!:()=>void,release!:()=>void;
  const ready=new Promise<void>(resolve=>{completed=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const spy=jest.spyOn(f.db,'withExclusiveTransactionAsync').mockImplementationOnce(async action=>{
    const value=await original(action);completed();await gate;return value;
  });
  const read=a.learning.getLocalProfile(),denied=expect(read).rejects.toThrow('VAULT_SESSION_STALE');
  await ready;const logout=f.coordinator.logout();await tick();release();await denied;await logout;spy.mockRestore();
});
test('logout during a write rolls back the transaction and cannot change the new guest cache',async()=>{
  const a=await f.claim(),before=await f.snapshot();
  const original=f.db.runAsync.bind(f.db);let started!:()=>void,release!:()=>void;
  const ready=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const spy=jest.spyOn(f.db,'runAsync').mockImplementationOnce(async(sql,params)=>{
    const result=await original(sql,params);started();await gate;return result;
  });
  const write=a.learning.saveQualitySignal('baseline',true,null),denied=expect(write).rejects.toThrow('VAULT_SESSION_STALE');
  await ready;const logout=f.coordinator.logout();await tick();release();await denied;
  const guest=await logout;spy.mockRestore();expect(await f.snapshot()).toBe(before);expect(await guest.learning.getAnswerItems()).toEqual([]);
});
test('deleted draft inode reuse at a new path is safe while a live unsaved alias stays reserved to A',async()=>{
  const a=await f.claim(),old=f.recording('old-a-draft');await draftFor(a,old);
  const live=f.recording('live-a-draft');await draftFor(a,live);
  unlinkSync(new URL(old.file_uri));
  const b=await f.claim(accountB,'separate');
  const fresh=f.recording('new-b-draft'),identity=new NodeLocalAudioIdentity(f.recordings);
  const reservation=await b.learning.beginRecordingDraft(fresh.file_uri);writeFileSync(new URL(fresh.file_uri),'synthetic-new-b');
  // Simulate the OS reusing the former inode; no recording bytes are rewritten.
  const native=new Database(f.storage.registryPath);
  native.prepare('UPDATE vault_recording_owners SET file_identity=? WHERE file_uri=?').run(await identity.identity(fresh.file_uri),old.file_uri);native.close();
  expect(await b.learning.finishRecordingDraft(reservation,fresh)).toEqual({kind:'vault_recording_draft'});
  const alias=join(f.recordings,'unsaved-a-alias.m4a');linkSync(new URL(live.file_uri),alias);
  await expect(draftFor(b,{...live,id:'foreign-alias',file_uri:pathToFileURL(alias).href})).rejects.toThrow('VAULT_ACCESS_DENIED');
});
test('URI reserved before recording starts remains A-owned if its file appears only after logout',async()=>{
  const a=await f.claim(),uri=pathToFileURL(join(f.recordings,'late-a-recording.m4a')).href;
  const reservation=await a.learning.beginRecordingDraft(uri);
  await f.coordinator.logout();const b=await f.claim(accountB,'separate');
  writeFileSync(new URL(uri),'synthetic late recorded bytes');
  const asset={...f.f.audio,id:'late-a-recording',file_uri:uri};
  await expect(a.learning.finishRecordingDraft(reservation,asset)).rejects.toThrow('VAULT_SESSION_STALE');
  await expect(draftFor(b,asset)).rejects.toThrow('VAULT_ACCESS_DENIED');
});
test('recorder start denies existing own/foreign legacy bytes and a published missing path before any overwrite',async()=>{
  const a=await f.claim(),hash=f.hash();
  await expect(a.learning.beginRecordingDraft(f.f.audio.file_uri)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const missing=pathToFileURL(join(f.recordings,'published-missing.m4a')).href;
  await f.db.runAsync('INSERT INTO audio_assets VALUES(?,?,?,?,?,?,?,?,?)',['published-missing',missing,'published-missing.m4a',10,10,'audio/m4a','initial_story','missing','2026-10-03T00:00:00Z']);
  await f.coordinator.logout();const b=await f.claim(accountB,'separate');
  await expect(b.learning.beginRecordingDraft(f.f.audio.file_uri)).rejects.toThrow('VAULT_ACCESS_DENIED');
  await expect(b.learning.beginRecordingDraft(missing)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect(f.hash()).toBe(hash);
});
test('finished A draft cannot be replaced with an alias of B unsaved reserved audio before save',async()=>{
  const a=await f.claim();await f.coordinator.logout();const b=await f.claim(accountB,'separate');
  const bAsset=f.recording('reserved-unsaved-b');await draftFor(b,bAsset);
  const a2=await f.coordinator.login(accountA),aAsset=f.recording('ready-a'),aDraft=await draftFor(a2,aAsset);
  unlinkSync(new URL(aAsset.file_uri));linkSync(new URL(bAsset.file_uri),new URL(aAsset.file_uri));
  const before=await f.snapshot();
  await expect(a2.learning.saveAnswerPractice('baseline',f.f.answer.id,aDraft,false)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect(await f.snapshot()).toBe(before);expect(a.snapshot.profileId).toBe(a2.snapshot.profileId);
});

test('published audio readers reject foreign unsaved reservations and physical aliases without changing original bytes',async()=>{
  await f.claim();const hash=f.hash();await f.coordinator.logout();
  const b=await f.claim(accountB,'separate'),bAsset=f.recording('unsaved-reader-b');await draftFor(b,bAsset);
  const a=await f.coordinator.login(accountA);
  expect((await a.learning.getAudioAssetById(f.f.audio.id)).file_uri).toBe(f.f.audio.file_uri);
  const hard=join(f.recordings,'reader-hard-alias.m4a');linkSync(new URL(bAsset.file_uri),hard);
  const symbolic=join(f.recordings,'reader-symbolic-alias.m4a');symlinkSync(new URL(bAsset.file_uri),symbolic);
  for(const uri of [bAsset.file_uri,pathToFileURL(hard).href,pathToFileURL(symbolic).href]){
    await f.db.runAsync('UPDATE audio_assets SET file_uri=? WHERE id=?',[uri,f.f.audio.id]);
    await expect(a.learning.getAudioAssetById(f.f.audio.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
    await expect(a.learning.getPracticeHistory(f.f.note.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  }
  expect(f.hash()).toBe(hash);
});
