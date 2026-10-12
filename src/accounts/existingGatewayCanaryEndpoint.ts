import type {AccountServerEndpoint} from '../features/settings/AccountCommerceSection';
import {PRODUCTION_GATEWAY_ORIGIN} from '../config/gateway';import {betaCredentialStore} from '../services/betaCredentialStore';
import {GatewayError} from '../ai/contracts/gatewayError';
/** Explicit reviewed canary only; construction is inert. Reuse an existing
 * configured install credential without bootstrap/rotation/save/clear. No
 * fallback credential or checkout activation. Not supplied to the default app. */
export function createExistingGatewayAccountCanaryEndpoint():AccountServerEndpoint{
  return Object.freeze({mode:'connection-canary' as const,baseUrl:PRODUCTION_GATEWAY_ORIGIN,getInstallToken:async()=>{
    if(await betaCredentialStore.getStatus()!=='configured')throw new GatewayError('AUTH_REQUIRED');
    const token=await betaCredentialStore.getToken();if(!token||!/^jmb_[A-Za-z0-9_-]{43}$/.test(token))throw new GatewayError('AUTH_REQUIRED');return token;
  },newRequestId:()=>require('react-native').NativeModules.AppBuildInfo.accountRequestId()});
}
