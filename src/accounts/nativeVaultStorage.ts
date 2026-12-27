import { NativeModules, Platform } from 'react-native';
import type { IDatabase } from '../data/databaseInterface';
import type { LocalAudioIdentity, VaultInitializationMarker } from './contracts';
import { LocalVaultRegistry } from './localVaultRegistry';

export interface NativeRecordingState {
  durationMillis: number; isRecording: boolean; canRecord: boolean; hasError: boolean; metering?: number;
}
export interface AccountVaultNativeBridge {
  hasOwnershipMetadata(): Promise<boolean>;
  storagePaths(): Promise<{ directory: string; registryPath: string; databaseName: string }>;
  validateStorage(): Promise<void>;
  readMarker(): Promise<string | null>;
  writeMarkerOnce(installationId: string): Promise<void>;
  audioIdentity(uri: string): Promise<{ identity: string; recorded: boolean }>;
  allocateRecordingUri(ownerId: string): Promise<string>;
  startRecording(uri: string, ownerId: string): Promise<void>;
  recordingStatus(ownerId: string): Promise<NativeRecordingState>;
  pauseRecording(ownerId: string): Promise<NativeRecordingState>;
  resumeRecording(ownerId: string): Promise<NativeRecordingState>;
  stopRecording(ownerId: string): Promise<{ fileUri: string; durationMillis: number; sizeBytes: number }>;
  cancelRecording(ownerId: string): Promise<void>;
}

import { getVeroryVault } from '../../modules/verory-ios-native/src';

/** No fallback: native adapter availability is an activation gate. No auth decisions here. */
export function getNativeAccountVault(): AccountVaultNativeBridge {
  const native = Platform.OS === 'ios'
    ? (getVeroryVault() as AccountVaultNativeBridge | null)
    : Platform.OS === 'android'
      ? (NativeModules?.AccountVault as AccountVaultNativeBridge | undefined)
      : undefined;
  if (!native || [
    'hasOwnershipMetadata', 'storagePaths', 'validateStorage', 'readMarker', 'writeMarkerOnce', 'audioIdentity',
    'allocateRecordingUri', 'startRecording', 'recordingStatus', 'pauseRecording',
    'resumeRecording', 'stopRecording', 'cancelRecording',
  ].some(key => typeof (native as unknown as Record<string, unknown>)[key] !== 'function'))
    throw Error('VAULT_NATIVE_ADAPTER_UNAVAILABLE');
  return native;
}

/** Read-only downgrade guard. Missing/corrupt native support blocks a legacy profile fallback. */
export async function hasNativeVaultOwnershipMetadata(): Promise<boolean> {
  const present = await getNativeAccountVault().hasOwnershipMetadata();
  if (typeof present !== 'boolean') throw Error('VAULT_NATIVE_OWNERSHIP_PROBE_INVALID');
  return present;
}

const validInstallationId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const filePath = (path: string) => path.startsWith('file:') ? decodeURIComponent(new URL(path).pathname) : path;
const absolutePath = (path: unknown): path is string => typeof path === 'string' && path.startsWith('/')
  && !path.includes('\0') && !path.split('/').some(part => part === '.' || part === '..');

export class NativeVaultMarker implements VaultInitializationMarker {
  constructor(private readonly native: AccountVaultNativeBridge = getNativeAccountVault()) {}
  async read(): Promise<string | null> {
    const id = await this.native.readMarker();
    if (id !== null && !validInstallationId(id)) throw Error('VAULT_MARKER_INVALID');
    return id;
  }
  async writeOnce(id: string): Promise<void> {
    if (!validInstallationId(id)) throw Error('VAULT_MARKER_INVALID');
    await this.native.writeMarkerOnce(id);
  }
}

/** Activation gate: inventory real v23 persisted URIs on device. Only canonical
 * filesDir/Audio and existing filesDir/just_speak_recordings are allowed; no cache
 * or whole-filesDir fallback. Host contracts do not prove the device inventory.
 */
export class NativeLocalAudioIdentity implements LocalAudioIdentity {
  constructor(private readonly native: AccountVaultNativeBridge = getNativeAccountVault()) {}
  private async inspect(uri: string) {
    const result = await this.native.audioIdentity(uri);
    if (!result || typeof result.recorded !== 'boolean' || typeof result.identity !== 'string'
      || (result.recorded ? !/^inode:\d+:\d+$/.test(result.identity) : !result.identity.startsWith('absent:/')))
      throw Error('VAULT_NATIVE_AUDIO_IDENTITY_INVALID');
    return result;
  }
  async identity(uri: string): Promise<string> { return (await this.inspect(uri)).identity; }
  async isRecorded(uri: string): Promise<boolean> { return (await this.inspect(uri)).recorded; }
}

/** Open the dedicated no-backup registry without changing DB8 or existing recording files. */
export async function openNativeVaultRegistry(learning: IDatabase, newId: () => string) {
  const native = getNativeAccountVault();
  const paths = await native.storagePaths();
  if (!absolutePath(paths.directory) || !absolutePath(paths.registryPath)
    || paths.databaseName !== 'verory_local_vaults_v1.db'
    || paths.registryPath !== `${paths.directory}/${paths.databaseName}`)
    throw Error('VAULT_STORAGE_PATH_UNSAFE');
  const learningPaths = await learning.getAllAsync<{ file: string }>('PRAGMA database_list');
  if (learningPaths.some(path => path.file && filePath(path.file) === paths.registryPath))
    throw Error('VAULT_REGISTRY_NOT_ISOLATED');
  const SQLite=require('expo-sqlite') as typeof import('expo-sqlite');
  const {ExpoDatabaseAdapter}=require('../data/database') as typeof import('../data/database');
  const db = await SQLite.openDatabaseAsync(paths.databaseName, { useNewConnection: true }, paths.directory);
  try {
    await native.validateStorage();
    if (filePath(db.databasePath) !== paths.registryPath) throw Error('VAULT_REGISTRY_NOT_ISOLATED');
    const adapter = new ExpoDatabaseAdapter(db);
    const registryPaths = await adapter.getAllAsync<{ name: string; file: string }>('PRAGMA database_list');
    if (registryPaths.length !== 1 || registryPaths[0].name !== 'main' || filePath(registryPaths[0].file) !== paths.registryPath)
      throw Error('VAULT_REGISTRY_NOT_ISOLATED');
    const registry = await LocalVaultRegistry.open(adapter, learning, new NativeVaultMarker(native), newId);
    await native.validateStorage();
    return { registry, audio: new NativeLocalAudioIdentity(native), close: () => db.closeAsync() };
  } catch (error) { await db.closeAsync(); throw error; }
}
