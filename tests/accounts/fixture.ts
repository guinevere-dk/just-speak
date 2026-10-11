import fs = require('fs');
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { randomUUID, createHash } from 'crypto';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../../src/data/nodeDatabase';
import { recallFixture } from '../helpers/recallFixture';
import { registerAnswerScript } from '../../src/data/answerLearning';
import { LocalVaultCoordinator } from '../../src/accounts/localVaultCoordinator';
import { NodeLocalAudioIdentity, openNodeVaultRegistry } from '../../src/accounts/nodeVaultStorage';
import { AudioAsset, QuestionLearningRecord } from '../../src/domain/types';
export const accountA={issuer:'synthetic-project',subject:'synthetic-account-a'};
export const accountB={issuer:'synthetic-project',subject:'synthetic-account-b'};
// Windows Node cannot fsync a directory. This is an explicit synthetic fixture
// boundary, not a durability claim or a change to the fail-closed Node adapter.
// Actual regular-file fsync and every DB/audio operation remain real.
async function openFixtureRegistry(...args: Parameters<typeof openNodeVaultRegistry>) {
  if (process.platform !== 'win32') return openNodeVaultRegistry(...args);
  const actualSync = fs.fsyncSync;
  const directorySync = jest.spyOn(fs, 'fsyncSync').mockImplementation(fd => {
    if (!fs.fstatSync(fd).isDirectory()) actualSync(fd);
  });
  try { return await openNodeVaultRegistry(...args); }
  finally { directorySync.mockRestore(); }
}

export async function vaultFixture() {
  const root=mkdtempSync(join(tmpdir(),'verory-vault-'));
  const recordings=join(root,'recordings');mkdirSync(recordings);
  const db=await createNodeTestDatabase(false,join(root,'learning.sqlite')) as NodeDatabaseAdapter;
  const f=await recallFixture(db);
  const original=join(recordings,'original.m4a');writeFileSync(original,Buffer.from('synthetic-original-audio-bytes'));
  f.audio.file_uri=pathToFileURL(original).href;
  await db.runAsync('UPDATE audio_assets SET file_uri=? WHERE id=?',[f.audio.file_uri,f.audio.id]);
  const output={schema_version:'1.1',status:'ready',answer:'Synthetic script',expressions:[],feedback_cards:[],
    beta_evaluation:{id:'synthetic-eval-a',submission_id:'synthetic-submit-a',acknowledged:false}};
  await db.runAsync('UPDATE question_learning_records SET answer_generation_json=? WHERE id=?',[JSON.stringify(output),'baseline']);
  await registerAnswerScript(db,(await db.getFirstAsync<QuestionLearningRecord>('SELECT * FROM question_learning_records WHERE id=?',['baseline']))!);
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,?,?,?,?)',['baseline',2,'2026-10-03T00:00:00Z',null,'2026-10-03T00:00:00Z','2026-10-03T00:00:00Z']);
  let storage=await openFixtureRegistry(root,db,randomUUID);
  const audioIdentity=new NodeLocalAudioIdentity(recordings);
  let coordinator=new LocalVaultCoordinator(storage.registry,audioIdentity);
  const recording=(id:string):AudioAsset=>{
    const file=join(recordings,id+'.m4a');
    return {...f.audio,id,file_uri:pathToFileURL(file).href,relative_path:id+'.m4a'};
  };
  const claim=async(account=accountA,kind:'connect'|'separate'='connect')=>{
    const guest=await storage.registry.guest();
    const count=await storage.registry.guestRecordCount();
    return coordinator.login(account,{kind,expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:count});
  };
  const reopen=async()=>{
    coordinator.current.invalidate();storage.close();
    storage=await openFixtureRegistry(root,db,randomUUID);
    coordinator=new LocalVaultCoordinator(storage.registry,audioIdentity);
    return coordinator;
  };
  const snapshot=async()=>{
    const tables=(await db.getAllAsync<{name:string}>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name!='local_profiles' ORDER BY name")).map(t=>t.name);
    return JSON.stringify(await Promise.all(tables.map(name=>db.getAllAsync(`SELECT * FROM ${name} ORDER BY rowid`))));
  };
  return {root,recordings,db,f,original,recording,claim,reopen,snapshot,
    hash:()=>createHash('sha256').update(readFileSync(original)).digest('hex'),
    get storage(){return storage;},get coordinator(){return coordinator;},
    close:()=>{try{storage.close();}finally{db.db.close();rmSync(root,{recursive:true,force:true});}}};
}
