import { AI_DATA_DISCLOSURE_VERSION } from '../config/aiDataDisclosure';
import { GatewayError } from '../ai/contracts/gatewayError';

export const DISCLOSURE_STORAGE_KEY = 'ai_data_disclosure_acknowledgement';
export interface DisclosureStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}
export interface DisclosureAcknowledgement {
  readVersion(): Promise<number | null>;
  acknowledge(): Promise<void>;
}
export function createDisclosureAcknowledgement(storage: DisclosureStorage): DisclosureAcknowledgement {
  const readVersion = async () => {
    const value = await storage.getItemAsync(DISCLOSURE_STORAGE_KEY);
    try {
      const record = JSON.parse(value || 'null');
      return Number.isSafeInteger(record?.acknowledged_version) ? record.acknowledged_version : null;
    } catch { return null; }
  };
  return {
    readVersion,
    async acknowledge() {
      try {
        await storage.setItemAsync(DISCLOSURE_STORAGE_KEY, JSON.stringify({
          acknowledged_version: AI_DATA_DISCLOSURE_VERSION, acknowledged_at: new Date().toISOString(),
        }));
        if (await readVersion() !== AI_DATA_DISCLOSURE_VERSION) throw new Error('Not persisted');
      } catch { throw new GatewayError('DATA_PROCESSING_DISCLOSURE_SAVE_FAILED'); }
    },
  };
}
// Existing Expo SQLite dependency. Lazy access keeps native code outside server/test imports.
const nativeStorage = (): DisclosureStorage => require('expo-sqlite/kv-store').default;
export const aiDataDisclosure = createDisclosureAcknowledgement({
  getItemAsync: key => nativeStorage().getItemAsync(key),
  setItemAsync: (key, value) => nativeStorage().setItemAsync(key, value),
});

export async function requireCurrentDisclosure(readVersion = aiDataDisclosure.readVersion) {
  try {
    if (await readVersion() === AI_DATA_DISCLOSURE_VERSION) return;
  } catch { /* Missing/unreadable storage must never authorize dispatch. */ }
  throw new GatewayError('DATA_PROCESSING_DISCLOSURE_REQUIRED');
}

export type DisclosurePhase = 'idle' | 'checking' | 'prompt' | 'saving' | 'running';
export interface DisclosureState { phase: DisclosurePhase; error?: string }
/** One pending learner action. Cancellation invalidates any in-flight load/save continuation. */
export class DisclosureActionGate {
  private pending?: { action: () => Promise<void> };
  private phase: DisclosurePhase = 'idle';
  constructor(private store: DisclosureAcknowledgement, private notify: (state: DisclosureState) => void) {}
  private update(phase: DisclosurePhase, error?: string) { this.phase = phase; this.notify({ phase, error }); }
  async run(action: () => Promise<void>, review = false) {
    if (this.pending) return;
    const pending = { action }; this.pending = pending; this.update('checking');
    try {
      const version = await this.store.readVersion();
      if (this.pending !== pending) return;
      if (!review && version === AI_DATA_DISCLOSURE_VERSION) await this.resume(pending);
      else this.update('prompt');
    } catch {
      if (this.pending === pending) this.update('prompt', '안내 확인 상태를 읽지 못했어요. 다시 확인해 주세요.');
    }
  }
  async confirm() {
    const pending = this.pending;
    if (!pending || this.phase !== 'prompt') return;
    this.update('saving');
    try {
      await this.store.acknowledge();
      // Recheck persisted state even for an injected store; never authorize from memory.
      await requireCurrentDisclosure(this.store.readVersion);
    } catch {
      if (this.pending === pending) this.update('prompt', '안내 확인을 저장하지 못했어요. 다시 시도해 주세요.');
      return;
    }
    if (this.pending === pending) await this.resume(pending);
  }
  cancel() {
    if (this.phase === 'running') return;
    this.pending = undefined; this.update('idle');
  }
  private async resume(pending: { action: () => Promise<void> }) {
    this.update('running');
    try { await pending.action(); }
    finally { if (this.pending === pending) { this.pending = undefined; this.update('idle'); } }
  }
}
