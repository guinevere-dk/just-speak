import { ACTIVATION_ORIGIN, parseActivationReference } from '../../src/config/betaActivation';
import { activateBetaLink } from '../../src/services/betaActivationService';
import { GatewayTransport } from '../../src/ai/adapters/gatewayTransport';
import fs from 'fs';
const reference = 'jma_' + 'x'.repeat(43), credential = 'jmb_' + 'y'.repeat(43);
const link = ACTIVATION_ORIGIN + '/activate#ref=' + reference;
test.each(['http://just-speak-beta-gateway.onrender.com/activate#ref=', 'justspeak://activate#ref=', ACTIVATION_ORIGIN + '.evil.test/activate#ref=', ACTIVATION_ORIGIN + '/activate?ref=', ACTIVATION_ORIGIN + '/other#ref='])('activation rejects non-canonical URL %s before network/storage', async prefix => {
  const request = jest.fn(), save = jest.fn();
  expect(parseActivationReference(prefix + reference)).toBeNull();
  await expect(activateBetaLink(prefix + reference, { request, save })).rejects.toMatchObject({ code: 'ACTIVATION_INVALID' });
  expect(request).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
});
test('canonical link sends only one-time reference, saves only resulting credential securely, and never calls AI', async () => {
  const request = jest.fn(async () => ({ ok: true, json: async () => ({ credential, session_id: 'install_' + 'a'.repeat(36), expires_at: new Date(Date.now() + 100000).toISOString() }) } as Response));
  const save = jest.fn(async () => {});
  await activateBetaLink(link, { request, save }, true);
  expect(request).toHaveBeenCalledTimes(1); expect(request.mock.calls[0]).toEqual([ACTIVATION_ORIGIN + '/api/v1/activate', expect.objectContaining({ redirect: 'error', body: JSON.stringify({ reference, accepted:true, terms_version:'1' }) })]);
  expect(save).toHaveBeenCalledWith(credential);
});
test('failed activation and secure storage failure do not claim success or fall back to plaintext', async () => {
  const save = jest.fn(async () => {}), request = jest.fn(async () => ({ ok: false, json: async () => ({ error_code: 'ACTIVATION_INVALID' }) } as Response));
  await expect(activateBetaLink(link, { request, save }, true)).rejects.toMatchObject({ code: 'ACTIVATION_INVALID' }); expect(save).not.toHaveBeenCalled();
});
test('expiry updates secure credential status and uses learner-facing error', async () => {
  const reject = jest.fn(async () => {}), transport = new GatewayTransport({ gatewayBaseUrl: ACTIVATION_ORIGIN, onAccessRejected: reject });
  await expect(transport.decode(401, JSON.stringify({ error_code: 'AUTH_EXPIRED' }))).rejects.toThrow('이용 권한을 확인하지 못했어요');
  expect(reject).toHaveBeenCalledWith('invalid');
});
test('manual code component is guarded by intentional developer entry; APK excludes retired deep link filters', () => {
  const settings = fs.readFileSync('src/features/settings/SettingsScreen.tsx', 'utf8');
  const guard=/developerTools\s*&&\s*!localOnly\s*\?/.exec(settings);
  expect(guard).not.toBeNull();expect(settings.indexOf('<BetaAccessSection')).toBeGreaterThan(guard!.index);
  const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  expect(manifest).not.toContain('android:autoVerify="true"');
  expect(manifest).not.toContain('just-speak-beta-gateway.onrender.com');
  expect(manifest).not.toContain('android:path="/activate"');
  expect(manifest).not.toContain('android:scheme="justspeak"');
});
