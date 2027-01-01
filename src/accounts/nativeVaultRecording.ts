import { AudioService } from '../services/audioService';
import { QuestionSpeechService } from '../services/questionSpeechService';
import type { RecordingPort } from '../services/recordingDraft';
import type { AudioAsset } from '../domain/types';
import type { VaultRecordingDraft, VaultRecordingReservation } from './contracts';
import type { VaultSession } from './localVaultCoordinator';
import { registerScopedRecording } from './learningAccess';
import { getNativeAccountVault, type AccountVaultNativeBridge, type NativeRecordingState } from './nativeVaultStorage';

const idle = (): NativeRecordingState => ({ durationMillis: 0, isRecording: false, canRecord: false, hasError: false });
let sequence = 0;
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${++sequence}_${Math.random().toString(36).slice(2, 10)}`;
interface RecorderOwner {
  id: string; busy: object; reservation?: VaultRecordingReservation; uri?: string;
  state: 'starting' | 'recording' | 'paused' | 'stopping' | 'cancelled';
  timer?: ReturnType<typeof setInterval>; pollPending: boolean; removeInvalidation: () => void;
}
export interface ScopedRecordingPort extends RecordingPort {
  getRecordingState(): NativeRecordingState;
  authorizePlayback(asset: AudioAsset): Promise<AudioAsset>;
}

/** Every recorder lifetime belongs to one captured session. No raw URI can become a saved draft. */
export function createScopedRecordingPort(session: VaultSession,
  native: AccountVaultNativeBridge = getNativeAccountVault()): ScopedRecordingPort {
  let current: RecorderOwner | null = null;
  let cached = idle();
  const drafts = new WeakMap<AudioAsset, VaultRecordingDraft>();
  const assertOwner = (owner: RecorderOwner) => {
    session.assertActive();
    if (current !== owner || owner.state === 'cancelled') throw Error('VAULT_SESSION_STALE');
  };
  const stopPolling = (owner: RecorderOwner) => { if (owner.timer) clearInterval(owner.timer); owner.timer = undefined; };
  const release = (owner: RecorderOwner) => {
    stopPolling(owner); owner.removeInvalidation(); AudioService.setScopedRecordingBusy(owner.busy, false);
    if (current === owner) { current = null; cached = idle(); }
  };
  const cancel = async (owner: RecorderOwner) => {
    owner.state = 'cancelled'; stopPolling(owner);
    if (current === owner) { current = null; cached = idle(); }
    try { await native.cancelRecording(owner.id); } catch { /* ensure JS recorder lock is always released */ } finally { release(owner); }
  };
  const poll = async (owner: RecorderOwner) => {
    if (owner.pollPending || current !== owner || !['recording', 'paused'].includes(owner.state)) return;
    owner.pollPending = true;
    try {
      const status = await native.recordingStatus(owner.id);
      assertOwner(owner);
      if (['recording', 'paused'].includes(owner.state)) cached = status;
    } catch {
      if (current === owner && ['recording', 'paused'].includes(owner.state)) cached = { ...cached, hasError: true };
    } finally { owner.pollPending = false; }
  };
  return {
    async startRecording() {
      session.assertActive(); if (current) throw Error('RECORDING_IN_PROGRESS');
      const owner: RecorderOwner = { id: newId('vault_rec'), busy: {}, state: 'starting', pollPending: false, removeInvalidation: () => {} };
      current = owner; cached = idle(); AudioService.setScopedRecordingBusy(owner.busy, true);
      owner.removeInvalidation = session.onInvalidate(() => cancel(owner));
      try {
        AudioService.stopPlayback();
        await QuestionSpeechService.stopQuestionSpeech(); assertOwner(owner);
        if (!await AudioService.requestMicPermission()) throw Error('PERMISSION_DENIED');
        assertOwner(owner);
        owner.uri = await native.allocateRecordingUri(owner.id); assertOwner(owner);
        // Match the real repository's permanent local URI contract before creating any bytes.
        if (typeof owner.uri !== 'string' || !owner.uri.startsWith('file:///')) throw Error('VAULT_RECORDING_URI_INVALID');
        // Durable owner reservation completes BEFORE native MediaRecorder creates/prepares the output file.
        owner.reservation = await session.learning.beginRecordingDraft(owner.uri); assertOwner(owner);
        await native.startRecording(owner.uri, owner.id); assertOwner(owner);
        owner.state = 'recording'; cached = { ...idle(), isRecording: true, canRecord: true };
        owner.timer = setInterval(() => { void poll(owner); }, 100);
        void poll(owner);
      } catch (error) {
        await cancel(owner).catch(() => {}); session.assertActive(); throw error;
      }
    },
    getRecordingState() {
      try { session.assertActive(); } catch { return idle(); }
      return { ...cached };
    },
    async pauseRecording() {
      const owner = current; if (!owner) throw Error('NO_ACTIVE_RECORDER'); assertOwner(owner);
      const status = await native.pauseRecording(owner.id); assertOwner(owner);
      owner.state = 'paused'; cached = status;
    },
    async resumeRecording() {
      const owner = current; if (!owner) throw Error('NO_ACTIVE_RECORDER'); assertOwner(owner);
      const status = await native.resumeRecording(owner.id); assertOwner(owner);
      owner.state = 'recording'; cached = status;
    },
    async discardRecording() {
      const owner = current; if (owner) await cancel(owner);
      // No file deletion on logout, account switch or draft replacement.
    },
    async stopRecordingAndVerify(category) {
      const owner = current; if (!owner) throw Error('NO_ACTIVE_RECORDER'); assertOwner(owner);
      if (!owner.reservation || !owner.uri) throw Error('VAULT_RECORDER_RESERVATION_REQUIRED');
      owner.state = 'stopping'; stopPolling(owner);
      try {
        const result = await native.stopRecording(owner.id); assertOwner(owner);
        if (result.fileUri !== owner.uri || !Number.isFinite(result.durationMillis) || result.durationMillis <= 0
          || !Number.isSafeInteger(result.sizeBytes) || result.sizeBytes <= 0) throw Error('VAULT_RECORDING_INVALID');
        const asset: AudioAsset = Object.freeze({
          id: newId('aud'), file_uri: owner.uri, relative_path: owner.uri.split('/').pop()!,
          duration_ms: Math.round(result.durationMillis), file_size_bytes: result.sizeBytes,
          mime_type: 'audio/m4a', category, state: 'verified', created_at: new Date().toISOString(),
        });
        const draft = await session.learning.finishRecordingDraft(owner.reservation, asset); assertOwner(owner);
        drafts.set(asset, draft); registerScopedRecording(session, asset, draft);
        return asset;
      } catch (error) {
        await native.cancelRecording(owner.id).catch(() => {}); session.assertActive(); throw error;
      } finally { release(owner); }
    },
    stopPlayback() {
      // A stale component's cleanup cannot stop the next account's player.
      try { session.assertActive(); } catch { return; }
      AudioService.stopPlayback();
    },
    async authorizePlayback(asset) {
      session.assertActive(); const draft = drafts.get(asset);
      if (!draft) throw Error('VAULT_ACCESS_DENIED');
      const checked = await session.learning.getRecordingDraftAudio(draft); session.assertActive();
      drafts.set(checked, draft); registerScopedRecording(session, checked, draft);
      return checked;
    },
  };
}
