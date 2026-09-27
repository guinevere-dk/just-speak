import { BETA_TERMS_VERSION } from '../config/closedBeta';
import { notifyBetaChange } from './betaParticipationService';
import { ACTIVATION_ORIGIN, parseActivationReference } from '../config/betaActivation';
import { GatewayError, isGatewayErrorCode } from '../ai/contracts/gatewayError';
import { betaCredentialStore } from './betaCredentialStore';

export async function activateBetaLink(url: string, dependencies = { request: fetch, save: betaCredentialStore.saveToken }, accepted = false): Promise<void> {
  const reference = parseActivationReference(url);
  if (!reference) throw new GatewayError('ACTIVATION_INVALID');
  if (!accepted) throw new GatewayError('BETA_CONSENT_REQUIRED');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
  try {
    // Activation carries no audio/learning data and does not alter AI disclosure acknowledgement.
    const response = await dependencies.request(ACTIVATION_ORIGIN + '/api/v1/activate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference, accepted:true, terms_version:BETA_TERMS_VERSION }),
      signal: controller.signal, redirect: 'error',
    });
    const data = await response.json();
    if (!response.ok) throw new GatewayError(isGatewayErrorCode(data?.error_code) ? data.error_code : 'ACTIVATION_INVALID');
    if (!/^jmb_[A-Za-z0-9_-]{43}$/.test(data?.credential || '') || !/^install_[a-f0-9-]{36}$/.test(data?.session_id || '') || !Number.isFinite(Date.parse(data?.expires_at)) || Date.parse(data.expires_at) <= Date.now()) throw new GatewayError('ACTIVATION_INVALID');
    await dependencies.save(data.credential);
    notifyBetaChange();
  } catch (e) { if (e instanceof GatewayError) throw e; throw new GatewayError('CONNECTION_ERROR'); }
  finally { clearTimeout(timer); }
}
