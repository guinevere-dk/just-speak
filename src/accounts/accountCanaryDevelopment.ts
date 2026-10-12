import {getAccountDevelopmentFlags} from '../config/accountDevelopment';
import {createExistingGatewayAccountCanaryEndpoint} from './existingGatewayCanaryEndpoint';
/** Endpoint selection only. No install bootstrap, token reads or auth calls at
 * construction. Server verification/proof/allowlists remain mandatory. */
export function getDevelopmentAccountCanaryEndpoint(){
  return getAccountDevelopmentFlags().canaryEnabled?createExistingGatewayAccountCanaryEndpoint():undefined;
}
