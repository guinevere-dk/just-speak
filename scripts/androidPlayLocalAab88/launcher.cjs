'use strict';
// Candidate-only fixture launcher. No Gradle/signing/external staging branch.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const preflight = require('../androidPlayPreflight.cjs');
const planner = require('../androidPlayReleasePlan.cjs');
const copier = require('../androidPlayIsolatedStage.cjs');
const repository = path.resolve(__dirname, '../..');
const APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2';
const APP_LOCK_SHA256 = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce';
const literals = Object.freeze({'src/fixture.ts': 'export const synthetic = true;\n',
  'node_modules/demo/package.json': '{"name":"demo","version":"1.0.0"}\n'});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const ENV_PATHS = Object.freeze({HOME:'home', USERPROFILE:'home', GRADLE_USER_HOME:'gradle-home',
  TEMP:'temp', TMP:'temp', ANDROID_USER_HOME:'android-user', ANDROID_HOME:'android-sdk',
  ANDROID_SDK_ROOT:'android-sdk', NPM_CONFIG_CACHE:'npm-cache', METRO_CACHE_ROOT:'temp/metro-cache',
  APPDATA:'home/AppData/Roaming', LOCALAPPDATA:'home/AppData/Local'});
const PLAN_KEYS = ['mode','status','sourceSha','applicationId','versionName','versionCode','variant','abi',
  'selectors','taskIntent','buildAllowed','signedBuildReady','signingWrapper'];
function fail() { throw new Error('LOCAL_CANDIDATE_REJECTED'); }
function data(value, seen=new Set(), depth=0) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype || seen.has(value) || depth>8) fail();
  seen.add(value);
  for (const k of Reflect.ownKeys(value)) {
    const d = Object.getOwnPropertyDescriptor(value,k);
    if (typeof k !== 'string' || !Object.hasOwn(d,'value')) fail();
    if (d.value!==null && typeof d.value==='object') data(d.value,seen,depth+1);
    else if (!['string','number','boolean'].includes(typeof d.value)) fail();
  }
  seen.delete(value);
}
function keys(value,names) { data(value); if (Reflect.ownKeys(value).length!==names.length || names.some(k=>!Object.hasOwn(value,k))) fail(); }
function ancestry(file) {
  if (!path.isAbsolute(file) || path.resolve(file)!==file) fail();
  const parsed=path.parse(file); let at=parsed.root;
  for (const part of ['',...file.slice(parsed.root.length).split(path.sep).filter(Boolean)]) {
    if (part) at=path.join(at,part);
    const st=fs.lstatSync(at);
    if (!st.isDirectory() || st.isSymbolicLink() || fs.realpathSync.native(at)!==at) fail();
  }
}
function regular(file, expected) {
  ancestry(path.dirname(file)); const before=fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink!==1 || fs.realpathSync.native(file)!==file || before.size!==expected.bytes) fail();
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try {
    const st=fs.fstatSync(fd), bytes=fs.readFileSync(fd), after=fs.fstatSync(fd);
    if (st.ino!==before.ino || st.dev!==before.dev || after.mtimeMs!==before.mtimeMs || after.nlink!==1 ||
        bytes.length!==expected.bytes || digest(bytes)!==expected.sha256) fail();
    return {identity:`${st.dev}:${st.ino}`,mtimeMs:st.mtimeMs};
  } finally { fs.closeSync(fd); }
}
function fixtureScope(root) {
  if (typeof root!=='string' || path.dirname(root)!==path.join(repository,'artifacts') ||
      !/^task-020-local-aab88-[A-Za-z0-9-]+$/.test(path.basename(root))) fail();
}
function manifestForFixture() {
  return {sourceSha:APP_SHA,files:Object.entries(literals).map(([name,bytes])=>({
    path:name,kind:name.startsWith('node_modules/')?'dependency':'source',bytes:Buffer.byteLength(bytes),sha256:digest(bytes)}))};
}
function verifyFixture(root) {
  fixtureScope(root);
  const manifest=manifestForFixture();
  const observations=[];
  for (const item of manifest.files) {
    const a=regular(path.join(root,'input',item.path),item), b=regular(path.join(root,'stage',item.path),item);
    if (a.identity===b.identity) fail();
    observations.push({path:item.path,source:a,copy:b});
  }
  return observations;
}
const stub = `
const fs=require('node:fs'),path=require('node:path');
const fields=${JSON.stringify(ENV_PATHS)};
const root=process.cwd();
if(process.env.LOCAL_FIXTURE_SCENARIO==='interrupt')process.exit(23);
const matched=Object.entries(fields).every(([key,rel])=>process.env[key]===path.join(root,rel));
const result={schemaVersion:1,mode:'STUB_ONLY',cwdWithinCandidate:true,allEnvironmentPathsMatch:matched,
 inheritedCredentialNames:Object.keys(process.env).some(k=>/PASSWORD|SECRET|TOKEN|FIREBASE|PLAY_UPLOAD|NODE_OPTIONS/.test(k))};
fs.writeFileSync(path.join(root,'evidence/child-observation.json'),JSON.stringify(result),{flag:'wx'});
if(!matched||result.inheritedCredentialNames)process.exit(24);
`;
function noGo() { return {status:'NO_GO',buildAllowed:false,AAB_READY:false,gradleInvoked:false,
  expectedAppLockSha256:APP_LOCK_SHA256,fullDependencyClosure:'NOT_VERIFIED',
  signedBuildReady:false,PRODUCTION_GO:false}; }
