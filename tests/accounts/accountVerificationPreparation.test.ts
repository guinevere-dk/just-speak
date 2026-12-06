import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';
import {spawnSync} from 'child_process';
import {readAccountVerificationPreparation,inspectAccountVerificationPreparation,managedBudgetConfiguration,operationsConfiguration,captureManagedPolicy} from '../../src/server/accounts/accountVerificationPreparation';
import {managedBudgetConfiguration as runtimeParser} from '../../src/server/accounts/managedBudgetRuntime';
import {operationsConfiguration as adminParser} from '../../src/server/admin/adminMonitor';
import {validateManagedPolicy} from '../../src/server/accounts/managedAiBudget';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
const {inspectManagedBudgetDeployment}=require('../../scripts/checkManagedBudgetDeployment.cjs');
const now=Date.UTC(2026,10,16,3),owner='e'.repeat(64);
function fixture():Record<string,string>{return {
 VERORY_ACCOUNT_VERIFICATION_AUTHORIZED:'1',VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_TEST_PROFILE:'closed-beta',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:'0',VERORY_CLOSED_BETA_AUTHORIZED:'1',VERORY_CLOSED_BETA_ADMISSION:'play-licensed',
 BETA_ENV:'test',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',VERORY_BILLING_MODEL:'credit-packs',
 RENDER_SERVICE_ID:'srv-syntheticverification001',VERORY_VERIFICATION_TARGET_SERVICE_ID:'srv-syntheticverification001',VERORY_VERIFICATION_ORIGIN:'https://verification.example.invalid',BETA_BIND_HOST:'0.0.0.0',BETA_PERSISTENT_ROOT:'/var/data',BETA_STORE_PATH:'/var/data/verory-account-verification/gateway.sqlite',
 BETA_AUTH_ENABLED:'1',BETA_DAILY_ASR_LIMIT:'3',BETA_DAILY_LLM_LIMIT:'3',BETA_GLOBAL_DAILY_LIMIT:'6',BETA_REQUESTS_PER_MINUTE:'12',BETA_PER_TOKEN_CONCURRENCY:'1',BETA_GLOBAL_CONCURRENCY:'3',BETA_MAX_AUDIO_BYTES:'4194304',BETA_MAX_JSON_BYTES:'65536',BETA_BODY_TIMEOUT_MS:'30000',BETA_HEADER_TIMEOUT_MS:'10000',BETA_ASR_TIMEOUT_MS:'45000',BETA_LLM_TIMEOUT_MS:'30000',
 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:'synthetic-placeholder',FIREBASE_PROJECT_ID:'verory',VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/synthetic-auth.json',
 VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:'/etc/secrets/synthetic-billing.json',VERORY_PLAY_PUBLISHER_EMAIL:'synthetic-billing@verory.iam.gserviceaccount.com',VERORY_SUBSCRIPTION_KEY_FILE:'/etc/secrets/synthetic-subscription.hex',VERORY_PLAY_ALLOW_TEST_PURCHASES:'1',
 VERORY_RTDN_AUDIENCE:'https://verification.example.invalid/api/v1/billing/rtdn',VERORY_RTDN_PUSH_EMAIL:'synthetic-push@verory.iam.gserviceaccount.com',VERORY_RTDN_SUBSCRIPTION:'projects/verory/subscriptions/verory-play-rtdn-push',
 VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]',VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/synthetic-result.hex',VERORY_AI_RESULT_TTL_MS:'3600000',
 VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_OPERATIONS_ENABLED:'1',VERORY_OPERATIONS_OWNER_IDENTITY_SHA256:owner,VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON:JSON.stringify([owner]),
 OPENAI_COSTS_ADMIN_KEY:'sk-admin-synthetic-not-real',OPENAI_COSTS_PROJECT_ID:'proj_synthetic',OPENAI_API_KEY:'synthetic-inference-secret',RENDER_READONLY_API_TOKEN:'synthetic-render-secret',
 VERORY_BUDGET_GMAIL_OAUTH_JSON:JSON.stringify({clientId:'synthetic-client',clientSecret:'synthetic-secret',refreshToken:'synthetic-refresh',scope:'https://www.googleapis.com/auth/gmail.send'}),
 VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify({policy:{freeMonthlyBudgetKrw:100,totalMonthlyBudgetKrw:1000,dailyLimitMicros:100000,maxConcurrent:2,safetyBufferBps:2500},tariff:{validFromMs:now-1,validUntilMs:now+100000,fxKrwPerUsdMicros:1000000000,inputMicrosPerMillion:1000000,outputMicrosPerMillion:1000000,asrMicrosPerMinute:60000},cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:'/opt/render/project/src/tools/ffmpeg/ffmpeg',executableSha256:'a'.repeat(64)}}),
 VERORY_MANAGED_INFRASTRUCTURE_JSON:JSON.stringify({serviceIds:['srv-syntheticverification001'],postgresIds:[],disks:[],tariff:{observedAtMs:now-1,expiresAtMs:now+100000}}),
};}
const inspect=(env:Record<string,string>)=>inspectManagedBudgetDeployment(env,{now,platform:'linux',runtimeConfigurationInspector:inspectAccountVerificationPreparation});
const status=(r:any,code:string)=>r.checks.find((c:any)=>c.code===code).status;

