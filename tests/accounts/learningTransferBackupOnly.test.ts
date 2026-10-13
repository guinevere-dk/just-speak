import fs = require('fs');
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';import {join,resolve,delimiter} from 'path';import {fileURLToPath} from 'url';
import {randomUUID,createHash} from 'crypto';import {execFileSync} from 'child_process';
import {vaultFixture,accountA,accountB} from './fixture';
import {createNodeTestDatabase,NodeDatabaseAdapter} from '../../src/data/nodeDatabase';
import {openNodeVaultRegistry,NodeLocalAudioIdentity} from '../../src/accounts/nodeVaultStorage';
import {LocalVaultCoordinator} from '../../src/accounts/localVaultCoordinator';
import {TRANSFER_TABLES} from '../../src/accounts/learningTransfer';
const mockBridge:any={};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get LearningTransfer(){return mockBridge;}}}));
import {exportLocalLearning,restoreLocalLearning} from '../../src/accounts/learningTransferService';

// Real production Java cipher/codec/stage + real SQLite/scoped controller.
// SDK token checks, SAF selection, Android Os and Windows directory fsync are
// explicitly synthetic. This is not an Android/Flip5 cold-start claim.
let classes:string,classpath:string;
beforeAll(()=>{
  classes=mkdtempSync(join(tmpdir(),'verory-transfer-jvm-'));
  const jsonJar=join(process.env.USERPROFILE!,'.gradle/caches/modules-2/files-2.1/org.json/json/20180813/8566b2b0391d9d4479ea225645c6ed47ef17fe41/json-20180813.jar');
  classpath=classes+delimiter+jsonJar;
  execFileSync('javac',['-encoding','UTF-8','-cp',jsonJar,'-d',classes,...['LearningArchiveCipher.java','LearningTransferArchiveCodec.java','LearningTransferAudioStage.java'].map(n=>join('android/app/src/main/java/com/justspeak/app',n)),'tests/native/LearningTransferHost.java'],{timeout:30000});
});
afterAll(()=>rmSync(classes,{recursive:true,force:true}));
let source:Awaited<ReturnType<typeof vaultFixture>>,root:string,backup:string,recordings:string;
let db:NodeDatabaseAdapter,storage:Awaited<ReturnType<typeof openNodeVaultRegistry>>,coordinator:LocalVaultCoordinator;
let trap:jest.SpyInstance|undefined,sourceReads:number,hostReads:number,publications:number,stageCalls:number,interrupt:number;
let extraTraps:jest.SpyInstance[]=[];
const password='synthetic-backup-only-password';
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const host=(request:object)=>{
  const result=JSON.parse(execFileSync('java',['-Xmx512m','-cp',classpath,'com.justspeak.app.LearningTransferHost'],{input:JSON.stringify(request),encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}));
  hostReads+=result.sourceReadAttempts;publications+=result.newPublications??0;return result;
};
async function openTarget(){
  db=await createNodeTestDatabase(false,join(root,'learning.sqlite')) as NodeDatabaseAdapter;
  const actual=fs.fsyncSync;const sync=process.platform==='win32'?jest.spyOn(fs,'fsyncSync').mockImplementation(fd=>{if(!fs.fstatSync(fd).isDirectory())actual(fd);}):undefined;
  try{storage=await openNodeVaultRegistry(root,db,randomUUID);}finally{sync?.mockRestore();}
  coordinator=new LocalVaultCoordinator(storage.registry,new NodeLocalAudioIdentity(recordings));
}
const controller=(session:any)=>({snapshot:()=>({phase:'ready',account:{emailVerified:true},generation:1,session}),getIdToken:jest.fn(async()=>'synthetic-sdk-only')}) as any;
const fresh=async(account=accountA)=>coordinator.loginAutomatically(account,()=>{});
const configure=()=>{
  mockBridge.exportFile=async(data:string,audio:string,owner:string,secret:string)=>host({mode:'export',data,audio,owner,password:secret,sourceRoot:source.root,backup});
  mockBridge.prepareImport=async(owner:string,secret:string)=>host({mode:'prepare',owner,password:secret,backup,forbiddenSource:source.root});
  mockBridge.materializeImport=async(owner:string)=>{stageCalls++;return host({mode:'stage',owner,password,backup,forbiddenSource:source.root,targetRoot:recordings,interruptAfterPublish:interrupt});};
  mockBridge.forgetImport=async()=>{};
};
beforeEach(async()=>{
  source=await vaultFixture();root=mkdtempSync(join(tmpdir(),'verory-backup-only-'));recordings=join(root,'recordings');mkdirSync(recordings);
  backup=join(root,'synthetic.verorybackup');sourceReads=hostReads=publications=stageCalls=0;interrupt=-1;trap=undefined;
  extraTraps=[];
  await source.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[readFileSync(source.original).length]);
  await openTarget();configure();
});
afterEach(()=>{trap?.mockRestore();extraTraps.forEach(spy=>spy.mockRestore());storage.close();db.db.close();source.close();rmSync(root,{recursive:true,force:true});});
async function archiveAndBlock(){
  const session=await source.claim(accountA);
  const generated={schema_version:'1.1',status:'ready',answer:'Synthetic script',expressions:Array.from({length:6},(_,i)=>({english_expression:'synthetic phrase '+i,korean_meaning:'합성 뜻 '+i})),feedback_cards:[{title:'Synthetic',body:'Preserve this'}]};
  await source.db.runAsync("UPDATE question_learning_records SET answer_generation_json=? WHERE id='baseline'",[JSON.stringify(generated)]);
  await source.db.runAsync('INSERT INTO topic_preferences VALUES(?,?,?)',[session.snapshot.profileId,'ALL_TOPICS','[]']);
  await source.db.runAsync('INSERT INTO quality_signals VALUES(?,?,?,?,?)',['baseline',1,null,'2026-10-13','2026-10-13']);
  await source.db.runAsync('INSERT INTO practice_attempt_analyses(id,practice_attempt_id,answer_version_id,recall_transcript_raw,practice_analysis_json,status,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)',['synthetic-analysis',source.f.attempt.id,source.f.answer.id,'Synthetic recall','{"status":"ready","feedback":"preserve"}','completed','2026-10-13','2026-10-13','2026-10-13']);
  const expected=await session.learning.captureTransfer(),originalHash=hash(readFileSync(source.original));
  writeFileSync(join(process.cwd(),'scratch/learning-transfer-memory-metadata.json'),JSON.stringify(expected.data));
  await exportLocalLearning(controller(session),password);session.invalidate();
  const actual=fs.readFileSync;
  trap=jest.spyOn(fs,'readFileSync').mockImplementation(((path:any,...args:any[])=>{
    const requested=typeof path==='string'?resolve(path):path instanceof URL?fileURLToPath(path):undefined;
    if(requested?.startsWith(source.root)){sourceReads++;throw Object.assign(Error('synthetic source ENOENT'),{code:'ENOENT'});}
    return (actual as any)(path,...args);
  }) as any);
  for(const name of ['statSync','lstatSync','realpathSync'] as const){const actual=fs[name];extraTraps.push(jest.spyOn(fs,name).mockImplementation(((path:any,...args:any[])=>{
    if(typeof path==='string'&&resolve(path).startsWith(source.root)){sourceReads++;throw Object.assign(Error('synthetic source ENOENT'),{code:'ENOENT'});}
    return (actual as any)(path,...args);
  }) as any));}
  for(const name of ['getAllAsync','getFirstAsync','runAsync','execAsync'] as const)extraTraps.push(jest.spyOn(source.db,name).mockImplementation((async()=>{sourceReads++;throw Object.assign(Error('synthetic source DB ENOENT'),{code:'ENOENT'});}) as any));
  return {expected,originalHash};
}
const omit=new Set(['id','user_id','note_id','audio_asset_id','answer_version_id','session_id','practice_session_id','practice_attempt_id','attempt_id','learning_record_id','submitted_answer_id','completion_id','idempotency_key','file_uri','relative_path']);
const semantic=(rows:any[])=>rows.map(row=>JSON.stringify(Object.fromEntries(Object.entries(row).filter(([k])=>!omit.has(k)).sort(([a],[b])=>a.localeCompare(b))))).sort();

