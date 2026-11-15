'use strict';
// Public Git-input preparation only. This does not run npm, a legacy server,
// credentials, a production database, deployment or any network operation.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const HELPER_REVISION='88c61eef0d943239e56425fd484430baf0145bdd';
const ARTIFACTS=Object.freeze({account:'ddf3ed8ce417de12a4f5ec50a6fa506ff1fb842d15d19b663f69a16d331372f4',gateway:'7003bd4daea8b80efcd188dade1da0e29988e5e60ab9d80b457d58cbf2c81b8c'});
const SOURCE_FILES=Object.freeze(['scripts/recovery/prepareLegacyRuntimeCi.cjs','scripts/recovery/legacyMaintenancePackage.cjs','scripts/recovery/legacyMaintenancePatch.cjs','scripts/recovery/legacyRuntimeSmoke.cjs']);
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const fail=code=>{throw Error('LEGACY_CI_PREP_'+code);};
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const safeRelative=value=>typeof value==='string'&&/^[a-zA-Z0-9@_.+/-]+$/.test(value)&&!value.split('/').some(x=>!x||x==='.'||x==='..')&&!path.posix.isAbsolute(value);
function publicText(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>4*1024*1024||text.includes('\0'))fail('PUBLIC_TEXT_SIZE');
  // Symbolic environment names and PEM-validation markers in public code are
  // allowed. Actual credential-shaped values and PEM material are not.
  if(/(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16})/.test(text)
    ||/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\s*[A-Za-z0-9+/=]{32,}/.test(text)
    ||/[A-Za-z]:[\\/]+Users[\\/]+[^\s"'\\/]+/i.test(text)
    ||/\/(?:Users|home)\/[A-Za-z0-9_.-]+\//.test(text))fail('PUBLIC_TEXT_SENSITIVE');
  return true;
}
function validateRuntimeLock(packageText,lockText){
  publicText(packageText);publicText(lockText);
  let pkg,lock;try{pkg=JSON.parse(packageText);lock=JSON.parse(lockText);}catch{fail('LOCK_JSON');}
  if(!plain(pkg)||!plain(pkg.dependencies)||pkg.private!==true||Object.hasOwn(pkg,'scripts')||!plain(lock)||lock.lockfileVersion!==3||!plain(lock.packages)||!plain(lock.packages[''])
    ||lock.name!==pkg.name||lock.version!==pkg.version||lock.packages[''].name!==pkg.name||lock.packages[''].version!==pkg.version
    ||JSON.stringify(lock.packages[''].dependencies)!==JSON.stringify(pkg.dependencies)||JSON.stringify(lock.packages[''].engines)!==JSON.stringify(pkg.engines))fail('LOCK_ROOT');
  const entries=[];
  for(const [key,entry]of Object.entries(lock.packages)){
    if(key==='')continue;
    if(!safeRelative(key)||!key.startsWith('node_modules/')||!plain(entry)||entry.link||typeof entry.version!=='string'||!entry.version)fail('LOCK_ENTRY');
    let url;try{url=new URL(entry.resolved);}catch{fail('LOCK_ORIGIN');}
    if(typeof entry.resolved!=='string'||url.protocol!=='https:'||url.hostname!=='registry.npmjs.org'||url.port||url.username||url.password||url.search||url.hash
      ||!entry.resolved.startsWith('https://registry.npmjs.org/')||!url.pathname.endsWith('.tgz')||/%(?:2e|2f|5c)/i.test(url.pathname)||url.href!==entry.resolved)fail('LOCK_ORIGIN');
    const integrity=entry.integrity;
    if(typeof integrity!=='string'||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity))fail('LOCK_INTEGRITY');
    const bytes=Buffer.from(integrity.slice(7),'base64');
    if(bytes.length!==64||bytes.toString('base64')!==integrity.slice(7))fail('LOCK_INTEGRITY');
    entries.push({path:key,version:entry.version,resolved:entry.resolved,integrity});
  }
  for(const [name,version]of Object.entries(pkg.dependencies))if(!safeRelative(name)||typeof version!=='string'||lock.packages['node_modules/'+name]?.version!==version)fail('LOCK_DIRECT');
  if(!entries.length||entries.length>512)fail('LOCK_COUNT');
  return{entries:entries.length,registry:'https://registry.npmjs.org',integrityAlgorithm:'sha512',installed:false,archivesDownloaded:false};
}
function plainDirectory(directory){
  if(!path.isAbsolute(directory)||path.resolve(directory)!==directory)fail('DIRECTORY_ABSOLUTE');
  for(let at=directory;;at=path.dirname(at)){
    const st=fs.lstatSync(at);if(!st.isDirectory()||st.isSymbolicLink())fail('DIRECTORY_LINK');
    if(path.dirname(at)===at)break;
  }
  if(fs.realpathSync(directory)!==directory)fail('DIRECTORY_REALPATH');
}
function regularFile(file){
  plainDirectory(path.dirname(file));const st=fs.lstatSync(file);
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>4*1024*1024)fail('SOURCE_FILE');
  return fs.readFileSync(file,'utf8');
}
function makePreparation({account,gateway,smoke,revision,sourceHashes}){
  if(!/^[a-f0-9]{40}$/.test(revision)||!plain(sourceHashes)||Object.keys(sourceHashes).sort().join('|')!==[...SOURCE_FILES].sort().join('|')||Object.values(sourceHashes).some(h=>!/^[a-f0-9]{64}$/.test(h)))fail('REVISION_INPUT');
  const {verifyLegacyMaintenancePackage}=require('./legacyMaintenancePackage.cjs');
  const locks={};
  for(const [role,pkg]of Object.entries({account,gateway})){
    verifyLegacyMaintenancePackage(pkg,ARTIFACTS[role]);
    if(pkg.manifest.recoveryRevision!==HELPER_REVISION||pkg.manifest.compiler!=='6.0.3'||pkg.manifest.helperSources.some(s=>s.workingSourceOverride||s.revision!==HELPER_REVISION))fail('HELPER_BINDING');
    for(const [file,text]of Object.entries(pkg.payload)){if(!safeRelative(file))fail('PAYLOAD_PATH');publicText(text);}
    locks[role]=validateRuntimeLock(pkg.payload['package.json'],pkg.payload['package-lock.json']);
  }
  publicText(smoke);if(sha(smoke)!==sourceHashes['scripts/recovery/legacyRuntimeSmoke.cjs'])fail('SMOKE_HASH');
  const files={
    'account-source-package.json':json(account),'gateway-source-package.json':json(gateway),
    'package.json':account.payload['package.json'],'package-lock.json':account.payload['package-lock.json'],
    'legacyRuntimeSmoke.cjs':smoke,
  };
  const manifest={format:'legacy-runtime-ci-preparation-v1',candidateRevision:revision,helperRevision:HELPER_REVISION,compiler:'6.0.3',artifactIds:ARTIFACTS,
    publicSourceSha256:sourceHashes,runtimeLocks:locks,
    files:Object.fromEntries(Object.entries(files).map(([name,text])=>[name,{sha256:sha(text),bytes:Buffer.byteLength(text)}])),
    publicScan:'CREDENTIAL_PATTERNS_AND_PERSONAL_PATHS_CHECKED_NOT_A_SANDBOX',
    originalRepositoryIncluded:false,npmExecuted:false,productionAccess:false,productionApproval:false,nativeDependenciesVerified:false};
  files['preparation-manifest.json']=json(manifest);
  return{files,manifest};
}
function writePreparation(outputDirectory,preparation){
  if(!path.isAbsolute(outputDirectory)||path.resolve(outputDirectory)!==outputDirectory||path.dirname(outputDirectory)===outputDirectory)fail('OUTPUT_ABSOLUTE');
  plainDirectory(path.dirname(outputDirectory));
  if(fs.existsSync(outputDirectory)){plainDirectory(outputDirectory);if(fs.readdirSync(outputDirectory).length)fail('OUTPUT_NOT_EMPTY');}
  else fs.mkdirSync(outputDirectory,{mode:0o700});
  plainDirectory(outputDirectory);const directory=fs.lstatSync(outputDirectory);
  const names=['account-source-package.json','gateway-source-package.json','package.json','package-lock.json','legacyRuntimeSmoke.cjs','preparation-manifest.json'];
  if(!plain(preparation?.files)||Object.keys(preparation.files).sort().join('|')!==names.sort().join('|'))fail('OUTPUT_SET');
  for(const name of names){
    const current=fs.lstatSync(outputDirectory);
    if(current.dev!==directory.dev||current.ino!==directory.ino||current.isSymbolicLink())fail('OUTPUT_REPLACED');
    const data=preparation.files[name];if(typeof data!=='string'||Buffer.byteLength(data)>4*1024*1024)fail('OUTPUT_SIZE');
    let fd;try{fd=fs.openSync(path.join(outputDirectory,name),fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY|(fs.constants.O_NOFOLLOW||0),0o600);fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{if(fd!==undefined)fs.closeSync(fd);}
  }
  if(process.platform!=='win32'){const fd=fs.openSync(outputDirectory,fs.constants.O_RDONLY|(fs.constants.O_DIRECTORY||0));try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
  return{status:'PUBLIC_RUNTIME_INPUTS_PREPARED_NOT_EXECUTED',candidateRevision:preparation.manifest.candidateRevision,files:names.length,
    bytes:Object.values(preparation.files).reduce((n,text)=>n+Buffer.byteLength(text),0),manifestSha256:sha(preparation.files['preparation-manifest.json']),artifactIds:ARTIFACTS,npmExecuted:false,productionApproval:false};
}
function prepareRuntimeCi({repoRoot,revision,outputDirectory}){
  if(!/^[a-f0-9]{40}$/.test(revision))fail('REVISION_INPUT');plainDirectory(repoRoot);
  const git=args=>execFileSync('git',args,{cwd:repoRoot,encoding:'utf8',maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
  if(git(['rev-parse','HEAD']).trim()!==revision)fail('HEAD_MISMATCH');
  const sourceHashes={},sources={};
  for(const file of SOURCE_FILES){
    const committed=git(['cat-file','blob',revision+':'+file]);
    if(regularFile(path.join(repoRoot,file)).replace(/\r\n/g,'\n')!==committed.replace(/\r\n/g,'\n'))fail('SOURCE_CHANGED');
    sources[file]=committed;sourceHashes[file]=sha(committed);
  }
  if(path.resolve(__filename)!==path.join(repoRoot,'scripts','recovery','prepareLegacyRuntimeCi.cjs'))fail('SCRIPT_REPOSITORY');
  const {buildLegacyMaintenancePackage}=require('./legacyMaintenancePackage.cjs');
  const account=buildLegacyMaintenancePackage({repoRoot,role:'account',recoveryRevision:HELPER_REVISION});
  const gateway=buildLegacyMaintenancePackage({repoRoot,role:'gateway',recoveryRevision:HELPER_REVISION});
  return writePreparation(outputDirectory,makePreparation({account,gateway,smoke:sources['scripts/recovery/legacyRuntimeSmoke.cjs'],revision,sourceHashes}));
}
function main(argv){
  if(argv.length!==6||argv[0]!=='--repo'||argv[2]!=='--revision'||argv[4]!=='--output')fail('CLI');
  return prepareRuntimeCi({repoRoot:argv[1],revision:argv[3],outputDirectory:argv[5]});
}
if(require.main===module){try{process.stdout.write(json(main(process.argv.slice(2))));}catch(error){const reason=/^LEGACY_(?:CI_PREP|PACKAGE)_[A-Z_]+$/.test(error?.message)?error.message:'LEGACY_CI_PREP_STOP';process.stdout.write(json({status:'STOP',reason,productionApproval:false}));process.exitCode=1;}}
module.exports={prepareRuntimeCi,makePreparation,writePreparation,validateRuntimeLock,publicText,main,HELPER_REVISION,ARTIFACTS,SOURCE_FILES};
