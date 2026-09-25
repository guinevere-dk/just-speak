import { GATEWAY_BASE_URL, resolveGatewayBaseUrl } from '../../src/config/gateway';

const betaUrl = 'https://just-speak-beta-gateway.onrender.com';

test('development keeps its local-only endpoint', () => {
  expect(resolveGatewayBaseUrl(true, undefined)).toBe('http://127.0.0.1:3000');
});

test('release resolves the configured Render HTTPS endpoint', () => {
  expect(resolveGatewayBaseUrl(false, betaUrl)).toBe(betaUrl);
  expect(GATEWAY_BASE_URL).toBe(betaUrl);
});

test.each([
  undefined,
  '',
  'not-a-url',
  'http://public-host.example',
  'http://127.0.0.1:3000',
  'https://127.0.0.1',
  'https://localhost',
  'https://10.0.2.2',
  'https://valid.example/path',
  'https://valid.example?token=anything',
])('release rejects an unsafe or missing endpoint: %s', candidate => {
  expect(() => resolveGatewayBaseUrl(false, candidate)).toThrow('BETA_GATEWAY_URL_INVALID');
});
