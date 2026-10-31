'use strict';
// Offline Git-object / content-addressed artifact audit. No remote, runtime DB or secret inputs.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const oldDeploy='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const oldSource='6065f6f70f7ed2fc2fa522e65d90dfdcb5315044';
const expectedOldId='e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1';
const git=args=>cp.execFileSync('git',args,{cwd:root,maxBuffer:32*1024*1024,windowsHide:true});
const blob=(ref,name)=>git(['show',ref+':'+name]);
const oldManifestBytes=blob(oldDeploy,'artifact.json'),oldManifest=JSON.parse(oldManifestBytes);
if(sha(oldManifestBytes)!==expectedOldId||oldManifest.sourceRevision!==oldSource)throw Error('OLD_MANIFEST_IDENTITY_MISMATCH');
const gitTree=git(['ls-tree','-r','--name-only',oldDeploy]).toString().trim().split(/\r?\n/).sort();
if(JSON.stringify(gitTree)!==JSON.stringify([...Object.keys(oldManifest.files),'artifact.json'].sort()))throw Error('OLD_DEPLOY_TREE_FILESET_MISMATCH');
const evidenceRoot=fs.mkdtempSync(path.join(root,'artifacts','task-010-artifact-'));
const oldDirectory=path.join(evidenceRoot,'old-deploy');
for(const name of gitTree){
 if(path.isAbsolute(name)||name.split('/').includes('..'))throw Error('UNSAFE_GIT_PATH');
 const data=blob(oldDeploy,name);
 if(name!=='artifact.json'&&sha(data)!==oldManifest.files[name])throw Error('OLD_PAYLOAD_MISMATCH '+name);
 const target=path.join(oldDirectory,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data,{flag:'wx'});
}
const oldSourceComparison=[];
for(const [name,hash] of Object.entries(oldManifest.sources)){
 const data=blob(oldSource,name),exact=sha(data)===hash,crlf=sha(Buffer.from(data.toString().replace(/\r?\n/g,'\r\n')))===hash;
 oldSourceComparison.push({name,expected:hash,gitBlobSha256:sha(data),match:exact?'git-byte-exact':crlf?'git-text-with-CRLF':'MISMATCH'});
}
if(oldSourceComparison.some(x=>x.match==='MISMATCH'))throw Error('OLD_SOURCE_MISMATCH');
const built=require('./buildBetaGateway.cjs').build('account-verification');
const currentDirectory=path.join(root,built.directory),manifest=JSON.parse(fs.readFileSync(path.join(currentDirectory,'artifact.json')));
if(sha(fs.readFileSync(path.join(currentDirectory,'artifact.json')))!==built.artifactId)throw Error('CURRENT_IDENTITY_MISMATCH');
for(const [name,hash] of Object.entries(manifest.files))if(sha(fs.readFileSync(path.join(currentDirectory,name)))!==hash)throw Error('CURRENT_PAYLOAD_MISMATCH '+name);
for(const [name,hash] of Object.entries(manifest.sources))if(sha(fs.readFileSync(path.join(root,name)))!==hash)throw Error('CURRENT_SOURCE_MISMATCH '+name);
const lock=JSON.parse(fs.readFileSync(path.join(currentDirectory,'package-lock.json'))),rootLock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json')));
for(const [name,pkg] of Object.entries(lock.packages)){
 if(!name)continue;
 const {dev,devOptional,...expected}=rootLock.packages[name]||{};
 if(!pkg.integrity||pkg.link||JSON.stringify(pkg)!==JSON.stringify(expected))throw Error('LOCK_CLOSURE_MISMATCH '+name);
}
const changed=Object.keys(manifest.files).filter(n=>oldManifest.files[n]&&oldManifest.files[n]!==manifest.files[n]);
const added=Object.keys(manifest.files).filter(n=>!oldManifest.files[n]);
const removed=Object.keys(oldManifest.files).filter(n=>!manifest.files[n]);
const evidence={task:'TASK-010',productionGo:false,observedAt:new Date().toISOString(),platform:process.platform,node:process.version,arch:process.arch,
 old:{deployCommit:oldDeploy,sourceRevision:oldSource,artifactId:expectedOldId,payloadFiles:Object.keys(oldManifest.files).length,sourceFiles:Object.keys(oldManifest.sources).length,sourceComparison:oldSourceComparison,directory:path.relative(root,oldDirectory).replace(/\\/g,'/')},
 candidate:{...built,sourceRevision:manifest.sourceRevision,payloadFiles:Object.keys(manifest.files).length,sourceFiles:Object.keys(manifest.sources).length,lockedRuntimePackages:Object.keys(lock.packages).length-1},changed,added,removed};
fs.writeFileSync(path.join(evidenceRoot,'audit.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({oldDirectory:evidence.old.directory,currentDirectory:built.directory,evidence:path.relative(root,path.join(evidenceRoot,'audit.json')).replace(/\\/g,'/'),oldSourcesExact:oldSourceComparison.filter(x=>x.match==='git-byte-exact').length,oldSourcesCrlf:oldSourceComparison.filter(x=>x.match==='git-text-with-CRLF').length,changed,added,removed},null,2));
