import type { VaultSession } from './localVaultCoordinator';
let active: VaultSession | null = null;
let epoch=0;
const bindings=new WeakMap<VaultSession,{gatewayHeaders():Promise<Readonly<Record<string,string>>>;allowance():Promise<import('../commerce/billing/allowancePolicy').AllowanceView>}>();
/** Bind only the originating verified exchange client; the server still authenticates every request. */
export function bindAccountGateway(session:VaultSession,client:{sessionKey():string|null;gatewayHeaders():Promise<Readonly<Record<string,string>>>;allowance():Promise<import('../commerce/billing/allowancePolicy').AllowanceView>}){
  session.assertActive();if(session.snapshot.ownerKey==='guest'||!client.sessionKey())throw Error('ACCOUNT_GATEWAY_NOT_CONFIGURED');
  bindings.set(session,client);const remove=session.onInvalidate(()=>{bindings.delete(session);});
  return()=>{if(bindings.get(session)===client)bindings.delete(session);remove();};
}
export function accountGatewayHeaders(session:VaultSession|null){return session&&bindings.get(session);}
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
  if (session && session.snapshot.ownerKey !== 'guest'&&!bindings.has(session)) throw Error('ACCOUNT_GATEWAY_NOT_CONFIGURED');
}
