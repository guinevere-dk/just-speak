'use strict';
// Reuse TASK-005 emitted-JS fixtures in separate processes after Windows batch termination.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const built=require('./buildBetaGateway.cjs').build('account-verification'),artifact=path.join(root,built.directory);
const out=fs.mkdtempSync(path.join(root,'artifacts','task-010-emitted-'));
const config={...require('../jest.config.js'),rootDir:root,modulePathIgnorePatterns:[],resolver:path.join(root,'tests/helpers/releaseArtifactResolver.cjs')};
const configFile=path.join(out,'jest.json');fs.writeFileSync(configFile,JSON.stringify(config),{flag:'wx'});
const files=['tests/commerce/creditPackRecovery.test.ts','tests/commerce/billingLifecycle.test.ts','tests/server/creditPackVerificationServer.test.ts','tests/accounts/accountAiSettlementGateway.test.ts','tests/accounts/accountAiSettlements.test.ts','tests/accounts/accountDeletion.test.ts','tests/server/accountVerificationRuntime.test.ts','tests/accounts/serverSnapshot.test.ts'];
const runs=[];let failed=false;
for(const [index,file] of files.entries()){
 const prefix=path.join(out,String(index+1).padStart(2,'0')),trace=prefix+'-imports.txt',resultPath=prefix+'.json';fs.writeFileSync(trace,'',{flag:'wx'});
 const env={NODE_ENV:'test',RUN_ONLINE_PROVIDER_CAPABILITY:'0',RELEASE_ARTIFACT_ROOT:artifact,RELEASE_ARTIFACT_TRACE:trace,NODE_OPTIONS:'--max-old-space-size=4096'};
 for(const key of ['PATH','SystemRoot','WINDIR','TEMP','TMP','TMPDIR'])if(process.env[key])env[key]=process.env[key];
 const result=cp.spawnSync(process.execPath,['node_modules/jest/bin/jest.js','--config',configFile,'--runInBand','--runTestsByPath',file,'--json','--outputFile='+resultPath],{cwd:root,env,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024,windowsHide:true});
 const log=(result.stdout||'')+(result.stderr||'');fs.writeFileSync(prefix+'.log',log,{flag:'wx'});
 const data=fs.existsSync(resultPath)?JSON.parse(fs.readFileSync(resultPath)):null;
 const run={file,exit:result.status,signal:result.signal,errorCode:result.error?.code??null,passed:data?.numPassedTests??null,failed:data?.numFailedTests??null,skipped:data?.numPendingTests??null,resultSha256:data?sha(fs.readFileSync(resultPath)):null,logSha256:sha(Buffer.from(log)),imports:[...new Set(fs.readFileSync(trace,'utf8').trim().split(/\r?\n/).filter(Boolean))].sort(),tests:data?.testResults.flatMap(r=>r.assertionResults.map(t=>({title:t.fullName,status:t.status})))??[]};
 runs.push(run);if(result.status!==0||!data||data.testResults.length!==1||data.numFailedTests)failed=true;
 console.log(JSON.stringify({file,exit:run.exit,passed:run.passed,failed:run.failed}));
}
const imports=[...new Set(runs.flatMap(r=>r.imports))].sort();
const required=['billing/creditPackService','billing/creditPackLedger','accounts/accountAiSettlement','accounts/accountAiResults','accounts/accountDeletionExecutor','accounts/accountDeletionRequests','billing/statutoryRetention','accounts/accountVerificationServer'];
if(required.some(n=>!imports.includes('src/server/'+n+'.ts')))failed=true;
const evidence={task:'TASK-010',productionGo:false,observedAt:new Date().toISOString(),artifactId:built.artifactId,sourceRevision:JSON.parse(fs.readFileSync(path.join(artifact,'artifact.json'))).sourceRevision,platform:process.platform,node:process.version,evidenceDirectory:path.relative(root,out).replace(/\\/g,'/'),passed:runs.reduce((n,r)=>n+(r.passed??0),0),failed:runs.reduce((n,r)=>n+(r.failed??0),0),skipped:runs.reduce((n,r)=>n+(r.skipped??0),0),success:!failed,runs,imports};
fs.writeFileSync(path.join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({evidence:evidence.evidenceDirectory+'/evidence.json',passed:evidence.passed,failed:evidence.failed,success:evidence.success}));if(failed)process.exitCode=1;
