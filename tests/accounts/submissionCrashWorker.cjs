// Explicit synthetic crash worker: no network, microphone, credentials or device access.
const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(require('fs').readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
const Module=require('module'),load=Module._load;
Module._load=function(name,...rest){if(name==='react-native')return {Platform:{OS:'android'},NativeModules:{}};return load.call(this,name,...rest);};
global.fetch=async()=>{throw Error('CRASH_TEST_NETWORK_FORBIDDEN');};
const fs=require('fs'),path=require('path'),Database=require('better-sqlite3');
const {NodeDatabaseAdapter}=require('../../src/data/nodeDatabase');
const {openNodeVaultRegistry,NodeLocalAudioIdentity}=require('../../src/accounts/nodeVaultStorage');
const {LocalVaultCoordinator}=require('../../src/accounts/localVaultCoordinator');
const {FakeAiQualityProvider}=require('../../src/ai/adapters/fakeAiQualityProvider');
(async()=>{
 const [root,job,marker]=process.argv.slice(2);
 if(!path.isAbsolute(root)||path.dirname(marker)!==root)throw Error('UNSAFE_SYNTHETIC_FIXTURE_PATH');
 const learning=new NodeDatabaseAdapter(new Database(path.join(root,'learning.sqlite'))),storage=await openNodeVaultRegistry(root,learning,()=> 'unused');
 const coordinator=new LocalVaultCoordinator(storage.registry,new NodeLocalAudioIdentity(path.join(root,'recordings'))),session=await coordinator.login({issuer:'synthetic-project',subject:'synthetic-account-a'});
 const fake=new FakeAiQualityProvider({simulatedLatencyMs:0,customTranscript:'Synthetic process crash test.'});
 const run=learning.runAsync.bind(learning);
 learning.runAsync=async(sql,params)=>{
  const result=await run(sql,params);
  if(sql.includes('INSERT INTO answer_versions')){
   fs.writeFileSync(marker,JSON.stringify({stage:'after-checkpoints-before-learning-commit',asrCalls:fake.asrCalls,generationCalls:fake.answerGenCalls}));
   process.exit(93); // SQLite must roll back the unfinished learning transaction.
  }
  return result;
 };
 await session.learning.resumeSubmission(job,{transcriptionProvider:fake,answerGenerationProvider:fake});
 throw Error('CRASH_SEAM_NOT_REACHED');
})().catch(error=>{process.stderr.write(String(error.stack||error));process.exitCode=1;});
