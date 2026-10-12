let mockNative:any={};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;}}}));
jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getToken:jest.fn(),getStatus:jest.fn(),saveToken:jest.fn(),clearToken:jest.fn()}}));
import {getDevelopmentAccountCanaryEndpoint} from '../../src/accounts/accountCanaryDevelopment';
import {betaCredentialStore} from '../../src/services/betaCredentialStore';
import {PRODUCTION_GATEWAY_ORIGIN} from '../../src/config/gateway';
beforeEach(()=>{mockNative={};jest.clearAllMocks();});
test('default and release choose no endpoint and touch no install credentials',()=>{
  expect(getDevelopmentAccountCanaryEndpoint()).toBeUndefined();
  mockNative={isDebugBuild:false,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:true};
  expect(getDevelopmentAccountCanaryEndpoint()).toBeUndefined();
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();
});
test('reviewed native opt-in selects only the fixed free connection endpoint; construction is inert',async()=>{
  mockNative={isDebugBuild:true,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:true};
  const endpoint=getDevelopmentAccountCanaryEndpoint()!;
  expect(endpoint.baseUrl).toBe(PRODUCTION_GATEWAY_ORIGIN);expect(endpoint.mode).toBe('connection-canary');
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();
  (betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('not_configured');
  await expect(endpoint.getInstallToken()).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});
