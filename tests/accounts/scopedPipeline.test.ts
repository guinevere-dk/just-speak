import Database from 'better-sqlite3';
import { join } from 'path';
import * as beta from '../../src/services/betaParticipationService';
import { writeFileSync } from 'fs';
import { vaultFixture } from './fixture';
import { createVaultDatabase, registerScopedRecording } from '../../src/accounts/learningAccess';
import { executeLearningPipeline } from '../../src/services/learningPipelineService';
import { FakeAiQualityProvider } from '../../src/ai/adapters/fakeAiQualityProvider';
import { QuestionFamily } from '../../src/domain/types';
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>f.close());
async function input(claimed=false) {
  const session=claimed?await f.claim():await f.coordinator.guest(),asset={...f.recording('synthetic-new-answer'),category:'initial_story' as const};
  const reservation=await session.learning.beginRecordingDraft(asset.file_uri);writeFileSync(new URL(asset.file_uri),'synthetic-voice');
  const draft=await session.learning.finishRecordingDraft(reservation,asset);registerScopedRecording(session,asset,draft);
  const family=(await f.db.getFirstAsync<QuestionFamily>('SELECT * FROM question_families WHERE id=?',[f.f.variant.family_id]))!;
  return {session,db:createVaultDatabase(session),userId:session.snapshot.profileId,family,variant:f.f.variant,audioAsset:asset};
}
test('scoped new-answer pipeline commits before any completion sideeffect and keeps existing note/audio IDs',async()=>{
  const value=await input(),hash=f.hash(),provider=new FakeAiQualityProvider({simulatedLatencyMs:1});
  const result=await executeLearningPipeline({...value,providers:{transcriptionProvider:provider,answerGenerationProvider:provider}});
  expect(result.note.id).toBe(f.f.note.id);expect(result.learningRecord.audio_asset_id).toBe(value.audioAsset.id);
  expect((await f.db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM question_learning_records'))!.n).toBe(2);
  expect(f.hash()).toBe(hash);expect(await value.session.learning.getAudioAssetById(value.audioAsset.id)).toMatchObject({file_uri:value.audioAsset.file_uri});
});
test('network phase holds no registry lock; logout suppresses late provider result before generation or persistence',async()=>{
  const value=await input(),before=await f.snapshot(),provider=new FakeAiQualityProvider({simulatedLatencyMs:1});
  let started!:()=>void,release!:()=>void;
  const ready=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const transcribe=jest.fn(async request=>{started();await gate;return provider.transcribe(request);});
  const generateAnswer=jest.fn(request=>provider.generateAnswer(request));
  const request=executeLearningPipeline({...value,providers:{transcriptionProvider:{providerName:provider.providerName,transcribe},answerGenerationProvider:{providerName:provider.providerName,generateAnswer}}});
  const denied=expect(request).rejects.toThrow('VAULT_SESSION_STALE');await ready;
  const guest=await f.storage.registry.guest();expect(guest.profileId).toBe(value.userId);
  await f.coordinator.logout();release();await denied;
  expect(generateAnswer).not.toHaveBeenCalled();expect(await f.snapshot()).toBe(before);
});
test('scoped new-answer calls require explicit providers and cannot invent a fake AI result',async()=>{
  const value=await input();
  await expect(executeLearningPipeline({...value})).rejects.toThrow('VAULT_EXPLICIT_PROVIDERS_REQUIRED');
});

test('local result is committed before completion dispatch; logout during dispatch retains the account row',async()=>{
  const value=await input(true),provider=new FakeAiQualityProvider({simulatedLatencyMs:1});
  let started!:()=>void,release!:()=>void;
  const ready=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const spy=jest.spyOn(beta,'completeBetaAnswer').mockImplementation(async(_db,id)=>{
    const independent=new Database(join(f.root,'learning.sqlite'),{readonly:true});
    try{expect(independent.prepare('SELECT id FROM question_learning_records WHERE id=?').get(id)).toEqual({id});}finally{independent.close();}
    expect((await f.storage.registry.account({issuer:'synthetic-project',subject:'synthetic-account-a'}))!.profileId).toBe(value.userId);
    started();await gate;return false;
  });
  try{
    const request=executeLearningPipeline({...value,providers:{transcriptionProvider:provider,answerGenerationProvider:provider}}),denied=expect(request).rejects.toThrow('VAULT_SESSION_STALE');
    await ready;const guest=await f.coordinator.logout();release();await denied;
    expect((await f.db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM question_learning_records'))!.n).toBe(2);
    expect(await guest.learning.getAnswerItems()).toEqual([]);
  }finally{release?.();spy.mockRestore();}
});
