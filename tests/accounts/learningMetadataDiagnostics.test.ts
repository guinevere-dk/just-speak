import {DIAGNOSTIC_TYPES,NATIVE_STAGES,LearningMetadataError,nativeMetadataFailure,learningMetadataDiagnostic} from '../../src/accounts/learningMetadataDiagnostics';
import {readLearningMetadata,METADATA_TABLES} from '../../src/accounts/learningMetadata';
import {readFileSync} from 'fs';
const mockNative:any={AppBuildInfo:{localLearningMetadataPreviewEnabled:true,isDebugBuild:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,developmentAccountCanaryEnabled:true},LearningMetadata:{inspect:jest.fn()}};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:mockNative}));
const envelope=(code='ACCESS_DENIED',stage='DB_PATH',type='STORAGE')=>({failure:{version:1,type,stage,code}});
test('closed native diagnostics preserve enum type/stage/code and discard all raw native error fields',async()=>{
  for(const [code,type] of Object.entries(DIAGNOSTIC_TYPES).filter(([c])=>!['BRIDGE_UNAVAILABLE','SNAPSHOT_INVALID','DIAGNOSTIC_INVALID','NATIVE_FAILURE_UNCLASSIFIED'].includes(c))){
    for(const stage of NATIVE_STAGES){mockNative.LearningMetadata.inspect.mockResolvedValue(envelope(code,stage,type));try{await readLearningMetadata();throw Error('unexpected success');}catch(error){expect(learningMetadataDiagnostic(error)).toEqual({version:1,type,stage,code});expect((error as Error).message).toBe('METADATA_UNAVAILABLE');expect((error as any).cause).toBeUndefined();}}
  }
});
test('extra payloads/paths/stacks, type mismatches and untrusted enum strings are rejected as constant bridge format errors',()=>{
  const hostile='/data/private/user-record-secret';
  for(const value of [{...envelope(),path:hostile},{failure:{...envelope().failure,path:hostile}},{failure:{...envelope().failure,message:hostile}},{failure:{...envelope().failure,stage:hostile}},{failure:{...envelope().failure,code:hostile}},{failure:{...envelope().failure,type:'DATABASE'}},{failure:{...envelope().failure,version:2}},{failure:null},{failure:{code:'BRIDGE_UNAVAILABLE',stage:'GATE',type:'CONFIGURATION',version:1}}]){
    const error=nativeMetadataFailure(value)!;expect(error.diagnostic.code).toBe('DIAGNOSTIC_INVALID');expect(JSON.stringify(error)).not.toContain(hostile);expect(error.message).toBe('METADATA_UNAVAILABLE');
  }
});
test('legacy native rejection does not inspect or copy error message/code/stack/userInfo',async()=>{
  let reads=0;const error:any={};for(const key of ['message','code','stack','userInfo'])Object.defineProperty(error,key,{get:()=>{reads++;return '/private/data';}});
  mockNative.LearningMetadata.inspect.mockRejectedValue(error);await expect(readLearningMetadata()).rejects.toMatchObject({diagnostic:{type:'INTERNAL',stage:'BRIDGE',code:'NATIVE_FAILURE_UNCLASSIFIED'}});expect(reads).toBe(0);
  expect(learningMetadataDiagnostic(error).code).toBe('NATIVE_FAILURE_UNCLASSIFIED');expect(reads).toBe(0);
});
test('invalid success snapshots and missing bridge are distinguished without exposing values',async()=>{
  mockNative.LearningMetadata.inspect.mockResolvedValue({schema:8,privateNotes:'secret'});await expect(readLearningMetadata()).rejects.toMatchObject({diagnostic:{code:'SNAPSHOT_INVALID',stage:'BRIDGE'}});
  const original=mockNative.LearningMetadata;mockNative.LearningMetadata=undefined;await expect(readLearningMetadata()).rejects.toMatchObject({diagnostic:{code:'BRIDGE_UNAVAILABLE',stage:'BRIDGE'}});mockNative.LearningMetadata=original;
});
test('valid numeric snapshot still passes with no diagnostic result or extra native call',async()=>{
  const value={schema:8,counts:Object.fromEntries(METADATA_TABLES.map(t=>[t,0])),noteProfiles:0,noteFamilies:0,wordbook:null,referencedAssets:0,referencedAudio:{files:0,totalBytes:0,maxFileBytes:0,missing:0,unsafe:0},storedAudio:{files:0,totalBytes:0,maxFileBytes:0,missing:0,unsafe:0}};
  mockNative.LearningMetadata.inspect.mockResolvedValue(value);expect(await readLearningMetadata()).toBe(value);expect(nativeMetadataFailure(value)).toBeNull();
  const error=new LearningMetadataError('DB_MISSING','DB_PATH');expect(learningMetadataDiagnostic(error)).toEqual({version:1,type:'STORAGE',stage:'DB_PATH',code:'DB_MISSING'});
});
test('native closed transport contract and bridge enum vocabulary stay aligned',()=>{
  const java=readFileSync('android/app/src/main/java/com/justspeak/app/LearningMetadataDiagnostics.java','utf8');
  const native=Object.fromEntries([...java.matchAll(/([A-Z_]+)\(Type\.([A-Z_]+)\)/g)].map(m=>[m[1],m[2]]));
  const js=Object.fromEntries(Object.entries(DIAGNOSTIC_TYPES).filter(([code])=>!['BRIDGE_UNAVAILABLE','SNAPSHOT_INVALID','DIAGNOSTIC_INVALID','NATIVE_FAILURE_UNCLASSIFIED'].includes(code)));
  expect(native).toEqual(js);
  const stages=java.match(/enum Stage \{ ([A-Z_, ]+) \}/)![1].split(',').map(v=>v.trim());expect(stages).toEqual([...NATIVE_STAGES]);
});
