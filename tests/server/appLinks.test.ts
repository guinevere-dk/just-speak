import { Server } from 'http';
import { readFileSync } from 'fs';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { listenLocalHttp } from '../helpers/localHttp';
import { ACTIVATION_ORIGIN, ACTIVATION_PATH } from '../../src/config/betaActivation';

const policy = JSON.parse(readFileSync('android/signing-policy.json', 'utf8'));
const dksoft = policy.certificateSha256.match(/../g).join(':');
// Synthetic second public certificate: proves multiple legitimate release identities are retained.
// This value is never sent to a deployed server or used as a real Play certificate.
const second = Array(32).fill('AB').join(':');
let server: Server | undefined;
afterEach(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>(resolve => server!.close(() => resolve()));
    server = undefined;
  }
});

test.each([[dksoft], [dksoft, second]])('assetlinks serves the configured release certificates %j without redirect or authentication', async (...fingerprints: string[]) => {
  server = createGatewayServer({ upstreamMode: 'mock', appLinkFingerprints: fingerprints });
  const url = await listenLocalHttp(server);
  const response = await fetch(url + '/.well-known/assetlinks.json', { redirect: 'manual' });
  expect(response.status).toBe(200);
  expect(response.headers.get('location')).toBeNull();
  expect(response.headers.get('content-type')).toMatch(/^application\/json/);
  expect(await response.json()).toEqual([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.justspeak.app', sha256_cert_fingerprints: fingerprints },
  }]);
});

test.each([[], ['invalid'], [dksoft, 'invalid']])('missing or malformed certificate configuration stays unavailable: %j', async (...fingerprints: string[]) => {
  server = createGatewayServer({ upstreamMode: 'mock', appLinkFingerprints: fingerprints });
  const url = await listenLocalHttp(server);
  const response = await fetch(url + '/.well-known/assetlinks.json', { redirect: 'manual' });
  expect(response.status).toBe(404);
  expect(response.headers.get('location')).toBeNull();
  expect(await response.json()).toEqual({ error_code: 'NOT_FOUND' });
});

test('native and Expo release declarations do not expose retired beta-gateway autoVerify deep links', () => {
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  const filters = manifest.match(/<intent-filter android:autoVerify="true">[\s\S]*?<\/intent-filter>/g) || [];
  expect(filters).toHaveLength(0);
  expect(manifest).not.toContain('just-speak-beta-gateway.onrender.com');
  expect(manifest).not.toContain('android:path="/activate"');
  const app = JSON.parse(readFileSync('app.json', 'utf8')).expo.android;
  expect(app.package).toBe(policy.applicationId);
  expect(app.intentFilters ?? []).toEqual([]);
});
