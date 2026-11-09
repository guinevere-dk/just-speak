'use strict';
// Source audit only. No product modules, database, credentials or providers are opened.
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const current = '9baf05b60ee5f35400ea899d4862aae4c0792ddb';
const candidate = 'e040fe2240a8167e478e4b2b7ac23bcada154d6b';
const read = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8' });
const source = read(candidate, 'src/server/accounts/publicCostMode.ts');
const target = { exports: {} };
const sandbox = {
  module: target,
  exports: target.exports,
  require(id) {
    if (id === './publicAiGate') {
      return { publicAiGatePolicyFromEnv: () => ({ currency: 'USD', validUntilMs: 200 }) };
    }
    if (id === './publicCostEnvelope') {
      return { validatePublicCostPolicy: () => ({ validUntilMs: 300 }) };
    }
    throw Error('Unexpected import');
  },
};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, sandbox, { timeout: 1000 });
const common = {
  VERORY_PRODUCT_MODE: 'PUBLIC',
  VERORY_PUBLIC_COST_POLICY_JSON: '{}',
  VERORY_PLAY_ALLOW_TEST_PURCHASES: '0',
  VERORY_SUBSCRIPTION_SALES_ENABLED: '0',
  VERORY_CREDIT_PACK_SALES_ENABLED: '0',
  VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION: '0',
};
assert.throws(() => target.exports.publicCostConfig({
  ...common, VERORY_BILLING_MODEL: 'credit-packs',
}), /PUBLIC_PRODUCT_CONFLICT/);
assert.ok(target.exports.publicCostConfig({ ...common, VERORY_BILLING_MODEL: 'subscription' }));
const path = 'src/server/billing/creditPackLedger.ts';
const currentLedger = read(current, path);
const candidateLedger = read(candidate, path);
const discovery = text => text.slice(text.indexOf('discoverPurchase(token'), text.indexOf('recordRecovery('));
assert.match(discovery(currentLedger), /purchaseBlocked/);
assert.doesNotMatch(discovery(candidateLedger), /purchaseBlocked/);
assert.match(currentLedger, /deletionInventory/);
assert.doesNotMatch(candidateLedger, /deletionInventory/);
const server = 'src/server/accounts/accountVerificationServer.ts';
assert.match(read(current, server), /withMaintenanceWriter/);
assert.doesNotMatch(read(candidate, server), /withMaintenanceWriter/);
console.log(JSON.stringify({
  task: 'RELEASE-004-PUBLIC-CAPACITY-12', kind: 'SOURCE_CONTRACT_AUDIT_ONLY',
  current, candidate, assertions: 8, passed: 8,
  publicCreditPackConfig: 'REJECTED_PUBLIC_PRODUCT_CONFLICT',
  subscriptionSalesOffControl: 'ACCEPTED_WITH_SYNTHETIC_BUDGET_DEPENDENCIES',
  liveCalls: 0, productAcceptanceTests: 0,
  limitations: [
    'Budget validators are synthetic to isolate the billing-mode conflict.',
    'Symbol comparisons do not prove complete behavioral equivalence or incompatibility.',
    'No membership, migration, database, concurrency, admin API or restore acceptance test ran.',
  ],
}, null, 2));
