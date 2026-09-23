import { GatewayTransport } from '../ai/adapters/gatewayTransport';
import { GATEWAY_BASE_URL } from '../config/gateway';
import { betaCredentialStore } from './betaCredentialStore';
export async function validateAndSaveBetaAccess(input: string): Promise<'mock'|'live'> {
  const token=input.trim();
  const transport=new GatewayTransport({gatewayBaseUrl:GATEWAY_BASE_URL,getAccessToken:async () => token,onAccessRejected:async () => {}});
  const result=await transport.json('/api/v1/access');
  await betaCredentialStore.saveToken(token);
  return result.upstream_mode==='mock'?'mock':'live';
}
