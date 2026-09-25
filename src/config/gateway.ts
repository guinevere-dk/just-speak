// Public endpoint configuration shared by beta access and every AI operation.
const DEVELOPMENT_GATEWAY_URL = 'http://127.0.0.1:3000';
const PRIVATE_BETA_GATEWAY_URL = 'https://just-speak-beta-gateway.onrender.com';

export function resolveGatewayBaseUrl(isDevelopment: boolean, betaUrl: string | undefined): string {
  if (isDevelopment) return DEVELOPMENT_GATEWAY_URL;
  if (!betaUrl || betaUrl.trim() !== betaUrl) throw new Error('BETA_GATEWAY_URL_INVALID');

  let parsed: URL;
  try { parsed = new URL(betaUrl); } catch { throw new Error('BETA_GATEWAY_URL_INVALID'); }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const localHost = hostname === 'localhost' || hostname.endsWith('.localhost') ||
    hostname.startsWith('127.') || hostname === '10.0.2.2' || hostname === '0.0.0.0' || hostname === '::1';
  if (parsed.protocol !== 'https:' || localHost || parsed.username || parsed.password || parsed.port ||
      parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.origin !== betaUrl) {
    throw new Error('BETA_GATEWAY_URL_INVALID');
  }
  return parsed.origin;
}

export const GATEWAY_BASE_URL = resolveGatewayBaseUrl(
  typeof __DEV__ !== 'undefined' && __DEV__,
  PRIVATE_BETA_GATEWAY_URL,
);
