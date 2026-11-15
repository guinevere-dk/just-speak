'use strict';
// Create-only public preparation. No installation, CI, secrets or runtime start.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module');
const {execFileSync}=require('node:child_process'),ts=require('typescript');
const {buildLegacyMaintenancePackage}=require('./legacyMaintenancePackage.cjs');
const {publicText,validateRuntimeLock}=require('./prepareLegacyRuntimeCi.cjs');
const HELPER_REVISION='c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5';
const BASE_RUNNER_SHA='c909c4d57290f31f5c1c4667afe3bf3ea9019ffa64061d2c8ca0cf54f4e98390';
const ROOTS=['legacyMaintenanceLauncher','legacyOperatorControl','sqliteSnapshotCapture','recoveryKeyEnvelope','syntheticPcBackupDrill'];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),json=x=>JSON.stringify(x,null,2)+'\n';
const check=(yes,code)=>{if(!yes)throw Error('RECOVERY_LINUX_PREP_'+code);};
const relative=x=>typeof x==='string'&&/^[A-Za-z0-9_.+/-]+$/.test(x)&&!x.split('/').some(p=>!p||p==='.'||p==='..')&&!path.posix.isAbsolute(x);
function toolkit(read){
 check(ts.version==='6.0.3','COMPILER');const files={},sources={},seen=new Set();
 const visit=file=>{
  if(seen.has(file))return;check(relative(file)&&file.endsWith('.ts')&&seen.size<32,'SOURCE_CLOSURE');seen.add(file);
  const text=read(file);publicText(text);sources[file]=sha(text);
  const compiled=ts.transpileModule(text,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true,newLine:ts.NewLineKind.LineFeed}});
  check(!compiled.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error),'TRANSPILE');
  files['toolkit/'+file.replace(/\.ts$/,'.js')]=compiled.outputText;
  const tree=ts.createSourceFile(file,compiled.outputText,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const walk=n=>{if(ts.isCallExpression(n)&&(n.expression.getText(tree)==='require'||n.expression.kind===ts.SyntaxKind.ImportKeyword)){
   check(n.arguments.length===1&&ts.isStringLiteral(n.arguments[0]),'DYNAMIC_IMPORT');const name=n.arguments[0].text;
   if(name.startsWith('.'))visit(path.posix.normalize(path.posix.join(path.posix.dirname(file),name))+'.ts');
   else check(Module.isBuiltin(name)||name==='better-sqlite3','EXTERNAL_IMPORT');
  }ts.forEachChild(n,walk);};walk(tree);
 };
 ROOTS.forEach(n=>visit('scripts/recovery/'+n+'.ts'));return{files,sources};
}
function deriveRunner(original,manifestSha){
 check(sha(original)===BASE_RUNNER_SHA&&/^[a-f0-9]{64}$/.test(manifestSha),'RUNNER_BINDING');
 const old='/node/bin/node --max-old-space-size=512 /input/legacyRuntimeSmoke.cjs \\\n  --account-package /input/account-source-package.json --account-artifact "$account" \\\n  --gateway-package /input/gateway-source-package.json --gateway-artifact "$gateway" \\\n  --dependencies-dir /deps/node_modules --fixture-root /var/data --report /out/runtime.json';
 check(original.split(old).length===2,'RUNNER_ANCHOR');
 return original.replace(old,'/node/bin/node --max-old-space-size=512 /input/legacyRecoveryLinuxProbe.cjs \\\n  --manifest-sha '+manifestSha+' --report /out/runtime.json');
}
function makePreparation({repoRoot,probe}){
 check(path.isAbsolute(repoRoot),'REPOSITORY');publicText(probe);
 const read=file=>{check(relative(file),'GIT_PATH');return execFileSync('git',['cat-file','blob',HELPER_REVISION+':'+file],{cwd:repoRoot,encoding:'utf8',maxBuffer:4*1024*1024});};
 const parts=toolkit(read),files={...parts.files,'legacyRecoveryLinuxProbe.cjs':probe,'legacyRuntimeSmoke.cjs':read('scripts/recovery/legacyRuntimeSmoke.cjs')},artifacts={};
 for(const role of ['account','gateway']){
  const pkg=buildLegacyMaintenancePackage({repoRoot,role,recoveryRevision:HELPER_REVISION,includeOperatorControl:true});artifacts[role]=pkg.artifactId;
  check(pkg.manifest.helperSources.every(s=>s.revision===HELPER_REVISION&&!s.workingSourceOverride),'HELPER_BINDING');
  for(const [name,text]of Object.entries(pkg.payload)){check(relative(name),'PACKAGE_PATH');publicText(text);files[role+'/'+name]=text;}
  if(role==='account'){files['package.json']=pkg.payload['package.json'];files['package-lock.json']=pkg.payload['package-lock.json'];}
 }
 validateRuntimeLock(files['package.json'],files['package-lock.json']);
 for(const text of Object.values(files))publicText(text);
 const manifest={format:'legacy-recovery-linux-input-v1',helperRevision:HELPER_REVISION,compiler:ts.version,artifacts,toolkitSources:parts.sources,
  files:Object.fromEntries(Object.entries(files).map(([name,text])=>[name,{bytes:Buffer.byteLength(text),sha256:sha(text)}])),
  originalRepositoryIncluded:false,productionApproval:false,actualRuntimeScope:'GATEWAY_MOCK_AND_ACCOUNT_COLD_HOLD',nativeArchiveVerification:'REQUIRED_SEPARATE_PREEXEC_STEP'};
 const raw=json(manifest),manifestSha256=sha(raw);files['recovery-inputs.json']=raw;
 return{files,manifest,manifestSha256,runner:deriveRunner(read('scripts/recovery/runLegacyRuntimeLinux.sh'),manifestSha256)};
}
function writePreparation(directory,prepared){
 check(path.isAbsolute(directory)&&path.resolve(directory)===directory,'OUTPUT_PATH');
 for(let at=path.dirname(directory);;at=path.dirname(at)){const st=fs.lstatSync(at);check(st.isDirectory()&&!st.isSymbolicLink(),'OUTPUT_PARENT');if(path.dirname(at)===at)break;}
 check(!fs.existsSync(directory),'NEW_OUTPUT_REQUIRED');fs.mkdirSync(directory,{mode:0o700});
 const files={...prepared.files,'run-legacy-recovery-linux.sh':prepared.runner};
 for(const [name,text]of Object.entries(files)){
  check(relative(name)&&typeof text==='string'&&Buffer.byteLength(text)<=4*1024*1024,'OUTPUT_FILE');
  const file=path.join(directory,...name.split('/'));fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const fd=fs.openSync(file,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY|(fs.constants.O_NOFOLLOW||0),0o600);
  try{fs.writeFileSync(fd,text);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 }
 return{status:'PUBLIC_RECOVERY_INPUTS_PREPARED_NOT_EXECUTED',manifestSha256:prepared.manifestSha256,artifacts:prepared.manifest.artifacts,
  helperRevision:HELPER_REVISION,runnerSha256:sha(prepared.runner),baseRunnerSha256:BASE_RUNNER_SHA,files:Object.keys(files).length,
  bytes:Object.values(files).reduce((n,x)=>n+Buffer.byteLength(x),0),ciExecuted:false,nativeExecuted:false,productionApproval:false};
}
function main(argv){
 check(argv.length===6&&argv[0]==='--repo'&&argv[2]==='--revision'&&argv[4]==='--output','CLI');const [repo,revision,out]=[argv[1],argv[3],argv[5]];
 check(/^[a-f0-9]{40}$/.test(revision)&&path.isAbsolute(repo),'REVISION');
 const get=file=>execFileSync('git',['cat-file','blob',revision+':'+file],{cwd:repo,encoding:'utf8',maxBuffer:4*1024*1024});
 for(const file of ['scripts/recovery/prepareLegacyRecoveryLinux.cjs','scripts/recovery/legacyMaintenancePackage.cjs','scripts/recovery/legacyMaintenancePatch.cjs','scripts/recovery/prepareLegacyRuntimeCi.cjs'])
  check(fs.readFileSync(path.join(repo,file),'utf8').replace(/\r\n/g,'\n')===get(file).replace(/\r\n/g,'\n'),'TOOL_SOURCE_CHANGED');
 return writePreparation(path.resolve(out),makePreparation({repoRoot:repo,probe:get('scripts/recovery/legacyRecoveryLinuxProbe.cjs')}));
}
if(require.main===module){try{console.log(json(main(process.argv.slice(2))));}catch(e){console.log(json({status:'STOP',reason:/^RECOVERY_LINUX_PREP_[A-Z_]+$/.test(e?.message)?e.message:'RECOVERY_LINUX_PREP_SAFE_STOP',productionApproval:false}));process.exitCode=1;}}
module.exports={makePreparation,writePreparation,deriveRunner,toolkit,HELPER_REVISION,BASE_RUNNER_SHA,main};
