import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {spawnSync} from 'child_process';
const {buildLegacyMaintenancePackage}=require('../../scripts/recovery/legacyMaintenancePackage.cjs');
const {verifyPackage,auditDependencies,scopedFs,networkBoundary,assertLockedDependencyFile,providerSeam,environmentFor,validatePublicEnvironment,parseArgs}=require('../../scripts/recovery/legacyRuntimeSmoke.cjs');
const revision='88c61eef0d943239e56425fd484430baf0145bdd';
const root=path.resolve('artifacts','legacy-runtime-smoke-'+Date.now()+'-'+process.pid);
fs.mkdirSync(root,{mode:0o700});
const packages=Object.fromEntries(['account','gateway'].map(role=>[role,buildLegacyMaintenancePackage({repoRoot:process.cwd(),role,recoveryRevision:revision})]));
const hash=(text:string)=>crypto.createHash('sha256').update(text).digest('hex');

test.each(['account','gateway'])('%s immutable package manifest and every executable byte are checked before runtime import',role=>{
 expect(verifyPackage(packages[role],packages[role].artifactId,role)).toBe(packages[role]);
 const modified=JSON.parse(JSON.stringify(packages[role]));modified.payload['app/src/server/recoveryLoader.js']+='\n';
 expect(()=>verifyPackage(modified,packages[role].artifactId,role)).toThrow('PACKAGE_CONTENT');
});

test('wrong role/source and uncommitted helper source are rejected despite a self-consistent hash',()=>{
 for(const field of ['source','helper']){
  const pkg=JSON.parse(JSON.stringify(packages.account));
  if(field==='source')pkg.manifest.productSourceSha='f'.repeat(40);else pkg.manifest.helperSources[0].workingSourceOverride=true;
  const text=JSON.stringify(pkg.manifest,null,2)+'\n';pkg.artifactId=hash(text);pkg.payload['artifact.json']=text;
  expect(()=>verifyPackage(pkg,pkg.artifactId,'account')).toThrow(field==='source'?'PACKAGE_BINDING':'UNCOMMITTED_HELPER');
 }
});

test('synthetic filesystem refuses sibling reads, arbitrary deletion and foreign file descriptors',()=>{
 const own=path.join(root,'fs-boundary');fs.mkdirSync(own);const port=scopedFs(own);
 fs.writeFileSync(path.join(root,'other.txt'),'synthetic-preserved');
 expect(()=>port.readFileSync(path.join(root,'other.txt'))).toThrow('FS_BOUNDARY');
 port.writeFileSync(path.join(own,'evidence.txt'),'synthetic-preserved');
 expect(()=>port.unlinkSync(path.join(own,'evidence.txt'))).toThrow('DELETE_DENIED');
 expect(()=>port.readSync(1,Buffer.alloc(1),0,1,0)).toThrow('FS_DESCRIPTOR');
 expect(fs.readFileSync(path.join(own,'evidence.txt'),'utf8')).toBe('synthetic-preserved');
});

test('actual dependency version mismatch fails before importing its JavaScript',()=>{
 const deps=path.join(root,'dependency-negative','node_modules');fs.mkdirSync(path.join(deps,'synthetic'),{recursive:true});
 fs.writeFileSync(path.join(deps,'synthetic','package.json'),JSON.stringify({name:'synthetic',version:'2.0.0'}));
 fs.writeFileSync(path.join(deps,'synthetic','index.js'),"throw Error('MUST_NOT_IMPORT');");
 const pkg={payload:{'package-lock.json':JSON.stringify({packages:{'node_modules/synthetic':{version:'1.0.0'}}})},manifest:{dependencyEdges:[]}};
 expect(()=>auditDependencies(pkg,deps)).toThrow('DEPENDENCY_VERSION');
});

test('dependency resolution cannot substitute an unpinned nested package',()=>{
 const deps=path.join(root,'resolution-negative','node_modules');
 for(const [name,version]of [['a','1.0.0'],['b','1.0.0'],['a/node_modules/b','2.0.0']]){
  fs.mkdirSync(path.join(deps,name),{recursive:true});fs.writeFileSync(path.join(deps,name,'package.json'),JSON.stringify({name,version}));
 }
 const pkg={payload:{'package-lock.json':JSON.stringify({packages:{'node_modules/a':{version:'1.0.0'},'node_modules/b':{version:'1.0.0'}}})},
  manifest:{dependencyEdges:[{from:'node_modules/a',to:'node_modules/b',name:'b'}]}};
 expect(()=>auditDependencies(pkg,deps)).toThrow('DEPENDENCY_RESOLUTION');
});

