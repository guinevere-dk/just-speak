import { getVeroryBuildInfo } from '../../modules/verory-ios-native/src';

export interface PlatformBuildInfoNative {
  readonly versionName?: unknown;
  readonly versionCode?: unknown;
  readonly isDebugBuild?: unknown;
  readonly ascAppId?: unknown;
  readonly buildProfile?: unknown;
  readonly accountVerificationClientEnabled?: unknown;
  readonly accountBillingEnabled?: unknown;
  readonly accountAiVerificationEnabled?: unknown;
  readonly localFastDevelopmentEnabled?: unknown;
  readonly transferWorkspaceEnabled?: unknown;
  readonly localLearningMetadataPreviewEnabled?: unknown;
  readonly developmentAccountVaultEnabled?: unknown;
  readonly developmentGoogleAuthEnabled?: unknown;
  readonly developmentAppleAuthEnabled?: unknown;
  readonly developmentAccountCanaryEnabled?: unknown;
  readonly internalPlayAccountCanaryEnabled?: unknown;
  accountRequestId?: () => Promise<string>;
  accountVerificationDigest?: (kind: string, value: string) => Promise<string>;
}

function currentOs(): string | null {
  try {
    const rn = require('react-native') as { Platform?: { OS?: string } };
    return typeof rn?.Platform?.OS === 'string' ? rn.Platform.OS : null;
  } catch {
    return null;
  }
}

export function isSupportedAccountPlatform(): boolean {
  const os = currentOs();
  return os === 'android' || os === 'ios';
}

export function getNativeBuildInfo(): PlatformBuildInfoNative | null {
  const os = currentOs();
  if (os === 'ios') {
    return getVeroryBuildInfo();
  }
  if (os === 'android') {
    try {
      const rn = require('react-native') as { NativeModules?: { AppBuildInfo?: PlatformBuildInfoNative } };
      return rn?.NativeModules?.AppBuildInfo ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export function getAccountRequestId(): Promise<string> {
  const info = getNativeBuildInfo();
  if (typeof info?.accountRequestId !== 'function') {
    return Promise.reject(Error('VERIFICATION_CLIENT_DISABLED'));
  }
  return info.accountRequestId();
}

export function getAccountVerificationDigest(kind: 'identity' | 'installation', value: string): Promise<string> {
  const info = getNativeBuildInfo();
  if (typeof info?.accountVerificationDigest !== 'function') {
    return Promise.reject(Error('VERIFICATION_DIGEST_INVALID'));
  }
  return info.accountVerificationDigest(kind, value);
}
