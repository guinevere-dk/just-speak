'use strict';
// Test producer only: known fixture bytes and fixed synthetic key.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),crypto=require('node:crypto'),ts=require('typescript');
const area=process.argv[2],testCase=process.argv[3],generation='pc-20261116t020530-451a828b';
if(path.dirname(area)!==path.resolve(__dirname,'../../artifacts')||!/^gateway-supplemental-test-[a-f0-9]{32}$/.test(path.basename(area)))throw Error('TEST_SCOPE');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const file=path.join(__dirname,'encryptedSnapshot.ts'),mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(__dirname);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
(async()=>{
 const metadata=JSON.parse(fs.readFileSync(path.join(area,'template','metadata.json'),'utf8'));
 const receipt=JSON.parse(fs.readFileSync(path.join(area,'template','public-server-receipt.json'),'utf8'));
 const source=path.join(area,'synthetic-plaintext'),role=path.join(area,'server',generation,'gateway');
 const files=metadata.supplemental.files.map(f=>{const bytes=Buffer.alloc(f.bytes,19);fs.writeFileSync(path.join(source,f.file),bytes,{flag:'wx'});f.sha256=sha(bytes);return {file:f.file,bytes:f.bytes,sha256:f.sha256};});
 const encrypted=path.join(area,'generated-ciphertext');
 const result=await mod.exports.encryptSnapshot({sourceDirectory:source,outputDirectory:encrypted,key:Buffer.alloc(32,17),generation,sourceSha:receipt.sourceSha,files});
 for(const name of ['complete.json','manifest.enc','0000.enc','0001.enc','0002.enc','0003.enc'])fs.writeFileSync(path.join(role,'supplemental',name),fs.readFileSync(path.join(encrypted,name)),{flag:'wx'});
 metadata.supplemental.trustedReceiptSha256=result.receiptSha256;receipt.supplementalReceiptSha256=result.receiptSha256;
 metadata.capture.receipt.auxiliaryNotBackedUp[1].sha256=files[0].sha256;metadata.capture.receiptSha256=sha(JSON.stringify(metadata.capture.receipt));receipt.captureReceiptSha256=metadata.capture.receiptSha256;
 if(testCase==='metadata-reject')metadata.supplemental.files[0].purpose='KNOWN';
 const raw=JSON.stringify(metadata);fs.writeFileSync(path.join(role,'metadata.json'),raw,{flag:'wx'});receipt.metadataSha256=sha(raw);
 const publicBytes=JSON.stringify(receipt);fs.writeFileSync(path.join(area,'public-server-receipt.json'),publicBytes,{flag:'wx'});
 if(testCase==='tamper'){const file=path.join(role,'supplemental','0000.enc'),fd=fs.openSync(file,'r+');const b=Buffer.alloc(1);fs.readSync(fd,b,0,1,20);b[0]^=1;fs.writeSync(fd,b,0,1,20);fs.closeSync(fd);}
 process.stdout.write(sha(publicBytes)+'\n');
})().catch(()=>{process.stdout.write('SYNTHETIC_BUILD_FAILED\n');process.exitCode=1;});
