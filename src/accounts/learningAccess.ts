import type { IDatabase } from '../data/databaseInterface';
import type { AudioAsset } from '../domain/types';
import type { VaultRecordingDraft } from './contracts';
import type { VaultSession } from './localVaultCoordinator';

const serviceSessions=new WeakMap<IDatabase,VaultSession>();
const sessions = new WeakMap<IDatabase, VaultSession>();
const recordings = new WeakMap<AudioAsset, { session: VaultSession; draft: VaultRecordingDraft }>();
/** UI compatibility port: account scopes NEVER expose arbitrary SQL or raw DBs.
 * Existing vetted entrypoints route to the session facade; unsupported SQL fails closed.
 */
export function createVaultDatabase(session: VaultSession): IDatabase {
  const reject = async (): Promise<never> => { session.assertActive(); throw Error('VAULT_RAW_DATABASE_DENIED'); };
  const db: IDatabase = { execAsync: reject, runAsync: reject, getFirstAsync: reject, getAllAsync: reject, withExclusiveTransactionAsync: reject };
  sessions.set(db, session); return Object.freeze(db);
}
export function getVaultSession(db: IDatabase): VaultSession | null {
  const session = sessions.get(db); if (session) session.assertActive(); return session ?? null;
}
export function getVaultLearning(db: IDatabase, userId?: string) {
  const session = getVaultSession(db);
  if (session && userId !== undefined && userId !== session.snapshot.profileId) throw Error('VAULT_ACCESS_DENIED');
  return session?.learning ?? null;
}
export function registerScopedRecording(session: VaultSession, asset: AudioAsset, draft: VaultRecordingDraft) {
  session.assertActive(); recordings.set(asset, { session, draft });
}
export function getScopedRecording(db: IDatabase, asset: AudioAsset): VaultRecordingDraft {
  const session = getVaultSession(db), recording = recordings.get(asset);
  if (!session || !recording || recording.session !== session) throw Error('VAULT_ACCESS_DENIED');
  return recording.draft;
}

export function isVaultDatabaseActive(db: IDatabase): boolean {
  try { sessions.get(db)?.assertActive(); return true; } catch { return false; }
}
export async function authorizeVaultAudio(db: IDatabase, asset: AudioAsset): Promise<AudioAsset> {
  const session=getVaultSession(db);if(!session)return asset;
  const recording=recordings.get(asset);
  const owned=recording?.session===session?await session.learning.getRecordingDraftAudio(recording.draft):await session.learning.getAudioAssetById(asset.id);
  if(owned.file_uri!==asset.file_uri)throw Error('VAULT_ACCESS_DENIED');
  session.assertActive();return owned;
}

/** Internal orchestration ports keep their original owner for post-commit work.
 * They remain unavailable to UI and are distinct from facade-routing ports.
 */
export function registerInternalServiceDatabase(db:IDatabase,session:VaultSession) {session.assertActive();serviceSessions.set(db,session);}
export function getInternalServiceSession(db:IDatabase) {const session=serviceSessions.get(db);session?.assertActive();return session??null;}