test('type-only package metadata remains inside the deepest audited install root',()=>{
 const deps=path.join(root,'scope-positive','node_modules'),outer=path.join(deps,'outer'),inner=path.join(outer,'node_modules','inner');
 const module=path.join(inner,'dist','commonjs','index.js');fs.mkdirSync(path.dirname(module),{recursive:true});
 fs.writeFileSync(path.join(inner,'package.json'),JSON.stringify({name:'inner',version:'1.0.0'}));
 fs.writeFileSync(path.join(inner,'dist','commonjs','package.json'),'{"type":"commonjs"}');fs.writeFileSync(module,'module.exports=1;');
 expect(assertLockedDependencyFile(deps,[outer,inner],module)).toBe(inner);
 // Being inside an approved outer package does not approve its nested packages.
 expect(()=>assertLockedDependencyFile(deps,[outer],module)).toThrow('MODULE_NOT_LOCKED');
});

test('unlisted nested/scoped package and dependency-root escape remain rejected',()=>{
 const deps=path.join(root,'scope-negative','node_modules'),outer=path.join(deps,'outer');
 for(const relative of ['node_modules/unlisted/index.js','node_modules/@synthetic/unlisted/index.js','lib/node_modules/hidden/index.js',...(process.platform==='win32'?['NODE_MODULES/case-variant/index.js']:[])]){
  const file=path.join(outer,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,'module.exports=1;');
  expect(()=>assertLockedDependencyFile(deps,[outer],file)).toThrow('MODULE_NOT_LOCKED');
 }
 expect(()=>assertLockedDependencyFile(deps,[outer],path.join(root,'outside.js'))).toThrow('MODULE_FALLBACK');
});

test('symlink or junction target cannot masquerade as an audited package file',()=>{
 const deps=path.join(root,'scope-link','node_modules'),outer=path.join(deps,'outer'),outside=path.join(root,'link-target');
 fs.mkdirSync(outer,{recursive:true});fs.mkdirSync(outside);fs.writeFileSync(path.join(outside,'index.js'),'module.exports=1;');
 const link=path.join(outer,'alias');fs.symlinkSync(outside,link,'junction');
 expect(()=>assertLockedDependencyFile(deps,[outer],path.join(link,'index.js'))).toThrow('MODULE_NOT_LOCKED');
});

