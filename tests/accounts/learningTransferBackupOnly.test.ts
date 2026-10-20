import fs = require('fs');
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';import {join,resolve,delimiter} from 'path';import {fileURLToPath} from 'url';
import {randomUUID,createHash} from 'crypto';import {execFileSync,spawn} from 'child_process';
import {vaultFixture,accountA,accountB} from './fixture';
import {createNodeTestDatabase,NodeDatabaseAdapter} from '../../src/data/nodeDatabase';
import {openNodeVaultRegistry,NodeLocalAudioIdentity} from '../../src/accounts/nodeVaultStorage';
import {LocalVaultCoordinator} from '../../src/accounts/localVaultCoordinator';
import {TRANSFER_TABLES} from '../../src/accounts/learningTransfer';
import {TransferWorkspaceController} from '../../src/accounts/transferWorkspaceController';
import type {AuthProvider} from '../../src/accounts/authProvider';
import {recallFixture} from '../helpers/recallFixture';
import {pathToFileURL} from 'url';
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
  execFileSync('javac',['-encoding','UTF-8','-cp',jsonJar,'-d',classes,...['LearningArchiveCipher.java','LearningTransferArchiveCodec.java','LearningTransferAudioStage.java','LearningStreamingCipher.java','LearningStreamingArchive.java','LearningStreamingAudioStage.java'].map(n=>join('android/app/src/main/java/com/justspeak/app',n)),'tests/native/LearningTransferHost.java','tests/native/LearningStreamingCheck.java'],{timeout:30000});
});
afterAll(()=>rmSync(classes,{recursive:true,force:true}));
let source:Awaited<ReturnType<typeof vaultFixture>>,root:string,backup:string,recordings:string;
let db:NodeDatabaseAdapter,storage:Awaited<ReturnType<typeof openNodeVaultRegistry>>,coordinator:LocalVaultCoordinator;
let trap:jest.SpyInstance|undefined,sourceReads:number,hostReads:number,publications:number,stageCalls:number,interrupt:number;
let extraTraps:jest.SpyInstance[]=[];
const password='synthetic-backup-only-password';
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const host=(request:object)=>{
  const result=JSON.parse(execFileSync('java',['-Xmx512m','-cp',classpath,'com.justspeak.app.LearningTransferHost'],{input:JSON.stringify(request),encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']}));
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
  mockBridge.exportFile=async(data:string,audio:string,owner:string,secret:string)=>host({mode:'export',data,audio,owner,password:secret,sourceRoot:source.root,backup}).saved===true;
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
const workspace=(mode:'backup'|'restore',sourceSide=false)=>{
  const account={...accountA,email:null,emailVerified:true};
  const authFactory=jest.fn(()=>({configured:async()=>true,current:async()=>account,currentIdentity:async()=>account,getIdToken:async()=>'synthetic-sdk-only'}) as AuthProvider);
  // Handle lifetime belongs to this host fixture. Controller teardown is still
  // real, but deliberately cannot close another harness's SQLite connection.
  const storageFactory=jest.fn(async()=>({registry:sourceSide?source.storage.registry:storage.registry,coordinator:sourceSide?source.coordinator:coordinator,close:async()=>{}}));
  const value=new TransferWorkspaceController({auth:authFactory,storage:storageFactory,observe:async()=>()=>{}},mode);
  return {value,authFactory,storageFactory};
};
const ready=async(value:TransferWorkspaceController,kind:'connect'|'separate'|'existing')=>{
  await value.authenticate('current',true);await value.prepareLocal(true);await value.chooseLocal(kind,true);expect(value.view().step).toBe('ready');
};
async function archiveAndBlock(useWorkspace=false){
  const selected=useWorkspace?workspace('backup',true):undefined;
  if(selected){expect(selected.authFactory).not.toHaveBeenCalled();expect(selected.storageFactory).not.toHaveBeenCalled();await ready(selected.value,'connect');}
  const session=selected?selected.value.snapshot().session!:await source.claim(accountA);
  const generated={schema_version:'1.1',status:'ready',answer:'Synthetic script',expressions:Array.from({length:6},(_,i)=>({english_expression:'synthetic phrase '+i,korean_meaning:'합성 뜻 '+i})),feedback_cards:[{title:'Synthetic',body:'Preserve this'}]};
  await source.db.runAsync("UPDATE question_learning_records SET answer_generation_json=? WHERE id='baseline'",[JSON.stringify(generated)]);
  await source.db.runAsync('INSERT INTO topic_preferences VALUES(?,?,?)',[session.snapshot.profileId,'ALL_TOPICS','[]']);
  await source.db.runAsync('INSERT INTO quality_signals VALUES(?,?,?,?,?)',['baseline',1,null,'2026-10-13','2026-10-13']);
  await source.db.runAsync('INSERT INTO practice_attempt_analyses(id,practice_attempt_id,answer_version_id,recall_transcript_raw,practice_analysis_json,status,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)',['synthetic-analysis',source.f.attempt.id,source.f.answer.id,'Synthetic recall','{"status":"ready","feedback":"preserve"}','completed','2026-10-13','2026-10-13','2026-10-13']);
  const expected=await session.learning.captureTransfer(),originalHash=hash(readFileSync(source.original));
  writeFileSync(join(process.cwd(),'scratch/learning-transfer-memory-metadata.json'),JSON.stringify(expected.data));
  await exportLocalLearning(selected?.value??controller(session),password);session.invalidate();selected?.value.dispose();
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

test('two isolated synthetic namespaces retain originals and guest data through real workspace restore, interrupted restart and replay',async()=>{
  const originalNote=await source.db.getFirstAsync('SELECT * FROM user_question_notes WHERE id=?',[source.f.note.id]);
  const {originalHash}=await archiveAndBlock(true);
  // An unrelated synthetic guest stays in the target namespace. A restore
  // binds a separate empty account instead of claiming or overwriting it.
  const guest=await recallFixture(db),guestFile=join(recordings,'guest-sentinel.m4a');
  writeFileSync(guestFile,Buffer.from('synthetic-target-guest-audio'));
  await db.runAsync('UPDATE audio_assets SET file_uri=?,file_size_bytes=? WHERE id=?',[pathToFileURL(guestFile).href,readFileSync(guestFile).length,guest.audio.id]);
  const guestRow=await db.getFirstAsync('SELECT * FROM user_question_notes WHERE id=?',[guest.note.id]);
  const selected=workspace('restore');
  expect(selected.authFactory).not.toHaveBeenCalled();expect(selected.storageFactory).not.toHaveBeenCalled();
  await ready(selected.value,'separate');expect(selected.value.view()).toMatchObject({notes:0,guestCount:1});
  interrupt=0;await expect(restoreLocalLearning(selected.value,password)).rejects.toThrow();
  expect(stageCalls).toBe(1);
  expect(readdirSync(recordings).filter(name=>/^transfer-.*\.m4a$/.test(name))).toHaveLength(1);
  expect(await db.getAllAsync('SELECT * FROM user_question_notes WHERE user_id=?',[selected.value.snapshot().session!.snapshot.profileId])).toHaveLength(0);
  selected.value.dispose();storage.close();db.db.close();interrupt=-1;await openTarget();
  const cold=workspace('restore');await ready(cold.value,'existing');
  const result=await restoreLocalLearning(cold.value,password);expect(result.repeated).toBe(false);
  const scoped=await cold.value.snapshot().session!.learning.captureTransfer();expect(scoped.data.rows.user_question_notes).toHaveLength(1);
  expect(scoped.data.rows.user_question_notes[0].id).not.toBe(source.f.note.id);
  expect(hash(readFileSync(fileURLToPath(scoped.audio[0].fileUri)))).toBe(originalHash);
  expect(await db.getFirstAsync('SELECT * FROM user_question_notes WHERE id=?',[guest.note.id])).toEqual(guestRow);
  expect(readFileSync(guestFile).toString()).toBe('synthetic-target-guest-audio');
  const files=readdirSync(recordings),calls=stageCalls;
  expect((await restoreLocalLearning(cold.value,password)).repeated).toBe(true);
  expect(stageCalls).toBe(calls);expect(readdirSync(recordings)).toEqual(files);expect(sourceReads+hostReads).toBe(0);
  cold.value.dispose();trap?.mockRestore();trap=undefined;extraTraps.forEach(spy=>spy.mockRestore());extraTraps=[];
  expect(hash(readFileSync(source.original))).toBe(originalHash);
  // Account binding and the intentionally enriched export fixtures can change
  // metadata; original personal-content stand-ins and bytes stay present.
  expect(await source.db.getFirstAsync('SELECT * FROM user_question_notes WHERE id=?',[source.f.note.id])).toEqual(originalNote);
});

test('streaming cipher authenticates complete order/end and archive bounds',()=>{
  const result=JSON.parse(execFileSync('java',['-Xmx96m','-cp',classpath,'com.justspeak.app.LearningStreamingCheck'],{encoding:'utf8',timeout:30_000}));
  expect(result.passed).toBe(18);writeFileSync('scratch/transfer-streaming-format-checks.json',JSON.stringify(result,null,2));
});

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

test('quarantine changed after full authentication is rejected before public audio or SQL commit',async()=>{
  await archiveAndBlock();const session=await fresh();
  mockBridge.materializeImport=async(owner:string)=>host({mode:'stage',owner,password,backup,forbiddenSource:source.root,targetRoot:recordings,tamperQuarantine:true});
  await expect(restoreLocalLearning(controller(session),password)).rejects.toThrow();
  expect(readdirSync(recordings).filter(n=>n.endsWith('.m4a'))).toHaveLength(0);
  expect(await db.getAllAsync('SELECT * FROM user_question_notes')).toHaveLength(0);
  expect(sourceReads+hostReads).toBe(0);
});

test('12MiB streamed audio and large logical DB restore while native metadata remains held in a 128MiB JVM',async()=>{
  writeFileSync(source.original,Buffer.alloc(8*1024*1024,3));
  await source.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[8*1024*1024]);
  const second=source.recording('synthetic_second'),secondPath=fileURLToPath(second.file_uri);writeFileSync(secondPath,Buffer.alloc(4*1024*1024,7));
  const row:any=await source.db.getFirstAsync('SELECT * FROM audio_assets');Object.assign(row,{id:second.id,file_uri:second.file_uri,relative_path:second.relative_path,file_size_bytes:4*1024*1024});
  const columns=Object.keys(row);await source.db.runAsync(`INSERT INTO audio_assets(${columns.join(',')}) VALUES(${columns.map(()=>'?').join(',')})`,Object.values(row) as any);
  await source.db.runAsync("UPDATE question_learning_records SET audio_asset_id=? WHERE id='baseline'",[second.id]);
  await source.db.runAsync('UPDATE initial_stories SET story_text=?',['s'.repeat(3.5*1024*1024)]);
  const expected=await archiveAndBlock(),session=await fresh();
  let processHeld:ReturnType<typeof spawn>|undefined,metric:any,completed:Promise<void>|undefined;
  mockBridge.materializeImport=async(owner:string)=>{
    stageCalls++;const child=spawn('java',['-Xmx128m','-XX:-CompactStrings','-cp',classpath,'com.justspeak.app.LearningTransferHost'],{stdio:['pipe','pipe','pipe']});processHeld=child;
    let buffer='',stderr='',first=true;child.stdout!.setEncoding('utf8');child.stderr!.setEncoding('utf8');child.stderr!.on('data',chunk=>stderr+=chunk);
    completed=new Promise<void>((yes,no)=>child.once('close',code=>code===0?yes():no(Error('synthetic held JVM exit '+code+' '+stderr))));completed.catch(()=>{});
    const ready=new Promise<any>((yes,no)=>{
      child.once('error',no);child.once('close',code=>{if(first)no(Error('synthetic held JVM early exit '+code+' '+stderr));});
      child.stdout!.on('data',chunk=>{buffer+=chunk;let index:number;
        while((index=buffer.indexOf('\n'))>=0){const value=JSON.parse(buffer.slice(0,index));buffer=buffer.slice(index+1);if(first){first=false;hostReads+=value.sourceReadAttempts;publications+=value.newPublications;yes(value);}else metric=value;}
      });
    });
    child.stdin!.write(JSON.stringify({mode:'stageHold',owner,password,backup,forbiddenSource:source.root,targetRoot:recordings})+'\n');return ready;
  };
  mockBridge.forgetImport=async()=>{if(processHeld){processHeld.stdin!.end('COMMIT_FINISHED\n');await completed;}};
  const baselineGcAvailable=typeof global.gc==='function';if(baselineGcAvailable)global.gc!();
  const baseline=process.memoryUsage();let peak=baseline.heapUsed,external=baseline.external;
  const sample=()=>{const memory=process.memoryUsage();peak=Math.max(peak,memory.heapUsed);external=Math.max(external,memory.external);};
  const timer=setInterval(sample,5);
  const sqlProbes=['runAsync','getAllAsync','getFirstAsync','execAsync'].map(name=>{
    const original=(db as any)[name].bind(db);return jest.spyOn(db as any,name).mockImplementation((async(...args:any[])=>{sample();const result=await original(...args);sample();return result;}) as any);
  });
  try{
    const result=await restoreLocalLearning(controller(session),password);sample();
    sqlProbes.forEach(probe=>probe.mockRestore());clearInterval(timer);
    const postOperationUsedHeapBytes=process.memoryUsage().heapUsed;if(baselineGcAvailable)global.gc!();
    const postGcRetainedHeapUsedBytes=process.memoryUsage().heapUsed;
    expect(result.repeated).toBe(false);expect(metric.nativeOpenedHeldAcrossDbCommit).toBe(true);expect(metric.heapMaxBytes).toBe(128*1024*1024);
    expect(sourceReads+hostReads+metric.sourceReadAttempts).toBe(0);
    expect((await session.learning.captureTransfer()).data.rows.initial_stories[0].story_text).toBe(expected.expected.data.rows.initial_stories[0].story_text);
    const restored=await db.getAllAsync<{file_uri:string;file_size_bytes:number}>('SELECT file_uri,file_size_bytes FROM audio_assets');expect(restored.map(r=>r.file_size_bytes).sort((a,b)=>a-b)).toEqual([4*1024*1024,8*1024*1024]);
    for(const audio of restored)expect(hash(readFileSync(fileURLToPath(audio.file_uri)))).toBe(hash(Buffer.alloc(audio.file_size_bytes,audio.file_size_bytes===8*1024*1024?3:7)));
    expect(peak-baseline.heapUsed).toBeLessThan(128*1024*1024);
    writeFileSync('scratch/transfer-streaming-large-db.json',JSON.stringify({synthetic:true,nativeOpenedHeldAcrossDbCommit:true,sourceReadAttempts:0,audioBytes:12*1024*1024,logicalJsonUtf8Bytes:Buffer.byteLength(JSON.stringify(expected.expected.data)),native:metric,node:{metric:'sampled Node used heap delta from explicit-GC fixture baseline; includes retained Jest/runtime and measurement probes; neither exact live allocation nor Android JS/RSS; SQLite native memory not measured',baselineGcAvailable,gcInsideTransfer:false,sqlBoundarySamples:true,assertionHashAllocationsOutsideMeasurement:true,postOperationUsedHeapBytes,postGcRetainedHeapUsedBytes,postGcRetainedDeltaFromFixtureBytes:postGcRetainedHeapUsedBytes-baseline.heapUsed,baselineHeapUsedBytes:baseline.heapUsed,sampledPeakHeapUsedBytes:peak,additionalSampledHeapBytes:peak-baseline.heapUsed,additionalExternalBytes:external-baseline.external,samplingIntervalMs:5},platform:'fake SDK/SAF/Os; actual shared streaming Java and scoped SQLite'},null,2));
  }finally{sqlProbes.forEach(probe=>probe.mockRestore());clearInterval(timer);if(processHeld&&!processHeld.stdin!.writableEnded){processHeld.stdin!.end('COMMIT_FINISHED\n');await completed;}}
},60_000);
