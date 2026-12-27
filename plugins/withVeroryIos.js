'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { withEntitlementsPlist, withInfoPlist } = require('@expo/config-plugins');

const MIC_USAGE_DESCRIPTION =
  'OPIc 말하기 연습 및 녹음 저장을 위해 마이크 권한이 필요합니다.';

function readPlistString(xml, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<key>${escaped}</key>\\s*<string>([^<]+)</string>`));
  return match ? match[1].trim() : '';
}

function resolveGooglePlistValues(projectRoot) {
  const envReversed = (process.env.VERORY_IOS_GOOGLE_REVERSED_CLIENT_ID || '').trim();
  const envClientId = (process.env.VERORY_IOS_GOOGLE_CLIENT_ID || '').trim();
  const candidatePath =
    process.env.GOOGLE_SERVICE_INFO_PLIST ||
    path.join(projectRoot, 'GoogleService-Info.plist');
  let plistReversed = '';
  let plistClientId = '';
  if (candidatePath && fs.existsSync(candidatePath)) {
    try {
      const xml = fs.readFileSync(candidatePath, 'utf8');
      plistReversed = readPlistString(xml, 'REVERSED_CLIENT_ID');
      plistClientId = readPlistString(xml, 'CLIENT_ID');
    } catch {
      // Missing/unreadable plist falls back to env vars only.
    }
  }
  return {
    reversedClientId: envReversed || plistReversed,
    clientId: envClientId || plistClientId,
  };
}

function ensureUrlScheme(infoPlist, scheme) {
  if (!scheme) return;
  const existing = Array.isArray(infoPlist.CFBundleURLTypes)
    ? [...infoPlist.CFBundleURLTypes]
    : [];
  const alreadyPresent = existing.some(
    entry =>
      entry &&
      Array.isArray(entry.CFBundleURLSchemes) &&
      entry.CFBundleURLSchemes.includes(scheme)
  );
  if (!alreadyPresent) {
    existing.push({
      CFBundleTypeRole: 'Editor',
      CFBundleURLSchemes: [scheme],
    });
  }
  infoPlist.CFBundleURLTypes = existing;
}

function withVeroryIos(config) {
  config = withInfoPlist(config, modConfig => {
    const projectRoot = modConfig.modRequest.projectRoot;
    const infoPlist = modConfig.modResults;
    const { reversedClientId, clientId } = resolveGooglePlistValues(projectRoot);
    const profile = (process.env.VERORY_IOS_PROFILE || 'preview').trim();

    infoPlist.NSMicrophoneUsageDescription = MIC_USAGE_DESCRIPTION;
    infoPlist.ITSAppUsesNonExemptEncryption = false;

    infoPlist.VeroryBuildProfile = profile;
    infoPlist.VeroryAuthProjectId = 'verory';
    infoPlist.VeroryAuthEnabled = process.env.VERORY_IOS_AUTH_ENABLED !== '0';
    infoPlist.VeroryGoogleAuthEnabled = Boolean(
      reversedClientId || process.env.VERORY_IOS_GOOGLE_AUTH_ENABLED === '1'
    );
    infoPlist.VeroryAppleAuthEnabled =
      process.env.VERORY_IOS_APPLE_AUTH_ENABLED !== '0';
    infoPlist.VeroryAccountVaultEnabled =
      process.env.VERORY_IOS_ACCOUNT_VAULT_ENABLED !== '0';
    infoPlist.VeroryTransferWorkspaceEnabled = false;
    infoPlist.VeroryAccountVerificationClientEnabled =
      process.env.VERORY_IOS_ACCOUNT_VERIFICATION_CLIENT_ENABLED !== '0';
    infoPlist.VeroryAccountAiVerificationEnabled =
      process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED === '1';
    infoPlist.VeroryAccountBillingEnabled =
      process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED === '1';
    infoPlist.VeroryAscAppId = (process.env.VERORY_ASC_APP_ID || '6852697944').trim();

    if (clientId) {
      infoPlist.GIDClientID = clientId;
    }
    if (reversedClientId) {
      ensureUrlScheme(infoPlist, reversedClientId);
    }

    return modConfig;
  });

  config = withEntitlementsPlist(config, modConfig => {
    const entitlements = modConfig.modResults;
    const appAttestEnv =
      process.env.VERORY_APP_ATTEST_ENV === 'development'
        ? 'development'
        : 'production';
    entitlements['com.apple.developer.applesignin'] = ['Default'];
    entitlements['com.apple.developer.devicecheck.appattest-environment'] =
      appAttestEnv;
    return modConfig;
  });

  return config;
}

module.exports = withVeroryIos;
