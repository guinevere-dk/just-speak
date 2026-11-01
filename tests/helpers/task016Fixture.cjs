'use strict';
// Test-only bounded synthetic data. No production directory or caller-supplied
// source is accepted. Partial fixtures/evidence deliberately remain on disk.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const known=new WeakSet(),root=path.resolve(__dirname,'../..');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const data={'package.json':'{"name":"task016-fixture","version":"1.0.0"}',
 'node_modules/@task016/rn/package.json':'{"name":"@task016/rn","version":"1.0.0"}',
 'node_modules/@task016/plugin/package.json':'{"name":"@task016/plugin","version":"1.0.0"}',
 'public.txt':'SYNTHETIC_PUBLIC_ONLY'};
function put(file,bytes){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes,{flag:'wx'});}
function fixture(){
 const base=fs.mkdtempSync(path.join(root,'artifacts/task-016-fixture-'));
 const f={base,source:path.join(base,'source'),target:path.join(base,'clone'),files:Object.keys(data)};
 for(const [name,bytes] of Object.entries(data))put(path.join(f.source,name),bytes);
 known.add(f);return f;
}
function snapshot(f){if(!known.has(f))throw Error('FIXTURE_ONLY');return Object.fromEntries(f.files.map(name=>{
 const file=path.join(f.source,name),s=fs.lstatSync(file);
 return [name,{sha256:s.isSymbolicLink()?null:hash(fs.readFileSync(file)),mtime:s.mtimeMs,size:s.size,identity:`${s.dev}:${s.ino}`,nlink:s.nlink}];}));}
function copy(f,expected,phase=()=>{}){
 if(!known.has(f))throw Error('FIXTURE_ONLY');
 // Fixed manifest from synthetic literals, not installation metadata.
 const initial=snapshot(f);if(JSON.stringify(initial)!==JSON.stringify(expected))throw Error('SOURCE_DRIFT');
 for(const name of f.files){
  let current=f.source;
  for(const part of name.split('/')){current=path.join(current,part);const s=fs.lstatSync(current);if(s.isSymbolicLink()||fs.realpathSync.native(current)!==current||(s.isFile()&&s.nlink!==1))throw Error('LINK');}
 }
 fs.mkdirSync(f.target); // atomic one-shot claim; EEXIST never resumes
 let count=0;
 for(const name of f.files){
  phase(count);
  if(JSON.stringify(snapshot(f))!==JSON.stringify(expected))throw Error('SOURCE_DRIFT');
  const src=path.join(f.source,name),dest=path.join(f.target,name);
  if(dest.length>240)throw Error('PATH_LIMIT');
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const bytes=fs.readFileSync(src);if(hash(bytes)!==expected[name].sha256)throw Error('SOURCE_DRIFT');
  const fd=fs.openSync(dest,'wx');try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const a=fs.statSync(src),b=fs.statSync(dest);
  if(b.nlink!==1||`${a.dev}:${a.ino}`===`${b.dev}:${b.ino}`||hash(fs.readFileSync(dest))!==expected[name].sha256)throw Error('COPY_VERIFY');
  count++;
 }
 if(JSON.stringify(snapshot(f))!==JSON.stringify(expected))throw Error('SOURCE_DRIFT');
 return {scope:'SYNTHETIC_ONLY',files:count,buildAllowed:false};
}
module.exports={fixture,snapshot,copy,put,hash};
