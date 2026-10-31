'use strict';
// Only committed Git payloads and an offline immutable local build. No provider,
// credential, DB import, caller-supplied path, or operation on previous outputs.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const root=path.resolve(__dirname,'../..');
const oldCommit='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const oldArtifactId='e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1';
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
exports.prepare=()=>{
 const build=require('../../scripts/buildBetaGateway.cjs').build('account-verification');
 const current=path.join(root,build.directory),currentManifest=JSON.parse(fs.readFileSync(path.join(current,'artifact.json')));
 if(hash(fs.readFileSync(path.join(current,'artifact.json')))!==build.artifactId)throw Error('CANDIDATE_IDENTITY_MISMATCH');
 for(const [file,sha] of Object.entries(currentManifest.files))if(hash(fs.readFileSync(path.join(current,file)))!==sha)throw Error('CANDIDATE_PAYLOAD_MISMATCH');
 const run=fs.mkdtempSync(path.join(root,'artifacts','task-010-migration-')),old=path.join(run,'old-emitted');fs.mkdirSync(old);
 const blob=file=>cp.execFileSync('git',['show',oldCommit+':'+file],{cwd:root,maxBuffer:8*1024*1024,windowsHide:true});
 const manifestBytes=blob('artifact.json');
 if(hash(manifestBytes)!==oldArtifactId)throw Error('OLD_ARTIFACT_IDENTITY_MISMATCH');
 const manifest=JSON.parse(manifestBytes),copied=new Set();
 const copy=file=>{
  if(copied.has(file))return;if(!file.startsWith('app/')||!file.endsWith('.js')||!manifest.files[file]||file.includes('..'))throw Error('OLD_MODULE_NOT_MANIFESTED');
  const bytes=blob(file);if(hash(bytes)!==manifest.files[file])throw Error('OLD_MODULE_HASH_MISMATCH');
  const target=path.join(old,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes,{flag:'wx'});copied.add(file);
  for(const m of bytes.toString('utf8').matchAll(/require\(["']([^"']+)["']\)/g))if(m[1].startsWith('.')){
   const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(file),m[1]));
   copy(manifest.files[resolved+'.js']?resolved+'.js':resolved+'/index.js');
  }
 };
 const modules=['billing/creditPackLedger','billing/subscriptionStore','billing/allowanceLedger','accounts/accountAiResults','accounts/accountDeletionRequests'];
 modules.forEach(name=>copy('app/src/server/'+name+'.js'));
 fs.writeFileSync(path.join(run,'artifact-provenance.json'),JSON.stringify({oldCommit,oldArtifactId,oldSourceRevision:manifest.sourceRevision,currentArtifactId:build.artifactId,currentSourceRevision:currentManifest.sourceRevision,copiedOldFiles:[...copied].sort(),productionGo:false},null,2)+'\n',{flag:'wx'});
 return {run,old,current,oldCommit,oldArtifactId,currentArtifactId:build.artifactId};
};