function run(options, dependencies={}) {
  const denied=noGo();
  // Early non-overridable Build barrier; do not evaluate other arguments/getters.
  if (options && Object.getOwnPropertyDescriptor(options,'mode')?.value==='Build') return denied;
  let stage=null;
  try {
    data(options);
    if (options.mode==='inspect') {
      keys(options,['mode','preflightOptions']);
      if (options.preflightOptions.sourceSha!==APP_SHA) fail();
      const plan=planner.plan(options.preflightOptions,dependencies);
      return {...denied,status:'INSPECT_ONLY',sourceSha:plan.sourceSha,taskIntent:plan.taskIntent,
        verification:plan.verification};
    }
    keys(options,['mode','preflightOptions','fixtureRoot','scenario']);
    if (options.mode!=='fixture' || !['success','interrupt'].includes(options.scenario)) fail();
    data(options.preflightOptions);
    if (options.preflightOptions.sourceSha!==APP_SHA) fail();
    // Real existing checker/plan contract; no selectors/output inventory duplicate.
    const plan=planner.plan(options.preflightOptions,dependencies);
    const fixture=options.fixtureRoot;
    if (typeof fixture!=='string' || path.dirname(fixture)!==path.join(repository,'artifacts') ||
        !/^task-020-local-aab88-[A-Za-z0-9-]+$/.test(path.basename(fixture))) fail();
    const manifest=manifestForFixture();
    stage=copier.stageFixture({fixtureRoot:fixture,plan:Object.fromEntries(PLAN_KEYS.map(k=>[k,plan[k]])),
      manifest,manifestSha256:digest(JSON.stringify(manifest)),limits:{maxFiles:2,maxBytes:4096,minFreeBytes:8*1024**3}},{});
    if (stage.status!=='STAGE_FIXTURE_PASS') return {...denied,status:'STAGE_STOP',stage};
    const root=path.join(fixture,'stage'); ancestry(root);
    const before=verifyFixture(fixture,manifest);
    for (const relative of [...Object.values(ENV_PATHS),'evidence']) {
      fs.mkdirSync(path.join(root,relative),{recursive:true}); ancestry(path.join(root,relative));
    }
    fs.writeFileSync(path.join(root,'execution-claim.json'),JSON.stringify({schemaVersion:1,scope:'STUB_ONLY',sourceSha:APP_SHA}),{flag:'wx'});
    const env=Object.fromEntries(Object.entries(ENV_PATHS).map(([k,v])=>[k,path.join(root,v)]));
    for (const key of ['SystemRoot','WINDIR']) if (process.env[key]) env[key]=process.env[key];
    env.LOCAL_FIXTURE_SCENARIO=options.scenario;
    const child=spawnSync(process.execPath,['-e',stub],{cwd:root,env,shell:false,windowsHide:true,
      stdio:'ignore',timeout:5000});
    if (child.error || child.status!==0) return {...denied,status:'CHILD_STOP',partialPreserved:true,
      childExitCode:Number.isInteger(child.status)?child.status:null,childInvocations:1};
    const after=verifyFixture(fixture,manifest);
    if (JSON.stringify(before)!==JSON.stringify(after)) fail();
    const output=path.join(root,'evidence/child-observation.json');
    const expected={schemaVersion:1,mode:'STUB_ONLY',cwdWithinCandidate:true,allEnvironmentPathsMatch:true,inheritedCredentialNames:false};
    regular(output,{bytes:Buffer.byteLength(JSON.stringify(expected)),sha256:digest(JSON.stringify(expected))});
    const result={...denied,status:'FIXTURE_VERIFIED',sourceSha:APP_SHA,scope:'TWO_SYNTHETIC_FILES_ONLY',
      childInvocations:1,childExitCode:0,physicalCopy:true,sourceAndCopyHashesVerified:true,
      inputIdentityAndMtimeUnchanged:true,environmentPathsObserved:true,partialPreserved:true,
      osWriteIsolation:'NOT_PROVEN',networkIsolation:'NOT_PROVEN',descendantContainment:'NOT_PROVEN'};
    fs.writeFileSync(path.join(root,'evidence/fixture-result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    return result;
  } catch { return {...denied,status:'CANDIDATE_STOP',partialPreserved:true}; }
}
function main(args) {
  if (args[0]==='Build') return noGo();
  if (args[0]!=='inspect') return {...noGo(),status:'FIXTURE_API_ONLY'};
  try { return run({mode:'inspect',preflightOptions:preflight.parseArgs(args.slice(1))}); }
  catch { return {...noGo(),status:'INSPECT_STOP'}; }
}
module.exports={run,verifyFixture,APP_SHA,literals,ENV_PATHS};
if (require.main===module) {const result=main(process.argv.slice(2));process.stdout.write(JSON.stringify(result)+'\n');process.exitCode=result.status==='INSPECT_ONLY'?0:1;}
