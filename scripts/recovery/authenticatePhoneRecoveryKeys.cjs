'use strict';
// Receives only phone-read bytes through a bounded binary stdin frame. It never
// opens request.keyFile, writes plaintext, or starts SQLite/app/transport work.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module');
const GENERATION='pc-20261116t020530-451a828b', SOURCE='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const REQUEST='170689c0c50f4c010add94e0b780fc1aaf909c89dde89ac9bf85639b46520265';
const BASELINE='95c8017419f0e2435ff71ddb9aa19d213fc6af780522de0b8979dd13a18f77fb';
const RECEIPT='b7175eb9da70c4d43cc5e98b6a4ceebc5df925a64ce25ea0919bc58537daf680';
const ENVELOPE='031559237c72f427aa51ca2e509b74c2ed60f6ca36b036e3e71f59f883bc2c1d';
const PINS={
 'encryptedSnapshot.ts':'a2eaf008d0af6b1ef94c0405f776e9b161e6fe7019c52c495034171c47773cfc',
 'recoveryKeyEnvelope.ts':'9384722d6415c484d34808387e7264737592554d5f593b9852d8679eb311efb9',
 'windowsPrivateRestore.ts':'a1bfca874c1f075a3b88aad3e6e615f8beee8954871a9a2c9a6b7d8d4d21bb08',
 'windowsRestoreBoundary.ps1':'cf02d8954f40aeccc18a94fa21600339d81399f400a6a9288a0256fb4c53544c',
};
const fail=()=>{throw Error('PHONE_AUTHENTICATION_FAILED');};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const exact=(v,keys)=>{if(!v||Object.getPrototypeOf(v)!==Object.prototype||Object.keys(v).sort().join('|')!==keys.sort().join('|'))fail();};
const beneath=(root,file)=>{const r=path.relative(root,file);return path.resolve(file)===file&&!path.isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+path.sep);};
function loadModules(){
 const sources=new Map();
 for(const [name,pin]of Object.entries(PINS)){
  const file=path.join(__dirname,name),s=fs.lstatSync(file);
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>128*1024||fs.realpathSync.native(file)!==file)fail();
  const bytes=fs.readFileSync(file);if(hash(bytes)!==pin)fail();sources.set(name,bytes.toString('utf8'));
 }
 const ts=require('typescript'),loaded=new Map();
 const load=name=>{const filename=path.join(__dirname,name+'.ts'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(__dirname);
  m.require=function(spec){return loaded.has(spec)?loaded.get(spec):Module.prototype.require.call(this,spec);};
  m._compile(ts.transpileModule(sources.get(name+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
  loaded.set('./'+name,m.exports);return m.exports;};
 return {snapshot:load('encryptedSnapshot'),boundary:load('windowsPrivateRestore'),envelope:load('recoveryKeyEnvelope')};
}
async function authenticate(meta,keyBytes){
 exact(meta,['executionMode','syntheticArea','requestBase64','trustedRequestSha256','powershell']);
 if(process.platform!=='win32'||!['windows-private','synthetic-only'].includes(meta.executionMode)||keyBytes.length<100||keyBytes.length>2048)fail();
 const actual=meta.executionMode==='windows-private',requestBytes=Buffer.from(meta.requestBase64,'base64');
 if(requestBytes.length>131072||requestBytes.toString('base64')!==meta.requestBase64||hash(requestBytes)!==meta.trustedRequestSha256)fail();
 if(actual&&(meta.syntheticArea!==''||meta.trustedRequestSha256!==REQUEST))fail();
 const r=JSON.parse(requestBytes.toString('utf8'));
 exact(r,['generation','role','directory','outputDirectory','root','keyFile','baseline','trustedBaselineSha256','trustedReceiptSha256','limits','keyEnvelope']);
 if(r.generation!==GENERATION||r.role!=='account'||r.baseline.sourceSha!==SOURCE||r.baseline.generation!==GENERATION||r.baseline.snapshotReceiptSha256!==r.trustedReceiptSha256)fail();
 let cipherRoot;
 if(actual){
  cipherRoot='C:\\MyOPIcBackups\\server';
  if(r.directory!==path.join(cipherRoot,GENERATION,'account','snapshot')||r.keyFile!==`C:\\MyOPIcRecoveryKeys\\${GENERATION}\\recovery-keys.json`
   ||r.trustedBaselineSha256!==BASELINE||r.trustedReceiptSha256!==RECEIPT||r.keyEnvelope.trustedSha256!==ENVELOPE||r.baseline.files.length!==11)fail();
 }else{
  const fixtures=path.resolve(__dirname,'../../artifacts');
  if(!beneath(fixtures,meta.syntheticArea)||!/^phone-key-test-[a-f0-9]{32}$/.test(path.basename(meta.syntheticArea)))fail();
  cipherRoot=path.join(meta.syntheticArea,'received');
  if(r.directory!==path.join(cipherRoot,GENERATION,'account','snapshot')||!beneath(meta.syntheticArea,r.keyFile))fail();
 }
 exact(r.keyEnvelope,['file','binding','expectedKeys','trustedSha256']);
 if(r.keyEnvelope.file!==path.join(path.dirname(r.directory),'keys.enc')||r.keyEnvelope.binding.generation!==GENERATION||r.keyEnvelope.binding.sourceSha!==SOURCE)fail();
 const api=loadModules();
 if(api.snapshot.snapshotRestoreBaselineSha256(r.baseline)!==r.trustedBaselineSha256)fail();
 const boundary=api.boundary.createWindowsPrivateRestoreBoundary({powershell:meta.powershell,helper:path.join(__dirname,'windowsRestoreBoundary.ps1'),
  trustedHelperSha256:PINS['windowsRestoreBoundary.ps1'],root:cipherRoot,executionMode:meta.executionMode});
 // Bound every ciphertext file before decryption. No arbitrary directory scan.
 const names=['complete.json','manifest.enc',...r.baseline.files.map((_,i)=>String(i).padStart(4,'0')+'.enc')];
 for(const directory of [cipherRoot,path.dirname(path.dirname(r.directory)),path.dirname(r.directory),r.directory])await boundary.assertPath(directory,true);
 for(const name of names){const file=path.join(r.directory,name);await boundary.assertPath(file,false);const s=fs.lstatSync(file);if(s.size>16*1024*1024+28)fail();}
 await boundary.assertPath(r.keyEnvelope.file,false);
 if(r.baseline.files.length>11||r.baseline.files.reduce((n,f)=>n+f.bytes,0)>64*1024*1024)fail();
 let snapshotKey,wrappingKey;
 try{
  const k=JSON.parse(keyBytes.toString('utf8'));
  exact(k,['version','kind','purpose','generation','mode','snapshotKeyBase64','wrappingKeyBase64']);
  if(k.version!==1||k.kind!=='myopic-recovery-keys-v1'||k.purpose!=='OFFLINE_RECOVERY_PHONE_COPY'||k.generation!==GENERATION||k.mode!==(actual?'production-preparation':'synthetic-only'))fail();
  snapshotKey=Buffer.from(k.snapshotKeyBase64,'base64');wrappingKey=Buffer.from(k.wrappingKeyBase64,'base64');
  if(snapshotKey.length!==32||wrappingKey.length!==32||snapshotKey.toString('base64')!==k.snapshotKeyBase64||wrappingKey.toString('base64')!==k.wrappingKeyBase64||crypto.timingSafeEqual(snapshotKey,wrappingKey))fail();
  k.snapshotKeyBase64='';k.wrappingKeyBase64='';keyBytes.fill(0);
  const snapshot=await api.snapshot.verifyEncryptedSnapshot({directory:r.directory,key:snapshotKey,trustedReceiptSha256:r.trustedReceiptSha256});
  if(snapshot.generation!==GENERATION||snapshot.sourceSha!==SOURCE||snapshot.fileCount!==r.baseline.files.length||snapshot.plaintextBytes!==r.baseline.files.reduce((n,f)=>n+f.bytes,0))fail();
  const envelope=await api.envelope.verifyRecoveryKeyEnvelope({...r.keyEnvelope,wrappingKey,mode:'windows-private',windowsBoundary:boundary});
  if(envelope.keyCount!==3)fail();
  for(const name of names)await boundary.assertPath(path.join(r.directory,name),false);
  return {status:'PHONE_KEYS_AUTHENTICATED',accountCiphertextAuthenticated:true,accountKeyEnvelopeAuthenticated:true,databaseCiphertexts:snapshot.fileCount,dataKeys:envelope.keyCount,
   plaintextFilesCreated:0,restoreExecuted:false,applicationStarted:false,gatewayAuthenticated:false};
 }finally{snapshotKey?.fill(0);wrappingKey?.fill(0);keyBytes.fill(0);}
}
if(require.main===module){
 const chunks=[];let total=0,failed=false;
 process.stdin.on('data',b=>{total+=b.length;if(total>196608){failed=true;for(const c of chunks)c.fill(0);chunks.length=0;b.fill(0);process.stdin.destroy();process.stdout.write('{"status":"STOP","code":"PHONE_AUTHENTICATION_FAILED"}\n');process.exitCode=1;}else chunks.push(b);});
 process.stdin.on('end',async()=>{let raw,keys;try{
  if(failed)fail();raw=Buffer.concat(chunks);for(const b of chunks)b.fill(0);if(raw.length<8)fail();const n=raw.readUInt32BE(0);
  if(n>190000||raw.length<8+n)fail();const meta=JSON.parse(raw.subarray(4,4+n).toString('utf8')),k=raw.readUInt32BE(4+n);
  if(k>2048||raw.length!==8+n+k)fail();keys=Buffer.from(raw.subarray(8+n));raw.fill(0);
  process.stdout.write(JSON.stringify(await authenticate(meta,keys))+'\n');
 }catch{process.stdout.write('{"status":"STOP","code":"PHONE_AUTHENTICATION_FAILED"}\n');process.exitCode=1;}finally{raw?.fill(0);keys?.fill(0);for(const b of chunks)b.fill(0);}});
}
module.exports={authenticate,loadModules};
