'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {inspectManagedBudgetDeployment} = require('./checkManagedBudgetDeployment.cjs');
const now = Date.UTC(2026, 10, 15), owner = 'e'.repeat(64);
function fixture() {
  return {
    VERORY_MANAGED_AI_BUDGET_ENABLED: '1', VERORY_OPERATIONS_ENABLED: '1', VERORY_VERIFICATION_PHASE: 'ai-approved',
    VERORY_ACCOUNT_VERIFICATION_AUTHORIZED: '1', VERORY_BILLING_MODEL: 'credit-packs',
    RENDER_SERVICE_ID: 'srv-synthetic12345', VERORY_VERIFICATION_TARGET_SERVICE_ID: 'srv-synthetic12345',
    BETA_PERSISTENT_ROOT: '/var/data', BETA_STORE_PATH: '/var/data/verory-account-verification/gateway.sqlite',
    BETA_ENV: 'test', OPENAI_UPSTREAM_MODE: 'live', OPENAI_LIVE_AUTHORIZED: '1', VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED: '1',
    VERORY_OPERATIONS_OWNER_IDENTITY_SHA256: owner, VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON: JSON.stringify([owner]),
    OPENAI_COSTS_ADMIN_KEY: 'sk-admin-synthetic-not-real', OPENAI_COSTS_PROJECT_ID: 'proj_synthetic',
    OPENAI_API_KEY: 'synthetic-inference-secret', RENDER_READONLY_API_TOKEN: 'synthetic-render-secret',
    GOOGLE_APPLICATION_CREDENTIALS: '/etc/secrets/synthetic-auth', VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE: '/etc/secrets/synthetic-publisher',
    VERORY_SUBSCRIPTION_KEY_FILE: '/etc/secrets/synthetic-key', VERORY_AI_RESULT_KEY_FILE: '/etc/secrets/synthetic-result',
    VERORY_BUDGET_GMAIL_OAUTH_JSON: JSON.stringify({clientId: 'synthetic-client', clientSecret: 'synthetic-secret', refreshToken: 'synthetic-refresh', scope: 'https://www.googleapis.com/auth/gmail.send'}),
    VERORY_MANAGED_AI_BUDGET_JSON: JSON.stringify({policy: {freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000}, tariff: {validFromMs: now - 1, validUntilMs: now + 1000}, cutoverAtMs: 0, trialMonthlyBudgetKrw: 0, ffmpeg: {executablePath: '/opt/render/project/src/tools/ffmpeg/ffmpeg', executableSha256: 'a'.repeat(64)}}),
    VERORY_MANAGED_INFRASTRUCTURE_JSON: JSON.stringify({serviceIds: ['srv-synthetic12345'], postgresIds: [], disks: [], tariff: {observedAtMs: now - 1, expiresAtMs: now + 1000}}),
  };
}
const inspect = env => inspectManagedBudgetDeployment(env, {now, platform: 'linux'});
const status = (result, code) => result.checks.find(c => c.code === code).status;
test('bindings do not approve deployment or claim full policy/disk/native verification', () => {
  const result = inspect(fixture());
  assert.equal(result.configuration, 'BINDINGS_PRESENT'); assert.equal(result.deployment, 'NOT_APPROVED');
  assert.equal(status(result, 'FULL_RUNTIME_CONFIG_VALIDATION'), 'UNKNOWN');
  assert.equal(status(result, 'FFMPEG_LINUX_SHA_AND_DECODE_VERIFIED'), 'UNKNOWN');
  assert.equal(status(result, 'PERSISTENT_DISK_ACTUALLY_MOUNTED'), 'UNKNOWN');
});

test('missing or invalid global cap and oversized trial pool fail before deployment', () => {
  for(const policy of [{freeMonthlyBudgetKrw:200000},{freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:199999},{freeMonthlyBudgetKrw:0,totalMonthlyBudgetKrw:0},{freeMonthlyBudgetKrw:0,totalMonthlyBudgetKrw:1e9+1}]) {
    const env=fixture(),config=JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);config.policy=policy;env.VERORY_MANAGED_AI_BUDGET_JSON=JSON.stringify(config);
    assert.equal(status(inspect(env),'MONTHLY_GLOBAL_CAP_BINDING'),'FAILED');assert.equal(inspect(env).deployment,'NOT_APPROVED');
  }
  const env=fixture(),config=JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);config.trialMonthlyBudgetKrw=300001;env.VERORY_MANAGED_AI_BUDGET_JSON=JSON.stringify(config);
  assert.equal(status(inspect(env),'BOUNDED_TRIAL_POOL'),'FAILED');
});

test('explicit optional alert binding matches the runtime schema without approving deployment', () => {
  const env = fixture(), config = JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);
  config.capLinkedAlertId = 'synthetic-full-cap-alert'; env.VERORY_MANAGED_AI_BUDGET_JSON = JSON.stringify(config);
  const result = inspect(env);
  assert.equal(status(result, 'BUDGET_CONFIG_FIELDS'), 'VERIFIED');
  assert.equal(status(result, 'CAP_LINKED_ALERT_OPTION'), 'VERIFIED');
  assert.equal(result.configuration, 'BINDINGS_PRESENT'); assert.equal(result.deployment, 'NOT_APPROVED');
  assert.equal(status(result, 'FULL_RUNTIME_CONFIG_VALIDATION'), 'UNKNOWN');
  assert.ok(!JSON.stringify(result).includes(config.capLinkedAlertId));
});

