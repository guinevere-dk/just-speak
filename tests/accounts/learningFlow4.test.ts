import {writeFileSync,readFileSync} from 'fs';
import {createHash} from 'crypto';
import Database from 'better-sqlite3';
import {vaultFixture,accountA,accountB} from './fixture';
import {NodeDatabaseAdapter} from '../../src/data/nodeDatabase';
import {LocalVaultRegistry} from '../../src/accounts/localVaultRegistry';
import {NodeVaultMarker} from '../../src/accounts/nodeVaultStorage';
import {FakeAiQualityProvider} from '../../src/ai/adapters/fakeAiQualityProvider';
import {exportLocalLearning,verifyLocalLearning,readLocalBackupStatus} from '../../src/accounts/learningTransferService';
const mockBridge={exportFile:jest.fn(),prepareImport:jest.fn(),verifyImportSources:jest.fn(),forgetImport:jest.fn(async()=>{}),fingerprintSources:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{LearningTransfer:mockBridge}}));
let f:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{jest.clearAllMocks();f=await vaultFixture();await f.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[readFileSync(f.original).length]);});afterEach(()=>f.close());
async function recording(session:any,id:string,category='practice_speaking'){
 const asset=f.recording(id);asset.category=category as any;const reservation=await session.learning.beginRecordingDraft(asset.file_uri),bytes=Buffer.from('synthetic-local-recording-'+id);writeFileSync(new URL(asset.file_uri),bytes,{flag:'wx'});asset.file_size_bytes=bytes.length;
 return {asset,handle:await session.learning.finishRecordingDraft(reservation,asset)};
}
function ports(session:any){let stored:any=null;const state={phase:'ready',generation:1,session,account:{emailVerified:true}},controller={snapshot:()=>state,getIdToken:jest.fn(async()=> 'synthetic-token-only')};
 mockBridge.fingerprintSources.mockImplementation(async(data:string,assets:string)=>{const hash=createHash('sha256').update(data);for(const a of JSON.parse(assets))hash.update(readFileSync(new URL(a.fileUri)));return hash.digest('hex');});
 mockBridge.exportFile.mockImplementation(async(data:string,assets:string)=>{stored={data,files:JSON.parse(assets).map((a:any)=>({id:a.id,bytes:Buffer.from(readFileSync(new URL(a.fileUri)))}))};return true;});
 mockBridge.prepareImport.mockImplementation(async()=>({data:stored.data,digest:'d'.repeat(64)}));
 mockBridge.verifyImportSources.mockImplementation(async(assets:string)=>JSON.parse(assets).every((a:any)=>readFileSync(new URL(a.fileUri)).equals(stored.files.find((p:any)=>p.id===a.id).bytes)));
 return controller as any;
}
test('reading progress reopens the exact session, coalesces a duplicate completion and moves from ten to a new round without altering prior attempts',async()=>{
 let session=await f.claim();expect(await session.learning.getReadingProgress('baseline',f.f.answer.id)).toMatchObject({completed:0,finished:false});let firstSession='';
 for(let i=1;i<=10;i++){const r=await recording(session,'read-'+i);const attempt=await session.learning.saveAnswerPractice('baseline',f.f.answer.id,r.handle,true);if(i===1)firstSession=attempt.session_id;
  if(i===3){await session.learning.saveAnswerPractice('baseline',f.f.answer.id,r.handle,true);await f.reopen();session=await f.coordinator.login(accountA);}
  expect(await session.learning.getReadingProgress('baseline',f.f.answer.id)).toMatchObject({sessionId:firstSession,completed:i,finished:i===10});
 }
 const last=await recording(session,'read-11');await session.learning.saveAnswerPractice('baseline',f.f.answer.id,last.handle,true);const progress=await session.learning.getReadingProgress('baseline',f.f.answer.id);expect(progress.completed).toBe(1);expect(progress.sessionId).not.toBe(firstSession);
 const spoken=await recording(session,'unassisted');await session.learning.saveAnswerPractice('baseline',f.f.answer.id,spoken.handle,false);expect((await session.learning.getReadingProgress('baseline',f.f.answer.id)).completed).toBe(1);
 expect((await session.learning.getAnswerItems()).find((r:any)=>r.id==='baseline')).toMatchObject({reading_count:11,speaking_count:1});
});
test('explicit same-question submission appends to its original note and preserves original story, chosen baseline, previous answer, attempts and audio',async()=>{
 const session=await f.claim(),task=await session.learning.getAnswerTaskContext('baseline'),hash=f.hash();
 const before=await Promise.all(['initial_stories','note_current_answers','practice_attempts'].map(table=>f.db.getAllAsync('SELECT * FROM '+table)));
 const baseline=await session.learning.getLearningRecordForNote(f.f.note.id,'baseline');const r=await recording(session,'additional-answer','initial_story');
 const fake=new FakeAiQualityProvider({simulatedLatencyMs:0,customTranscript:'A new synthetic answer to the same task.'});const result=await session.learning.executeNewAnswer({family:task.family,variant:task.variant,recording:r.handle,providers:{transcriptionProvider:fake,answerGenerationProvider:fake}});
 expect(result.note.id).toBe(f.f.note.id);expect(result.learningRecord.id).toBe('learning_additional-answer');expect(await session.learning.getLearningRecordForNote(f.f.note.id,'baseline')).toEqual(baseline);
 expect(await Promise.all(['initial_stories','note_current_answers','practice_attempts'].map(table=>f.db.getAllAsync('SELECT * FROM '+table)))).toEqual(before);expect(f.hash()).toBe(hash);expect(await session.learning.getAnswerItems()).toHaveLength(2);
});
test('another account cannot inspect learning progress, re-answer context or backup receipts, and stale sessions cannot publish a backup',async()=>{
 const a=await f.claim();await a.learning.recordBackupSaved('a'.repeat(64));const b=await f.claim(accountB,'separate');expect(await b.learning.readBackupState()).toBeNull();await expect(b.learning.getReadingProgress('baseline',f.f.answer.id)).rejects.toThrow('VAULT_ACCESS_DENIED');await expect(b.learning.getAnswerTaskContext('baseline')).rejects.toThrow('VAULT_ACCESS_DENIED');await expect(a.learning.recordBackupSaved('b'.repeat(64))).rejects.toThrow();
});
test('backup save and verified reopen are separate, survive restart, and every later save clears its verification',async()=>{
 let session=await f.claim(),controller=ports(session);expect((await readLocalBackupStatus(controller)).state).toBe('never');expect(mockBridge.fingerprintSources).not.toHaveBeenCalled();
 expect((await exportLocalLearning(controller,'synthetic-archive-password')).statusRecorded).toBe(true);expect((await readLocalBackupStatus(controller)).state).toBe('saved');expect((await session.learning.readBackupState())?.verified_at).toBeNull();
 expect((await verifyLocalLearning(controller,'synthetic-archive-password')).statusRecorded).toBe(true);expect((await readLocalBackupStatus(controller)).state).toBe('verified');await f.reopen();session=await f.coordinator.login(accountA);controller=ports(session);expect((await readLocalBackupStatus(controller)).state).toBe('verified');
 await exportLocalLearning(controller,'synthetic-archive-password');expect((await readLocalBackupStatus(controller)).state).toBe('saved');expect((await session.learning.readBackupState())?.verified_at).toBeNull();
 const task=await session.learning.getAnswerTaskContext('baseline'),draft=await recording(session,'backup-excluded','initial_story');await session.learning.prepareNewAnswer({family:task.family,variant:task.variant,recording:draft.handle});expect((await readLocalBackupStatus(controller)).excludedRecordings).toBe(1);
 const raw=new Database(f.storage.registryPath);try{expect(JSON.stringify(raw.prepare('SELECT * FROM vault_backups').all())).not.toContain('Original typed');expect(JSON.stringify(raw.prepare('SELECT * FROM vault_backups').all())).not.toContain('file:');}finally{raw.close();}
});
test('logical edits and same-length audio byte edits require a new backup while counts stay unchanged',async()=>{
 const session=await f.claim(),controller=ports(session);await exportLocalLearning(controller,'synthetic-archive-password');await verifyLocalLearning(controller,'synthetic-archive-password');
 const original=readFileSync(f.original),changed=Buffer.from(original);changed[0]^=1;writeFileSync(f.original,changed);expect((await readLocalBackupStatus(controller)).state).toBe('changed');writeFileSync(f.original,original);expect((await readLocalBackupStatus(controller)).state).toBe('verified');
 await f.db.runAsync('UPDATE answer_versions SET content=content||? WHERE id=?',[' extra',f.f.answer.id]);expect((await readLocalBackupStatus(controller)).state).toBe('changed');
});
test('a successful file save is not reported as a failed export when receipt storage fails',async()=>{
 const session=await f.claim(),controller=ports(session);const failure=jest.spyOn(session.learning,'recordBackupSaved').mockRejectedValueOnce(Error('SYNTHETIC_STORAGE_FULL'));
 try{expect(await exportLocalLearning(controller,'synthetic-archive-password')).toEqual({statusRecorded:false});expect(mockBridge.exportFile).toHaveBeenCalledTimes(1);expect(await session.learning.readBackupState()).toBeNull();}finally{failure.mockRestore();}
});
test('a late reopen verification cannot mark an intervening new save verified',async()=>{
 const session=await f.claim();await session.learning.recordBackupSaved('a'.repeat(64));const receipt=(await session.learning.readBackupState())!;await session.learning.recordBackupSaved('b'.repeat(64));await expect(session.learning.recordBackupVerified('a'.repeat(64),'d'.repeat(64),receipt.revision)).rejects.toThrow('BACKUP_STATE_CHANGED');expect((await session.learning.readBackupState())?.verified_at).toBeNull();
});
test.each([false,true])('metadata v2 upgrade retains pending work, learning DB8 and audio with interrupted rollback=%s',async interrupt=>{
 const session=await f.claim(),r=await recording(session,'upgrade-pending','initial_story'),task=await session.learning.getAnswerTaskContext('baseline');await session.learning.prepareNewAnswer({family:task.family,variant:task.variant,recording:r.handle});const before=await f.snapshot(),hash=f.hash();
 const metadata=new Database(f.storage.registryPath),adapter=new NodeDatabaseAdapter(metadata);metadata.exec('DROP TABLE vault_backups; PRAGMA user_version=2;');const pending=metadata.prepare('SELECT * FROM vault_submissions').all();const real=adapter.execAsync.bind(adapter);const spy=jest.spyOn(adapter,'execAsync').mockImplementation(async sql=>{if(interrupt&&sql==='PRAGMA user_version=3;')throw Error('SYNTHETIC_V3_CUT');return real(sql);});
 try{const open=()=>LocalVaultRegistry.open(adapter,f.db,new NodeVaultMarker(f.storage.markerPath),()=> 'unused-new-id');if(interrupt){await expect(open()).rejects.toThrow('SYNTHETIC_V3_CUT');expect(metadata.pragma('user_version',{simple:true})).toBe(2);expect(metadata.prepare("SELECT name FROM sqlite_master WHERE name='vault_backups'").get()).toBeUndefined();spy.mockRestore();}await open();expect(metadata.pragma('user_version',{simple:true})).toBe(3);expect(metadata.prepare('SELECT * FROM vault_submissions').all()).toEqual(pending);expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);}finally{spy.mockRestore();metadata.close();}
});

test('an audio edit immediately after byte verification never becomes the verified backup fingerprint',async()=>{
 const session=await f.claim(),controller=ports(session);await exportLocalLearning(controller,'synthetic-archive-password');
 const compare=mockBridge.verifyImportSources.getMockImplementation()!;
 mockBridge.verifyImportSources.mockImplementationOnce(async(assets:string)=>{const matches=await compare(assets);const changed=Buffer.from(readFileSync(f.original));changed[0]^=1;writeFileSync(f.original,changed);return matches;});
 await verifyLocalLearning(controller,'synthetic-archive-password');expect((await readLocalBackupStatus(controller)).state).toBe('changed');
});
