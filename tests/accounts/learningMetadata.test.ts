import {readFileSync,mkdtempSync,rmSync} from 'fs';
import {join} from 'path';import {tmpdir} from 'os';
import Database from 'better-sqlite3';
import {METADATA_TABLES,REFERENCE_ISSUES,validateLearningMetadata,metadataPreviewAllowed,metadataPreviewRequested,readLearningMetadata,audioTransferSizeStatus} from '../../src/accounts/learningMetadata';
const mockNative:any={AppBuildInfo:{localLearningMetadataPreviewEnabled:true,isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,developmentAccountCanaryEnabled:true},LearningMetadata:{inspect:jest.fn()}};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:mockNative}));
const fixture=()=>({schema:8,counts:Object.fromEntries(METADATA_TABLES.map(t=>[t,t==='user_question_notes'?3:0])),noteProfiles:2,noteFamilies:3,wordbook:4,referencedAssets:1,referencedAudio:{files:1,totalBytes:123,maxFileBytes:123,missing:0,unsafe:0},storedAudio:{files:2,totalBytes:789,maxFileBytes:666,missing:0,unsafe:0}});
test('bridge has no arguments and exposes only closed numeric aggregates',async()=>{
  mockNative.LearningMetadata.inspect.mockResolvedValue(fixture());expect(await readLearningMetadata()).toEqual(fixture());expect(mockNative.LearningMetadata.inspect).toHaveBeenLastCalledWith();
  for(const v of [{...fixture(),owner:'private'},{...fixture(),counts:{...fixture().counts,account_tokens:1}},{...fixture(),storedAudio:{...fixture().storedAudio,path:'private'}},{...fixture(),noteProfiles:Infinity},{...fixture(),wordbook:'secret'},{...fixture(),referencedAudio:{...fixture().referencedAudio,maxFileBytes:124}}])expect(()=>validateLearningMetadata(v)).toThrow('METADATA_UNAVAILABLE');
});
test('inconsistent numeric snapshots are rejected before display',()=>{
  for(const v of [{...fixture(),noteProfiles:4},{...fixture(),noteFamilies:4},{...fixture(),referencedAssets:2},{...fixture(),referencedAudio:{...fixture().referencedAudio,missing:1}},{...fixture(),storedAudio:{...fixture().storedAudio,maxFileBytes:0}}])expect(()=>validateLearningMetadata(v)).toThrow('METADATA_UNAVAILABLE');
});
test('reason counters are closed numeric bins, sum to unsafe, and legacy unknown reasons remain unknown',()=>{
  const f={...fixture(),referencedAssets:2,referencedAudio:{...fixture().referencedAudio,unsafe:1}};
  validateLearningMetadata(f);expect(f).not.toHaveProperty('referenceIssues');expect(audioTransferSizeStatus(f)).toBe('unknown');
  const reasons=Object.fromEntries(REFERENCE_ISSUES.map(code=>[code,code==='OUTSIDE_ALLOWED_ROOT'?1:0]));
  validateLearningMetadata({...f,referenceIssues:reasons});
  for(const values of [{...reasons,path:'private'},{...reasons,OUTSIDE_ALLOWED_ROOT:2},{...reasons,OUTSIDE_ALLOWED_ROOT:-1},{...reasons,OUTSIDE_ALLOWED_ROOT:'private'}])expect(()=>validateLearningMetadata({...f,referenceIssues:values})).toThrow();
});
test('native reason vocabulary matches the closed JS bins without dynamic filenames or freeform messages',()=>{
  const java=readFileSync('android/app/src/main/java/com/justspeak/app/LearningMetadataFiles.java','utf8');
  const reasons=java.match(/enum Reason \{ ([A-Z_, ]+) \}/)![1].split(',').map(v=>v.trim());expect(reasons).toEqual([...REFERENCE_ISSUES]);
});
test('preview opt-in and permission gate are exact booleans; release and partial config stay closed',async()=>{
  const flags=mockNative.AppBuildInfo;
  expect(metadataPreviewRequested(flags)).toBe(true);expect(metadataPreviewAllowed(flags)).toBe(true);
  for(const key of Object.keys(flags))expect(metadataPreviewAllowed({...flags,[key]:'true'})).toBe(false);
  mockNative.AppBuildInfo={...flags,isDebugBuild:false};const n=mockNative.LearningMetadata.inspect.mock.calls.length;
  await expect(readLearningMetadata()).rejects.toThrow('METADATA_UNAVAILABLE');expect(mockNative.LearningMetadata.inspect).toHaveBeenCalledTimes(n);mockNative.AppBuildInfo=flags;
});
test('missing/unsafe/duplicate/partial data cannot turn into a size-fit or backup-success claim',()=>{
  const f=fixture();validateLearningMetadata(f);expect(audioTransferSizeStatus(f)).toBe('within');
  for(const patch of [{missing:1},{unsafe:1},{files:0}])expect(audioTransferSizeStatus({...f,referencedAudio:{...f.referencedAudio,...patch}})).toBe('unknown');
  expect(audioTransferSizeStatus({...f,referencedAssets:1025,referencedAudio:{...f.referencedAudio,files:1025}})).toBe('exceeds');
  expect(audioTransferSizeStatus({...f,referencedAudio:{...f.referencedAudio,totalBytes:12*1024*1024+1}})).toBe('exceeds');
});
test('actual native aggregate SQL reads existing SQLite without modifying schema/rows/file and counts profiles separately',()=>{
  const root=mkdtempSync(join(tmpdir(),'verory-metadata-synthetic-')),path=join(root,'existing.sqlite');
  const source=readFileSync('android/app/src/main/java/com/justspeak/app/LearningMetadataQueries.java','utf8');
  const sql=(name:string)=>source.match(new RegExp('String '+name+' = "([^"\\n]+)";'))![1];
  const db=new Database(path);
  db.exec("PRAGMA user_version=8; CREATE TABLE user_question_notes(id TEXT,user_id TEXT,family_id TEXT); CREATE TABLE question_learning_records(note_id TEXT,question_variant_id TEXT,answer_generation_json TEXT,practice_analysis_json TEXT,audio_asset_id TEXT); CREATE TABLE question_families(id TEXT); CREATE TABLE question_variants(id TEXT); CREATE TABLE audio_assets(id TEXT,file_uri TEXT); CREATE TABLE initial_stories(audio_asset_id TEXT); CREATE TABLE practice_attempts(audio_asset_id TEXT);");
  db.exec("INSERT INTO user_question_notes VALUES('n1','p1','f'),('n2','p2','f'); INSERT INTO question_families VALUES('f'); INSERT INTO question_variants VALUES('v'); INSERT INTO audio_assets VALUES('a','file:///synthetic/a'); INSERT INTO initial_stories VALUES('a'); INSERT INTO practice_attempts VALUES('a');");
  const answer=(schema:string,expressions:any)=>JSON.stringify({schema_version:schema,status:'ready',expressions});
  const e={english_expression:' Hello ',meaning_ko:'뜻'};
  const insert=db.prepare('INSERT INTO question_learning_records VALUES(?,?,?,?,?)');
  insert.run('n1','v',answer('1.1',[e,e]),JSON.stringify({schema_version:'1.1',status:'ready',better_expressions:[{...e,english_expression:'excluded'}]}),'a');
  insert.run('n2','v',answer('1.0',[e]),JSON.stringify({schema_version:'1.0',status:'ready',better_expressions:[{...e,english_expression:'included'}]}),'dangling');
  insert.run('n1','v',answer('1.1',{not:'an array'}),'invalid JSON',null);db.close();
  const before=readFileSync(path);const ro=new Database(path,{readonly:true,fileMustExist:true});
  try{ro.pragma('query_only=ON');
    // Model Android SQLiteSession's documented BEGIN reinterpretation. This
    // host model does not execute Android; it exposes the prior test mismatch.
    const androidExecSql=(sql:string)=>ro.exec(/^BEGIN\b/i.test(sql)?'BEGIN EXCLUSIVE':sql);
    expect(()=>androidExecSql('BEGIN')).toThrow();
    ro.exec('BEGIN DEFERRED');
    expect(ro.prepare(sql('VOCABULARY')).pluck().get()).toBe(3);
    expect(ro.prepare(sql('REFERENCES')).pluck().all().sort()).toEqual([null,'file:///synthetic/a'].sort());
    expect(ro.prepare(sql('REFERENCES')).all()).toEqual(expect.arrayContaining([{file_uri:null,asset_missing:1},{file_uri:'file:///synthetic/a',asset_missing:0}]));
    expect(ro.prepare('SELECT COUNT(DISTINCT user_id) FROM user_question_notes').pluck().get()).toBe(2);
    expect(()=>ro.exec('UPDATE user_question_notes SET user_id="other"')).toThrow();ro.exec('ROLLBACK');
  }finally{ro.close();expect(readFileSync(path)).toEqual(before);rmSync(root,{recursive:true,force:true});}
});
