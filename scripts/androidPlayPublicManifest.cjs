'use strict';
// Read-only byte pinning, not a source selector, copier or execution authority.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {validatePublicPaths} = require('./androidPlayIsolatedStage.cjs');
const rnPublicPolicy = require('./androidRnPublicFiles.json');
const repository = path.resolve(__dirname, '..');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function deny(code) { const error = new Error(code); error.safeCode = code; throw error; }
function shape(value, keys) {
  if (!value || Array.isArray(value) || Object.keys(value).sort().join('|') !== keys.slice().sort().join('|')) deny('SELECTION_REJECTED');
}
function metadata(root, relative) {
  let current = root;
  for (const part of relative.split('/').slice(0, -1)) {
    current = path.join(current, part); const s = fs.lstatSync(current);
    if (!s.isDirectory() || s.isSymbolicLink() || fs.realpathSync.native(current) !== current) deny('ANCESTRY_UNSAFE');
  }
  const file = path.join(root, relative), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || !stat.ino ||
      fs.realpathSync.native(file) !== file) deny('FILE_UNSAFE');
  return stat;
}
function same(a, b) { return a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
  a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.nlink === b.nlink; }
function read(root, relative, before) {
  if (!same(before, metadata(root, relative))) deny('METADATA_DRIFT');
  const fd = fs.openSync(path.join(root, relative), fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    if (!same(before, fs.fstatSync(fd))) deny('OPEN_DRIFT');
    const bytes = fs.readFileSync(fd);
    if (!same(before, fs.fstatSync(fd)) || !same(before, metadata(root, relative)) || bytes.length !== before.size) deny('READ_DRIFT');
    return bytes;
  } finally { fs.closeSync(fd); }
}
function generate(root, selectionJson) {
  const partialFiles = [], provenance = [];
  let phase = 'SELECTION';
  const base = {externalStageAllowed:false,buildAllowed:false,SIGNED_PLAY_AAB:false,PLAY_UPLOAD:false,PRODUCTION_GO:false};
  try {
    if (typeof root !== 'string' || path.resolve(root) !== root ||
        !(root === repository || path.dirname(root) === path.join(repository, 'artifacts') && /^task-023-[A-Za-z0-9-]+$/.test(path.basename(root)))) deny('ROOT_REJECTED');
    // Validate every actual root ancestor without enumerating unrelated paths.
    let cursor = path.parse(root).root;
    for (const part of root.slice(cursor.length).split(path.sep)) {
      cursor = path.join(cursor, part);const s = fs.lstatSync(cursor);
      if (!s.isDirectory() || s.isSymbolicLink() || fs.realpathSync.native(cursor) !== cursor) deny('ANCESTRY_UNSAFE');
    }
    if (typeof selectionJson !== 'string' || Buffer.byteLength(selectionJson) > 32*1024**2) deny('SELECTION_REJECTED');
    const input = JSON.parse(selectionJson);shape(input,['sourceSha','lockSha256','entries']);
    if (!/^[a-f0-9]{40}$/.test(input.sourceSha) || !/^[a-f0-9]{64}$/.test(input.lockSha256) ||
        !Array.isArray(input.entries) || !input.entries.length || input.entries.length > 50000) deny('SELECTION_REJECTED');
    for(const e of input.entries) {
      shape(e,e.kind === 'source'?['path','kind','gitBlob']:['path','kind']);
      if(e.kind === 'source' && !/^[a-f0-9]{40}$/.test(e.gitBlob)) deny('PROVENANCE_REJECTED');
    }
    validatePublicPaths(input.entries); // shared allowlist/collision policy; no duplication
    phase = 'LOCK';const lockMeta=metadata(root,'package-lock.json'),lockBytes=read(root,'package-lock.json',lockMeta);
    if(sha256(lockBytes)!==input.lockSha256)deny('LOCK_DRIFT');
    const lock=JSON.parse(lockBytes),packages=Object.keys(lock.packages||{}).filter(p=>p.startsWith('node_modules/')).sort((a,b)=>b.length-a.length);
    const checkedPackages=new Map(),observations=[];let total=0;
    phase='PRECHECK';
    for(const e of input.entries) {
      let origin={kind:'git',blob:e.gitBlob};
      if(e.kind==='dependency') {
        const packageRoot=packages.find(p=>e.path.startsWith(p+'/'));
        if(!packageRoot)deny('UNKNOWN_DISTRIBUTION');
        if(!checkedPackages.has(packageRoot)) {
          const p=packageRoot+'/package.json',m=metadata(root,p),bytes=read(root,p,m),installed=JSON.parse(bytes),expected=lock.packages[packageRoot];
          if(expected.link || typeof expected.integrity!=='string' || !expected.version || installed.version!==expected.version)deny('PACKAGE_PROVENANCE');
          checkedPackages.set(packageRoot,{kind:'lock-associated-local-bytes',packageRoot,version:expected.version,
            lockIntegrity:expected.integrity,installedMetadataSha256:sha256(bytes),registryByteAttestation:'NOT_VERIFIED',metadata:{path:p,stat:m}});
        }
        origin=checkedPackages.get(packageRoot);
        if(Object.hasOwn(rnPublicPolicy.files,e.path) && (packageRoot!=='node_modules/react-native' ||
            origin.version!==rnPublicPolicy.reactNativeVersion || origin.lockIntegrity!==rnPublicPolicy.lockIntegrity ||
            origin.installedMetadataSha256!==rnPublicPolicy.packageJsonSha256))deny('RN_PUBLIC_PROVENANCE');
      }
      const stat=metadata(root,e.path);total+=stat.size;
      if(stat.size>16*1024**2||total>1024**3)deny('BYTE_LIMIT');
      // Proposed 38-character short root, never probed or created.
      if(e.path.length+39>240)deny('PATH_LIMIT');
      observations.push({entry:e,stat,origin});
    }
    phase='HASH';
    for(const {entry:e,stat,origin} of observations) {
      const bytes=read(root,e.path,stat);
      const rnPin=rnPublicPolicy.files[e.path];
      if(rnPin&&(bytes.length!==rnPin.bytes||sha256(bytes)!==rnPin.sha256))deny('RN_PUBLIC_BYTES_PIN');
      if(e.kind==='source') {
        const blob=b=>crypto.createHash('sha1').update(Buffer.from('blob '+b.length+'\0')).update(b).digest('hex');
        if(blob(bytes)!==e.gitBlob) {
          if(!/\.(?:ts|tsx|js|json|gradle|properties|xml|java|kt|pro|bat|cjs)$/.test(e.path)&&e.path!=='android/gradlew')deny('SOURCE_BYTES_DRIFT');
          if(blob(Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n')))!==e.gitBlob)deny('SOURCE_BYTES_DRIFT');
        }
      }
      partialFiles.push({path:e.path,kind:e.kind,bytes:bytes.length,sha256:sha256(bytes)});
      const {metadata:unused,...redactedOrigin}=origin;provenance.push({path:e.path,...redactedOrigin});
    }
    phase='RECHECK';
    for(const {entry,stat} of observations)if(!same(stat,metadata(root,entry.path)))deny('FINAL_DRIFT');
    for(const p of checkedPackages.values())if(!same(p.metadata.stat,metadata(root,p.metadata.path)))deny('FINAL_PACKAGE_DRIFT');
    if(!same(lockMeta,metadata(root,'package-lock.json')))deny('FINAL_LOCK_DRIFT');
    const manifest={sourceSha:input.sourceSha,files:partialFiles};
    return {...base,status:'PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN',manifest,
      manifestSha256:sha256(JSON.stringify(manifest)),lockSha256:input.lockSha256,provenance,
      runtime:'RUNTIME_UNVERIFIED',registryByteAttestation:'NOT_VERIFIED'};
  } catch(error) {
    return {...base,status:'BLOCKED_INPUT_CLOSURE',manifest:null,partialFiles,phase,
      error:error.safeCode||(['ENOENT','EPERM','EACCES','PATH_COLLISION','PATH_REJECTED','INPUT_REJECTED'].includes(error.code)?error.code:'INPUT_OR_IO_REJECTED')};
  }
}
module.exports={generate};
if(require.main===module){process.stdout.write('{"status":"MANIFEST_SELECTION_REQUIRED","externalStageAllowed":false,"buildAllowed":false}\n');process.exitCode=1;}
