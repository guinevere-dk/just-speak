// Manual network/account check. Never invoked by the default product suite.
const { spawnSync } = require('node:child_process');
const jestBin = require.resolve('jest/bin/jest');
const result = spawnSync(process.execPath,
  [jestBin, '--runInBand', 'tests/ai-quality/providerCapability.test.ts'],
  { stdio: 'inherit', env: { ...process.env, RUN_ONLINE_PROVIDER_CAPABILITY: '1' } });
process.exit(result.status ?? 1);
