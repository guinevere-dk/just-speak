/** Offline foundation only. No production auth adapter or account UI is enabled. */
export const ACCOUNT_VAULT_ENABLED = false;
export interface StableAccount { issuer: string; subject: string }
export type VaultOwner = { kind: 'guest' } | { kind: 'account'; account: StableAccount };
export interface VaultSnapshot { profileId: string; ownerKey: string; revision: number }
export interface GuestConnectionDecision {
  kind: 'connect' | 'separate';
  expectedGuestProfileId: string;
  expectedRevision: number;
  expectedRecordCount: number;
}
/** Required durable, app-private, no-backup adapter. Contains no credential. */
export interface VaultInitializationMarker {
  read(): Promise<string | null>;
  writeOnce(installationId: string): Promise<void>;
}
/** Required platform adapter: resolve only app-private recording paths and
 * return stable physical file identity (including aliases/hard links).
 * No permissive default; native integration must prove this contract.
 */
export interface LocalAudioIdentity {
  identity(fileUri: string): Promise<string>;
  isRecorded(fileUri: string): Promise<boolean>;
}
export interface VaultRecordingDraft { readonly kind: 'vault_recording_draft' }
export interface VaultRecordingReservation { readonly kind: 'vault_recording_reservation' }
export function ownerKey(owner: VaultOwner): string {
  if (owner.kind === 'guest') return 'guest';
  const issuer = owner.account.issuer, subject = owner.account.subject;
  if (![issuer, subject].every(v => typeof v === 'string' && v.length > 0 && v.length <= 256 && v.trim() === v))
    throw Error('INVALID_VAULT_ACCOUNT');
  return JSON.stringify([issuer, subject]);
}
export const captureAccount = (value: StableAccount): StableAccount => {
  const captured = { issuer: value.issuer, subject: value.subject };
  ownerKey({ kind: 'account', account: captured });
  return Object.freeze(captured);
};
export class VaultAccessError extends Error {
  constructor(code: 'VAULT_ACCESS_DENIED' | 'VAULT_SESSION_STALE') { super(code); this.name = 'VaultAccessError'; }
}
