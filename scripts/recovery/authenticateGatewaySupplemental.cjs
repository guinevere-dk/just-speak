'use strict';
// Authenticates ciphertext to hash/discard only. No plaintext or database opens.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module');
const GENERATION='pc-20261116t020530-451a828b',SOURCE='2c7e5c970cdf95a587178ed988dee1d6b2ada609';
const PINS={
 'encryptedSnapshot.ts':'a2eaf008d0af6b1ef94c0405f776e9b161e6fe7019c52c495034171c47773cfc',
 'windowsPrivateRestore.ts':'a1bfca874c1f075a3b88aad3e6e615f8beee8954871a9a2c9a6b7d8d4d21bb08',
 'windowsRestoreBoundary.ps1':'cf02d8954f40aeccc18a94fa21600339d81399f400a6a9288a0256fb4c53544c',
};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const ok=v=>{if(!v)throw Error('GATEWAY_SUPPLEMENTAL_AUTHENTICATION_FAILED');};
const exact=(v,keys)=>ok(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join('|')===[...keys].sort().join('|'));
const digest=v=>ok(typeof v==='string'&&/^[a-f0-9]{64}$/.test(v));
const approved=[['owner09a.enc','owner09a.enc',344,'UNKNOWN'],['backups/p5-03b-mock-20260923.sqlite','historical.sqlite',32768,'HISTORICAL_BACKUP'],['backups/p5-03b-mock-20260923.sqlite-wal','historical.sqlite-wal',0,'HISTORICAL_BACKUP'],['backups/p5-03b-mock-20260923.sqlite-shm','historical.sqlite-shm',32768,'HISTORICAL_BACKUP']];
function validatePublic(input){
 exact(input,['phase','executionMode','syntheticArea','receiptBase64','metadataBase64','trustedReceiptFileSha256','powershell']);
 ok(['validate','authenticate'].includes(input.phase)&&['windows-private','synthetic-only'].includes(input.executionMode));
 digest(input.trustedReceiptFileSha256);
 const decode=(s,max)=>{ok(typeof s==='string');const b=Buffer.from(s,'base64');ok(b.length>0&&b.length<=max&&b.toString('base64')===s);return b;};
 const receiptBytes=decode(input.receiptBase64,8192),metadataBytes=decode(input.metadataBase64,131072);
 ok(hash(receiptBytes)===input.trustedReceiptFileSha256);
 const r=JSON.parse(receiptBytes.toString('utf8')),m=JSON.parse(metadataBytes.toString('utf8'));
 exact(r,['status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','databaseCount','dataKeyCount','bytes','rows','supplementalFileCount','supplementalBytes','archiveBytes','archiveSha256']);
 ok(r.status==='GATEWAY_PACKAGE_ENCRYPTED'&&r.generation===GENERATION&&r.sourceSha===SOURCE&&r.databaseCount===1&&r.dataKeyCount===0&&r.supplementalFileCount===4&&r.supplementalBytes===65880);
 for(const name of ['metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','archiveSha256'])digest(r[name]);
 for(const [name,max]of [['bytes',16*1024*1024],['rows',100000000],['archiveBytes',64*1024*1024]])ok(Number.isSafeInteger(r[name])&&r[name]>=0&&r[name]<=max);
 ok(r.bytes>=512&&r.archiveBytes>0&&hash(metadataBytes)===r.metadataSha256);
 exact(m,['version','role','generation','sourceSha','capture','baseline','trustedBaselineSha256','trustedReceiptSha256','supplemental','limitations']);
 ok(m.version===1&&m.role==='gateway'&&m.generation===GENERATION&&m.sourceSha===SOURCE&&m.trustedBaselineSha256===r.baselineSha256&&m.trustedReceiptSha256===r.snapshotReceiptSha256);
 const s=m.supplemental;exact(s,['version','classification','trustedReceiptSha256','fileCount','plaintextBytes','files']);
 ok(s.version===1&&s.classification==='OPAQUE_BYTES_PRESERVED_NOT_SEMANTIC_RECOVERY'&&s.trustedReceiptSha256===r.supplementalReceiptSha256&&s.fileCount===4&&s.plaintextBytes===65880&&Array.isArray(s.files)&&s.files.length===4);
 for(let i=0;i<4;i++){const f=s.files[i];exact(f,['originalPath','file','bytes','sha256','purpose']);ok(JSON.stringify([f.originalPath,f.file,f.bytes,f.purpose])===JSON.stringify(approved[i]));digest(f.sha256);if(f.bytes===0)ok(f.sha256===hash(''));}
 const flags=['allWriterFenceProven','twoServiceBarrierProven','authProviderCredentialsBackedUp','restoreActivationAuthorized','supplementalSemanticRecoveryVerified'];exact(m.limitations,flags);for(const f of flags)ok(m.limitations[f]===false);
 let cipherRoot;
 if(input.executionMode==='windows-private'){ok(input.syntheticArea==='');cipherRoot='C:\\MyOPIcBackups\\server';}
 else{const fixtures=path.resolve(__dirname,'../../artifacts'),area=input.syntheticArea;ok(typeof area==='string'&&path.resolve(area)===area&&path.dirname(area)===fixtures&&/^gateway-supplemental-test-[a-f0-9]{32}$/.test(path.basename(area)));cipherRoot=path.join(area,'server');}
 ok(typeof input.powershell==='string'&&path.resolve(input.powershell)===input.powershell);
 return {r,s,cipherRoot,directory:path.join(cipherRoot,GENERATION,'gateway','supplemental')};
}
function loadModules(){
 const sources=new Map();
 for(const [name,pin]of Object.entries(PINS)){
  const file=path.join(__dirname,name),before=fs.lstatSync(file);
  ok(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size<=128*1024&&fs.realpathSync.native(file)===file);
  const bytes=fs.readFileSync(file);ok(hash(bytes)===pin);sources.set(name,bytes.toString('utf8'));
 }
 const ts=require('typescript'),loaded=new Map();
 const load=name=>{const filename=path.join(__dirname,name+'.ts'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(__dirname);m.require=function(spec){return loaded.has(spec)?loaded.get(spec):Module.prototype.require.call(this,spec);};m._compile(ts.transpileModule(sources.get(name+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);loaded.set('./'+name,m.exports);return m.exports;};
 return {snapshot:load('encryptedSnapshot'),boundary:load('windowsPrivateRestore')};
}
async function authenticate(input,keyBytes){
 const plan=validatePublic(input);ok(process.platform==='win32'&&input.phase==='authenticate'&&Buffer.isBuffer(keyBytes)&&keyBytes.length>=100&&keyBytes.length<=2048);
 const api=loadModules(),boundary=api.boundary.createWindowsPrivateRestoreBoundary({powershell:input.powershell,helper:path.join(__dirname,'windowsRestoreBoundary.ps1'),trustedHelperSha256:PINS['windowsRestoreBoundary.ps1'],root:plan.cipherRoot,executionMode:input.executionMode});
 const directories=[plan.cipherRoot,path.dirname(path.dirname(plan.directory)),path.dirname(plan.directory),plan.directory];
 const names=['complete.json','manifest.enc','0000.enc','0001.enc','0002.enc','0003.enc'];
 const check=async()=>{
  for(const d of directories)await boundary.assertPath(d,true);
  for(const name of names){const file=path.join(plan.directory,name);await boundary.assertPath(file,false);const n=fs.lstatSync(file).size;const index=names.indexOf(name)-2;ok(n>0&&n<=(name==='complete.json'?256:name==='manifest.enc'?65536:plan.s.files[index].bytes+28));if(index>=0)ok(n===plan.s.files[index].bytes+28);}
 };
 await check();let key,wrapping;
 try{
  const k=JSON.parse(keyBytes.toString('utf8'));exact(k,['version','kind','purpose','generation','mode','snapshotKeyBase64','wrappingKeyBase64']);
  ok(k.version===1&&k.kind==='myopic-recovery-keys-v1'&&k.purpose==='OFFLINE_RECOVERY_PHONE_COPY'&&k.generation===GENERATION&&k.mode===(input.executionMode==='windows-private'?'production-preparation':'synthetic-only'));
  key=Buffer.from(k.snapshotKeyBase64,'base64');wrapping=Buffer.from(k.wrappingKeyBase64,'base64');ok(key.length===32&&wrapping.length===32&&key.toString('base64')===k.snapshotKeyBase64&&wrapping.toString('base64')===k.wrappingKeyBase64&&!crypto.timingSafeEqual(key,wrapping));k.snapshotKeyBase64='';k.wrappingKeyBase64='';keyBytes.fill(0);
  const verified=await api.snapshot.verifyEncryptedSnapshot({directory:plan.directory,key,trustedReceiptSha256:plan.r.supplementalReceiptSha256});
  ok(verified.status==='ENCRYPTED_BYTES_VERIFIED'&&verified.generation===GENERATION&&verified.sourceSha===SOURCE&&verified.fileCount===4&&verified.plaintextBytes===65880);
  await check();
  return {status:'GATEWAY_SUPPLEMENTAL_AUTHENTICATED',generation:GENERATION,sourceSha:SOURCE,supplementalReceiptSha256:plan.r.supplementalReceiptSha256,fileCount:4,plaintextBytes:65880,plaintextFilesCreated:0,supplementalSemanticRecoveryVerified:false,restoreExecuted:false,applicationStarted:false,osIsolation:false};
 }finally{key?.fill(0);wrapping?.fill(0);keyBytes.fill(0);}
}
if(require.main===module){
 const chunks=[];let total=0,failed=false;
 process.stdin.on('data',b=>{total+=b.length;if(total>200000){failed=true;b.fill(0);for(const c of chunks)c.fill(0);chunks.length=0;process.stdin.destroy();process.stdout.write('{"status":"STOP","code":"GATEWAY_SUPPLEMENTAL_AUTHENTICATION_FAILED"}\n');process.exitCode=1;}else chunks.push(b);});
 process.stdin.on('end',async()=>{let raw,key;try{ok(!failed);raw=Buffer.concat(chunks);for(const c of chunks)c.fill(0);ok(raw.length>=8);const n=raw.readUInt32BE(0);ok(n<=196000&&raw.length>=n+8);const input=JSON.parse(raw.subarray(4,4+n).toString('utf8')),k=raw.readUInt32BE(4+n);ok(k<=2048&&raw.length===n+8+k);key=Buffer.from(raw.subarray(8+n));raw.fill(0);validatePublic(input);if(input.phase==='validate'){ok(k===0);process.stdout.write('{"status":"GATEWAY_SUPPLEMENTAL_INPUT_VALID"}\n');}else process.stdout.write(JSON.stringify(await authenticate(input,key))+'\n');}catch{process.stdout.write('{"status":"STOP","code":"GATEWAY_SUPPLEMENTAL_AUTHENTICATION_FAILED"}\n');process.exitCode=1;}finally{raw?.fill(0);key?.fill(0);for(const c of chunks)c.fill(0);}});
}
module.exports={validatePublic,authenticate,loadModules};
