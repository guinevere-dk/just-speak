export interface VeroryBuildInfoNative {
  readonly versionName: string;
  readonly versionCode: number;
  readonly isDebugBuild: boolean;
  readonly buildProfile: string;
  readonly ascAppId: string;
  readonly accountVerificationClientEnabled: boolean;
  readonly accountBillingEnabled: boolean;
  readonly accountAiVerificationEnabled: boolean;
  readonly localFastDevelopmentEnabled: boolean;
  readonly transferWorkspaceEnabled: boolean;
  readonly localLearningMetadataPreviewEnabled: boolean;
  readonly developmentAccountVaultEnabled: boolean;
  readonly developmentGoogleAuthEnabled: boolean;
  readonly developmentAppleAuthEnabled: boolean;
  readonly developmentAccountCanaryEnabled: boolean;
  readonly internalPlayAccountCanaryEnabled: boolean;
  accountRequestId(): Promise<string>;
  accountVerificationDigest(kind: string, value: string): Promise<string>;
}

export interface VeroryAuthNative {
  configured(): Promise<boolean>;
  current(): Promise<unknown>;
  currentIdentity(): Promise<unknown>;
  signInEmail(email: string, password: string): Promise<unknown>;
  signUpEmail(email: string, password: string): Promise<unknown>;
  sendEmailVerification(): Promise<void>;
  reloadCurrent(): Promise<unknown>;
  sendPasswordResetEmail(email: string): Promise<void>;
  reauthenticateEmail(password: string): Promise<unknown>;
  linkGoogle(): Promise<unknown>;
  signInGoogle(): Promise<unknown>;
  signInGoogleAuthorized(): Promise<unknown>;
  signInApple(): Promise<unknown>;
  reauthenticateApple(): Promise<{ identity: unknown; authorizationCode: string }>;
  signOut(): Promise<void>;
  getIdToken(forceRefresh: boolean): Promise<string>;
  addListener(eventName: 'AccountAuthStateChanged', listener: (payload: unknown) => void): { remove(): void };
}

export interface VeroryAppAttestNative {
  isSupported(): Promise<boolean>;
  getVerificationInstallId(): Promise<string>;
  attestKey(nonce: string): Promise<{ keyId: string; attestation: string }>;
}

export interface VeroryVaultNative {
  hasOwnershipMetadata(): Promise<boolean>;
  storagePaths(): Promise<{ directory: string; registryPath: string; databaseName: string }>;
  validateStorage(): Promise<void>;
  readMarker(): Promise<string | null>;
  writeMarkerOnce(installationId: string): Promise<void>;
  audioIdentity(uri: string): Promise<{ identity: string; recorded: boolean }>;
  allocateRecordingUri(ownerId: string): Promise<string>;
  startRecording(uri: string, ownerId: string): Promise<void>;
  recordingStatus(ownerId: string): Promise<{
    durationMillis: number;
    isRecording: boolean;
    canRecord: boolean;
    hasError: boolean;
    metering?: number;
  }>;
  pauseRecording(ownerId: string): Promise<{
    durationMillis: number;
    isRecording: boolean;
    canRecord: boolean;
    hasError: boolean;
    metering?: number;
  }>;
  resumeRecording(ownerId: string): Promise<{
    durationMillis: number;
    isRecording: boolean;
    canRecord: boolean;
    hasError: boolean;
    metering?: number;
  }>;
  stopRecording(ownerId: string): Promise<{ fileUri: string; durationMillis: number; sizeBytes: number }>;
  cancelRecording(ownerId: string): Promise<void>;
}

export interface VerorySpeechNative {
  isAvailable(): Promise<boolean>;
  speak(text: string, locale: string): Promise<void>;
  speakWithRate(text: string, locale: string, rate: number): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: 'QuestionSpeechState',
    listener: (payload: { state: 'idle' | 'speaking' | 'error'; message?: string }) => void
  ): { remove(): void };
}

export interface VeroryStoreKitOffer {
  productId: string;
  formattedPrice: string;
  displayPrice: string;
  priceAmountMicros: string;
  currencyCode: string;
  purchaseOptionId: string;
  offerToken: string;
}

export interface VeroryStoreKitPurchase {
  productIds: string[];
  purchaseToken: string;
  transactionId: string;
  state: 'purchased' | 'pending' | 'unknown';
}

export interface VeroryStoreKitNative {
  getCreditPackOffers(productIds: string[]): Promise<VeroryStoreKitOffer[]>;
  purchaseCreditPack(productId: string, appAccountToken: string): Promise<VeroryStoreKitPurchase[]>;
  finishTransaction(transactionId: string): Promise<void>;
  queryCreditPacks(sync: boolean): Promise<VeroryStoreKitPurchase[]>;
  getLastQueryDiagnostics?: () => Promise<{ ce: number; uf: number; unv: number; sync: number }>;
  addListener(
    eventName: 'StoreKitTransactionsChanged',
    listener: (payload: { transactionId: string; productId: string }) => void
  ): { remove(): void };
}

function loadIosModule<T>(name: string): T | null {
  try {
    const rn = require('react-native') as { Platform?: { OS?: string } };
    if (rn?.Platform?.OS !== 'ios') return null;
    const core = require('expo-modules-core') as {
      requireNativeModule?: <M>(moduleName: string) => M;
    };
    if (typeof core?.requireNativeModule !== 'function') return null;
    return core.requireNativeModule<T>(name);
  } catch {
    return null;
  }
}

export function getVeroryBuildInfo(): VeroryBuildInfoNative | null {
  return loadIosModule<VeroryBuildInfoNative>('VeroryBuildInfo');
}

export function getVeroryAuth(): VeroryAuthNative | null {
  return loadIosModule<VeroryAuthNative>('VeroryAuth');
}

export function getVeroryAppAttest(): VeroryAppAttestNative | null {
  return loadIosModule<VeroryAppAttestNative>('VeroryAppAttest');
}

export function getVeroryVault(): VeroryVaultNative | null {
  return loadIosModule<VeroryVaultNative>('VeroryVault');
}

export function getVerorySpeech(): VerorySpeechNative | null {
  return loadIosModule<VerorySpeechNative>('VerorySpeech');
}

export function getVeroryStoreKit(): VeroryStoreKitNative | null {
  return loadIosModule<VeroryStoreKitNative>('VeroryStoreKit');
}

/** Normalizes Swift event payloads (`{ hasAccount: false }` -> `null`). */
export function unwrapAuthStateEvent(payload: unknown): unknown {
  if (payload === null || payload === undefined) return null;
  if (typeof payload === 'object' && 'hasAccount' in payload) {
    return (payload as { hasAccount?: unknown }).hasAccount === false ? null : payload;
  }
  return payload;
}
