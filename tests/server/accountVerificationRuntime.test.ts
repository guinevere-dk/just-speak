import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {readAccountVerificationConfig,VERIFICATION_ROOT} from '../../src/server/accounts/accountVerificationConfig';
import {openAccountVerificationRuntime} from '../../src/server/accounts/accountVerificationRuntime';
import {prepareAccountTestStoreDirectory} from '../../src/server/accounts/freeOnlyStagingRuntime';
import {runAccountVerification} from '../../src/server/runAccountVerification';
const env:Record<string,string>={VERORY_ACCOUNT_VERIFICATION_AUTHORIZED:'1',VERORY_VERIFICATION_PHASE:'billing-only',BETA_ENV:'test',OPENAI_UPSTREAM_MODE:'mock',OPENAI_LIVE_AUTHORIZED:'0',
 RENDER_SERVICE_ID:'srv-syntheticverification001',VERORY_VERIFICATION_TARGET_SERVICE_ID:'srv-syntheticverification001',VERORY_VERIFICATION_ORIGIN:'https://verification.example.invalid',BETA_BIND_HOST:'0.0.0.0',BETA_PERSISTENT_ROOT:'/var/data',BETA_STORE_PATH:VERIFICATION_ROOT+'/gateway.sqlite',
 BETA_AUTH_ENABLED:'1',BETA_DAILY_ASR_LIMIT:'3',BETA_DAILY_LLM_LIMIT:'3',BETA_GLOBAL_DAILY_LIMIT:'6',BETA_REQUESTS_PER_MINUTE:'12',BETA_PER_TOKEN_CONCURRENCY:'1',BETA_GLOBAL_CONCURRENCY:'3',BETA_MAX_AUDIO_BYTES:'4194304',BETA_MAX_JSON_BYTES:'65536',BETA_BODY_TIMEOUT_MS:'30000',BETA_HEADER_TIMEOUT_MS:'10000',BETA_ASR_TIMEOUT_MS:'45000',BETA_LLM_TIMEOUT_MS:'30000',
 GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:'synthetic-placeholder',FIREBASE_PROJECT_ID:'verory',VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/synthetic-auth.json',
 VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:'/etc/secrets/synthetic-billing.json',VERORY_PLAY_PUBLISHER_EMAIL:'synthetic-billing@verory.iam.gserviceaccount.com',VERORY_SUBSCRIPTION_KEY_FILE:'/etc/secrets/synthetic-subscription.hex',VERORY_PLAY_ALLOW_TEST_PURCHASES:'1',
 VERORY_RTDN_AUDIENCE:'https://verification.example.invalid/api/v1/billing/rtdn',VERORY_RTDN_PUSH_EMAIL:'synthetic-push@verory.iam.gserviceaccount.com',VERORY_RTDN_SUBSCRIPTION:'projects/verory/subscriptions/verory-play-rtdn-push',
 VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:JSON.stringify(['a'.repeat(64)]),VERORY_VERIFICATION_INSTALLS_SHA256_JSON:JSON.stringify(['b'.repeat(64)])};
