'use strict';
// Actual byte copier and single Debug child. Public CLI has no root/manifest override.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync,execFileSync}=require('node:child_process');
const {validatePublicPaths}=require('./androidPlayIsolatedStage.cjs');
const REPO=path.resolve(__dirname,'..'), ROOT='C:\\b\\t025-a217d7f-f240a08d';
const APPROVED='a217d7fab1a7ee3c63e6be0ce37d87fb1348a513';
const MANIFEST='f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910';
const POLICY='13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1';
const LOCK='5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const fail=code=>{throw Error(code);};
function ancestry(dir) {
  for(;;){const s=fs.lstatSync(dir);if(!s.isDirectory()||s.isSymbolicLink()||fs.realpathSync.native(dir)!==dir)fail('ANCESTRY_UNSAFE');const up=path.dirname(dir);if(up===dir)break;dir=up;}
}
function readEntry(base,e) {
  const file=path.join(base,...e.path.split('/')); ancestry(path.dirname(file));
  const a=fs.lstatSync(file);if(!a.isFile()||a.isSymbolicLink()||a.nlink!==1||!a.ino||a.size!==e.bytes)fail('SOURCE_IDENTITY_SIZE');
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try {const o=fs.fstatSync(fd),b=fs.readFileSync(fd),z=fs.fstatSync(fd),n=fs.lstatSync(file);
    if([o,z,n].some(s=>s.ino!==a.ino||s.dev!==a.dev||s.nlink!==1||s.size!==a.size||s.mtimeMs!==a.mtimeMs)||hash(b)!==e.sha256)fail('SOURCE_DRIFT');
    return {bytes:b,identity:`${a.dev}:${a.ino}`};
  } finally {fs.closeSync(fd);}
}
function approvedInput() {
  const raw=fs.readFileSync(path.join(REPO,'artifacts/task-025-rn-01/actual/public-manifest.json'));
  if(hash(raw)!==MANIFEST)fail('MANIFEST_DRIFT');const m=JSON.parse(raw);
  if(m.sourceSha!==APPROVED||m.files.length!==14918||m.files.reduce((n,e)=>n+e.bytes,0)!==157969783)fail('APPROVAL_DRIFT');
  validatePublicPaths(m.files);
  if(hash(fs.readFileSync(path.join(REPO,'scripts/androidRnPublicFiles.json')))!==POLICY||hash(fs.readFileSync(path.join(REPO,'package-lock.json')))!==LOCK)fail('POLICY_LOCK_DRIFT');
  const changed=new Set(execFileSync('git',['diff','--name-only',APPROVED,'HEAD'],{cwd:REPO,encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim().split('\n'));
  if(m.files.some(e=>e.kind==='source'&&changed.has(e.path)))fail('SOURCE_BLOB_DRIFT');
  return m;
}
function checkEntries(entries,destination) {
  validatePublicPaths(entries);
  if(entries.length>50000||entries.reduce((n,e)=>n+e.bytes,0)>1024**3||entries.some(e=>!Number.isSafeInteger(e.bytes)||e.bytes<0||e.bytes>16*1024**2||!/^[0-9a-f]{64}$/.test(e.sha256)||path.join(destination,e.path).length>240))fail('LIMIT_OR_HASH');
}
// Private shared implementation; public test harness is limited to fresh synthetic fixtures.
function copyEntries(source,destination,entries) {
  checkEntries(entries,destination);ancestry(destination);
  const initial=fs.lstatSync(destination), id=`${initial.dev}:${initial.ino}`;
  const result={status:'PUBLIC_STAGE_FAILED',copiedFiles:0,copiedBytes:0,files:[]};
  const owned=()=>{ancestry(destination);const s=fs.lstatSync(destination);if(`${s.dev}:${s.ino}`!==id)fail('CLAIM_CHANGED');};
  try {
    for(const e of entries){owned();if(Number(fs.statfsSync(destination).bavail)*Number(fs.statfsSync(destination).bsize)<8*1024**3)fail('DISK_HEADROOM');
      const src=readEntry(source,e),target=path.join(destination,...e.path.split('/'));
      fs.mkdirSync(path.dirname(target),{recursive:true});ancestry(path.dirname(target));owned();
      const fd=fs.openSync(target,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY,0o600);
      try{fs.writeFileSync(fd,src.bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      const dest=readEntry(destination,e);if(dest.identity===src.identity)fail('PHYSICAL_IDENTITY_SHARED');
      result.copiedFiles++;result.copiedBytes+=e.bytes;result.files.push({path:e.path,bytes:e.bytes,sha256:e.sha256,sourceIdentity:src.identity,destinationIdentity:dest.identity});
    }
    result.status='PUBLIC_STAGE_PASS';return result;
  }catch(e){result.reason=/^[A-Z_]+$/.test(e.message)?e.message:'IO_FAILURE';return result;}
}
function cleanEnvironment(root,tools) {
  if(!path.isAbsolute(root)||['java','gradle','sdk','node','jdk17','jdk21'].some(k=>typeof tools[k]!=='string'||!path.isAbsolute(tools[k])||/[\x00-\x1f,]/.test(tools[k])))fail('TOOL_PATH');
  if(tools.java!==path.join(tools.jdk21,'bin/java.exe')||tools.jdk17===tools.jdk21)fail('JDK_RUNTIME_PATH');
  const inside=p=>path.join(root,p);
  return {SystemRoot:process.env.SystemRoot,windir:process.env.SystemRoot,PATH:[path.dirname(tools.node),path.dirname(tools.java),path.join(process.env.SystemRoot||'C:\\Windows','System32')].join(path.delimiter),
    HOME:inside('home'),USERPROFILE:inside('home'),GRADLE_USER_HOME:inside('gradle-home'),TEMP:inside('temp'),TMP:inside('temp'),ANDROID_USER_HOME:inside('android-user'),ANDROID_HOME:tools.sdk,ANDROID_SDK_ROOT:tools.sdk,
    npm_config_cache:inside('npm-cache'),npm_config_userconfig:inside('empty-user.npmrc'),npm_config_globalconfig:inside('empty-global.npmrc'),METRO_CACHE:inside('metro-cache'),CI:'1',EXPO_NO_TELEMETRY:'1',EXPO_OFFLINE:'1',JAVA_HOME:tools.jdk21};
}
function debugPlan(root,tools,stageStatus,cacheStage,io={exists:fs.existsSync,read:fs.readFileSync}) {
  if(stageStatus!=='PUBLIC_STAGE_PASS')fail('STAGE_REQUIRED');
  const env=cleanEnvironment(root,tools);
  // A directory or source manifest alone is not evidence that an independent cache copy passed.
  if(!cacheStage||cacheStage.status!=='PUBLIC_CACHE_STAGE_PASS'||!/^[0-9a-f]{64}$/.test(tools.cacheManifestSha256||'')||
    cacheStage.manifestSha256!==tools.cacheManifestSha256||cacheStage.copiedFiles!==2321||cacheStage.copiedBytes!==958013303||
    cacheStage.verifiedSourceFiles!==2321||cacheStage.verifiedDestinationFiles!==2321||cacheStage.independentIdentities!==true||cacheStage.sourceDrift!==false)fail('CACHE_STAGE_REQUIRED');
  const cli=path.join(root,'tools/gradle-9.3.1/lib/gradle-gradle-cli-main-9.3.1.jar');
  if(tools.gradle!==cli)fail('GRADLE_CLI_PATH');
  // No wrapper invocation: its missing distribution must never initiate a download.
  const required=[tools.java,cli,path.join(tools.sdk,'platforms/android-36/android.jar'),
    path.join(root,'gradle-home/caches/modules-2/files-2.1'),path.join(root,'gradle-home/caches/modules-2/metadata-2.107'),
    ...[tools.jdk17,tools.jdk21].flatMap(jdk=>['release','bin/java.exe','bin/javac.exe'].map(f=>path.join(jdk,f)))];
  if(required.some(file=>!io.exists(file)))fail('DEBUG_BLOCKED_MISSING_OFFLINE_TOOL_DEPS');
  for(const [jdk,major] of [[tools.jdk17,'17'],[tools.jdk21,'21']]){
    const match=/^JAVA_VERSION="([^"]+)"\r?$/m.exec(io.read(path.join(jdk,'release'),'utf8'));
    if(!match||match[1].split('.')[0]!==major)fail('JDK_VERSION');
  }
  // These checks establish a launch plan only; the full offline dependency graph is still unverified.
  return {executable:tools.java,cwd:path.join(root,'android'),env,offlineDependencyClosure:'NOT_VERIFIED',args:[
    '-Duser.home='+path.join(root,'home'),'-Djava.io.tmpdir='+path.join(root,'temp'),'-jar',cli,
    ':app:bundleDebug','--offline','--no-daemon','--no-problems-report','--no-configuration-cache','--max-workers=2','--console=plain',
    '-Dorg.gradle.java.home='+tools.jdk21,'-PreactNativeArchitectures=arm64-v8a',
    '-Porg.gradle.java.installations.paths='+tools.jdk17+','+tools.jdk21,
    '-Porg.gradle.java.installations.auto-download=false','-Porg.gradle.java.installations.auto-detect=false',
    '-PinternalPlayCanary=false','-PtransferWorkspace=false','-PaccountVerificationClient=false','-PaccountAiVerification=false','-PaccountBilling=false']};
}
function resolveCandidate(root) {
  // Standard Node resolver; entrypoint resolution is evidence, not full runtime closure.
  const {createRequire}=require('node:module'),r=createRequire(path.join(root,'package.json'));
  return ['expo/package.json','react-native/package.json','@expo/cli','@react-native/codegen/package.json','hermes-compiler/package.json'].map(name=>{
    const f=r.resolve(name);if(!f.startsWith(root+path.sep))fail('RESOLVER_ESCAPE');return {name,relative:path.relative(root,f)};
  });
}
function child(action) {
  if(action!=='--copy-child'&&action!=='--debug-child')fail('ARGUMENT_REJECTED');
  // Launcher holds parent/candidate handles and supplies an OS restricted primary token.
  // Calling this CLI without that launcher is not an authorization mechanism.
  if(process.platform!=='win32'||process.cwd()!==ROOT)fail('ROOT_REJECTED');
  const evidence=path.join(ROOT,'evidence');ancestry(evidence);
  if(action==='--copy-child'){
    const m=approvedInput();const r=copyEntries(REPO,ROOT,m.files);
    if(r.status==='PUBLIC_STAGE_PASS'){try{r.resolution=resolveCandidate(ROOT);}catch{r.status='PUBLIC_STAGE_FAILED';r.reason='RESOLVER_CLOSURE';}}
    fs.writeFileSync(path.join(evidence,'copy.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});return r.status==='PUBLIC_STAGE_PASS'?0:1;
  }
  const stage=JSON.parse(fs.readFileSync(path.join(evidence,'copy.json')));
  // This one-shot claim persists even on failure, never overwrite or resume.
  fs.writeFileSync(path.join(evidence,'debug-invocation.json'),'{}\n',{flag:'wx'});
  const tools=JSON.parse(fs.readFileSync(path.join(evidence,'offline-tools.json')));
  const cacheStage=JSON.parse(fs.readFileSync(path.join(evidence,'cache-copy.json')));
  const plan=debugPlan(ROOT,tools,stage.status,cacheStage);
  for(const dir of ['home','temp','android-user','gradle-home','npm-cache','metro-cache'])fs.mkdirSync(path.join(ROOT,dir),{recursive:true});
  for(const f of ['empty-user.npmrc','empty-global.npmrc'])fs.writeFileSync(path.join(ROOT,f),'',{flag:'wx'});
  const keytool=path.join(path.dirname(tools.java),'keytool.exe');
  if(!fs.existsSync(keytool))fail('DEBUG_BLOCKED_MISSING_OFFLINE_TOOL_DEPS');
  const key=path.join(ROOT,'disposable-debug.keystore');
  if(fs.existsSync(key))fail('DEBUG_KEY_EXISTS');
  const keyResult=spawnSync(keytool,['-genkeypair','-keystore',key,'-storepass','android','-keypass','android','-alias','androiddebugkey','-dname','CN=Android Debug,O=Android,C=US','-keyalg','RSA','-keysize','2048','-validity','365','-noprompt'],{cwd:ROOT,env:plan.env,encoding:'utf8',windowsHide:true,timeout:30000});
  if(keyResult.status!==0)fail('DISPOSABLE_KEY_FAILED');
  fs.writeFileSync(path.join(evidence,'debug-key-created.json'),'{"debugKeyCreated":true}\n',{flag:'wx'});
  plan.args.push('-PveroryDebugKeystoreFile='+key);
  const log=fs.openSync(path.join(evidence,'gradle.log'),'wx');let result;
  fs.writeFileSync(path.join(evidence,'gradle-started.json'),'{"gradleInvocations":1}\n',{flag:'wx'});
  try{result=spawnSync(plan.executable,plan.args,{cwd:plan.cwd,env:plan.env,stdio:['ignore',log,log],windowsHide:true,timeout:30*60*1000});}finally{fs.closeSync(log);}
  const aab=path.join(ROOT,'android/app/build/outputs/bundle/debug/app-debug.aab');
  let aabEvidence=null;
  if(result.status===0&&fs.existsSync(aab)){
    const aabBytes=fs.readFileSync(aab),jarsigner=path.join(path.dirname(tools.java),'jarsigner.exe');
    const signature=spawnSync(jarsigner,['-verify',aab],{cwd:ROOT,env:plan.env,encoding:'utf8',windowsHide:true,timeout:60000});
    aabEvidence={bytes:aabBytes.length,sha256:hash(aabBytes),debugKeyCreated:true,jarsignerExit:signature.status,binaryManifest:'NOT_VERIFIED',abi:'NOT_VERIFIED',hermes:'NOT_VERIFIED'};
  }
  fs.writeFileSync(path.join(evidence,'debug-result.json'),JSON.stringify({gradleInvocations:1,exit:result.status,status:result.status===0?'DEBUG_AAB_NOT_YET_VERIFIED':'DEBUG_FAILED',aab:aabEvidence})+'\n',{flag:'wx'});
  return result.status===0?0:1;
}
function fixture(name,entries) {
  if(!/^[a-z0-9-]{1,48}$/.test(name))fail('FIXTURE_REJECTED');
  const base=path.join(REPO,'artifacts/task-026-executor-fixtures',name);fs.mkdirSync(base,{recursive:false});
  const source=path.join(base,'source'),dest=path.join(base,'destination');fs.mkdirSync(source);fs.mkdirSync(dest);
  for(const e of entries){checkEntries([e],dest);const f=path.join(source,e.path);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,e.content,{flag:'wx'});}
  return {base,source,dest,run:()=>copyEntries(source,dest,entries)};
}
module.exports={checkEntries,cleanEnvironment,debugPlan,fixture};
if(require.main===module){try{process.exitCode=child(process.argv.length===3?process.argv[2]:'');}catch{process.stderr.write('TASK026_EXECUTOR_STOP\n');process.exitCode=1;}}
