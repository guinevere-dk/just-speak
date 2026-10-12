// Default Jest boundary: product tests may use local HTTP gateways only.
// RUN_ONLINE_PROVIDER_CAPABILITY=1 is reserved for the explicit online command.
const originalFetch = global.fetch;
if (process.env.RUN_ONLINE_PROVIDER_CAPABILITY !== '1') {
  let externalAttempts = 0;
  global.fetch = (input, ...rest) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      externalAttempts += 1;
      throw new Error('OFFLINE_TEST_EXTERNAL_NETWORK_BLOCKED');
    }
    return originalFetch(input, ...rest);
  };
  afterAll(() => {
    if (externalAttempts !== 0) throw new Error(`Default tests attempted ${externalAttempts} external fetch request(s)`);
  });
}
// Pure Node suites have no Android bridge. Native-specific suites override this
// empty bridge explicitly; production native failures are never swallowed.
jest.mock('react-native', () => ({Platform:{OS:'android'},NativeModules:{}}));