test('billing-only runtime config is inert, exact opt-in, independent of LIVE and cannot enable mocked arbitrary AI',()=>{
 expect(readAccountVerificationConfig(env)).toMatchObject({phase:'billing-only',root:VERIFICATION_ROOT,host:'0.0.0.0',port:10000});
 for(const change of [{VERORY_ACCOUNT_VERIFICATION_AUTHORIZED:'0'},{RENDER_SERVICE_ID:'srv-dapr62s9v7es739l8ejg',VERORY_VERIFICATION_TARGET_SERVICE_ID:'srv-dapr62s9v7es739l8ejg'},
 {VERORY_VERIFICATION_ORIGIN:'https://just-speak-beta-gateway.onrender.com'},{VERORY_VERIFICATION_ORIGIN:'http://verification.example.invalid'},{BETA_ENV:'production'},
 {BETA_STORE_PATH:'/var/data/live/gateway.sqlite'},{FIREBASE_PROJECT_ID:'another-project'},{FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'},{BETA_AUTH_ENABLED:'0'},{OPENAI_API_KEY:'synthetic-denied'},
 {VERORY_PLAY_ALLOW_TEST_PURCHASES:'0'},{VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]'},{VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]'},{VERORY_VERIFICATION_INSTALLS_SHA256_JSON:JSON.stringify(['b'.repeat(64),'c'.repeat(64)])},
 {VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:env.GOOGLE_APPLICATION_CREDENTIALS},{VERORY_SUBSCRIPTION_KEY_FILE:'/etc/secrets/../key'},{VERORY_RTDN_AUDIENCE:'https://attacker.invalid/api/v1/billing/rtdn'},
 {VERORY_RTDN_PUSH_EMAIL:env.VERORY_PLAY_PUBLISHER_EMAIL},{BETA_GLOBAL_CONCURRENCY:'1'},{BETA_MAX_AUDIO_BYTES:'999999999'}])expect(()=>readAccountVerificationConfig({...env,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
});
test('credit packs require explicit model and sale selection and cannot enable old subscription sales simultaneously',()=>{
 expect(readAccountVerificationConfig({...env,VERORY_BILLING_MODEL:'credit-packs',VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION:'1'}).phase).toBe('billing-only');
 for(const change of [{VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION:'1'},{VERORY_BILLING_MODEL:'credit-packs',VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION:'yes'}])expect(()=>readAccountVerificationConfig({...env,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
 expect(readAccountVerificationConfig({...env,VERORY_BILLING_MODEL:'credit-packs',VERORY_CREDIT_PACK_SALES_ENABLED:'0'}).phase).toBe('billing-only');
 for(const change of [{VERORY_BILLING_MODEL:'unknown'},{VERORY_CREDIT_PACK_SALES_ENABLED:'1'},{VERORY_BILLING_MODEL:'credit-packs',VERORY_CREDIT_PACK_SALES_ENABLED:'yes'},{VERORY_BILLING_MODEL:'credit-packs',VERORY_SUBSCRIPTION_SALES_ENABLED:'1'}])expect(()=>readAccountVerificationConfig({...env,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
});
test('AI entry requires distinct execution approval, LIVE adapter and bounded explicit result retention/key; billing never silently upgrades',()=>{
 const ai={...env,VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(Date.now()+3600000),BETA_DAILY_ASR_LIMIT:'1',BETA_DAILY_LLM_LIMIT:'1',BETA_GLOBAL_DAILY_LIMIT:'2',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-not-a-real-key',VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/synthetic-result.hex',VERORY_AI_RESULT_TTL_MS:'3600000'};
 expect(readAccountVerificationConfig(ai).phase).toBe('ai-approved');
 for(const change of [{VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'0'},{VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:'invalid'},{VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(Date.now()+7200000)},{BETA_GLOBAL_DAILY_LIMIT:'3'},{BETA_DAILY_ASR_LIMIT:'2'},{OPENAI_UPSTREAM_MODE:'mock'},{OPENAI_LIVE_AUTHORIZED:'0'},{VERORY_AI_RESULT_TTL_MS:'86400001'},{VERORY_AI_RESULT_TTL_MS:'0'},{VERORY_AI_RESULT_KEY_FILE:env.VERORY_SUBSCRIPTION_KEY_FILE}])expect(()=>readAccountVerificationConfig({...ai,...change})).toThrow();
});
test('bootstrap phase can start before account/install allowlist enrollment while every account and purchase route remains closed',()=>{
 expect(readAccountVerificationConfig({...env,VERORY_VERIFICATION_PHASE:'bootstrap',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]'}).phase).toBe('bootstrap');
 expect(typeof runAccountVerification).toBe('function');expect(()=>openAccountVerificationRuntime({})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
 if(process.platform==='win32')expect(()=>openAccountVerificationRuntime(env)).toThrow('VERIFICATION_PLATFORM_UNSUPPORTED');
});
test('verification stores use their own private leaf and never replace existing data; all native SQLite files are pre-created privately',()=>{
 const mount=mkdtempSync(join(tmpdir(),'verory-verification-config-'));
 try{const root=prepareAccountTestStoreDirectory(mount,'verory-account-verification');expect(readdirSync(root).sort()).toEqual(['account-ai.sqlite','account-deletions.sqlite','account-service.sqlite','accounts.sqlite','allowances.sqlite','gateway.sqlite','subscriptions.sqlite']);
 const file=join(root,'subscriptions.sqlite');writeFileSync(file,'synthetic-preserve');prepareAccountTestStoreDirectory(mount,'verory-account-verification');expect(readFileSync(file,'utf8')).toBe('synthetic-preserve');
 }finally{if(!mount.startsWith(join(tmpdir(),'verory-verification-config-')))throw Error('INVALID_TEST_CLEANUP');rmSync(mount,{recursive:true,force:true});}
});

 test('AI reporting is disabled by default and requires explicit retention and a distinct key without enabling AI',()=>{
  expect(readAccountVerificationConfig(env).reports).toBe(false);
  const enabled={...env,VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/etc/secrets/synthetic-reports.hex',VERORY_AI_REPORT_TTL_MS:'86400000'};
  expect(readAccountVerificationConfig(enabled)).toMatchObject({reports:true,phase:'billing-only'});
  for(const change of [{VERORY_AI_REPORTS_ENABLED:'yes'},{VERORY_AI_REPORT_KEY_FILE:env.VERORY_SUBSCRIPTION_KEY_FILE},{VERORY_AI_REPORT_KEY_FILE:env.GOOGLE_APPLICATION_CREDENTIALS},{VERORY_AI_REPORT_TTL_MS:'0'},{VERORY_AI_REPORT_TTL_MS:String(90*86400000+1)},{VERORY_VERIFICATION_PHASE:'bootstrap',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]'}])expect(()=>readAccountVerificationConfig({...enabled,...change})).toThrow();
 });


test('managed-secret staging requires explicit opt-in and exact dedicated private paths, with no arbitrary path exception',()=>{
 const paths={GOOGLE_APPLICATION_CREDENTIALS:VERIFICATION_ROOT+'/secrets/verory-auth-verifier.json',VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:VERIFICATION_ROOT+'/secrets/verory-publisher.json',VERORY_SUBSCRIPTION_KEY_FILE:VERIFICATION_ROOT+'/secrets/verory-subscription.hex'};
 const staged={...env,...paths,RENDER:'true',VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'1'};
 expect(readAccountVerificationConfig(staged).stagedSecrets).toBe(true);
 const reports={...staged,VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:VERIFICATION_ROOT+'/secrets/verory-ai-reports.hex',VERORY_AI_REPORT_TTL_MS:'7776000000'};
 expect(readAccountVerificationConfig(reports)).toMatchObject({reports:true,phase:'billing-only'});
 for(const key of [paths.GOOGLE_APPLICATION_CREDENTIALS,paths.VERORY_SUBSCRIPTION_KEY_FILE,'/etc/secrets/verory-ai-reports.hex',VERIFICATION_ROOT+'/secrets/wrong.hex'])expect(()=>readAccountVerificationConfig({...reports,VERORY_AI_REPORT_KEY_FILE:key})).toThrow();
 for(const change of [{VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'0'},{VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'yes'},{RENDER:'false'},{GOOGLE_APPLICATION_CREDENTIALS:VERIFICATION_ROOT+'/secrets/../auth.json'},{GOOGLE_APPLICATION_CREDENTIALS:VERIFICATION_ROOT+'/secrets/other.json'},{VERORY_VERIFICATION_PHASE:'bootstrap',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]'}])expect(()=>readAccountVerificationConfig({...staged,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
 expect(()=>readAccountVerificationConfig({...env,...paths})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
});

test('AI-approved managed paths require the exact independent result key, explicit retention and execution settings',()=>{
 const secret=VERIFICATION_ROOT+'/secrets/',ai={...env,RENDER:'true',VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'1',GOOGLE_APPLICATION_CREDENTIALS:secret+'verory-auth-verifier.json',VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:secret+'verory-publisher.json',VERORY_SUBSCRIPTION_KEY_FILE:secret+'verory-subscription.hex',VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:secret+'verory-ai-reports.hex',VERORY_AI_REPORT_TTL_MS:'7776000000',VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(Date.now()+3600000),BETA_DAILY_ASR_LIMIT:'1',BETA_DAILY_LLM_LIMIT:'1',BETA_GLOBAL_DAILY_LIMIT:'2',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-only',VERORY_AI_RESULT_KEY_FILE:secret+'verory-ai-results.hex',VERORY_AI_RESULT_TTL_MS:'3600000'};
 expect(readAccountVerificationConfig(ai)).toMatchObject({phase:'ai-approved',reports:true,stagedSecrets:true});
 for(const change of [{VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'0'},{OPENAI_LIVE_AUTHORIZED:'0'},{OPENAI_API_KEY:undefined},{VERORY_AI_RESULT_TTL_MS:'86400001'},{VERORY_AI_RESULT_KEY_FILE:ai.VERORY_AI_REPORT_KEY_FILE},{VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/verory-ai-results.hex'},{VERORY_AI_RESULT_KEY_FILE:secret+'different.hex'}])expect(()=>readAccountVerificationConfig({...ai,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
});

test('internal-free profile has bounded seven-day execution and three workflows daily without widening identities or monthly authority',()=>{
 const now=Date.now();jest.spyOn(Date,'now').mockReturnValue(now);
 try{
 const ai={...env,VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_TEST_PROFILE:'internal-free',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(now+7*86400000),OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-only',VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/synthetic-result.hex',VERORY_AI_RESULT_TTL_MS:'3600000'};
 expect(readAccountVerificationConfig(ai)).toMatchObject({phase:'ai-approved',testProfile:'internal-free',identities:['a'.repeat(64)],installs:['b'.repeat(64)],safety:{perTokenDailyAsr:3,perTokenDailyLlm:3,globalDailyAttempts:6}});
 for(const change of [{VERORY_ACCOUNT_AI_TEST_PROFILE:'unlimited'},{VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(now+7*86400000+1)},{BETA_DAILY_ASR_LIMIT:'4'},{BETA_DAILY_LLM_LIMIT:'4'},{BETA_GLOBAL_DAILY_LIMIT:'7'},{VERORY_VERIFICATION_INSTALLS_SHA256_JSON:JSON.stringify(['b'.repeat(64),'c'.repeat(64)])}])expect(()=>readAccountVerificationConfig({...ai,...change})).toThrow();
 expect(()=>readAccountVerificationConfig({...env,VERORY_ACCOUNT_AI_TEST_PROFILE:'internal-free'})).toThrow();
 }finally{jest.restoreAllMocks();}
});

test('closed beta requires explicit licensed-Play admission and bounded continuous execution, never changes the default canary',()=>{
 const closed={...env,VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_TEST_PROFILE:'closed-beta',VERORY_CLOSED_BETA_AUTHORIZED:'1',VERORY_CLOSED_BETA_ADMISSION:'play-licensed',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:'0',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]',BETA_GLOBAL_DAILY_LIMIT:'200',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-only',VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/synthetic-result.hex',VERORY_AI_RESULT_TTL_MS:'3600000'};
 const sales={...closed,VERORY_SUBSCRIPTION_SALES_ENABLED:'1',BETA_DAILY_ASR_LIMIT:'33',BETA_DAILY_LLM_LIMIT:'33'};expect(readAccountVerificationConfig(sales).safety.perTokenDailyAsr).toBe(33);
 for(const change of [{BETA_DAILY_ASR_LIMIT:'34'},{BETA_DAILY_LLM_LIMIT:'34'},{VERORY_SUBSCRIPTION_SALES_ENABLED:'yes'},{VERORY_ACCOUNT_AI_TEST_PROFILE:'internal-free'}])expect(()=>readAccountVerificationConfig({...sales,...change})).toThrow();
 expect(readAccountVerificationConfig(closed)).toMatchObject({testProfile:'closed-beta',admissionPolicy:'play-licensed',aiExecutionUntilMs:undefined,identities:[],installs:[],safety:{perTokenDailyAsr:3,perTokenDailyLlm:3,globalDailyAttempts:200}});
 for(const change of [{VERORY_CLOSED_BETA_AUTHORIZED:'0'},{VERORY_CLOSED_BETA_ADMISSION:'public'},{VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:String(Date.now()+1000)},{VERORY_VERIFICATION_PHASE:'billing-only'},{VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:env.VERORY_VERIFICATION_IDENTITIES_SHA256_JSON},{VERORY_VERIFICATION_INSTALLS_SHA256_JSON:env.VERORY_VERIFICATION_INSTALLS_SHA256_JSON},{BETA_DAILY_ASR_LIMIT:'4'},{BETA_DAILY_LLM_LIMIT:'4'},{BETA_GLOBAL_DAILY_LIMIT:'201'},{BETA_REQUESTS_PER_MINUTE:'13'},{BETA_GLOBAL_CONCURRENCY:'11'},{BETA_PER_TOKEN_CONCURRENCY:'2'},{GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:''},{FIREBASE_PROJECT_ID:'other-project'}])expect(()=>readAccountVerificationConfig({...closed,...change})).toThrow('VERIFICATION_CONFIGURATION_INVALID');
 expect(readAccountVerificationConfig(env).admissionPolicy).toBe('allowlist');expect(()=>readAccountVerificationConfig({...env,VERORY_CLOSED_BETA_AUTHORIZED:'1'})).toThrow();
});


test('adaptive limits are explicit closed-sales-only opt-in and bound operational stage attempts while preserving other guards',()=>{
 const enabled={...env,VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_TEST_PROFILE:'closed-beta',VERORY_CLOSED_BETA_AUTHORIZED:'1',VERORY_CLOSED_BETA_ADMISSION:'play-licensed',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',VERORY_ACCOUNT_AI_EXECUTION_UNTIL_MS:'0',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:'[]',VERORY_VERIFICATION_INSTALLS_SHA256_JSON:'[]',BETA_GLOBAL_DAILY_LIMIT:'200',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-only',VERORY_AI_RESULT_KEY_FILE:'/etc/secrets/synthetic-result.hex',VERORY_AI_RESULT_TTL_MS:'3600000',VERORY_SUBSCRIPTION_SALES_ENABLED:'1',VERORY_ADAPTIVE_AI_LIMITS_ENABLED:'1',BETA_DAILY_ASR_LIMIT:'66',BETA_DAILY_LLM_LIMIT:'66'};
 expect(readAccountVerificationConfig(enabled)).toMatchObject({adaptiveAiLimits:true,safety:{perTokenDailyAsr:66,perTokenDailyLlm:66,globalDailyAttempts:200,globalConcurrency:3}});
 for(const change of [{VERORY_ADAPTIVE_AI_LIMITS_ENABLED:'yes'},{VERORY_ADAPTIVE_AI_LIMITS_ENABLED:'0'},{VERORY_SUBSCRIPTION_SALES_ENABLED:'0'},{BETA_DAILY_ASR_LIMIT:'67'},{BETA_DAILY_LLM_LIMIT:'67'},{BETA_GLOBAL_DAILY_LIMIT:'201'},{BETA_REQUESTS_PER_MINUTE:'13'},{BETA_GLOBAL_CONCURRENCY:'11'},{BETA_PER_TOKEN_CONCURRENCY:'2'}])expect(()=>readAccountVerificationConfig({...enabled,...change})).toThrow();
 expect(()=>readAccountVerificationConfig({...env,VERORY_ADAPTIVE_AI_LIMITS_ENABLED:'1'})).toThrow();
});
