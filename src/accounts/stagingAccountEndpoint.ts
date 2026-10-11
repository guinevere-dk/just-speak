import {createStagingPlayAccess} from '../services/playAccessService';
import {resolveGatewayBaseUrl} from '../config/gateway';
import type {AccountServerEndpoint} from '../features/settings/AccountCommerceSection';
/** Instantiate once with an owner-confirmed non-LIVE HTTPS origin. No default
 * origin, credential file, key creation, native request or API call at setup.
 * Supplying this descriptor to AccountAppBoundary still leaves checkout off.
 */
export function createStagingAccountEndpoint(origin:string):AccountServerEndpoint {
  const baseUrl=resolveGatewayBaseUrl(false,origin),getInstallToken=createStagingPlayAccess(baseUrl);
  return Object.freeze({baseUrl,getInstallToken,newRequestId:()=>require('react-native').NativeModules.AppBuildInfo.accountRequestId()});
}
