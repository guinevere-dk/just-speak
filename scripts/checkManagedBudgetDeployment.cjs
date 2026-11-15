'use strict';

// Read-only binding inventory. Optional reviewed compiled pure-config module;
// no runtime factory, files/DB opened, sockets, subprocesses or values in output.
// Reading the public JS modules themselves is not a protected-input inspection.
const ROOT = '/var/data/verory-account-verification';
const HEX = /^[a-f0-9]{64}$/;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
function parse(raw, max) {
  if (typeof raw !== 'string' || raw.length > max) return null;
  try { const value = JSON.parse(raw); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; }
  catch { return null; }
}
function inspectManagedBudgetDeployment(env, options = {}) {
  const now = options.now ?? Date.now(), platform = options.platform ?? process.platform;
  const checks = [];
  const add = (code, valid) => checks.push({code, status: valid ? 'VERIFIED' : 'FAILED'});
  add('LINUX_RUNTIME', platform === 'linux');
  add('MANAGED_ACCOUNT_BINDING', env.VERORY_MANAGED_AI_BUDGET_ENABLED === '1'
    && env.VERORY_OPERATIONS_ENABLED === '1' && env.VERORY_VERIFICATION_PHASE === 'ai-approved'
    && env.VERORY_ACCOUNT_VERIFICATION_AUTHORIZED === '1' && env.VERORY_BILLING_MODEL === 'credit-packs');
  add('TARGET_SERVICE_BINDING', /^srv-[a-z0-9]{10,40}$/.test(env.RENDER_SERVICE_ID ?? '')
    && env.RENDER_SERVICE_ID !== 'srv-dapr62s9v7es739l8ejg'
    && env.RENDER_SERVICE_ID === env.VERORY_VERIFICATION_TARGET_SERVICE_ID);
  add('PERSISTENT_ROOT_CONFIG', env.BETA_PERSISTENT_ROOT === '/var/data' && env.BETA_STORE_PATH === ROOT + '/gateway.sqlite');
  add('LIVE_ACCOUNT_OPT_IN', env.BETA_ENV === 'test' && env.OPENAI_UPSTREAM_MODE === 'live'
    && env.OPENAI_LIVE_AUTHORIZED === '1' && env.VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED === '1');
  let identities;
  try { identities = JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON ?? 'null'); } catch { identities = null; }
  add('OWNER_HASH_SINGLE_BINDING', HEX.test(env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256 ?? '')
    && Array.isArray(identities) && identities.length === 1 && identities[0] === env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256);
  add('COSTS_ADMIN_KEY_FORMAT', /^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(env.OPENAI_COSTS_ADMIN_KEY ?? ''));
  add('COSTS_PROJECT_ID_FORMAT', /^proj_[A-Za-z0-9_-]{1,128}$/.test(env.OPENAI_COSTS_PROJECT_ID ?? ''));
  for (const [code, name] of [
    ['INFERENCE_KEY_PRESENT', 'OPENAI_API_KEY'], ['RENDER_TOKEN_PRESENT', 'RENDER_READONLY_API_TOKEN'],
    ['FIREBASE_CREDENTIAL_PATH_PRESENT', 'GOOGLE_APPLICATION_CREDENTIALS'],
    ['PLAY_PUBLISHER_PATH_PRESENT', 'VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE'],
    ['SUBSCRIPTION_KEY_PATH_PRESENT', 'VERORY_SUBSCRIPTION_KEY_FILE'], ['RESULT_KEY_PATH_PRESENT', 'VERORY_AI_RESULT_KEY_FILE'],
  ]) add(code, nonempty(env[name]));
  const gmail = parse(env.VERORY_BUDGET_GMAIL_OAUTH_JSON, 16384);
  add('GMAIL_SEND_ONLY_BINDING', !!gmail && Object.keys(gmail).sort().join(',') === 'clientId,clientSecret,refreshToken,scope'
    && gmail.scope === 'https://www.googleapis.com/auth/gmail.send'
    && ['clientId', 'clientSecret', 'refreshToken'].every(k => typeof gmail[k] === 'string'
      && gmail[k].length >= 8 && gmail[k].length <= 4096 && !/[\s\x00-\x1f]/.test(gmail[k])));
  const budget = parse(env.VERORY_MANAGED_AI_BUDGET_JSON, 8192);
  add('BUDGET_CONFIG_FIELDS', !!budget && Object.keys(budget).filter(key => key !== 'capLinkedAlertId').sort().join(',') === 'cutoverAtMs,ffmpeg,policy,tariff,trialMonthlyBudgetKrw');
  add('MONTHLY_GLOBAL_CAP_BINDING', !!budget?.policy
    && Number.isSafeInteger(budget.policy.totalMonthlyBudgetKrw) && budget.policy.totalMonthlyBudgetKrw > 0
    && budget.policy.totalMonthlyBudgetKrw <= 1000000000
    && Number.isSafeInteger(budget.policy.freeMonthlyBudgetKrw) && budget.policy.freeMonthlyBudgetKrw >= 0
    && budget.policy.freeMonthlyBudgetKrw <= budget.policy.totalMonthlyBudgetKrw);
  add('BOUNDED_TRIAL_POOL', !!budget?.policy && Number.isSafeInteger(budget.trialMonthlyBudgetKrw)
    && budget.trialMonthlyBudgetKrw >= 0 && budget.trialMonthlyBudgetKrw <= budget.policy.totalMonthlyBudgetKrw);
  add('CAP_LINKED_ALERT_OPTION', !!budget && (budget.capLinkedAlertId === undefined
    || typeof budget.capLinkedAlertId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(budget.capLinkedAlertId)));
  add('CURRENT_TARIFF_WINDOW', !!budget?.tariff && Number.isSafeInteger(budget.tariff.validFromMs)
    && Number.isSafeInteger(budget.tariff.validUntilMs) && budget.tariff.validFromMs <= now && budget.tariff.validUntilMs > now);
  add('FFMPEG_PUBLIC_BINARY_BINDING', !!budget?.ffmpeg && typeof budget.ffmpeg.executablePath === 'string'
    && /^\/(?:usr\/(?:local\/)?bin\/ffmpeg|opt\/render\/project\/src\/tools\/ffmpeg\/ffmpeg)$/.test(budget.ffmpeg.executablePath)
    && HEX.test(budget.ffmpeg.executableSha256 ?? ''));
  const infra = parse(env.VERORY_MANAGED_INFRASTRUCTURE_JSON, 16384);
  add('INFRASTRUCTURE_FIELDS', !!infra && Object.keys(infra).sort().join(',') === 'disks,postgresIds,serviceIds,tariff');
  add('ACCOUNT_SERVICE_IN_INVENTORY', Array.isArray(infra?.serviceIds) && infra.serviceIds.includes(env.RENDER_SERVICE_ID));
  add('CURRENT_INFRASTRUCTURE_TARIFF', Number.isSafeInteger(infra?.tariff?.observedAtMs)
    && Number.isSafeInteger(infra?.tariff?.expiresAtMs) && infra.tariff.observedAtMs <= now && infra.tariff.expiresAtMs > now);
  let pureConfiguration = {status:'UNKNOWN',code:'RUNTIME_CONFIG_TOOL_NOT_SELECTED'};
  if (options.runtimeConfigurationInspector !== undefined) {
    try {
      const value = options.runtimeConfigurationInspector(env);
      if(value&&typeof value.then==='function'){void Promise.resolve(value).catch(()=>{});throw Error();}
      const codes = ['ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED','PUBLIC_LIVE_NOT_READY','VERIFICATION_CONFIGURATION_INVALID',
        'OPERATIONS_CONFIG_INVALID','UPDATE_POLICY_CONFIGURATION_INVALID','MANAGED_BUDGET_CONFIG_INVALID',
        'MANAGED_BUDGET_BINDING_REQUIRED','BILLING_CONFIGURATION_INVALID','PURE_CONFIG_REJECTED'];
      if (!value || !['VERIFIED','FAILED'].includes(value.status) || !codes.includes(value.code)
        || (value.status === 'VERIFIED') !== (value.code === 'ACCOUNT_MANAGED_PURE_CONFIG_VALIDATED')) throw Error();
      pureConfiguration = {status:value.status,code:value.code};
    } catch { pureConfiguration = {status:'FAILED',code:'PURE_CONFIG_REJECTED'}; }
  }
  checks.push({code:'PURE_RUNTIME_CONFIGURATION',status:pureConfiguration.status});
  for (const code of ['FULL_RUNTIME_CONFIG_VALIDATION', 'OWNER_UID_EMAIL_VERIFIED', 'KEY_PROJECT_AND_PERMISSION_VERIFIED',
    'FFMPEG_LINUX_SHA_AND_DECODE_VERIFIED', 'PERSISTENT_DISK_ACTUALLY_MOUNTED', 'SINGLE_WRITER_AND_GATEWAY_DISABLED',
    'BALANCE_PRESERVING_MIGRATION_VERIFIED', 'COHERENT_BACKUP_AND_ISOLATED_RESTORE_VERIFIED',
    'STARTUP_HOLD_AND_PROVIDER_SYNC_REVIEWED', 'ALERT_DELIVERY_VERIFIED']) checks.push({code, status: 'UNKNOWN'});
  return {version: 1, scope: 'READ_ONLY_CONFIGURATION_BINDINGS',
    configuration: checks.some(c => c.status === 'FAILED') ? 'INCOMPLETE' : 'BINDINGS_PRESENT',
    deployment: 'NOT_APPROVED', pureConfiguration, checks};
}
module.exports = {inspectManagedBudgetDeployment};
if (require.main === module) {
  const args=process.argv.slice(2);let runtimeConfigurationInspector;
  if(args.length){
    if(args.length!==1||args[0]!=='--validate-runtime-config'){
      process.stdout.write(JSON.stringify({deployment:'NOT_APPROVED',code:'PREFLIGHT_ARGUMENTS_INVALID'})+'\n');process.exitCode=2;
    }else{
      try{runtimeConfigurationInspector=require('./app/src/server/accounts/accountVerificationPreparation.js').inspectAccountVerificationPreparation;
        if(typeof runtimeConfigurationInspector!=='function')throw Error();
      }catch{runtimeConfigurationInspector=()=>({status:'FAILED',code:'PURE_CONFIG_REJECTED'});}
    }
  }
  if(process.exitCode!==2){
  const result = inspectManagedBudgetDeployment(process.env,{runtimeConfigurationInspector});
  process.stdout.write(JSON.stringify(result) + '\n');
  // Presence can never prove the remaining runtime/operator evidence.
  process.exitCode = 2;
  }
}
