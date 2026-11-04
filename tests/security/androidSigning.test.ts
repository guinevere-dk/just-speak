const { parseAndVerify } = require('../../scripts/verifyAndroidRelease.cjs');
const policy = require('../../android/signing-policy.json');
const uploadPolicy = require('../../android/play-upload-signing-policy.json');
const { readFileSync } = require('fs');
const certs = `Verifies\nNumber of signers: 1\nSigner #1 certificate SHA-256 digest: ${policy.certificateSha256.toLowerCase()}\nVerified using v2 scheme (APK Signature Scheme v2): true\nVerified using v3 scheme (APK Signature Scheme v3): true\n`;
const badge = "package: name='com.justspeak.app' versionCode='3' versionName='1.0.0-beta.2' platformBuildVersionName='16'";

test('accepts only the DKSoft identity and intended package/version, including colon normalization', () => {
  expect(parseAndVerify(certs, badge, 3, '1.0.0-beta.2')).toMatchObject({ certificateSha256: policy.certificateSha256, versionCode: 3, schemes: { v2: true, v3: true } });
  expect(parseAndVerify(certs.replace(policy.certificateSha256.toLowerCase(), policy.certificateSha256.match(/../g).join(':')), badge, 3, '1.0.0-beta.2').certificateSha256).toBe(policy.certificateSha256);
});
test('rejects the actual prior Just Speak debug signer before distribution', () => {
  expect(() => parseAndVerify(certs.replace(policy.certificateSha256.toLowerCase(), 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c'), badge, 3, '1.0.0-beta.2')).toThrow('ANDROID_SIGNER_MISMATCH');
});
test.each([
  ['multiple signers', certs.replace('signers: 1', 'signers: 2'), badge],
  ['absent certificate', 'Number of signers: 1', badge],
  ['wrong package', certs, badge.replace('com.justspeak.app', 'com.justspeak.app.beta')],
  ['stale version', certs, badge.replace("versionCode='3'", "versionCode='2'")],
  ['wrong version name', certs, badge.replace('beta.2', 'beta.1')],
  ['debuggable', certs, `${badge}\napplication-debuggable`],
  ['missing v2', certs.replace('v2 scheme (APK Signature Scheme v2): true', 'v2 scheme (APK Signature Scheme v2): false'), badge],
])('rejects %s', (_label, certificateText, packageText) => {
  expect(() => parseAndVerify(certificateText, packageText, 3, '1.0.0-beta.2')).toThrow();
});

test('keeps direct APK and Play upload signing identities separate', () => {
  const gradle = readFileSync('android/app/build.gradle', 'utf8');
  expect(gradle).toMatch(/release\s*\{[\s\S]*?signingConfig signingConfigs\.dksoft/);
  expect(gradle).toMatch(/playRelease\s*\{[\s\S]*?signingConfig signingConfigs\.playUpload/);
  const uploadGradle = readFileSync('android/app/play-upload-signing.gradle', 'utf8');
  expect(uploadGradle).toContain('gradle.startParameter.taskNames');
  expect(uploadGradle).not.toContain('graph.allTasks.any');
  expect(uploadPolicy.applicationId).toBe(policy.applicationId);
  expect(uploadPolicy.certificateSha256).toBe('E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0');
  expect(uploadPolicy.certificateSha256).not.toBe(policy.certificateSha256);
});

test('isolated runner preserves upload policy and native Firebase/signature enforcement', () => {
  const wrapper = readFileSync('scripts/buildAndroidPlayBundle.ps1', 'utf8');
  const uploadGradle = readFileSync('android/app/play-upload-signing.gradle', 'utf8');
  const firebaseGradle = readFileSync('android/app/firebase-client-config.gradle', 'utf8');
  const firebaseGenerator = readFileSync('scripts/firebaseAndroidClientConfig.cjs', 'utf8');
  expect(uploadPolicy.applicationId).toBe('com.justspeak.app');
  expect(uploadPolicy.certificateSha256).toBe('E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0');
  expect(uploadGradle).toContain('PLAY_UPLOAD_SIGNING_CACHE_FORBIDDEN');
  expect(uploadGradle).toContain('PLAY_UPLOAD_SIGNING_DEBUG_LOG_FORBIDDEN');
  expect(uploadGradle).toContain('certificate.checkValidity()');
  expect(uploadGradle).toContain('fingerprint != playPolicy.certificateSha256');
  expect(wrapper).toContain('ZeroFreeBSTR($pointer)');
  expect(wrapper).toContain('$securePassword.Dispose()');
  expect(wrapper).toContain('$fingerprint -ne $policy.certificateSha256');
  expect(wrapper).toContain("'Bundle JAR signature invalid.'");
  expect(wrapper).toContain("'Bundle package, version, or debuggable state mismatch.'");
  expect(firebaseGradle).toContain("generatorScript.set(new File(veroryRepoRoot, 'scripts/firebaseAndroidClientConfig.cjs'))");
  expect(firebaseGenerator).toContain('config?.project_info?.project_id !== EXPECTED.projectId');
  expect(firebaseGenerator).toContain('android_client_info?.package_name === packageName');
  expect(firebaseGenerator).toContain('client?.client_type === 3');
});
