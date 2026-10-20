import { AI_DATA_DISCLOSURE_VERSION } from '../config/aiDataDisclosure';
import {captureGatewaySession,captureGatewayEpoch} from '../accounts/gatewaySession';
import type {VaultSession} from '../accounts/localVaultCoordinator';
import { GatewayError } from '../ai/contracts/gatewayError';

export const DISCLOSURE_STORAGE_KEY = 'ai_data_disclosure_acknowledgement';
export interface DisclosureStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}
export interface DisclosureAcknowledgement {
  readVersion(): Promise<number | null>;
  acknowledge(): Promise<void>;
  capture?(): DisclosureAcknowledgement;
}
export interface DisclosureScope {readonly key:string;assertActive():void;}
export function createDisclosureAcknowledgement(storage: DisclosureStorage,scope?:DisclosureScope): DisclosureAcknowledgement {
  if(scope&&!/^(?:legacy|(?:guest|account):[A-Za-z0-9_-]{1,160})$/.test(scope.key))throw Error('INVALID_DISCLOSURE_SCOPE');
  const key=scope?DISCLOSURE_STORAGE_KEY+':'+scope.key:DISCLOSURE_STORAGE_KEY;
  const check=()=>scope?.assertActive();
  const readVersion = async () => {
    check();const value = await storage.getItemAsync(key);check();
    try {
      const record = JSON.parse(value || 'null');
      return Number.isSafeInteger(record?.acknowledged_version)&&record.acknowledged_version>0&&(!scope||record.scope_key===scope.key) ? record.acknowledged_version : null;
    } catch { return null; }
  };
  return {
    readVersion,
    async acknowledge() {
      try {
        check();await storage.setItemAsync(key, JSON.stringify({
          ...(scope?{scope_key:scope.key}:{}),
          acknowledged_version: AI_DATA_DISCLOSURE_VERSION, acknowledged_at: new Date().toISOString(),
        }));
        check();if (await readVersion() !== AI_DATA_DISCLOSURE_VERSION) throw new Error('Not persisted');
      } catch { throw new GatewayError('DATA_PROCESSING_DISCLOSURE_SAVE_FAILED'); }
    },
  };
}
// Existing Expo SQLite dependency. Lazy access keeps native code outside server/test imports.
const nativeStorage = (): DisclosureStorage => require('expo-sqlite/kv-store').default;
/** Capture the initiating vault; never retarget a delayed confirmation after account change.
 * Keys use opaque local profile IDs, not email, UID, tokens or the raw owner key. */
function nativeAcknowledgement(session:VaultSession|null=captureGatewaySession()):DisclosureAcknowledgement {
  const epoch=captureGatewayEpoch(),key=session?(session.snapshot.ownerKey==='guest'?'guest:':'account:')+session.snapshot.profileId:'legacy';
  return createDisclosureAcknowledgement({getItemAsync:k=>nativeStorage().getItemAsync(k),setItemAsync:(k,v)=>nativeStorage().setItemAsync(k,v)},
    {key,assertActive:()=>{session?.assertActive();if(!session&&(captureGatewaySession()!==null||captureGatewayEpoch()!==epoch))throw Error('DISCLOSURE_SCOPE_CHANGED');}});
}
export const aiDataDisclosure:DisclosureAcknowledgement={
  capture:()=>nativeAcknowledgement(),
  readVersion:()=>nativeAcknowledgement().readVersion(),
  acknowledge:()=>nativeAcknowledgement().acknowledge(),
};

export async function requireCurrentDisclosure(readVersion?:()=>Promise<number|null>,session?:VaultSession|null) {
  try {
    if (await (readVersion??nativeAcknowledgement(session===undefined?captureGatewaySession():session).readVersion)() === AI_DATA_DISCLOSURE_VERSION) return;
  } catch { /* Missing, changed-owner or unreadable storage must never authorize dispatch. */ }
  throw new GatewayError('DATA_PROCESSING_DISCLOSURE_REQUIRED');
}

export type DisclosurePhase = 'idle' | 'checking' | 'prompt' | 'saving' | 'running';
export interface DisclosureState { phase: DisclosurePhase; error?: string }
/** One pending learner action. Cancellation invalidates any in-flight load/save continuation. */
export class DisclosureActionGate {
  private pending?: { action: () => Promise<void>;store:DisclosureAcknowledgement;review:boolean };
  private phase: DisclosurePhase = 'idle';
  constructor(private store: DisclosureAcknowledgement, private notify: (state: DisclosureState) => void) {}
  private update(phase: DisclosurePhase, error?: string) { this.phase = phase; this.notify({ phase, error }); }
  /** disclosedAction is only for a user tap beside the visible processing notice. */
  async run(action: () => Promise<void>, review = false, disclosedAction = false) {
    if (this.pending) return;
    // Settings review must work without storage, authentication or any acknowledgement.
    if(review){this.pending={action,store:this.store,review:true};this.update('prompt');return;}
    const pending = { action,store:this.store.capture?.()??this.store,review }; this.pending = pending; this.update('checking');
    try {
      const version = await pending.store.readVersion();
      if (this.pending !== pending) return;
      if (!review && version === AI_DATA_DISCLOSURE_VERSION) await this.resume(pending);
      else {
        this.update('prompt');
        if(disclosedAction){
          await this.confirm();
          // Inline failures are retried with the same explicit feedback button.
          if(this.pending===pending&&this.phase==='prompt'){
            this.pending=undefined;this.update('idle','안내 확인을 저장하지 못했어요. 다시 시도해 주세요.');
          }
        }
      }
    } catch {
      if (this.pending === pending) {
        if(disclosedAction)this.pending=undefined;
        this.update(disclosedAction?'idle':'prompt', '안내 확인 상태를 읽지 못했어요. 다시 확인해 주세요.');
      }
    }
  }
  async confirm() {
    const pending = this.pending;
    if (!pending || this.phase !== 'prompt') return;
    if(pending.review){this.cancel();return;}
    this.update('saving');
    try {
      await pending.store.acknowledge();
      // Recheck persisted state even for an injected store; never authorize from memory.
      await requireCurrentDisclosure(pending.store.readVersion);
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
  private async resume(pending: { action: () => Promise<void>;store:DisclosureAcknowledgement }) {
    this.update('running');
    try { await pending.action(); }
    finally { if (this.pending === pending) { this.pending = undefined; this.update('idle'); } }
  }
}
