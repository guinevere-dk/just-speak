'use strict';
// Public Git-blob packager. No file emission, npm, network, runtime imports,
// environment/DB/credentials, or automatic entrypoint execution.
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {builtinModules}=require('node:module');
const path=require('node:path');
const ts=require('typescript');
const {patchLegacyMaintenance,PINS,ACCOUNT_SHA,GATEWAY_SHA}=require('./legacyMaintenancePatch.cjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const fail=code=>{throw Error('LEGACY_PACKAGE_'+code);};
const HELPERS=Object.freeze(['legacyMaintenanceGate','legacyMaintenanceBootstrap','legacyHoldStore']);
const CONTROL_HELPERS=Object.freeze(['legacyOperatorControl','legacyMaintenanceLauncher']);
const ROLES=Object.freeze({account:{source:ACCOUNT_SHA,deployed:'4e1b54c6ebf53bd7ef6f347be3e65441c829563e',service:'srv-db9j7ndg1s2s738ts8mg',entry:'src/server/accounts/accountVerificationRuntime.ts',package:'deploy/account-verification/package.json'},
  gateway:{source:GATEWAY_SHA,deployed:GATEWAY_SHA,service:'srv-dapr62s9v7es739l8ejg',entry:'src/server/recoveryGatewayFactory.ts',package:'deploy/gateway/package.json'}});
function compile(file,source){
  const result=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true,newLine:ts.NewLineKind.LineFeed}});
  if((result.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error))fail('TRANSPILE');return result.outputText;
}
function imports(file,source){
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),result=[];
  const walk=node=>{if(ts.isCallExpression(node)&&(node.expression.getText(tree)==='require'||node.expression.kind===ts.SyntaxKind.ImportKeyword)){
    if(node.arguments.length!==1||!ts.isStringLiteral(node.arguments[0]))fail('DYNAMIC_IMPORT');result.push(node.arguments[0].text);
  }ts.forEachChild(node,walk);};walk(tree);return result;
}
function accountLifecycle(source){
  const counts={listening:0,close:0};
  const changed=source.replace(/server\.once\('(listening|close)',/g,(_,event)=>{counts[event]++;return "server.once('"+(event==='listening'?'legacy:activated':'legacy:stopped')+"',";});
  if(counts.listening!==4||counts.close!==4)fail('ACCOUNT_LIFECYCLE_SHAPE');return changed;
}
// Derived from exact runGateway input verified by the existing patch generator.
// The original policy/options and purge interval are retained. Only listening,
// process signal handlers and early store cleanup move to the front controller.
const GATEWAY_FACTORY=`import {mkdirSync} from 'fs';
import {dirname,resolve} from 'path';
import {createGatewayServer} from './gatewayServer';
import {safetyConfigFromEnv} from './betaConfig';
import {BetaStore} from './betaStore';
import {playIntegrityVerifierFromEnv} from './playIntegrity';
import {background} from './legacyMaintenanceGate';
export function openRecoveryGateway(env:Readonly<Record<string,string|undefined>>){
 const mode=env.OPENAI_UPSTREAM_MODE||(env.BETA_ENV==='production'?'':'mock');
 if(!['mock','live'].includes(mode)||(env.BETA_ENV==='production'&&mode!=='live'))throw Error('LEGACY_GATEWAY_CONFIGURATION');
 const safety=safetyConfigFromEnv(env,mode as 'mock'|'live'),port=Number(env.PORT||3000);
 if(!safety||!Number.isInteger(port)||port<1||port>65535)throw Error('LEGACY_GATEWAY_CONFIGURATION');
 const location=resolve(safety.storePath);mkdirSync(dirname(location),{recursive:true,mode:0o700});
 const store=new BetaStore(location,undefined,Number(env.BETA_EVAL_RETENTION_DAYS||180));
 let timer:ReturnType<typeof setInterval>|undefined;
 try{
  const server=createGatewayServer({upstreamMode:mode as 'mock'|'live',safety,store,
   appLinkFingerprints:env.ANDROID_APP_LINK_SHA256?.split(',').map(value=>value.trim()),
   playIntegrityVerifier:playIntegrityVerifierFromEnv(env),openAiKey:mode==='live'?env.OPENAI_API_KEY:undefined,
   isLiveCallAuthorized:mode==='live'&&env.OPENAI_LIVE_AUTHORIZED==='1'});
  return {server,start(){void background(()=>{store.participation.purge();store.quality.purge();}).catch(()=>{});
    timer=setInterval(()=>{void background(()=>{try{store.participation.purge();store.quality.purge();}catch{console.error('Evaluation retention cleanup failed');}}).catch(()=>{});},3600000);timer.unref();},
   close(){if(timer)clearInterval(timer);store.close();}};
 }catch{if(timer)clearInterval(timer);store.close();throw Error('LEGACY_GATEWAY_STARTUP_FAILED');}
}`;
function loaderSource(role){
  const pin=ROLES[role];
  return `'use strict';
const helper=require('./legacyMaintenanceGate');
const {adaptUnlistenedLegacyServer}=require('./legacyMaintenanceBootstrap');
const expected=Object.freeze(${JSON.stringify({serviceId:pin.service,sourceSha:pin.source})});
let installed;
const fail=code=>{throw Error('LEGACY_LOADER_'+code);};
function bindingOk(b){return b&&Object.keys(b).sort().join(',')==='instanceId,serviceId,sourceSha'&&b.serviceId===expected.serviceId&&b.sourceSha===expected.sourceSha&&typeof b.instanceId==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(b.instanceId);}
exports.createLegacyRuntimeLoader=function({binding,readEnvironment}){
 if(!bindingOk(binding)||typeof readEnvironment!=='function')fail('BINDING_INVALID');
 const fixed=Object.freeze({...binding});let used=false;
 return async function(input){
  if(used||!input||!(input.gate instanceof helper.LegacyMaintenanceGate)||!bindingOk(input.binding)
    ||input.binding.instanceId!==fixed.instanceId||typeof input.bootId!=='string')fail('GATE_BINDING');
  const state=input.gate.snapshot();
  if(state.state!=='STARTING'||state.serviceId!==fixed.serviceId||state.sourceSha!==fixed.sourceSha||state.instanceId!==fixed.instanceId)fail('GATE_STATE');
  if(installed&&installed!==input.gate)fail('DUPLICATE_GATE');
  used=true;if(!installed){helper.installLegacyMaintenanceGate(input.gate);installed=input.gate;}
  const raw=readEnvironment();
  if(!raw||typeof raw!=='object'||Object.values(Object.getOwnPropertyDescriptors(raw)).some(d=>!('value' in d)||(d.value!==undefined&&typeof d.value!=='string')))fail('ENVIRONMENT_INVALID');
  const env=Object.freeze({...raw});
  ${role==='account' ? "const runtime=require('./accounts/accountVerificationRuntime').openAccountVerificationRuntime(env);\n  return adaptUnlistenedLegacyServer(runtime.server,()=>{runtime.server.emit('legacy:stopped');runtime.close();},()=>{runtime.server.emit('legacy:activated');});" : "const runtime=require('./recoveryGatewayFactory').openRecoveryGateway(env);\n  return adaptUnlistenedLegacyServer(runtime.server,()=>runtime.close(),()=>runtime.start());"}
 };
};
`;
}
function buildLegacyMaintenancePackage({repoRoot,role,recoveryRevision,helperOverrides={},includeOperatorControl=false}){
  if(!Object.hasOwn(ROLES,role)||!path.isAbsolute(repoRoot)||!/^[a-f0-9]{40}$/.test(recoveryRevision)||ts.version!=='6.0.3'||typeof includeOperatorControl!=='boolean')fail('BUILD_INPUT');
  const helpers=includeOperatorControl?[...HELPERS,...CONTROL_HELPERS]:HELPERS;
  if(!helperOverrides||typeof helperOverrides!=='object'||Array.isArray(helperOverrides)
    ||![Object.prototype,null].includes(Object.getPrototypeOf(helperOverrides))
    ||Object.values(Object.getOwnPropertyDescriptors(helperOverrides)).some(d=>!('value'in d)))fail('HELPER_SET');
  const pin=ROLES[role],cache=new Map(),provenance=[];
  const blob=(revision,file)=>{if(!/^[a-f0-9]{40}$/.test(revision)||!/^[-a-zA-Z0-9_./]+$/.test(file)||file.includes('..'))fail('BLOB_INPUT');
    const key=revision+':'+file;if(!cache.has(key))cache.set(key,execFileSync('git',['cat-file','blob',key],{cwd:repoRoot,encoding:'utf8',maxBuffer:8*1024*1024}));return cache.get(key);};
  const names=new Set(execFileSync('git',['ls-tree','-r','--name-only',pin.source],{cwd:repoRoot,encoding:'utf8',maxBuffer:4*1024*1024}).trim().split('\n'));
  const patch=patchLegacyMaintenance({role,sourceSha:pin.source,files:Object.fromEntries(Object.keys(PINS[role]).map(f=>[f,blob(pin.source,f)]))});
  const virtual={...patch.files};
  if(role==='account')virtual['src/server/accounts/accountVerificationServer.ts']=accountLifecycle(virtual['src/server/accounts/accountVerificationServer.ts']);
  else virtual[pin.entry]=GATEWAY_FACTORY;
  const overrideNames=Object.keys(helperOverrides);
  if(overrideNames.some(name=>!helpers.includes(name)))fail('HELPER_SET');
  for(const name of helpers){
    const file='scripts/recovery/'+name+'.ts',override=Object.hasOwn(helperOverrides,name)?helperOverrides[name]:undefined;
    if(override&&(typeof override!=='object'||Object.keys(override).sort().join(',')!=='sha256,source'
      ||Object.values(Object.getOwnPropertyDescriptors(override)).some(d=>!('value'in d))||typeof override.source!=='string'||hash(override.source)!==override.sha256))fail('HELPER_OVERRIDE_HASH');
    const source=override?override.source:blob(recoveryRevision,file);
    virtual['src/server/'+name+'.ts']=source;
    provenance.push({path:file,revision:override?null:recoveryRevision,sha256:hash(source),workingSourceOverride:!!override});
  }
  const payload={},sources={},edges=[],external=new Set(),visited=new Set();
  const has=file=>Object.hasOwn(virtual,file)||names.has(file);
  const visit=file=>{
    if(visited.has(file))return;
    if(visited.size>=256||!/^src\/.+\.ts$/.test(file)||file.includes('..'))fail('CLOSURE_BOUNDARY');visited.add(file);
    const source=Object.hasOwn(virtual,file)?virtual[file]:blob(pin.source,file);
    if(Buffer.byteLength(source)>1024*1024)fail('SOURCE_SIZE');
    sources[file]={originalSha256:names.has(file)?hash(blob(pin.source,file)):null,emittedSourceSha256:hash(source)};
    const js=compile(file,source);payload['app/'+file.replace(/\.ts$/,'.js')]=js;
    for(const request of imports(file,js)){
      if(request.startsWith('.')){const base=path.posix.normalize(path.posix.join(path.posix.dirname(file),request));
        const matches=[base,base+'.ts',base+'/index.ts'].filter(has);if(matches.length!==1)fail('IMPORT_RESOLUTION');
        edges.push({from:file,to:matches[0]});visit(matches[0]);
      }else{if(!builtinModules.includes(request)&&!['better-sqlite3','firebase-admin/app','firebase-admin/auth','google-auth-library'].includes(request))fail('EXTERNAL_IMPORT');external.add(request);}
    }
  };
  visit(pin.entry);for(const helper of helpers)visit('src/server/'+helper+'.ts');
  payload['app/src/server/recoveryLoader.js']=loaderSource(role);
  const originalPackage=JSON.parse(blob(pin.source,pin.package)),lock=JSON.parse(blob(pin.source,'package-lock.json'));
  const runtimePins=Object.entries(originalPackage.dependencies).map(([name,version])=>{const entry=lock.packages?.['node_modules/'+name];if(!entry||entry.version!==version||!entry.integrity||!/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved))fail('RUNTIME_LOCK');return{name,version,integrity:entry.integrity,resolved:entry.resolved,installedOrNativeVerified:false};});
  const runtimePackage={name:originalPackage.name+'-maintenance-candidate',version:'1.0.0',private:true,engines:originalPackage.engines,dependencies:originalPackage.dependencies};
  payload['package.json']=json(runtimePackage);
  const runtimeEntries={},dependencyEdges=[],optionalMissing=[];
  const resolvePackage=(from,name)=>{for(let at=from;;at=path.posix.dirname(at)){
    const candidate=(at==='.'?'':at+'/')+'node_modules/'+name;
    if(lock.packages[candidate])return candidate;if(at==='.')break;
  }return null;};
  const addPackage=key=>{
    if(runtimeEntries[key])return;const entry=lock.packages[key];
    if(!entry||typeof entry.integrity!=='string'||!/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved)||entry.link)fail('RUNTIME_TRANSITIVE_LOCK');
    const {dev,devOptional,...rest}=entry;runtimeEntries[key]=rest;
    for(const [kind,refs]of Object.entries({dependencies:entry.dependencies||{},optionalDependencies:entry.optionalDependencies||{},peerDependencies:entry.peerDependencies||{}})){
      for(const [name,range]of Object.entries(refs)){const selected=resolvePackage(key,name),optional=kind==='optionalDependencies'||(kind==='peerDependencies'&&entry.peerDependenciesMeta?.[name]?.optional);
        if(!selected){if(optional){optionalMissing.push({from:key,name,range,kind});continue;}fail('RUNTIME_DEPENDENCY_MISSING');}
        dependencyEdges.push({from:key,to:selected,name,range,kind});addPackage(selected);
      }
    }
  };
  for(const name of Object.keys(originalPackage.dependencies))addPackage('node_modules/'+name);
  payload['package-lock.json']=json({name:runtimePackage.name,version:runtimePackage.version,lockfileVersion:3,requires:true,
    packages:{'':{name:runtimePackage.name,version:runtimePackage.version,dependencies:runtimePackage.dependencies,engines:runtimePackage.engines},...Object.fromEntries(Object.entries(runtimeEntries).sort(([a],[b])=>a<b?-1:a>b?1:0))}});
  const manifest={format:'legacy-maintenance-package-v1',role,productSourceSha:pin.source,deployedBaselineSha:pin.deployed,recoveryRevision,compiler:ts.version,
    sources,helperSources:provenance,patchInputs:patch.manifest.files,
    gatewayFactoryDerivedFrom:role==='gateway'?{path:'src/server/runGateway.ts',sha256:PINS.gateway['src/server/runGateway.ts']}:null,
    relativeEdges:edges,externalImports:[...external].sort(),runtimePins,
    lockSourceSha256:hash(blob(pin.source,'package-lock.json')),runtimeLockEntries:Object.keys(runtimeEntries).length,dependencyEdges,optionalMissing,
    originalEntrypointsExcluded:true,accountLifecycle:role==='account'?{startHooks:4,stopHooks:4,event:'explicit activation, not listening'}:null,
    ...(includeOperatorControl?{operatorControl:{protocol:1,transport:'linux-private-unix',externalTrustedLauncherRequired:true}}:{}),
    files:Object.fromEntries(Object.keys(payload).sort().map(f=>[f,hash(payload[f])])),
    productionApproval:false,nativeDependenciesVerified:false,semanticTypecheck:false,deployed:false};
  const artifactId=hash(json(manifest));payload['artifact.json']=json(manifest);
  return {artifactId,manifest,payload};
}
function verifyLegacyMaintenancePackage(pkg,expectedArtifactId){
  if(!pkg||!pkg.manifest||hash(json(pkg.manifest))!==expectedArtifactId||pkg.artifactId!==expectedArtifactId)fail('MANIFEST_HASH');
  const expected=[...Object.keys(pkg.manifest.files),'artifact.json'].sort();
  if(JSON.stringify(Object.keys(pkg.payload).sort())!==JSON.stringify(expected))fail('PAYLOAD_SET');
  if(pkg.payload['artifact.json']!==json(pkg.manifest))fail('MANIFEST_CONTENT');
  for(const file of Object.keys(pkg.manifest.files))if(typeof pkg.payload[file]!=='string'||hash(pkg.payload[file])!==pkg.manifest.files[file])fail('PAYLOAD_HASH');
  return {status:'SOURCE_PACKAGE_VERIFIED_NOT_DEPLOYED',files:expected.length,productionApproval:false,nativeDependenciesVerified:false};
}
module.exports={buildLegacyMaintenancePackage,verifyLegacyMaintenancePackage,ROLES};
