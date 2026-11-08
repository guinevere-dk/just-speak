'use strict';
// Offline, server-only six-case packaging regression. Reuses installed packages
// read-only. No npm install, deployment, native rebuild, secrets or paid API.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),packages=path.resolve(process.argv[2]||'');
if(!process.argv[2]||!fs.existsSync(path.join(packages,'typescript/package.json')))throw Error('INSTALLED_PACKAGES_REQUIRED');
for(const key of Object.keys(process.env))if(!/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i.test(key))delete process.env[key];
process.env.NODE_PATH=packages;process.env.VERORY_BUILD_PACKAGES=packages;process.env.RUN_ONLINE_PROVIDER_CAPABILITY='0';
require('node:module').Module._initPaths();
const original=JSON.parse(fs.readFileSync(path.join(root,'tsconfig.json'),'utf8'));
const config={...original,extends:path.join(packages,'expo/tsconfig.base.json'),compilerOptions:{...original.compilerOptions,
 typeRoots:[path.join(packages,'@types')],paths:{react:[path.join(packages,'@types/react')],'react/*':[path.join(packages,'@types/react/*')],'better-sqlite3':[path.join(packages,'@types/better-sqlite3')],'*':[path.join(packages,'*')]}}};
const read=fs.readFileSync;
fs.readFileSync=function(file,opts){if(typeof file==='string'&&path.resolve(file).toLowerCase()===path.join(root,'tsconfig.json').toLowerCase()){const s=JSON.stringify(config);return typeof opts==='string'||opts?.encoding?s:Buffer.from(s);}return read.apply(this,arguments);};
const guard=path.join(__dirname,'publicCostPackagingGuard.cjs');
const jestConfig={rootDir:root,roots:[path.join(root,'tests')],testEnvironment:path.join(packages,'jest-environment-node'),moduleDirectories:['node_modules',packages],cache:false,
 setupFilesAfterEnv:[guard,path.join(root,'tests/helpers/publicCostPackagingBoundary.cjs'),path.join(root,'tests/helpers/offlineValidation.cjs')],
 transform:{'^.+\\.tsx?$':[path.join(packages,'ts-jest'),{tsconfig:path.join(root,'tsconfig.json')}]},moduleFileExtensions:['ts','tsx','js','json','node']};
require(path.join(packages,'jest')).runCLI({config:JSON.stringify(jestConfig),runInBand:true,runTestsByPath:true,cache:false,_:[path.join(root,'tests/server/gatewayDeployment.test.ts')],$0:'PUBLIC-COST-PACKAGING'},[root]).then(({results:r})=>{
 console.log(JSON.stringify({suite:'gatewayDeployment',node:process.versions.node,passed:r.numPassedTests,failed:r.numFailedTests,pending:r.numPendingTests,success:r.success}));process.exitCode=r.success?0:1;
}).catch(()=>{console.error('PACKAGING_VALIDATION_FAILED');process.exitCode=1;});
