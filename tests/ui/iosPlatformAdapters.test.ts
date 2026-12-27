import {
  APP_STORE_ORDERS_URL,
  APP_STORE_REFUND_URL,
  getIosAppStoreUrl,
  getStorePlatformCopy,
} from '../../src/config/storePlatformCopy';
import {
  getVeroryAppAttest,
  getVeroryAuth,
  getVeroryBuildInfo,
  getVerorySpeech,
  getVeroryVault,
  unwrapAuthStateEvent,
} from '../../modules/verory-ios-native/src';
import { resolveAccountDevelopmentFlags } from '../../src/config/accountDevelopment';
import { resolveAccountVerificationClient } from '../../src/config/accountVerificationClient';
import { transferWorkspaceAllowed } from '../../src/accounts/transferWorkspaceNative';

describe('iOS platform copy, adapters, and native bridge fallbacks', () => {
  test('getStorePlatformCopy cleanly separates iOS App Store and Android Google Play copy', () => {
    const ios = getStorePlatformCopy(true);
    const android = getStorePlatformCopy(false);

    expect(ios.buyButtonLabel).toBe('App Store에서 구매하기');
    expect(ios.openStoreLabel).toBe('App Store 열기');
    expect(ios.ordersUrl).toBe(APP_STORE_ORDERS_URL);
    expect(ios.refundUrl).toBe(APP_STORE_REFUND_URL);
    expect(ios.socialLoginHint).toBe('Apple 로그인');

    expect(android.buyButtonLabel).toBe('Google Play에서 구매하기');
    expect(android.openStoreLabel).toBe('Play 스토어 열기');
    expect(android.ordersUrl).toContain('play.google.com');
    expect(android.refundUrl).toContain('support.google.com');
  });

  test('getIosAppStoreUrl validates App Store ID format and defaults to 6852697944', () => {
    expect(getIosAppStoreUrl('6740001234')).toBe('https://apps.apple.com/app/id6740001234');
    expect(getIosAppStoreUrl('invalid')).toBe('https://apps.apple.com/app/id6852697944');
    expect(getIosAppStoreUrl('')).toBe('https://apps.apple.com/app/id6852697944');
    expect(getIosAppStoreUrl()).toBe('https://apps.apple.com/app/id6852697944');
  });

  test('iOS account flags resolve from VeroryBuildInfo without Android canary flags', () => {
    const iosBuildInfo = {
      developmentAccountVaultEnabled: true,
      developmentGoogleAuthEnabled: true,
      developmentAppleAuthEnabled: true,
      accountVerificationClientEnabled: true,
      internalPlayAccountCanaryEnabled: false,
      transferWorkspaceEnabled: false,
    };
    expect(resolveAccountDevelopmentFlags(iosBuildInfo, true)).toEqual({
      vaultEnabled: true,
      googleEnabled: true,
      appleEnabled: true,
      canaryEnabled: false,
    });
    expect(resolveAccountVerificationClient(iosBuildInfo, true)).toBe(true);
    expect(transferWorkspaceAllowed(iosBuildInfo, true)).toBe(true);

    // Android remains strict.
    expect(resolveAccountVerificationClient(iosBuildInfo, false)).toBe(false);
    expect(transferWorkspaceAllowed(iosBuildInfo, false)).toBe(false);
  });

  test('verory-ios-native loaders return null safely on non-iOS/Node', () => {
    expect(getVeroryBuildInfo()).toBeNull();
    expect(getVeroryAuth()).toBeNull();
    expect(getVeroryAppAttest()).toBeNull();
    expect(getVeroryVault()).toBeNull();
    expect(getVerorySpeech()).toBeNull();

    expect(unwrapAuthStateEvent({ hasAccount: false })).toBeNull();
    expect(unwrapAuthStateEvent({ hasAccount: true, subject: 'u1' })).toEqual({
      hasAccount: true,
      subject: 'u1',
    });
  });

  test('iOS UI components wire Apple Sign-In, restore footer, and deletion reauth', () => {
    const { readFileSync } = require('fs') as typeof import('fs');
    const membershipSrc = readFileSync('src/features/profile/CreditPackMembershipSection.tsx', 'utf8');
    expect(membershipSrc).toContain('testID="ios-restore-purchases"');
    expect(membershipSrc).toContain('storeCopy.ordersUrl');
    expect(membershipSrc).toContain('storeCopy.refundUrl');

    const profileAccountSrc = readFileSync('src/features/profile/ProfileAccountSection.tsx', 'utf8');
    expect(profileAccountSrc).toContain("Apple로 연결됨");
    expect(profileAccountSrc).toContain('testID="welcome-apple-login"');

    const deletionSrc = readFileSync('src/features/settings/AccountDeletionSection.tsx', 'utf8');
    expect(deletionSrc).toContain('onReauthenticateApple');
    expect(deletionSrc).toContain('requestDeletion(appleAuthorizationCode)');

    const profileAppSrc = readFileSync('src/features/profile/ProfileApp.tsx', 'utf8');
    expect(profileAppSrc).toContain('deletionRequestsEnabled:true,allowCanaryDeletionRequests:true');
    expect(profileAppSrc).toContain('onOpenTransfer={ios?undefined:');
    expect(profileAppSrc).toContain('onOpenBackup={ios?undefined:');
  });
});
