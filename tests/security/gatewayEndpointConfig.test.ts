import { GATEWAY_BASE_URL, resolveGatewayBaseUrl } from '../../src/config/gateway';

const betaUrl = 'https://just-speak-beta-gateway.onrender.com';

test('development uses only an explicit local endpoint and otherwise keeps the safe remote default', () => {
  expect(resolveGatewayBaseUrl(true, 'http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
  expect(resolveGatewayBaseUrl(true, betaUrl)).toBe(betaUrl);
  expect(() => resolveGatewayBaseUrl(true, undefined)).toThrow('BETA_GATEWAY_URL_INVALID');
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
