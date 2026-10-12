let mockNative:Record<string,unknown>={};
const mockInstall={getInstallId:jest.fn(),requestToken:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;},get PlayIntegrity(){return mockInstall;}}}));
jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getStatus:jest.fn(),getToken:jest.fn(),saveToken:jest.fn(),clearToken:jest.fn(),markInvalid:jest.fn()}}));
import {getInternalPlayCanaryInstallAccess,getOrBootstrapBetaAccess} from '../../src/services/playAccessService';
import {getDevelopmentAccountCanaryEndpoint} from '../../src/accounts/accountCanaryDevelopment';
import {betaCredentialStore} from '../../src/services/betaCredentialStore';
import {PRODUCTION_GATEWAY_ORIGIN} from '../../src/config/gateway';
const flags={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true};
const token='jmb_'+'s'.repeat(43);let request:jest.SpyInstance;
beforeEach(()=>{
  jest.clearAllMocks();mockNative={};request=jest.spyOn(global,'fetch').mockImplementation(async()=>{throw Error('unexpected network');});
});
afterEach(()=>request.mockRestore());
test('ordinary Release and Debug cannot invoke internal proof preparation, before credential lookup',async()=>{
  for(const native of [{},{isDebugBuild:false},{...flags,internalPlayAccountCanaryEnabled:'true'},
    {...flags,isDebugBuild:true}]){
    mockNative=native;await expect(getInternalPlayCanaryInstallAccess()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  }
  expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();expect(request).not.toHaveBeenCalled();
});
test('internal endpoint construction is inert and reuses an existing credential without rotation, consent or AI',async()=>{
  mockNative=flags;const endpoint=getDevelopmentAccountCanaryEndpoint()!;
  expect(endpoint.baseUrl).toBe(PRODUCTION_GATEWAY_ORIGIN);expect(endpoint.mode).toBe('connection-canary');
  expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();
  (betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('configured');
  (betaCredentialStore.getToken as jest.Mock).mockResolvedValue(token);
  await expect(endpoint.getInstallToken()).resolves.toBe(token);
  expect(request).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
  expect(betaCredentialStore.clearToken).not.toHaveBeenCalled();expect(mockInstall.getInstallId).not.toHaveBeenCalled();
  await expect(getOrBootstrapBetaAccess()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  expect(betaCredentialStore.getStatus).toHaveBeenCalledTimes(1);
});
test('a fresh internal install prepares only the existing strict Play challenge/verify flow once for duplicate callers',async()=>{
  mockNative=flags;(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('not_configured');
  mockInstall.getInstallId.mockResolvedValue('jmi_'+'i'.repeat(43));mockInstall.requestToken.mockResolvedValue('synthetic-integrity');
  const expires_at=new Date(Date.now()+60000).toISOString();
  request.mockImplementation(async(url:string)=>{
    expect(new URL(url).origin).toBe(PRODUCTION_GATEWAY_ORIGIN);
    expect(['/api/v1/play-bootstrap/challenge','/api/v1/play-bootstrap/verify']).toContain(new URL(url).pathname);
    return new Response(JSON.stringify(url.endsWith('/challenge')?
      {challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at}:
      {credential:token,session_id:'install_12345678-1234-1234-1234-123456789012',expires_at}),{status:200});
  });
  await expect(Promise.all([getInternalPlayCanaryInstallAccess(),getInternalPlayCanaryInstallAccess()])).resolves.toEqual([token,token]);
  expect(request).toHaveBeenCalledTimes(2);expect(mockInstall.requestToken).toHaveBeenCalledTimes(1);
  expect(betaCredentialStore.saveToken).toHaveBeenCalledTimes(1);expect(betaCredentialStore.clearToken).not.toHaveBeenCalled();
});
test.each(['revoked','invalid'])('internal %s install credential cannot be cleared, bypassed or refreshed',async status=>{
  mockNative=flags;(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue(status);
  await expect(getInternalPlayCanaryInstallAccess()).rejects.toMatchObject({code:status==='revoked'?'AUTH_REVOKED':'AUTH_INVALID'});
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.clearToken).not.toHaveBeenCalled();
  expect(mockInstall.getInstallId).not.toHaveBeenCalled();expect(request).not.toHaveBeenCalled();
});