test('malformed optional alert IDs and unrelated alert policies fail closed', () => {
  for (const capLinkedAlertId of [null, 1, '', 'a'.repeat(129), '../other', 'id?query', 'id\nheader']) {
    const env = fixture(), config = JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);
    env.VERORY_MANAGED_AI_BUDGET_JSON = JSON.stringify({...config, capLinkedAlertId});
    assert.equal(status(inspect(env), 'CAP_LINKED_ALERT_OPTION'), 'FAILED');
    assert.equal(inspect(env).deployment, 'NOT_APPROVED');
  }
  const env = fixture(), config = JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON);
  env.VERORY_MANAGED_AI_BUDGET_JSON = JSON.stringify({...config, capLinkedAlertId:'synthetic-alert', alertRecipients:['other@example.invalid']});
  assert.equal(status(inspect(env), 'BUDGET_CONFIG_FIELDS'), 'FAILED');
});
test('owner hash mismatch and multiple admins fail without revealing identifiers', () => {
  for (const list of [[], ['d'.repeat(64)], [owner, 'd'.repeat(64)]]) {
    const result = inspect({...fixture(), VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON: JSON.stringify(list)});
    assert.equal(status(result, 'OWNER_HASH_SINGLE_BINDING'), 'FAILED'); assert.ok(!JSON.stringify(result).includes(owner));
  }
});
test('missing plural COSTS key, wrong service, and Gateway are rejected', () => {
  const env = fixture(); env.OPENAI_COST_ADMIN_KEY = env.OPENAI_COSTS_ADMIN_KEY; delete env.OPENAI_COSTS_ADMIN_KEY;
  assert.equal(status(inspect(env), 'COSTS_ADMIN_KEY_FORMAT'), 'FAILED');
  for (const service of ['srv-unapproved1234', 'srv-dapr62s9v7es739l8ejg']) assert.equal(status(inspect({...fixture(), RENDER_SERVICE_ID: service}), 'TARGET_SERVICE_BINDING'), 'FAILED');
});
test('expired and future tariff windows fail', () => {
  for (const tariff of [{validFromMs: now - 2, validUntilMs: now}, {validFromMs: now + 1, validUntilMs: now + 2}]) {
    const env = fixture(), config = JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON); config.tariff = tariff;
    env.VERORY_MANAGED_AI_BUDGET_JSON = JSON.stringify(config);
    assert.equal(status(inspect(env), 'CURRENT_TARIFF_WINDOW'), 'FAILED');
  }
});
test('malformed or oversized inputs are sanitized without throws', () => {
  for (const value of ['{private-token', 's'.repeat(20000), 'null', '[]']) {
    const env = fixture(); for (const name of Object.keys(env).filter(k => k.endsWith('_JSON'))) env[name] = value;
    const serialized = JSON.stringify(inspect(env)); assert.ok(!serialized.includes(value));
  }
});
test('credential values, paths, UID hash and provider IDs never reach output', () => {
  const env = fixture(), serialized = JSON.stringify(inspect(env));
  for (const name of ['OPENAI_COSTS_ADMIN_KEY', 'OPENAI_COSTS_PROJECT_ID', 'OPENAI_API_KEY', 'RENDER_READONLY_API_TOKEN', 'GOOGLE_APPLICATION_CREDENTIALS', 'VERORY_OPERATIONS_OWNER_IDENTITY_SHA256']) assert.ok(!serialized.includes(env[name]));
});
test('Windows and unapproved binary paths are not accepted as Linux evidence', () => {
  assert.equal(status(inspectManagedBudgetDeployment(fixture(), {now, platform: 'win32'}), 'LINUX_RUNTIME'), 'FAILED');
  for (const executablePath of ['/etc/secrets/private-key', '/home/user/ffmpeg', '/usr/bin/../bin/ffmpeg', 'C:\\ffmpeg.exe']) {
    const env = fixture(), config = JSON.parse(env.VERORY_MANAGED_AI_BUDGET_JSON); config.ffmpeg.executablePath = executablePath;
    env.VERORY_MANAGED_AI_BUDGET_JSON = JSON.stringify(config); assert.equal(status(inspect(env), 'FFMPEG_PUBLIC_BINARY_BINDING'), 'FAILED');
  }
});
test('broader Gmail scope or wrong infrastructure inventory fails', () => {
  const env = fixture(), gmail = JSON.parse(env.VERORY_BUDGET_GMAIL_OAUTH_JSON), infra = JSON.parse(env.VERORY_MANAGED_INFRASTRUCTURE_JSON);
  gmail.scope = 'https://mail.google.com/'; infra.serviceIds = [];
  env.VERORY_BUDGET_GMAIL_OAUTH_JSON = JSON.stringify(gmail); env.VERORY_MANAGED_INFRASTRUCTURE_JSON = JSON.stringify(infra);
  assert.equal(status(inspect(env), 'GMAIL_SEND_ONLY_BINDING'), 'FAILED');
  assert.equal(status(inspect(env), 'ACCOUNT_SERVICE_IN_INVENTORY'), 'FAILED');
});
