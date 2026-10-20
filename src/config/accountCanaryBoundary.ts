import {getConnectionCanaryBuild} from './accountDevelopment';
import {ACCOUNT_VERIFICATION_ORIGIN,getAccountAiVerificationEnabled} from './accountVerificationClient';
import {GatewayError} from '../ai/contracts/gatewayError';

/** Connection-only builds reject AI before credentials, disclosure or audio access.
 * A separate signed native approval permits only the bound dedicated account. */
export function assertCanaryAiUnavailable(accountOrigin?:string){
  // The dedicated native opt-in requires a bound account at the exact approved origin.
  // Installation-only, guest, old canary and other destinations remain closed.
  if(getConnectionCanaryBuild()&&!(getAccountAiVerificationEnabled()&&accountOrigin===ACCOUNT_VERIFICATION_ORIGIN))throw new GatewayError('SERVICE_NOT_READY');
}