test('runtime/admin exports reuse the exact same pure parser; writer policy behavior is preserved',()=>{
 expect(runtimeParser).toBe(managedBudgetConfiguration);expect(adminParser).toBe(operationsConfiguration);
 const p=JSON.parse(fixture().VERORY_MANAGED_AI_BUDGET_JSON).policy;expect(validateManagedPolicy(p)).toEqual(captureManagedPolicy(p));
 expect(()=>validateManagedPolicy({...p,maxConcurrent:17})).toThrow('SERVICE_NOT_READY');
});
test('complete synthetic configuration passes only the pure contract, never runtime or deployment readiness',()=>{
 const env=fixture(),before=JSON.stringify(env),parsed=readAccountVerificationPreparation(env),result=inspect(env);
 expect(parsed.config.phase).toBe('ai-approved');expect(parsed.managedConfig?.policy.maxConcurrent).toBe(2);
 expect(parsed.updatePolicy.importantVersionCode).toBeGreaterThanOrEqual(101);
 expect(status(result,'PURE_RUNTIME_CONFIGURATION')).toBe('VERIFIED');expect(status(result,'FULL_RUNTIME_CONFIG_VALIDATION')).toBe('UNKNOWN');
 expect(result.deployment).toBe('NOT_APPROVED');expect(JSON.stringify(env)).toBe(before);
});
test.each(['dailyLimitMicros','maxConcurrent','safetyBufferBps'])('missing %s is caught by actual parser even if old presence bindings pass',field=>{
 const env=fixture(),budget=JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);delete budget.policy[field];env.VERORY_MANAGED_AI_BUDGET_JSON=JSON.stringify(budget);
 expect(inspectManagedBudgetDeployment(env,{now,platform:'linux'}).configuration).toBe('BINDINGS_PRESENT');
 expect(inspect(env).pureConfiguration).toEqual({status:'FAILED',code:'MANAGED_BUDGET_CONFIG_INVALID'});
});
test.each(['cutover','unit-price','concurrency','trial','unexpected-field','tariff-order'])('%s is rejected without inventing a fallback',kind=>{
 const env=fixture(),b=JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);
 if(kind==='cutover')b.cutoverAtMs=now;if(kind==='unit-price')b.tariff.asrMicrosPerMinute=-1;if(kind==='concurrency')b.policy.maxConcurrent=17;
 if(kind==='trial')b.trialMonthlyBudgetKrw=1001;if(kind==='unexpected-field')b.policy.extra='SYNTHETIC_PRIVATE';if(kind==='tariff-order')b.tariff.validUntilMs=b.tariff.validFromMs;
 env.VERORY_MANAGED_AI_BUDGET_JSON=JSON.stringify(b);expect(inspect(env).pureConfiguration.status).toBe('FAILED');
});
test.each(['owner','project','credential-pair','disabled','gateway','public','update'])('%s binding is checked by the same initial runtime path',kind=>{
 const env=fixture();if(kind==='owner')delete env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256;if(kind==='project')delete env.OPENAI_COSTS_PROJECT_ID;
 if(kind==='credential-pair')env.VERORY_AI_RESULT_KEY_FILE=env.VERORY_SUBSCRIPTION_KEY_FILE;if(kind==='disabled')env.VERORY_MANAGED_AI_BUDGET_ENABLED='0';
 if(kind==='gateway')env.RENDER_SERVICE_ID='srv-dapr62s9v7es739l8ejg';if(kind==='public')env.VERORY_PRODUCT_MODE='PUBLIC';if(kind==='update')env.VERORY_UPDATE_IMPORTANT_VERSION_CODE='not-a-version';
 expect(inspect(env).pureConfiguration.status).toBe('FAILED');expect(inspect(env).deployment).toBe('NOT_APPROVED');
});
test('pure schema success cannot override stale pricing or claim existing cutover/DB migration validation',()=>{
 const env=fixture(),budget=JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);budget.tariff.validUntilMs=now;env.VERORY_MANAGED_AI_BUDGET_JSON=JSON.stringify(budget);
 const r=inspect(env);expect(status(r,'PURE_RUNTIME_CONFIGURATION')).toBe('VERIFIED');expect(status(r,'CURRENT_TARIFF_WINDOW')).toBe('FAILED');
 expect(status(r,'BALANCE_PRESERVING_MIGRATION_VERIFIED')).toBe('UNKNOWN');
});
test('missing, throwing or malformed optional inspector never leaks raw errors or private input',()=>{
 const env=fixture();expect(status(inspectManagedBudgetDeployment(env,{now,platform:'linux'}),'PURE_RUNTIME_CONFIGURATION')).toBe('UNKNOWN');
 for(const fn of [()=>{throw Error('SYNTHETIC_PRIVATE_ERROR');},()=>({status:'VERIFIED',code:env.OPENAI_COSTS_ADMIN_KEY}),()=>null,()=>Promise.resolve({status:'VERIFIED',code:'ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED'}),()=>Promise.reject(Error('SYNTHETIC_PRIVATE_ASYNC_ERROR'))]){
  const r=inspectManagedBudgetDeployment(env,{now,platform:'linux',runtimeConfigurationInspector:fn});expect(r.pureConfiguration).toEqual({status:'FAILED',code:'PURE_CONFIG_REJECTED'});
  expect(JSON.stringify(r)).not.toMatch(/SYNTHETIC_PRIVATE|sk-admin-|proj_synthetic|\/etc\/secrets|synthetic-inference|synthetic-refresh/);
 }
 const invalid={...env,VERORY_MANAGED_AI_BUDGET_JSON:'{"SYNTHETIC_PRIVATE_INVALID_JSON'};expect(JSON.stringify(inspect(invalid))).not.toContain('SYNTHETIC_PRIVATE');
});

