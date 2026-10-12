import {getConnectionCanaryBuild} from './accountDevelopment';
import {GatewayError} from '../ai/contracts/gatewayError';

/** A connection canary never dispatches installation or account AI, including
 * guest/logout/restoration. Check before credentials, disclosure or audio access.
 * Account authentication uses its separate verified connection transport. */
export function assertCanaryAiUnavailable(){
  if(getConnectionCanaryBuild())throw new GatewayError('SERVICE_NOT_READY');
}