test('backup alone restores every table/audio with source ENOENT, full DB/registry reopen and duplicate suppression',async()=>{
  const {expected,originalHash}=await archiveAndBlock();const session=await fresh();
  const result=await restoreLocalLearning(controller(session),password);expect(result.repeated).toBe(false);
  const restored=await session.learning.captureTransfer();
  for(const table of TRANSFER_TABLES){expect(result.counts[table]).toBe(expected.data.rows[table].length);expect(restored.data.rows[table]).toHaveLength(expected.data.rows[table].length);expect(semantic(restored.data.rows[table])).toEqual(semantic(expected.data.rows[table]));}
  for(const file of restored.audio){expect(file.fileUri).not.toContain(source.root);expect(hash(readFileSync(fileURLToPath(file.fileUri)))).toBe(originalHash);expect(file.fileUri).toContain('transfer-');}
  expect(restored.data.rows.audio_assets[0].id).not.toBe(expected.data.rows.audio_assets[0].id);
  const snapshot=JSON.stringify(restored.data),previousFiles=readdirSync(recordings),calls=stageCalls;
  session.invalidate();storage.close();db.db.close();await openTarget();const cold=await fresh();
  expect(JSON.stringify((await cold.learning.captureTransfer()).data)).toBe(snapshot);
  expect((await restoreLocalLearning(controller(cold),password)).repeated).toBe(true);expect(stageCalls).toBe(calls);expect(readdirSync(recordings)).toEqual(previousFiles);
  expect(sourceReads).toBe(0);expect(hostReads).toBe(0);
  trap?.mockRestore();trap=undefined;expect(hash(readFileSync(source.original))).toBe(originalHash);
});

