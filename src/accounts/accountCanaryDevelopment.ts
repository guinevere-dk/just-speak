import {getAccountDevelopmentFlags,getInternalPlayAccountCanaryEnabled} from '../config/accountDevelopment';
import {createExistingGatewayAccountCanaryEndpoint} from './existingGatewayCanaryEndpoint';
import {getInternalPlayCanaryInstallAccess} from '../services/playAccessService';
/** Endpoint selection only. No install bootstrap, token reads or auth calls at
 * construction. Server verification/proof/allowlists remain mandatory. */
export function getDevelopmentAccountCanaryEndpoint(){
  if(!getAccountDevelopmentFlags().canaryEnabled)return undefined;
  const endpoint=createExistingGatewayAccountCanaryEndpoint();
  return getInternalPlayAccountCanaryEnabled()?Object.freeze({...endpoint,getInstallToken:getInternalPlayCanaryInstallAccess}):endpoint;
}
