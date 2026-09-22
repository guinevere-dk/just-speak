// Optional validation profile: all network traffic is loopback-only. The legacy
// P1B capability test uses its existing saved metadata snapshot, never account APIs.
// This does not establish present-day model availability or replace the normal run.
const originalFetch = global.fetch;
global.fetch = (input, ...rest) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('OFFLINE_TEST_EXTERNAL_NETWORK_BLOCKED');
  }
  return originalFetch(input, ...rest);
};

jest.mock(process.cwd() + '/src/ai/benchmark/providerCapability', () => {
  const original = jest.requireActual(process.cwd() + '/src/ai/benchmark/providerCapability');
  const snapshot = JSON.parse(require('fs').readFileSync('artifacts/benchmark/provider_capability_snapshot_latest.json', 'utf8'));
  return {
    ...original,
    checkProviderCapabilities: async () => ({
      ...snapshot,
      deepseek: process.env.DEEPSEEK_API_KEY ? snapshot.deepseek : {
        ...snapshot.deepseek, credential_available: false,
        target_results: snapshot.deepseek.target_results.map(result => ({
          ...result, visible_to_credential: false, status: 'CREDENTIAL_MISSING',
        })),
      },
    }),
  };
});
