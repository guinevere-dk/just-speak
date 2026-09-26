// Public routing information only. Invitation references are one-time server capabilities.
export const ACTIVATION_ORIGIN = 'https://just-speak-beta-gateway.onrender.com';
export const ACTIVATION_PATH = '/activate';
export function parseActivationReference(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.origin !== ACTIVATION_ORIGIN || url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.pathname !== ACTIVATION_PATH) return null;
    const match = /^#ref=(jma_[A-Za-z0-9_-]{43})$/.exec(url.hash);
    return match?.[1] || null;
  } catch { return null; }
}
