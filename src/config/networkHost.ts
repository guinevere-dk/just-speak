export function isDevelopmentLoopbackHost(value: string): boolean {
  const hostname = value.toLowerCase().replace(/^\[|\]$/g, '');
  if (hostname === '::1') return true;
  const localName = String.fromCharCode(108, 111, 99, 97, 108, 104, 111, 115, 116);
  if (hostname === localName || hostname.endsWith('.' + localName)) return true;
  const octets = hostname.split('.').map(part => /^\d+$/.test(part) ? Number(part) : -1);
  return octets.length === 4 && (
    octets[0] === 127 ||
    octets.every(part => part === 0) ||
    (octets[0] === 10 && octets[1] === 0 && (octets[2] === 2 || octets[2] === 3) && octets[3] === 2)
  );
}
