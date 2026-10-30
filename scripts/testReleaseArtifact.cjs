'use strict';
// Offline only: no deployment, installation, secrets or production path inputs.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const built=require('./buildBetaGateway.cjs').build('account-verification');
const artifact=path.join(root,built.directory),manifest=JSON.parse(fs.readFileSync(path.join(artifact,'artifact.json')));
if(require('./buildBetaGateway.cjs').build('account-verification').artifactId!==built.artifactId)throw Error('Nondeterministic artifact');
for(const [name,hash] of Object.entries(manifest.sources))if(sha(fs.readFileSync(path.join(root,name)))!==hash)throw Error('Source mismatch: '+name);
for(const [name,hash] of Object.entries(manifest.files))if(sha(fs.readFileSync(path.join(artifact,name)))!==hash)throw Error('Payload mismatch: '+name);
if(sha(fs.readFileSync(path.join(artifact,'artifact.json')))!==built.artifactId)throw Error('Artifact identity mismatch');
const required=['billing/creditPackService','billing/creditPackLedger','accounts/accountAiSettlement','accounts/accountAiResults','accounts/accountDeletionExecutor','accounts/accountDeletionRequests','billing/statutoryRetention','accounts/accountVerificationServer'];
for(const name of required)if(!manifest.files['app/src/server/'+name+'.js'])throw Error('Missing feature: '+name);
if(manifest.files['app/scripts/reconcileAccountAi.js'])throw Error('Review unexpected operator CLI inclusion');
const dependencies=JSON.parse(fs.readFileSync(path.join(artifact,'package.json'))).dependencies;
const builtins=require('module').builtinModules;let relativeImports=0;
for(const name of Object.keys(manifest.files).filter(n=>n.endsWith('.js'))){
 const text=fs.readFileSync(path.join(artifact,name),'utf8');
 for(const match of text.matchAll(/require\(["']([^"']+)["']\)/g)){
  const spec=match[1];
  if(spec.startsWith('.')){
   const target=path.relative(artifact,path.resolve(artifact,path.dirname(name),spec)).replace(/\\/g,'/');
   if(!manifest.files[target+'.js']&&!manifest.files[target+'/index.js'])throw Error('Broken emitted import: '+name+' -> '+spec);
   relativeImports++;
  }else if(!builtins.includes(spec)&&!builtins.includes(spec.replace(/^node:/,''))){
   const pkg=spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0];
   if(!dependencies[pkg])throw Error('Undeclared runtime import: '+spec);
  }
 }
}
const env={NODE_ENV:'test',RUN_ONLINE_PROVIDER_CAPABILITY:'0'};
for(const key of ['PATH','SystemRoot','WINDIR','TEMP','TMP','TMPDIR'])if(process.env[key])env[key]=process.env[key];
const runtime=JSON.parse(cp.execFileSync(process.execPath,['check.cjs'],{cwd:artifact,env,encoding:'utf8'}));
const entry=path.join(artifact,'app/src/server/runAccountVerification.js');
const closed=cp.spawnSync(process.execPath,['-e',"global.fetch=()=>{throw Error('OUTBOUND_FORBIDDEN')};require('http').Server.prototype.listen=()=>{throw Error('LISTENER_FORBIDDEN')};require(process.argv[1]).runAccountVerification()",entry],{cwd:artifact,env,encoding:'utf8',timeout:10000,windowsHide:true});
if(closed.status!==1||!closed.stderr.includes('Account verification configuration unavailable')||closed.stdout)throw Error('Missing-config boundary failed');
const out=fs.mkdtempSync(path.join(root,'artifacts','task-005-'));
const trace=path.join(out,'compiled-imports.txt');fs.writeFileSync(trace,'',{flag:'wx'});
const config={...require('../jest.config.js'),rootDir:root,modulePathIgnorePatterns:[],resolver:path.join(root,'tests/helpers/releaseArtifactResolver.cjs')};
const configFile=path.join(out,'jest.json');fs.writeFileSync(configFile,JSON.stringify(config));
const files=['tests/commerce/creditPackRecovery.test.ts','tests/commerce/billingLifecycle.test.ts','tests/server/creditPackVerificationServer.test.ts','tests/accounts/accountAiSettlementGateway.test.ts','tests/accounts/accountAiSettlements.test.ts','tests/accounts/accountDeletion.test.ts','tests/server/accountVerificationRuntime.test.ts','tests/accounts/serverSnapshot.test.ts'];
const result=cp.spawnSync(process.execPath,['node_modules/jest/bin/jest.js','--config',configFile,'--runInBand','--runTestsByPath',...files,'--json','--outputFile='+path.join(out,'jest-results.json')],{cwd:root,env:{...env,RELEASE_ARTIFACT_ROOT:artifact,RELEASE_ARTIFACT_TRACE:trace,NODE_OPTIONS:'--max-old-space-size=4096'},encoding:'utf8',timeout:240000,maxBuffer:16*1024*1024,windowsHide:true});
fs.writeFileSync(path.join(out,'jest.log'),(result.stdout||'')+(result.stderr||''));
const imports=[...new Set(fs.readFileSync(trace,'utf8').trim().split(/\r?\n/))].sort();
const evidence={task:'TASK-005',productionGo:false,...built,artifactFiles:built.files,relativeImports,sourceRevision:manifest.sourceRevision,runtime,platform:process.platform,arch:process.arch,missingConfigExit:closed.status,files,imports,exit:result.status,resultSha256:fs.existsSync(path.join(out,'jest-results.json'))?sha(fs.readFileSync(path.join(out,'jest-results.json'))):null,evidenceDirectory:path.relative(root,out).replace(/\\/g,'/')};
fs.writeFileSync(path.join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n');
if(evidence.resultSha256){
 const data=JSON.parse(fs.readFileSync(path.join(out,'jest-results.json')));
 evidence.passedTests=data.numPassedTests;evidence.failedTests=data.numFailedTests;
 evidence.suites=data.testResults.map(r=>({file:path.relative(root,r.name).replace(/\\/g,'/'),status:r.status,tests:r.assertionResults.map(t=>({title:t.fullName,status:t.status}))}));
 evidence.logSha256=sha(fs.readFileSync(path.join(out,'jest.log')));
 if(data.testResults.length!==files.length||data.numFailedTests||!data.numPassedTests)process.exitCode=1;
 fs.writeFileSync(path.join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n');
}
console.log(JSON.stringify({artifactId:built.artifactId,evidenceDirectory:evidence.evidenceDirectory,exit:result.status,passedTests:evidence.passedTests,failedTests:evidence.failedTests}));
if(result.status!==0||required.some(name=>!imports.includes('src/server/'+name+'.ts')))process.exitCode=1;