const publicRoot=path.resolve('.'),entry='src/server/accounts/accountVerificationPreparation.ts';
function compiledGraph(){
 const outputs=new Map<string,string>();
 function visit(file:string){if(outputs.has(file))return;
  const source=fs.readFileSync(path.join(publicRoot,file),'utf8'),js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  outputs.set(file,js);for(const [,name]of js.matchAll(/require\("([^"]+)"\)/g)){if(name.startsWith('.'))visit(path.posix.normalize(path.posix.join(path.posix.dirname(file),name))+'.ts');else expect(['path','fs','crypto']).toContain(name);}
 }
 visit(entry);return outputs;
}
test('actual compiled pure dependency graph imports no SDK/native code and performs zero I/O or process execution',()=>{
 const graph=compiledGraph(),cache=new Map(),denied=jest.fn(()=>{throw Error('PURE_CONFIG_IO_DENIED');});
 const inert=new Proxy({__esModule:true},{get:(t,k)=>k==='__esModule'?true:k==='constants'?{}:denied});
 function load(file:string):any{if(cache.has(file))return cache.get(file);const module={exports:{} as any};cache.set(file,module.exports);
  const run=vm.runInNewContext('(function(require,module,exports){'+graph.get(file)+'\n})',{structuredClone,URL,Date,console:{log:denied,error:denied},fetch:denied,process:{env:new Proxy({},{get:denied})}});
  run((name:string)=>name.startsWith('.')?load(path.posix.normalize(path.posix.join(path.posix.dirname(file),name))+'.ts'):name==='path'?path:inert,module,module.exports);return module.exports;
 }
 expect(load(entry).inspectAccountVerificationPreparation(fixture())).toEqual({status:'VERIFIED',code:'ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED'});expect(denied).not.toHaveBeenCalled();
 expect([...graph.keys()].join('\n')).not.toMatch(/managedAiBudget|managedBudgetRuntime|accountVerificationRuntime|adminMonitor|openAiCosts/);
});
test('the packaged fixed-module CLI evaluates synthetic env and emits no private values with exit 2',()=>{
 const dir=fs.mkdtempSync(path.resolve('artifacts','pure-config-package-')),graph=compiledGraph();
 for(const [file,js]of graph){const target=path.join(dir,'app',file.replace(/\.ts$/,'.js'));fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,js,{flag:'wx'});}
 const script=path.join(dir,'checkManagedBudgetDeployment.cjs');fs.copyFileSync('scripts/checkManagedBudgetDeployment.cjs',script,fs.constants.COPYFILE_EXCL);
 const r=spawnSync(process.execPath,[script,'--validate-runtime-config'],{env:{...fixture(),NODE_ENV:'test',SystemRoot:process.env.SystemRoot!},encoding:'utf8'});
 if(r.error)throw r.error;expect(r.status).toBe(2);expect(r.stderr).toBe('');const value=JSON.parse(r.stdout);
 expect(value.pureConfiguration).toEqual({status:'VERIFIED',code:'ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED'});expect(value.deployment).toBe('NOT_APPROVED');
 expect(r.stdout).not.toMatch(/sk-admin-|proj_synthetic|\/etc\/secrets|synthetic-inference|synthetic-refresh/);
 const missing=spawnSync(process.execPath,[path.resolve('scripts/checkManagedBudgetDeployment.cjs'),'--validate-runtime-config'],{env:{...fixture(),NODE_ENV:'test',SystemRoot:process.env.SystemRoot!},encoding:'utf8'});
 expect(missing.status).toBe(2);expect(JSON.parse(missing.stdout).pureConfiguration.status).toBe('FAILED');
});
