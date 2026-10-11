jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getToken:jest.fn(),getStatus:jest.fn(),saveToken:jest.fn(),markInvalid:jest.fn(),clearToken:jest.fn()}}));
import {createStagingPlayAccess} from '../../src/services/playAccessService';
import {createStagingAccountEndpoint} from '../../src/accounts/stagingAccountEndpoint';
import {betaCredentialStore} from '../../src/services/betaCredentialStore';
import {PRODUCTION_GATEWAY_ORIGIN} from '../../src/config/gateway';
const origin='https://account-staging.example.invalid';
function fixture(){
  const request=jest.fn(async(input:Parameters<typeof fetch>[0],options?:RequestInit)=>{
    const url=String(input);expect(options).toBeDefined();
    expect(url.startsWith(origin+'/')).toBe(true);expect(options?.redirect).toBe('error');expect(options?.headers).not.toHaveProperty('Authorization');
    return new Response(JSON.stringify(url.endsWith('/challenge')?{challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at:new Date(Date.now()+60000).toISOString()}:
      {credential:'jmb_'+'s'.repeat(43),session_id:'install_12345678-1234-1234-1234-123456789012',expires_at:new Date(Date.now()+60000).toISOString()}));
  });
  return {request,getInstallId:jest.fn(async()=> 'jmi_'+'i'.repeat(43)),requestToken:jest.fn(async()=> 'synthetic-integrity-verdict')};
}
beforeEach(()=>jest.clearAllMocks());
test('explicit staging descriptor is immutable, has no default LIVE fallback, and performs no construction-time work',()=>{
  const endpoint=createStagingAccountEndpoint(origin);expect(endpoint.baseUrl).toBe(origin);expect(Object.isFrozen(endpoint)).toBe(true);
  for(const url of [PRODUCTION_GATEWAY_ORIGIN,'http://127.0.0.1','https://user:secret@host.invalid','https://host.invalid/path'])expect(()=>createStagingAccountEndpoint(url)).toThrow();
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});
test('staging proof is coalesced/cached only in memory and never reads/writes the persistent LIVE credential',async()=>{
  const deps=fixture(),get=createStagingPlayAccess(origin,deps);expect(deps.request).not.toHaveBeenCalled();
  expect(await Promise.all([get(),get()])).toEqual(['jmb_'+'s'.repeat(43),'jmb_'+'s'.repeat(43)]);await get();
  expect(deps.request).toHaveBeenCalledTimes(2);expect(deps.requestToken).toHaveBeenCalledTimes(1);
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
  const restarted=createStagingPlayAccess(origin,deps);await restarted();expect(deps.request).toHaveBeenCalledTimes(4);
});
test('a failed Integrity verdict cannot become a credential; retry requests fresh proof instead of cached fallback',async()=>{
  const deps=fixture();deps.requestToken.mockRejectedValueOnce(Error('synthetic-integrity-denied'));const get=createStagingPlayAccess(origin,deps);
  await expect(get()).rejects.toMatchObject({code:'PLAY_VERIFICATION_FAILED'});await get();expect(deps.request).toHaveBeenCalledTimes(3);
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});