test('other account and corrupted or truncated backup are rejected before materialization/rows',async()=>{
  await archiveAndBlock();const original=readFileSync(backup),other=await fresh(accountB);
  await expect(restoreLocalLearning(controller(other),password)).rejects.toThrow();expect(stageCalls).toBe(0);
  const session=await fresh(accountA);
  for(const changed of [original.subarray(0,original.length-3),Buffer.from(original)]){
    const bytes=Buffer.from(changed);bytes[bytes.length-1]^=1;writeFileSync(backup,bytes);
    await expect(restoreLocalLearning(controller(session),password)).rejects.toThrow();expect(stageCalls).toBe(0);
  }
  writeFileSync(backup,original);await expect(restoreLocalLearning(controller(session),'wrong-synthetic-password')).rejects.toThrow();
  expect(await db.getAllAsync('SELECT * FROM user_question_notes')).toHaveLength(0);expect(readdirSync(recordings)).toHaveLength(0);expect(sourceReads+hostReads).toBe(0);
});

test('interruption after publishing an audio then after SQL writes resumes from disk without duplicate bytes or rows',async()=>{
  await archiveAndBlock();let session=await fresh();interrupt=0;
  await expect(restoreLocalLearning(controller(session),password)).rejects.toThrow();expect(await db.getAllAsync('SELECT * FROM user_question_notes')).toHaveLength(0);
  const files=readdirSync(recordings).filter(n=>n.endsWith('.m4a'));expect(files).toHaveLength(1);interrupt=-1;
  session.invalidate();storage.close();db.db.close();await openTarget();session=await fresh();
  const run=db.runAsync.bind(db);const spy=jest.spyOn(db,'runAsync').mockImplementation(async(sql,p)=>{const result=await run(sql,p);if(sql.startsWith('INSERT INTO answer_versions'))throw Error('synthetic SQL interruption');return result;});
  await expect(restoreLocalLearning(controller(session),password)).rejects.toThrow();spy.mockRestore();expect(await db.getAllAsync('SELECT * FROM user_question_notes')).toHaveLength(0);
  expect(readdirSync(recordings).filter(n=>n.endsWith('.m4a'))).toEqual(files);
  session.invalidate();storage.close();db.db.close();await openTarget();session=await fresh();
  expect((await restoreLocalLearning(controller(session),password)).repeated).toBe(false);
  expect(readdirSync(recordings).filter(n=>n.endsWith('.m4a'))).toEqual(files);expect(sourceReads+hostReads).toBe(0);
});
