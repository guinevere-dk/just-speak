'use strict';
// Public synthetic fixtures only. Never accepts a production path or key.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {loadModules}=require('./authenticatePhoneRecoveryKeys.cjs');
const generation='pc-20261116t020530-451a828b',sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const quote=s=>"'"+s.replace(/'/g,"''")+"'";
const pwsh=code=>{const r=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',code],{encoding:'utf8',timeout:30000,maxBuffer:4096,windowsHide:true});if(r.status!==0)throw Error('FIXTURE_ACL');};
async function main(){
 const area=process.argv[2],fixture=process.argv[3];
 if(path.dirname(area)!==path.resolve(__dirname,'../../artifacts')||!/^phone-key-test-[a-f0-9]{32}$/.test(path.basename(area))||fs.existsSync(area))throw Error('FIXTURE_SCOPE');
 const prep=path.join(__dirname,'preparePcRecoveryKeys.ps1'),cipherRoot=path.join(area,'received'),genRoot=path.join(cipherRoot,generation),role=path.join(genRoot,'account'),keys=path.join(area,'keys');
 const dirs=[area,cipherRoot,genRoot,role,...(fixture==='broad-key-acl'?[]:[keys])];
 pwsh(`. ${quote(prep)}; foreach($d in @(${dirs.map(quote).join(',')})){New-RecoveryPrivateDirectory $d}`);
 if(fixture==='broad-key-acl')fs.mkdirSync(keys);
 const source=path.join(area,'source');fs.mkdirSync(source);
 const snapshotKey=Buffer.alloc(32,41),wrappingKey=Buffer.alloc(32,53),body=Buffer.alloc(4096,71);
 fs.writeFileSync(path.join(source,'account.sqlite'),body,{flag:'wx'});
 const api=loadModules(),directory=path.join(role,'snapshot'),sealedDirectory=path.join(area,'sealed-output');
 const file={file:'account.sqlite',bytes:body.length,sha256:hash(body)};
 const encrypted=await api.snapshot.encryptSnapshot({sourceDirectory:source,outputDirectory:sealedDirectory,key:snapshotKey,generation,sourceSha,files:[file]});
 pwsh(`. ${quote(prep)}; New-RecoveryPrivateDirectory ${quote(directory)}`);
 for(const name of fs.readdirSync(sealedDirectory))fs.copyFileSync(path.join(sealedDirectory,name),path.join(directory,name),fs.constants.COPYFILE_EXCL);
 const baseline={version:1,generation,sourceSha,snapshotReceiptSha256:encrypted.receiptSha256,files:[{...file,schemaSha256:'a'.repeat(64),tables:[]}]};
 const binding={generation,sourceSha,inventorySha256:'e'.repeat(64)},expectedKeys=['billing','reports','results'].map(family=>({family,generation:family+'-current'}));
 const envelopeFile=path.join(role,'keys.enc');
 const envelope=await api.envelope.sealRecoveryKeyEnvelope({file:envelopeFile,wrappingKey,binding,mode:'synthetic-only',keys:expectedKeys.map(value=>({...value,key:Buffer.alloc(32,61)}))});
 const keyFile=path.join(keys,'recovery-keys.json');
 fs.writeFileSync(keyFile,JSON.stringify({version:1,kind:'myopic-recovery-keys-v1',purpose:'OFFLINE_RECOVERY_PHONE_COPY',generation,mode:'synthetic-only',snapshotKeyBase64:snapshotKey.toString('base64'),wrappingKeyBase64:wrappingKey.toString('base64')}),{flag:'wx'});
 const request={generation,role:'account',directory,outputDirectory:path.join(area,'unused-output',generation,'account'),root:path.join(area,'unused-output'),keyFile,baseline,
  trustedBaselineSha256:api.snapshot.snapshotRestoreBaselineSha256(baseline),trustedReceiptSha256:encrypted.receiptSha256,limits:{maxFileBytes:16*1024*1024,maxTotalBytes:64*1024*1024,timeoutMs:300000},
  keyEnvelope:{file:envelopeFile,binding,expectedKeys,trustedSha256:envelope.sha256}};
 const requestBytes=Buffer.from(JSON.stringify(request));fs.writeFileSync(path.join(genRoot,'account-restore-request.json'),requestBytes,{flag:'wx'});
 fs.writeFileSync(path.join(area,'request.sha256'),hash(requestBytes),{flag:'wx'});fs.writeFileSync(path.join(area,'case.txt'),fixture,{flag:'wx'});
 fs.copyFileSync(path.join(__dirname,'mockPhoneRecoveryAdb.cjs'),path.join(area,'mock-adb.cjs'),fs.constants.COPYFILE_EXCL);
 if(fixture==='tampered-ciphertext'){const f=path.join(directory,'0000.enc'),b=fs.readFileSync(f);b[20]^=1;fs.writeFileSync(f,b);}
 if(fixture==='tampered-envelope'){const b=fs.readFileSync(envelopeFile);b[20]^=1;fs.writeFileSync(envelopeFile,b);}
 if(fixture==='wrong-request-pin')fs.writeFileSync(path.join(area,'request.sha256'),'0'.repeat(64));
 if(fixture==='oversized-key')fs.appendFileSync(keyFile,' '.repeat(2048));
 if(fixture==='wrong-key-shape'){const k=JSON.parse(fs.readFileSync(keyFile,'utf8'));k.unexpected=true;fs.writeFileSync(keyFile,JSON.stringify(k));}
 snapshotKey.fill(0);wrappingKey.fill(0);process.stdout.write('{"status":"SYNTHETIC_PHONE_FIXTURE_READY"}\n');
}
main().catch(()=>{process.stdout.write('{"status":"STOP","code":"SYNTHETIC_PHONE_FIXTURE_FAILED"}\n');process.exitCode=1;});