test('actual pinned Firebase SDK synthetic certificate initialization crosses internal CommonJS scopes without network',()=>{
 const packageFile=path.join(root,'sdk-public-package.json');fs.writeFileSync(packageFile,JSON.stringify(packages.account),{flag:'wx'});
 const script=`const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const h=require(process.argv[1]),pkg=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const deps=h.auditDependencies(pkg,process.argv[3]),network=h.networkBoundary(),restore=h.dependencyBoundary(deps);
 (async()=>{try{const sdk=deps.require('firebase-admin/app'),auth=deps.require('firebase-admin/auth');
 const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const app=sdk.initializeApp({projectId:'synthetic-offline',credential:sdk.cert({projectId:'synthetic-offline',clientEmail:'synthetic@synthetic.iam.gserviceaccount.com',privateKey})},'synthetic-sdk-scope-regression');
 try{if(typeof auth.getAuth(app).verifyIdToken!=='function')throw Error('SDK_INTERFACE');}finally{await sdk.deleteApp(app);}
 const scopes=['lru-memoizer','jwks-rsa'].map(name=>name+'/node_modules/lru-cache/dist/commonjs/node/index.min.js');
 if(scopes.some(relative=>!require.cache[path.join(deps.root,relative)]))throw Error('REGRESSION_PATH_NOT_LOADED');
 console.log(JSON.stringify({status:'SDK_SYNTHETIC_INIT_PASS',network:network.snapshot(),metadataScopes:scopes,node:process.version}));
 }catch(error){console.log(JSON.stringify({status:'FAILED',code:/^[A-Z_]+$/.test(error.message)?error.message:'REDACTED'}));process.exitCode=1;}finally{restore();network.restore();}})();`;
 const env:NodeJS.ProcessEnv={NODE_ENV:'test'};for(const name of ['SystemRoot','WINDIR','ComSpec'])if(process.env[name])env[name]=process.env[name];
 const deps=path.dirname(path.dirname(require.resolve('better-sqlite3/package.json')));
 const result=spawnSync(process.execPath,['-e',script,path.resolve('scripts/recovery/legacyRuntimeSmoke.cjs'),packageFile,deps],{env,encoding:'utf8',timeout:30000,maxBuffer:65536});
 expect({status:result.status,stderr:result.stderr}).toEqual({status:0,stderr:''});
 const evidence=JSON.parse(result.stdout);expect(evidence.status).toBe('SDK_SYNTHETIC_INIT_PASS');
 expect(evidence.network).toMatchObject({attemptsDenied:0,externalRequestsSent:0});expect(evidence.node).toBe('v24.15.0');
 fs.writeFileSync(path.join(root,'sdk-scope-result.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
},35000);

test('runtime environment contains no live AI key, no inherited environment, and no sales activation',()=>{
 const gateway=environmentFor('gateway',root),account=environmentFor('account','/var/data',true);
 for(const env of [gateway,account]){expect(env.OPENAI_API_KEY).toBeUndefined();expect(env.OPENAI_UPSTREAM_MODE).toBe('mock');expect(env.OPENAI_LIVE_AUTHORIZED).toBe('0');expect(env.HOME).toBeUndefined();}
 expect(account.VERORY_CREDIT_PACK_SALES_ENABLED).toBe('0');expect(account.VERORY_VERIFICATION_PHASE).toBe('billing-only');
});

test('unchanged Account billing-only public validator accepts synthetic Linux configuration without SDK, files or databases',()=>{
 expect(validatePublicEnvironment(packages.account)).toEqual({phase:'billing-only',reports:true,root:'/var/data/verory-account-verification',databasesOpened:0,actualSdkImports:0});
});

test('CLI accepts only the exact offline contract',()=>{
 expect(()=>parseArgs(['--report','a','--report','b'])).toThrow('CLI_DUPLICATE');
 expect(()=>parseArgs(['--deploy','yes'])).toThrow('CLI_SET');
});

test('global fetch attempts are counted even when callers catch the rejected promise',async()=>{
 const boundary=networkBoundary();
 try{await expect(global.fetch('https://synthetic.invalid')).rejects.toThrow('NETWORK_DENIED');
  expect(boundary.snapshot()).toMatchObject({attemptsDenied:1,events:['fetch'],externalRequestsSent:0});
 }finally{boundary.restore();}
});

test('original refund sweep has an explicit fake token/page seam; all other requests and mutations remain denied',async()=>{
 let actualConstructor=0;const deny=jest.fn(()=>{throw Error('SYNTHETIC_NETWORK_DENIED');});
 const seam=providerSeam('account',{deny});
 const {GoogleAuth}=seam.google({GoogleAuth:class{constructor(){actualConstructor++;}getAccessToken(){throw Error('REAL_TOKEN_METHOD_MUST_NOT_RUN');}}});
 expect(await new GoogleAuth().getAccessToken()).toBe('synthetic-offline-access');expect(actualConstructor).toBe(1);
 const url='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/purchases/voidedpurchases?type=1';
 const options={method:'GET',headers:{Authorization:'Bearer synthetic-offline-access'},redirect:'error'};
 expect(await (await seam.fetch(url,options)).json()).toEqual({voidedPurchases:[]});
 await expect(seam.fetch(url,{...options,method:'POST'})).rejects.toThrow('SYNTHETIC_NETWORK_DENIED');
 await expect(seam.fetch('https://api.openai.com/v1/responses',options)).rejects.toThrow('SYNTHETIC_NETWORK_DENIED');
 expect(seam.counts).toEqual({syntheticAccessTokens:1,syntheticVoidedPages:1});expect(deny).toHaveBeenCalledTimes(2);
});

test('Node24 native SQLite actual Gateway smoke, original Account Windows guard, durable HOLD restart and strict offline boundary',()=>{
 const fixture=path.join(root,'runtime-fixture');fs.mkdirSync(fixture,{mode:0o700});
 const args:string[]=[];for(const role of ['account','gateway']){
  const file=path.join(root,role+'-public-package.json');fs.writeFileSync(file,JSON.stringify(packages[role]),{flag:'wx'});
  args.push('--'+role+'-package',file,'--'+role+'-artifact',packages[role].artifactId);
 }
 const deps=path.dirname(path.dirname(require.resolve('better-sqlite3/package.json'))),report=path.join(root,'runtime-result.json');
 args.push('--dependencies-dir',deps,'--fixture-root',fixture,'--report',report);
 const result=spawnSync(process.execPath,[path.resolve('scripts/recovery/legacyRuntimeSmoke.cjs'),...args],{encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
 expect({status:result.status,stdout:result.stdout,stderr:result.stderr}).toEqual({status:0,stdout:expect.stringContaining('SYNTHETIC_SMOKE_PASS'),stderr:''});
 const evidence=JSON.parse(fs.readFileSync(report,'utf8'));
 expect(evidence.node).toBe('v24.15.0');expect(evidence.abi).toBe('137');expect(evidence.providerCalls).toBe(0);
 expect(evidence.roles.find((r:any)=>r.role==='account').status).toBe('EXPECTED_PLATFORM_BLOCKED');
 const gateway=evidence.roles.find((r:any)=>r.role==='gateway');expect(gateway.status).toBe('SYNTHETIC_RUNTIME_PASS');expect(gateway.restartBootCount).toBe(2);
 expect(gateway.checks).toEqual(expect.arrayContaining(['cold_hold_without_import','actual_sqlite_token_auth','drain_waits_actual_work_then_writer_zero','restart_hold_without_import','old_receipt_rejected']));
 expect(gateway.sqlite.preservedSyntheticRows).toBe(1);expect(gateway.closedDatabaseFiles[0].integrity).toBe('ok');
 expect(evidence.loadedRuntimeDependencyFiles.some((f:any)=>f.path.endsWith('.node'))).toBe(true);
 expect(evidence.network.externalRequestsSent).toBe(0);expect(evidence.network.attemptsDenied).toBeGreaterThan(0);
 expect(JSON.stringify(evidence)).not.toContain(process.env.USERPROFILE);
},65000);
