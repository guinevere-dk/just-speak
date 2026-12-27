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

  test('VeroryVaultModule uses space-free Library directory and POSIX realpath', () => {
    const { readFileSync } = require('fs') as typeof import('fs');
    const vaultSwift = readFileSync('modules/verory-ios-native/ios/VeroryVaultModule.swift', 'utf8');
    expect(vaultSwift).toContain('.libraryDirectory');
    expect(vaultSwift).not.toContain('.applicationSupportDirectory');
    expect(vaultSwift).toContain('Darwin.realpath(');
    expect(vaultSwift).toContain('Darwin.free(resolved)');
    expect(vaultSwift).toContain('let err = errno');
    expect(vaultSwift).toContain('let err = ok ? 0 : errno');
  });

  test('formatPreviewStartupDiagnostic only emits sanitized codes for iOS preview', () => {
    jest.resetModules();
    const empty = () => null;
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' }, Text: 'Text', View: 'View' }));
    jest.doMock('../../src/data/database', () => ({ getDatabase: jest.fn(), ExpoDatabaseAdapter: class {} }));
    jest.doMock('../../src/services/audioService', () => ({ AudioService: { stopPlayback: jest.fn() } }));
    jest.doMock('../../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn() } }));
    jest.doMock('../../src/ui/primitives', () => ({ ActionButton: empty, PageScroll: empty, Screen: empty, ui: {} }));
    jest.doMock('../../src/ui/theme', () => ({ colors: { muted: '#666' }, space: { xs: 4 } }));
    jest.doMock('../../src/features/settings/AccountSection', () => ({ AccountSection: empty }));
    jest.doMock('../../src/features/settings/AccountCommerceSection', () => ({ AccountCommerceSection: empty }));
    jest.doMock('../../src/features/profile/ProfileAccountSection', () => ({ ProfileAccountSection: empty }));
    jest.doMock('../../src/features/profile/LoginStartScreen', () => ({ LoginStartScreen: empty }));
    jest.doMock('../../src/features/settings/LearningTransferSection', () => ({ LearningTransferSection: empty }));
    jest.doMock('../../src/features/profile/StartupCover', () => ({ StartupCover: empty }));
    jest.doMock('../../src/accounts/nativeVaultStorage', () => ({ openNativeVaultRegistry: jest.fn() }));
    try {
      const { formatPreviewStartupDiagnostic } = require('../../src/accounts/AccountAppBoundary') as typeof import('../../src/accounts/AccountAppBoundary');
      expect(formatPreviewStartupDiagnostic('vault', Error('VAULT_REGISTRY_NOT_ISOLATED'), false)).toBeNull();
      expect(formatPreviewStartupDiagnostic('vault', Error('VAULT_REGISTRY_NOT_ISOLATED'), true)).toBe('vault:VAULT_REGISTRY_NOT_ISOLATED');
      expect(formatPreviewStartupDiagnostic('db', { code: 'SQLITE_CANTOPEN' }, true)).toBe('db:SQLITE_CANTOPEN');
      expect(formatPreviewStartupDiagnostic('vault', Error('/private/var/mobile/secret user@example.com'), true)).toBe('vault:ERR_OTHER');
      expect(formatPreviewStartupDiagnostic('restore', 'non-error string', true)).toBe('restore:ERR_OTHER');
    } finally {
      [
        'react-native',
        '../../src/data/database',
        '../../src/services/audioService',
        '../../src/services/questionSpeechService',
        '../../src/ui/primitives',
        '../../src/ui/theme',
        '../../src/features/settings/AccountSection',
        '../../src/features/settings/AccountCommerceSection',
        '../../src/features/profile/ProfileAccountSection',
        '../../src/features/profile/LoginStartScreen',
        '../../src/features/settings/LearningTransferSection',
        '../../src/features/profile/StartupCover',
        '../../src/accounts/nativeVaultStorage',
      ].forEach(id => jest.dontMock(id));
    }
  });

  test('openNativeVaultRegistry handles empty iOS realpath Library vault and rejects path mismatch', async () => {
    const dir = '/private/var/mobile/Containers/Data/Application/UUID/Library/verory_local_vaults';
    const registryPath = `${dir}/verory_local_vaults_v1.db`;
    const makeMockDb = (dbFile: string): any => {
      const dbObj: any = {
        databasePath: dbFile,
        execAsync: jest.fn().mockResolvedValue(undefined),
        runAsync: jest.fn().mockResolvedValue({ lastInsertRowId: 1, changes: 1 }),
        getFirstAsync: jest.fn(async (sql: string) => {
          if (sql.includes('PRAGMA user_version')) return { user_version: 8 };
          if (sql.includes('PRAGMA application_id')) return { application_id: 0 };
          if (sql.includes('PRAGMA integrity_check')) return { integrity_check: 'ok' };
          return null;
        }),
        getAllAsync: jest.fn(async (sql: string) => {
          if (sql.includes('PRAGMA database_list')) return [{ name: 'main', file: dbFile }];
          if (sql.includes('sqlite_master')) return [];
          if (sql.includes('local_profiles')) return [];
          if (sql.includes('PRAGMA foreign_key_check')) return [];
          return [];
        }),
        withExclusiveTransactionAsync: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(dbObj)),
        closeAsync: jest.fn().mockResolvedValue(undefined),
      };
      return dbObj;
    };

    const mockLearning = makeMockDb('/private/var/mobile/Containers/Data/Application/UUID/Documents/SQLite/just_speak_v1.db');
    let marker: string | null = null;
    const mockBridge = {
      hasOwnershipMetadata: jest.fn().mockResolvedValue(false),
      storagePaths: jest.fn().mockResolvedValue({
        directory: dir,
        registryPath,
        databaseName: 'verory_local_vaults_v1.db',
      }),
      validateStorage: jest.fn().mockResolvedValue(undefined),
      readMarker: jest.fn(async () => marker),
      writeMarkerOnce: jest.fn(async (id: string) => { marker = id; }),
      audioIdentity: jest.fn().mockResolvedValue({ identity: 'absent:/x', recorded: false }),
      allocateRecordingUri: jest.fn(),
      startRecording: jest.fn(),
      recordingStatus: jest.fn(),
      pauseRecording: jest.fn(),
      resumeRecording: jest.fn(),
      stopRecording: jest.fn(),
      cancelRecording: jest.fn(),
    };

    const mockNativeDb = makeMockDb(registryPath);
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' }, NativeModules: {} }));
    jest.doMock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn().mockResolvedValue(mockNativeDb) }));
    jest.doMock('../../modules/verory-ios-native/src', () => ({
      getVeroryVault: () => mockBridge,
    }));
    const { openNativeVaultRegistry } = require('../../src/accounts/nativeVaultStorage') as typeof import('../../src/accounts/nativeVaultStorage');
    const { LocalVaultRegistry } = require('../../src/accounts/localVaultRegistry') as typeof import('../../src/accounts/localVaultRegistry');
    const openSpy = jest.spyOn(LocalVaultRegistry, 'open').mockResolvedValue({} as unknown as import('../../src/accounts/localVaultRegistry').LocalVaultRegistry);
    try {
      const opened = await openNativeVaultRegistry(mockLearning as unknown as import('../../src/data/databaseInterface').IDatabase, () => 'inst_1');
      expect(opened).toBeTruthy();
      expect(openSpy).toHaveBeenCalledTimes(1);
      await opened.close();

      // Simulate /var vs /private/var or %20 mismatch in PRAGMA database_list.
      mockNativeDb.getAllAsync.mockImplementation(async (sql: string) => {
        if (sql.includes('PRAGMA database_list')) {
          return [{ name: 'main', file: registryPath.replace('/private/var/', '/var/') }];
        }
        return [];
      });
      await expect(
        openNativeVaultRegistry(mockLearning as unknown as import('../../src/data/databaseInterface').IDatabase, () => 'inst_2')
      ).rejects.toThrow('VAULT_REGISTRY_NOT_ISOLATED');

      mockNativeDb.getAllAsync.mockImplementation(async (sql: string) => {
        if (sql.includes('PRAGMA database_list')) {
          return [{ name: 'main', file: registryPath.replace('verory_local_vaults', 'Application%20Support/verory_local_vaults') }];
        }
        return [];
      });
      await expect(
        openNativeVaultRegistry(mockLearning as unknown as import('../../src/data/databaseInterface').IDatabase, () => 'inst_3')
      ).rejects.toThrow('VAULT_REGISTRY_NOT_ISOLATED');
    } finally {
      openSpy.mockRestore();
      jest.dontMock('react-native');
      jest.dontMock('expo-sqlite');
      jest.dontMock('../../modules/verory-ios-native/src');
    }
  });
});
