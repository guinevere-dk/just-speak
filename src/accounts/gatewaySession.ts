import type { VaultSession } from './localVaultCoordinator';
let active: VaultSession | null = null;
let epoch=0;
/** Captured by EACH transport. Switching never rebinds an old request to a new owner. */
export function activateGatewaySession(session: VaultSession | null) { active = session;epoch++; }
export function captureGatewayEpoch() {return epoch;}
export function captureGatewaySession() { return active; }
/** Account data cannot go through an installation-only gateway. A future verified
 * server adapter must supply account-scoped authorization alongside existing
 * Integrity/quota/revocation gates. No permissive runtime override exists here.
 */
export function assertGatewayAccountConfigured(session: VaultSession | null) {
  session?.assertActive();
  if (session && session.snapshot.ownerKey !== 'guest') throw Error('ACCOUNT_GATEWAY_NOT_CONFIGURED');
}
