import { accountGatewayHeaders, captureGatewayEpoch, captureGatewaySession } from '../accounts/gatewaySession';
import { GatewayError } from '../ai/contracts/gatewayError';
import type { AllowanceView } from '../commerce/billing/allowancePolicy';
import { ensureBetaParticipation, getBetaParticipation } from './betaParticipationService';
import {assertCanaryAiUnavailable} from '../config/accountCanaryBoundary';

/** Display/preflight only. Every AI dispatch still requires fresh server authority. */
export async function getSpeakingAllowance(): Promise<{remaining:number;account:AllowanceView|null}> {
  const session=captureGatewaySession(),epoch=captureGatewayEpoch();
  assertCanaryAiUnavailable(accountGatewayHeaders(session)?.gatewayOrigin());
  const assertCurrent=()=>{session?.assertActive();if(epoch!==captureGatewayEpoch()||session!==captureGatewaySession())throw Error('VAULT_SESSION_STALE');};
  assertCurrent();
  if(session&&session.snapshot.ownerKey!=='guest') {
    const client=accountGatewayHeaders(session);
    if(!client)throw new GatewayError('SERVICE_NOT_READY');
    const account=await client.allowance();assertCurrent();return {remaining:account.remaining,account};
  }
  const beta=await getBetaParticipation();assertCurrent();return {remaining:beta.remaining,account:null};
}
export async function ensureSpeakingAllowance() {
  const session=captureGatewaySession();session?.assertActive();
  assertCanaryAiUnavailable(accountGatewayHeaders(session)?.gatewayOrigin());
  if(session&&session.snapshot.ownerKey!=='guest') {
    const value=await getSpeakingAllowance();
    if(value.account?.exhausted||value.remaining===0)throw new GatewayError('ACCOUNT_ALLOWANCE_EXHAUSTED');
    return;
  }
  await ensureBetaParticipation();
}
