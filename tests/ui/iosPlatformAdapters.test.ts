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
    expect(membershipSrc).toContain('formatPreviewRestoreDiagnostic');
    expect(membershipSrc).toContain("buildProfile==='preview'||buildProfile==='development'");
    expect(membershipSrc).toContain('syncBillingOnResume');
    expect(membershipSrc).toContain('◀ 매일 오픽');
    expect(membershipSrc).toContain('storeCopy.ordersUrl');
    expect(membershipSrc).toContain('storeCopy.refundUrl');

    const storeKitSwift = readFileSync('modules/verory-ios-native/ios/VeroryStoreKitModule.swift', 'utf8');
    expect(storeKitSwift).toContain('var res = await self.collectLocalTransactions()');
    expect(storeKitSwift).toContain('if sync && res.items.isEmpty');

    const profileAccountSrc = readFileSync('src/features/profile/ProfileAccountSection.tsx', 'utf8');
    expect(profileAccountSrc).toContain("Apple로 연결됨");
    expect(profileAccountSrc).toContain('testID="welcome-simple-login-row"');
    expect(profileAccountSrc).toContain('testID="welcome-apple-login"');
    expect(profileAccountSrc).toContain('accessibilityLabel="Apple로 로그인"');
    expect(profileAccountSrc).toContain('styles.appleCircleButton');

    const deletionSrc = readFileSync('src/features/settings/AccountDeletionSection.tsx', 'utf8');
    expect(deletionSrc).toContain('onReauthenticateApple');
    expect(deletionSrc).toContain('requestDeletion(appleAuthorizationCode)');

    const profileAppSrc = readFileSync('src/features/profile/ProfileApp.tsx', 'utf8');
    expect(profileAppSrc).toContain('deletionRequestsEnabled:true,allowCanaryDeletionRequests:true');
    expect(profileAppSrc).toContain('onOpenTransfer={ios?undefined:');
    expect(profileAppSrc).toContain('onOpenBackup={ios?undefined:');
  });

  test('formatPreviewRestoreDiagnostic only emits diagnostics for preview/dev and returns null in production', () => {
    jest.resetModules();
    const empty = () => null;
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' }, Text: 'Text', View: 'View', Modal: 'Modal', ScrollView: 'ScrollView', TouchableOpacity: 'TouchableOpacity', ActivityIndicator: 'ActivityIndicator', Alert: { alert: jest.fn() }, AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) }, Linking: { openURL: jest.fn() }, useWindowDimensions: () => ({ width: 390, height: 844 }) }));
    jest.doMock('react-native-safe-area-context', () => ({ SafeAreaView: empty }));
    jest.doMock('../../src/ui/primitives', () => ({ ActionButton: empty, Icon: empty, ModalSafeAreaProvider: empty, ui: {} }));
    jest.doMock('../../src/ui/theme', () => ({ colors: { muted: '#666' }, radius: { lg: 8, full: 99, xl: 16 }, space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 } }));
    try {
      const { formatPreviewRestoreDiagnostic } = require('../../src/features/profile/CreditPackMembershipSection') as typeof import('../../src/features/profile/CreditPackMembershipSection');
      expect(formatPreviewRestoreDiagnostic({ ce: 1, uf: 0, unv: 0, sync: 0 }, 'restored', false)).toBeNull();
      expect(formatPreviewRestoreDiagnostic({ ce: 0, uf: 0, unv: 1, sync: 1 }, 'empty', true)).toBe('restore:ce=0/uf=0/unv=1/sync=1/out=empty');
      expect(formatPreviewRestoreDiagnostic(null, 'PURCHASE_CANCELED', true)).toBe('restore:ce=0/uf=0/unv=0/sync=0/out=PURCHASE_CANCELED');
    } finally {
      ['react-native', 'react-native-safe-area-context', '../../src/ui/primitives', '../../src/ui/theme'].forEach(m => jest.dontMock(m));
      jest.resetModules();
    }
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
    expect(vaultSwift).toContain('if let stale = self.active');
    expect(vaultSwift).toContain('try? FileManager.default.removeItem(at: inspected.url)');
    expect(vaultSwift).toContain('rebaseContainerAudioURL');
    expect(vaultSwift).toContain('Containers/Data/Application/');

    const storySrc = readFileSync('src/features/story/InitialStoryScreen.tsx', 'utf8');
    expect(storySrc).toContain('testID="speaking-cta-footer"');
    expect(storySrc).toContain('maxFontSizeMultiplier={1.2}');
    const recorderSrc = readFileSync('src/ui/RecorderPanel.tsx', 'utf8');
    expect(recorderSrc).toContain('maxFontSizeMultiplier={1.15}');
    expect(recorderSrc).toContain('formatPreviewRecordingDiagnostic');
  });

  test('formatPreviewRecordingDiagnostic only emits diagnostics in preview/dev and returns null in production', () => {
    jest.resetModules();
    const empty = () => null;
    jest.doMock('react-native', () => ({ Platform: { OS: 'ios' }, Alert: { alert: jest.fn() }, StyleSheet: { create: (s: unknown) => s }, Text: 'Text', View: 'View' }));
    jest.doMock('../../src/services/audioService', () => ({ AudioService: {} }));
    jest.doMock('../../src/services/recordingDraft', () => ({}));
    jest.doMock('../../src/ui/primitives', () => ({ ActionButton: empty }));
    jest.doMock('../../src/ui/AudioPlayback', () => ({ AudioPlayback: empty }));
    jest.doMock('../../src/ui/RecordingFeedbackBar', () => ({ RecordingFeedbackBar: empty }));
    jest.doMock('../../src/ui/theme', () => ({ colors: {}, radius: {}, space: {}, type: {} }));
    try {
      const { formatPreviewRecordingDiagnostic } = require('../../src/ui/RecorderPanel') as typeof import('../../src/ui/RecorderPanel');
      expect(formatPreviewRecordingDiagnostic('start', Error('VAULT_STORAGE_ROOT_UNSAFE'), false)).toBeNull();
      expect(formatPreviewRecordingDiagnostic('start', Error('VAULT_STORAGE_ROOT_UNSAFE'), true)).toBe('rec:start:VAULT_STORAGE_ROOT_UNSAFE');
      expect(formatPreviewRecordingDiagnostic('stop', { code: 'VAULT_NATIVE_NSOSSTATUS_561145187' }, true)).toBe('rec:stop:VAULT_NATIVE_NSOSSTATUS_561145187');
      expect(formatPreviewRecordingDiagnostic('start', Error('/private/var/mobile/secret'), true)).toBe('rec:start:ERR_OTHER');
    } finally {
      ['react-native', '../../src/services/audioService', '../../src/services/recordingDraft', '../../src/ui/primitives', '../../src/ui/AudioPlayback', '../../src/ui/RecordingFeedbackBar', '../../src/ui/theme'].forEach(m => jest.dontMock(m));
      jest.resetModules();
    }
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

  test('withVeroryIos enables billing and AI verification by default unless set to 0', () => {
    const withVeroryIos = require('../../plugins/withVeroryIos.js') as (cfg: unknown) => unknown;
    let capturedInfoPlist: Record<string, unknown> = {};
    jest.resetModules();
    jest.doMock('@expo/config-plugins', () => ({
      withInfoPlist: (cfg: unknown, fn: (c: { modRequest: { projectRoot: string }; modResults: Record<string, unknown> }) => unknown) => {
        const modConfig = { modRequest: { projectRoot: process.cwd() }, modResults: {} };
        fn(modConfig);
        capturedInfoPlist = modConfig.modResults;
        return cfg;
      },
      withEntitlementsPlist: (cfg: unknown) => cfg,
    }));
    const prevBilling = process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED;
    const prevAi = process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED;
    delete process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED;
    delete process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED;
    try {
      const plugin = require('../../plugins/withVeroryIos.js') as typeof withVeroryIos;
      plugin({});
      expect(capturedInfoPlist.VeroryAccountBillingEnabled).toBe(true);
      expect(capturedInfoPlist.VeroryAccountAiVerificationEnabled).toBe(true);

      process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED = '0';
      process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED = '0';
      plugin({});
      expect(capturedInfoPlist.VeroryAccountBillingEnabled).toBe(false);
      expect(capturedInfoPlist.VeroryAccountAiVerificationEnabled).toBe(false);
    } finally {
      if (prevBilling === undefined) delete process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED;
      else process.env.VERORY_IOS_ACCOUNT_BILLING_ENABLED = prevBilling;
      if (prevAi === undefined) delete process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED;
      else process.env.VERORY_IOS_ACCOUNT_AI_VERIFICATION_ENABLED = prevAi;
      jest.dontMock('@expo/config-plugins');
    }
  });

  test('formatPreviewBillingDiagnostic and guards prevent loadBilling loops and permanent cram checking', () => {
    const { readFileSync } = require('fs') as typeof import('fs');
    const membershipSrc = readFileSync('src/features/profile/CreditPackMembershipSection.tsx', 'utf8');
    expect(membershipSrc).toContain('autoLoadAttempted.current');
    expect(membershipSrc).toContain('testID="preview-billing-diagnostic"');

    const cramSrc = readFileSync('src/features/guide/CramBoostGuideScreen.tsx', 'utf8');
    expect(cramSrc).toContain('entitlementCheckSettled');
    expect(cramSrc).toContain('setTimeout(');
    expect(cramSrc).toContain('8000');

    const primitivesSrc = readFileSync('src/ui/primitives.tsx', 'utf8');
    expect(primitivesSrc).toContain('initialMetrics={mod.initialWindowMetrics}');

    jest.resetModules();
    const empty = () => null;
    jest.doMock('react-native', () => ({
      Platform: { OS: 'ios' },
      ActivityIndicator: empty,
      Linking: { openURL: jest.fn() },
      Modal: empty,
      ScrollView: empty,
      Text: empty,
      TouchableOpacity: empty,
      View: empty,
      useWindowDimensions: () => ({ width: 390, height: 844 }),
    }));
    jest.doMock('react-native-safe-area-context', () => ({ SafeAreaView: empty, useSafeAreaInsets: () => ({ top: 0 }) }));
    jest.doMock('../../src/ui/primitives', () => ({ ActionButton: empty, Icon: empty, ModalSafeAreaProvider: empty, ui: {} }));
    jest.doMock('../../src/ui/theme', () => ({ colors: { muted: '#666' }, radius: {}, space: {} }));
    try {
      const { formatPreviewBillingDiagnostic } = require('../../src/features/profile/CreditPackMembershipSection') as typeof import('../../src/features/profile/CreditPackMembershipSection');
      expect(formatPreviewBillingDiagnostic({ billingDiagnostic: 'BILLING_DISABLED', billingError: true, creditBilling: null }, false)).toBeNull();
      expect(formatPreviewBillingDiagnostic({ billingDiagnostic: 'BILLING_DISABLED', billingError: true, creditBilling: null }, true)).toBe('billing:BILLING_DISABLED');
      expect(formatPreviewBillingDiagnostic({ billingDiagnostic: 'bad path /var/x', billingError: true, creditBilling: null }, true)).toBe('billing:BILLING_UNAVAILABLE');
      expect(formatPreviewBillingDiagnostic({ billingDiagnostic: null, billingError: false, creditBilling: { status: { model: 'credit-packs', available: true, obfuscatedAccountId: 'b', products: [], purchases: [] }, offers: [], pending: false } }, true)).toBe('billing:STOREKIT_EMPTY_OFFERS');
    } finally {
      [
        'react-native',
        'react-native-safe-area-context',
        '../../src/ui/primitives',
        '../../src/ui/theme',
      ].forEach(id => jest.dontMock(id));
    }
  });
});
