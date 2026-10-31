'use strict';
// Fixed offline fixtures only. No caller-supplied DB, credential or deployment paths.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const mode=process.argv[2];if(!['source','focused','emitted'].includes(mode)||process.argv.length!==3)throw Error('Use source, focused or emitted');
const focused=['tests/server/maintenanceQuiescence.test.ts','tests/server/accountMaintenanceQuiescence.test.ts'];
const regressions=[
 'tests/commerce/creditPacks.test.ts','tests/commerce/creditPackRecovery.test.ts','tests/accounts/accountBillingBinding.test.ts',
 'tests/server/creditPackVerificationServer.test.ts','tests/commerce/billingLifecycle.test.ts','tests/commerce/billingRoutes.test.ts',
 'tests/commerce/billingAccountErasure.test.ts','tests/commerce/allowanceLedger.test.ts','tests/commerce/accountBillingIntegration.test.ts',
 'tests/commerce/subscriptionService.test.ts','tests/commerce/subscriptionSales.test.ts','tests/commerce/subscriptionLifecycleComposition.test.ts',
 'tests/commerce/statutoryRetention.test.ts','tests/accounts/accountAiResults.test.ts','tests/accounts/accountAiSettlements.test.ts',
 'tests/accounts/accountAiSettlementGateway.test.ts','tests/accounts/accountAiGateway.test.ts','tests/server/accountAiReconciliationCli.test.ts',
 'tests/accounts/accountDeletion.test.ts','tests/accounts/accountDeletionInventories.test.ts','tests/accounts/accountDeletionEvidence.test.ts',
 'tests/accounts/accountRetention.test.ts','tests/accounts/serverSnapshot.test.ts','tests/accounts/serverSnapshotMoney.test.ts',
 'tests/accounts/serverSnapshotKeys.test.ts','tests/accounts/serverSnapshotProcess.test.ts','tests/server/task010MigrationRehearsal.test.ts',
 'tests/accounts/serverAccountStore.test.ts','tests/accounts/serverAccountExchange.test.ts','tests/accounts/accountIntegration.test.ts',
 'tests/accounts/accountServiceParticipation.test.ts','tests/accounts/accountAgePolicy.test.ts','tests/commerce/playPublisher.test.ts',
 'tests/server/betaGateway.test.ts','tests/server/betaActivation.test.ts','tests/server/playIntegrityBootstrap.test.ts',
 'tests/server/accountCanaryRuntime.test.ts','tests/server/freeOnlyStagingRuntime.test.ts','tests/server/operationsStore.test.ts',
 'tests/server/openAiCosts.test.ts','tests/server/gatewayDeployment.test.ts','tests/server/accountVerificationSecrets.test.ts',
 'tests/server/accountVerificationRuntime.test.ts',
];
const emittedRegressions=[
 'tests/commerce/creditPackRecovery.test.ts','tests/commerce/billingLifecycle.test.ts','tests/server/creditPackVerificationServer.test.ts',
 'tests/accounts/accountAiSettlementGateway.test.ts','tests/accounts/accountAiSettlements.test.ts','tests/accounts/accountDeletion.test.ts',
 'tests/server/accountVerificationRuntime.test.ts','tests/accounts/serverSnapshot.test.ts','tests/accounts/accountIntegration.test.ts',
 'tests/server/operationsStore.test.ts','tests/server/playIntegrityBootstrap.test.ts','tests/commerce/playPublisher.test.ts',
];
const files=mode==='focused'?focused:[...focused,...(mode==='source'?regressions:emittedRegressions)];
if(new Set(files).size!==files.length)throw Error('Duplicate suite');
const build=require('./buildBetaGateway.cjs').build('account-verification'),artifact=path.join(root,build.directory);
const manifestBytes=fs.readFileSync(path.join(artifact,'artifact.json')),manifest=JSON.parse(manifestBytes);
if(sha(manifestBytes)!==build.artifactId)throw Error('Artifact identity mismatch');
for(const [file,hash] of Object.entries(manifest.files))if(sha(fs.readFileSync(path.join(artifact,file)))!==hash)throw Error('Artifact payload mismatch');
for(const file of ['maintenanceQuiescence','maintenanceWork'])if(!manifest.files['app/src/server/accounts/'+file+'.js'])throw Error('Missing maintenance module');
const env={NODE_ENV:'test',RUN_ONLINE_PROVIDER_CAPABILITY:'0',NODE_OPTIONS:'--max-old-space-size=4096'};
for(const key of ['PATH','SystemRoot','WINDIR','TEMP','TMP','TMPDIR'])if(process.env[key])env[key]=process.env[key];
const runtime=JSON.parse(cp.execFileSync(process.execPath,['check.cjs'],{cwd:artifact,env,encoding:'utf8',windowsHide:true}));
const out=fs.mkdtempSync(path.join(root,'artifacts','task-011-'+mode+'-')),rel=file=>path.relative(root,file).replace(/\\/g,'/');
const config={...require('../jest.config.js'),rootDir:root,...(mode==='emitted'?{modulePathIgnorePatterns:[],resolver:path.join(root,'tests/helpers/maintenanceArtifactResolver.cjs')}:{})};
const configFile=path.join(out,'jest.json');fs.writeFileSync(configFile,JSON.stringify(config),{flag:'wx'});
const testHashes=Object.fromEntries([...files,'scripts/testMaintenanceQuiescence.cjs','tests/helpers/releaseArtifactResolver.cjs','tests/helpers/maintenanceArtifactResolver.cjs','tests/helpers/offlineValidation.cjs','jest.config.js'].map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));
const runs=[],accepted=new Map();
function run(batch,retryOf=null){
 const prefix=path.join(out,String(runs.length+1).padStart(3,'0')),jsonFile=prefix+'.json',trace=prefix+'-imports.txt';fs.writeFileSync(trace,'',{flag:'wx'});
 const startedAt=new Date().toISOString();
 const args=['node_modules/jest/bin/jest.js','--config',configFile,'--runInBand','--testTimeout=30000','--runTestsByPath',...batch,'--json','--outputFile='+jsonFile];
 const result=cp.spawnSync(process.execPath,args,{cwd:root,env:{...env,...(mode==='emitted'?{RELEASE_ARTIFACT_ROOT:artifact,RELEASE_ARTIFACT_TRACE:trace}:{})},encoding:'utf8',timeout:240000,maxBuffer:24*1024*1024,windowsHide:true});
 const log=(result.stdout||'')+(result.stderr||'');fs.writeFileSync(prefix+'.log',log,{flag:'wx'});
 const data=fs.existsSync(jsonFile)?JSON.parse(fs.readFileSync(jsonFile)):null;
 const record={id:runs.length+1,retryOf,files:batch,command:[process.execPath,...args],startedAt,finishedAt:new Date().toISOString(),exit:result.status,signal:result.signal,errorCode:result.error?.code??null,jsonPath:data?rel(jsonFile):null,jsonSha256:data?sha(fs.readFileSync(jsonFile)):null,logPath:rel(prefix+'.log'),logSha256:sha(Buffer.from(log)),imports:[...new Set(fs.readFileSync(trace,'utf8').split(/\r?\n/).filter(Boolean))].sort()};
 runs.push(record);
 const complete=result.status===0&&data?.success===true&&data.testResults.length===batch.length&&data.numFailedTests===0&&data.numPendingTests===0;
 if(complete)for(const suite of data.testResults){const file=rel(suite.name);if(!batch.includes(file)||accepted.has(file))throw Error('Unexpected/duplicate accepted suite');accepted.set(file,{file,run:record.id,status:suite.status,tests:suite.assertionResults.map(t=>({name:t.fullName,status:t.status}))});}
 console.log(JSON.stringify({mode,run:record.id,suites:batch.length,exit:record.exit,passed:data?.numPassedTests??null,accepted:complete}));
 return complete;
}
// Small source batches; any incomplete batch is excluded and replaced by single-file runs.
const size=mode==='source'?3:1;
for(let i=0;i<files.length;i+=size){const batch=files.slice(i,i+size);if(!run(batch)&&batch.length>1){const previous=runs.length;for(const file of batch)run([file],previous);}}
for(const [file,hash] of Object.entries({...manifest.sources,...testHashes}))if(sha(fs.readFileSync(path.join(root,file)))!==hash)throw Error('Validation inputs changed: '+file);
const suites=[...accepted.values()],imports=[...new Set(runs.flatMap(r=>r.imports))].sort();
const required=['accounts/maintenanceQuiescence','accounts/maintenanceWork','accounts/accountVerificationServer','accounts/accountAiRoutes','accounts/accountRoutes','billing/billingLifecycle','billing/accountBillingRoutes','gatewayServer'];
const success=accepted.size===files.length&&(mode!=='emitted'||required.every(n=>imports.includes('src/server/'+n+'.ts')));
const evidence={task:'TASK-011',mode,createdAt:new Date().toISOString(),scope:'offline synthetic only',productionGo:false,platform:process.platform,node:process.version,sourceRevision:manifest.sourceRevision,artifactId:build.artifactId,artifactDirectory:build.directory,manifestSha256:sha(manifestBytes),sources:manifest.sources,payloads:manifest.files,testHashes,runtime,files,focusedSuites:focused,uniqueSuites:suites.length,passed:suites.flatMap(s=>s.tests).filter(t=>t.status==='passed').length,failed:suites.flatMap(s=>s.tests).filter(t=>t.status==='failed').length,missing:files.filter(f=>!accepted.has(f)),success,runs,suites,imports,evidenceDirectory:rel(out)};
fs.writeFileSync(path.join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({mode,success,suites:evidence.uniqueSuites,passed:evidence.passed,evidence:rel(path.join(out,'evidence.json'))}));
if(!success)process.exitCode=1;
