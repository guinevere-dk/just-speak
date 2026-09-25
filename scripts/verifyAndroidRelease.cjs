const { readFileSync, statSync } = require('fs');
const { resolve, join } = require('path');
const { execFileSync } = require('child_process');
const { createHash } = require('crypto');
const policy = require('../android/signing-policy.json');

function parseAndVerify(certs, badging, expectedVersionCode, expectedVersionName) {
  const fingerprints = [...certs.matchAll(/^Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*$/gm)]
    .map(match => match[1].replace(/:/g, '').toUpperCase());
  if (!/^Number of signers: 1\s*$/m.test(certs) || fingerprints.length !== 1 || fingerprints[0] !== policy.certificateSha256) {
    throw new Error('ANDROID_SIGNER_MISMATCH');
  }
  const identity = badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
  if (!identity || identity[1] !== policy.applicationId || identity[2] !== String(expectedVersionCode) || identity[3] !== expectedVersionName) {
    throw new Error('ANDROID_PACKAGE_OR_VERSION_MISMATCH');
  }
  if (/^application-debuggable/m.test(badging)) throw new Error('ANDROID_RELEASE_DEBUGGABLE');
  const schemes = {};
  for (const match of certs.matchAll(/^Verified using (v[\d.]+) scheme[^:]*:\s*(true|false)\s*$/gm)) schemes[match[1]] = match[2] === 'true';
  if (!schemes.v2) throw new Error('ANDROID_SIGNATURE_SCHEME_MISSING');
  return { package: identity[1], versionCode: Number(identity[2]), versionName: identity[3], certificateSha256: fingerprints[0], schemes };
}

function verifyArtifact(apk, versionCode, versionName) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
  const buildTools = join(sdk, 'build-tools', '36.0.0');
  const certs = execFileSync('java', ['-jar', join(buildTools, 'lib', 'apksigner.jar'), 'verify', '--verbose', '--print-certs', apk], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const badging = execFileSync(join(buildTools, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'), ['dump', 'badging', apk], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { ...parseAndVerify(certs, badging, versionCode, versionName), bytes: statSync(apk).size, sha256: createHash('sha256').update(readFileSync(apk)).digest('hex') };
}

if (require.main === module) {
  try {
    const [apk, code, name] = process.argv.slice(2);
    if (!apk || !/^\d+$/.test(code || '') || !name) throw new Error('ANDROID_VERIFY_ARGUMENTS_REQUIRED');
    console.log(JSON.stringify(verifyArtifact(resolve(apk), Number(code), name), null, 2));
  } catch { console.error('ANDROID_RELEASE_VERIFICATION_FAILED'); process.exitCode = 1; }
}
module.exports = { parseAndVerify, verifyArtifact };
