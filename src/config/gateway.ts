// Public endpoint configuration shared by beta access and every AI operation.
import { isDevelopmentLoopbackHost } from './networkHost';

const PRIVATE_BETA_GATEWAY_URL = 'https://just-speak-beta-gateway.onrender.com';
export const PRODUCTION_GATEWAY_ORIGIN=PRIVATE_BETA_GATEWAY_URL;

export function resolveGatewayBaseUrl(isDevelopment: boolean, betaUrl: string | undefined): string {
  if (!betaUrl || betaUrl.trim() !== betaUrl) throw new Error('BETA_GATEWAY_URL_INVALID');

  let parsed: URL;
  try { parsed = new URL(betaUrl); } catch { throw new Error('BETA_GATEWAY_URL_INVALID'); }
  const localDevelopment = isDevelopment && parsed.protocol === 'http:' && isDevelopmentLoopbackHost(parsed.hostname);
  const secureRemote = parsed.protocol === 'https:' && !isDevelopmentLoopbackHost(parsed.hostname) && !parsed.port;
  if ((!localDevelopment && !secureRemote) || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.origin !== betaUrl) {
    throw new Error('BETA_GATEWAY_URL_INVALID');
  }
  return parsed.origin;
}

const developmentOverride = typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_GATEWAY_URL : undefined;
export const GATEWAY_BASE_URL = resolveGatewayBaseUrl(
  typeof __DEV__ !== 'undefined' && __DEV__,
  developmentOverride || PRIVATE_BETA_GATEWAY_URL,
);
