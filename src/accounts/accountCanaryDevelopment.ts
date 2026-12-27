import {getAccountVerificationClientEnabled} from '../config/accountVerificationClient';
import {createAccountVerificationEndpoint} from './accountVerificationClient';
import {getAccountDevelopmentFlags,getInternalPlayAccountCanaryEnabled} from '../config/accountDevelopment';
import {isIosPlatform} from '../config/storePlatformCopy';
import {createExistingGatewayAccountCanaryEndpoint} from './existingGatewayCanaryEndpoint';
import {getInternalPlayCanaryInstallAccess} from '../services/playAccessService';
/** Endpoint selection only. No install bootstrap, token reads or auth calls at
 * construction. Server verification/proof/allowlists remain mandatory. */
export function getDevelopmentAccountCanaryEndpoint(){
  if(isIosPlatform()&&getAccountVerificationClientEnabled())return createAccountVerificationEndpoint();
  if(!getAccountDevelopmentFlags().canaryEnabled)return undefined;
  if(getAccountVerificationClientEnabled())return createAccountVerificationEndpoint();
  const endpoint=createExistingGatewayAccountCanaryEndpoint();
  return getInternalPlayAccountCanaryEnabled()?Object.freeze({...endpoint,getInstallToken:getInternalPlayCanaryInstallAccess}):endpoint;
}
