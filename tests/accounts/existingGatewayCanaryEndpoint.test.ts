jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getToken:jest.fn(),getStatus:jest.fn(),saveToken:jest.fn(),markInvalid:jest.fn(),clearToken:jest.fn()}}));
import {createExistingGatewayAccountCanaryEndpoint} from '../../src/accounts/existingGatewayCanaryEndpoint';import {betaCredentialStore} from '../../src/services/betaCredentialStore';
import {PRODUCTION_GATEWAY_ORIGIN} from '../../src/config/gateway';
beforeEach(()=>jest.clearAllMocks());
test('canary descriptor is inert and only reads an existing configured credential without bootstrap/rotation/persistence',async()=>{
  const endpoint=createExistingGatewayAccountCanaryEndpoint();expect(Object.isFrozen(endpoint)).toBe(true);expect(endpoint.baseUrl).toBe(PRODUCTION_GATEWAY_ORIGIN);
  expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('configured');(betaCredentialStore.getToken as jest.Mock).mockResolvedValue('jmb_'+'c'.repeat(43));
  expect(await endpoint.getInstallToken()).toBe('jmb_'+'c'.repeat(43));expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();expect(betaCredentialStore.clearToken).not.toHaveBeenCalled();expect(betaCredentialStore.markInvalid).not.toHaveBeenCalled();
});
test('missing/revoked/invalid credential never falls back to rebootstrap or a fabricated token',async()=>{
  for(const status of ['not_configured','revoked','invalid']){(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue(status);await expect(createExistingGatewayAccountCanaryEndpoint().getInstallToken()).rejects.toMatchObject({code:'AUTH_REQUIRED'});}
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('configured');(betaCredentialStore.getToken as jest.Mock).mockResolvedValue('synthetic-invalid');
  await expect(createExistingGatewayAccountCanaryEndpoint().getInstallToken()).rejects.toMatchObject({code:'AUTH_REQUIRED'});expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});
